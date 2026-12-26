import { calmRoom, clearness, loudness, NOISY_DB, room } from "./noise";
import { RATE } from "./scene/timeline";

let context: AudioContext | null = null;

/** Phones only allow sound that starts from a tap, so call this inside the tap first. */
export function audioContext(): AudioContext {
  context ??= new AudioContext({ sampleRate: RATE });
  void context.resume();
  return context;
}

export const MAX_ANSWER_SECONDS = 20;

export class MicError extends Error {
  constructor(readonly reason: "denied" | "missing" | "silent") {
    super(reason);
  }
}

/** The phone's microphone. `level` is 0 to 1 while recording. */
export class Mic {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private analyser: AnalyserNode | null = null;
  private wave = new Float32Array(1024);

  async start(): Promise<void> {
    if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") throw new MicError("missing");
    try {
      this.stream ??= await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      throw new MicError(name === "NotFoundError" ? "missing" : "denied");
    }
    const ctx = audioContext();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    ctx.createMediaStreamSource(this.stream).connect(this.analyser);
    this.recorder = new MediaRecorder(this.stream, { audioBitsPerSecond: 128_000 });
    this.recorder.start();
  }

  get level(): number {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this.wave);
    let sum = 0;
    for (const v of this.wave) sum += v * v;
    return Math.min(1, Math.sqrt(sum / this.wave.length) * 7);
  }

  stop(): Promise<Blob> {
    const recorder = this.recorder;
    if (!recorder || recorder.state === "inactive") return Promise.reject(new MicError("silent"));
    return new Promise((resolve) => {
      const parts: Blob[] = [];
      recorder.ondataavailable = (e) => parts.push(e.data);
      recorder.onstop = () => resolve(new Blob(parts, { type: recorder.mimeType }));
      recorder.stop();
      this.recorder = null;
      this.analyser = null;
    });
  }

  /** Turns the phone's recording light off. */
  release() {
    if (this.recorder?.state === "recording") this.recorder.stop();
    this.recorder = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }
}

async function decode(data: ArrayBuffer): Promise<AudioBuffer> {
  return new OfflineAudioContext(1, 1, RATE).decodeAudioData(data);
}

/** Takes the rumble out and folds everything to one channel. */
async function clean(buffer: AudioBuffer): Promise<Float32Array<ArrayBuffer>> {
  const offline = new OfflineAudioContext(1, buffer.length, RATE);
  const source = offline.createBufferSource();
  source.buffer = buffer;
  const filter = offline.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 90;
  source.connect(filter).connect(offline.destination);
  source.start();
  return (await offline.startRendering()).getChannelData(0);
}

/** Where the voice starts and stops, with a little air at both ends. Null when nothing was said. From a microphone, a loud room alone counts as nothing. */
function edges(samples: Float32Array<ArrayBuffer>, rate: number, fromMic = false): [number, number] | null {
  const step = Math.round(rate / 50);
  const energy = loudness(samples, rate);
  const { floor, peak, line } = room(energy);
  const first = energy.findIndex((e, i) => e > line && (energy[i + 1] ?? 0) > line);
  const last = energy.findLastIndex((e, i) => e > line && (energy[i - 1] ?? 0) > line);
  if (peak < 0.006 || (fromMic && peak < floor * 2.3) || last - first < 8) return null;
  return [Math.max(0, (first - 6) * step), Math.min(samples.length, (last + 12) * step)];
}

/** Cuts the quiet off both ends. */
export function trim(samples: Float32Array<ArrayBuffer>, rate = RATE): Float32Array<ArrayBuffer> {
  return samples.slice(...(edges(samples, rate, true) ?? [0, 0]));
}

/** Brings the owner and the customer to the same loudness, without clipping. Only the voice is measured, not the room. */
export function level(samples: Float32Array<ArrayBuffer>, target = 0.12, rate = RATE): Float32Array<ArrayBuffer> {
  const energy = loudness(samples, rate);
  const { line } = room(energy);
  const voiced = energy.filter((e) => e > line);
  if (voiced.length === 0) return samples;
  const gain = Math.min(12, target / Math.sqrt(voiced.reduce((sum, e) => sum + e * e, 0) / voiced.length));
  // A soft ceiling: quiet parts pass unchanged and peaks bend instead of cracking.
  return samples.map((v) => Math.tanh(v * gain * 1.1) / 1.1);
}

export type Answer = {
  /** What Saaras hears: the voice as it was, room and all. */
  raw: Float32Array<ArrayBuffer>;
  /** What the video plays: the same moments with the room turned down. */
  samples: Float32Array<ArrayBuffer>;
  /** The room was loud enough to lose words in. */
  noisy: boolean;
};

export async function openAnswer(recording: Blob): Promise<Answer> {
  const heard = await clean(await decode(await recording.arrayBuffer()));
  const found = edges(heard, RATE, true);
  if (!found) throw new MicError("silent");
  const clear = clearness(heard, RATE);
  const [from, to] = [found[0], Math.min(found[1], found[0] + (MAX_ANSWER_SECONDS + 2) * RATE)];
  const calm = clear < 30 ? calmRoom(heard) : heard;
  return { raw: level(heard.slice(from, to)), samples: level(calm.slice(from, to)), noisy: clear < NOISY_DB };
}

/** Cuts the quiet off both ends, and says how many seconds came off the front. */
export function cutOut(samples: Float32Array<ArrayBuffer>): { samples: Float32Array<ArrayBuffer>; cut: number } {
  const found = edges(samples, RATE);
  return found ? { samples: samples.slice(...found), cut: found[0] / RATE } : { samples: new Float32Array(0), cut: 0 };
}

/** A whole sound file as 48 kHz mono. */
export const openSound = async (file: Blob) => clean(await decode(await file.arrayBuffer()));

/** The customer's clip, ready to play. `cut` is how many seconds came off the front. */
export async function openLine(base64: string): Promise<{ samples: Float32Array<ArrayBuffer>; cut: number }> {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const samples = await clean(await decode(bytes.buffer));
  const [from, to] = edges(samples, RATE) ?? [0, samples.length];
  return { samples: level(samples.slice(from, to)), cut: from / RATE };
}

export function toBuffer(samples: Float32Array<ArrayBuffer>): AudioBuffer {
  const buffer = new AudioBuffer({ length: samples.length, sampleRate: RATE, numberOfChannels: 1 });
  buffer.copyToChannel(samples, 0);
  return buffer;
}

/** 16-bit mono WAV, at the 16 kHz Saaras works best with unless told otherwise. */
export async function toWav(samples: Float32Array<ArrayBuffer>, rate = 16_000): Promise<Blob> {
  const offline = new OfflineAudioContext(1, Math.ceil((samples.length / RATE) * rate), rate);
  const source = offline.createBufferSource();
  source.buffer = toBuffer(samples);
  source.connect(offline.destination);
  source.start();
  return new Blob([encodeWav((await offline.startRendering()).getChannelData(0), rate)], { type: "audio/wav" });
}

export function encodeWav(samples: Float32Array, rate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const ascii = (at: number, text: string) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

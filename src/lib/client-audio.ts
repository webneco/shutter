import { MAX_NOTE_SECONDS, SAMPLE_RATE } from "./audio";

let context: AudioContext | null = null;

/** Phones only allow sound that starts from a tap, so call this inside the tap first. */
export function audioContext(): AudioContext {
  context ??= new AudioContext();
  void context.resume();
  return context;
}

/** Opens a voice note as 16 kHz mono samples. */
export async function openNote(file: Blob): Promise<Float32Array> {
  const decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  let decoded: AudioBuffer;
  try {
    decoded = await decoder.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error("This browser can't open that file. Try an M4A, MP3, WAV or OGG voice note.");
  }
  if (decoded.duration < 1) throw new Error("This note is too short to hear anything in.");
  if (decoded.duration > MAX_NOTE_SECONDS)
    throw new Error("This note is over five minutes. Try a shorter one.");

  const mono = new Float32Array(decoded.length);
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const channel = decoded.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i]! += channel[i]! / decoded.numberOfChannels;
  }
  return mono;
}

export function samplesToBuffer(samples: Float32Array, rate = SAMPLE_RATE): AudioBuffer {
  const buffer = audioContext().createBuffer(1, samples.length, rate);
  buffer.getChannelData(0).set(samples);
  return buffer;
}

export class Player {
  private source: AudioBufferSourceNode | null = null;
  private run = 0;

  /** Plays the steps one after another. Resolves true if it reached the end. */
  async play(
    steps: { load: () => Promise<AudioBuffer>; onStart?: () => void }[],
  ): Promise<boolean> {
    this.stop();
    const run = this.run;
    for (const step of steps) {
      const buffer = await step.load();
      if (run !== this.run) return false;
      step.onStart?.();
      await this.playOne(buffer);
      if (run !== this.run) return false;
    }
    return true;
  }

  stop() {
    this.run++;
    this.source?.stop();
    this.source = null;
  }

  private playOne(buffer: AudioBuffer): Promise<void> {
    return new Promise((resolve) => {
      const ctx = audioContext();
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => resolve();
      this.source = source;
      source.start();
    });
  }
}

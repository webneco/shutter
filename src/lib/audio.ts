/** Sarvam's speech to text takes up to 30 seconds per request, so long notes are cut at pauses. */

export const SAMPLE_RATE = 16_000;
export const MAX_NOTE_SECONDS = 5 * 60;
const MAX_PART_SECONDS = 28;
const MIN_PART_SECONDS = 14;
const WINDOW_SECONDS = 0.3;

export type Range = { start: number; end: number };

/** Returns sample ranges that cover the whole note, each cut at the quietest nearby moment. */
export function splitAtPauses(samples: Float32Array, rate = SAMPLE_RATE): Range[] {
  const maxPart = MAX_PART_SECONDS * rate;
  const minPart = MIN_PART_SECONDS * rate;
  const parts: Range[] = [];
  let start = 0;
  while (samples.length - start > maxPart) {
    const cut = quietestPoint(samples, start + minPart, start + maxPart, rate);
    parts.push({ start, end: cut });
    start = cut;
  }
  if (samples.length > start) parts.push({ start, end: samples.length });
  return parts;
}

function quietestPoint(samples: Float32Array, from: number, to: number, rate: number): number {
  const size = Math.round(WINDOW_SECONDS * rate);
  const step = Math.round(size / 3);
  let best = to - size;
  let bestEnergy = Infinity;
  for (let i = from; i + size <= to; i += step) {
    let energy = 0;
    for (let j = i; j < i + size; j++) energy += samples[j]! * samples[j]!;
    // On a tie the later pause wins, which keeps the number of parts low.
    if (energy <= bestEnergy) {
      bestEnergy = energy;
      best = i;
    }
  }
  return best + Math.round(size / 2);
}

/** 16-bit mono WAV, the format Saaras works best with. */
export function encodeWav(samples: Float32Array, rate = SAMPLE_RATE): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const ascii = (at: number, text: string) =>
    [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));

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

/** Cuts the parent's own words out of the note, with a little air on each side. */
export function cutClip(samples: Float32Array, clip: Range, rate = SAMPLE_RATE): Float32Array {
  const air = 0.2;
  const from = Math.max(0, Math.floor((clip.start - air) * rate));
  const to = Math.min(samples.length, Math.ceil((clip.end + air) * rate));
  return samples.slice(from, to);
}

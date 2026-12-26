/**
 * A shop is never quiet. This finds how loud the room is under the owner's voice, and turns it down
 * in the sound the video keeps. Saaras gets the sound as it was. Tried on test voices over street
 * and crowd noise, turning the room down first did not make it write down more words.
 */

/** Loudness of every 20 ms. */
export function loudness(samples: Float32Array, rate: number): number[] {
  const step = Math.round(rate / 50);
  const out: number[] = [];
  for (let i = 0; i + step <= samples.length; i += step) {
    let sum = 0;
    for (let j = i; j < i + step; j++) sum += samples[j]! ** 2;
    out.push(Math.sqrt(sum / step));
  }
  return out;
}

const at = (sorted: number[], part: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))] ?? 0;

/** How loud the room is, how loud the voice over it gets, and the line between the two. */
export function room(energy: number[]): { floor: number; peak: number; line: number } {
  const sorted = [...energy].sort((a, b) => a - b);
  const floor = at(sorted, 0.12);
  const peak = at(sorted, 0.97);
  return { floor, peak, line: Math.max(0.004, peak * 0.09, Math.min(floor * 2, peak * 0.5)) };
}

/** Voice over room in decibels. A quiet home is above 30, a busy street can be under 12. */
export function clearness(samples: Float32Array, rate: number): number {
  const { floor, peak } = room(loudness(samples, rate));
  return peak === 0 ? 0 : 20 * Math.log10(peak / Math.max(floor, 1e-5));
}

/** Under this, words start to get lost and the owner is told to hold the phone closer. */
export const NOISY_DB = 15;

const SIZE = 1024;
const HOP = SIZE / 4;
/** How much of the room stays. Taking all of it out leaves a voice that warbles. */
const KEEP = 0.18;

function fft(re: Float32Array, im: Float32Array, back: boolean) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = ((back ? 2 : -2) * Math.PI) / len;
    for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(angle * k);
      const wi = Math.sin(angle * k);
      for (let a = k; a < n; a += len) {
        const b = a + len / 2;
        const xr = re[b]! * wr - im[b]! * wi;
        const xi = re[b]! * wi + im[b]! * wr;
        re[b] = re[a]! - xr;
        im[b] = im[a]! - xi;
        re[a]! += xr;
        im[a]! += xi;
      }
    }
  }
  if (back) for (let i = 0; i < n; i++) (re[i]! /= n), (im[i]! /= n);
}

/** Turns the room down under the voice. Its sound is learnt from the quietest moments of the same recording. */
export function calmRoom(samples: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  const count = Math.floor((samples.length - SIZE) / HOP) + 1;
  if (count < 40) return samples;
  const bins = SIZE / 2 + 1;
  const window = Float32Array.from({ length: SIZE }, (_, i) => Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE)));
  const re = new Float32Array(SIZE);
  const im = new Float32Array(SIZE);
  const load = (frame: number) => {
    for (let i = 0; i < SIZE; i++) re[i] = samples[frame * HOP + i]! * window[i]!;
    im.fill(0);
    fft(re, im, false);
  };

  const energy = Array.from({ length: count }, (_, f) => {
    let sum = 0;
    for (let i = 0; i < SIZE; i++) sum += samples[f * HOP + i]! ** 2;
    return sum;
  });
  const limit = at([...energy].sort((a, b) => a - b), 0.12);
  const noise = new Float32Array(bins);
  let quiet = 0;
  for (let f = 0; f < count; f++) {
    if (energy[f]! > limit) continue;
    load(f);
    for (let b = 0; b < bins; b++) noise[b]! += re[b]! ** 2 + im[b]! ** 2;
    quiet++;
  }
  for (let b = 0; b < bins; b++) noise[b]! /= quiet;

  const out = new Float32Array(samples.length);
  const weight = new Float32Array(samples.length);
  const gain = new Float32Array(bins).fill(1);
  for (let f = 0; f < count; f++) {
    load(f);
    for (let b = 0; b < bins; b++) {
      const power = re[b]! ** 2 + im[b]! ** 2;
      const want = Math.max(KEEP, 1 - (1.6 * noise[b]!) / Math.max(power, 1e-12));
      // Opens at once for a consonant and closes slowly, so word endings are not clipped.
      gain[b] = want > gain[b]! ? want : gain[b]! * 0.72 + want * 0.28;
    }
    for (let b = 0; b < bins; b++) {
      const g = gain[b]!;
      re[b]! *= g;
      im[b]! *= g;
      if (b > 0 && b < SIZE / 2) {
        re[SIZE - b]! *= g;
        im[SIZE - b]! *= g;
      }
    }
    fft(re, im, true);
    for (let i = 0; i < SIZE; i++) {
      out[f * HOP + i]! += re[i]! * window[i]!;
      weight[f * HOP + i]! += window[i]! ** 2;
    }
  }
  // The first and last few milliseconds have too little overlap to rebuild, so they stay as they were.
  return out.map((v, i) => (weight[i]! > 0.5 ? v / weight[i]! : samples[i]! * KEEP));
}

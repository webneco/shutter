import type { Word } from "../types";

/**
 * Lip sync from the written words. The nine Indian scripts Sarvam speaks here all follow one
 * layout in Unicode: the same sound sits at the same place in every block. So one table reads
 * Hindi, Tamil, Bengali and the rest, and Latin letters get a small table of their own.
 */
export const LIPS = ["aa", "ee", "oh", "oo", "mm", "ff", "ss"] as const;
export type Lip = (typeof LIPS)[number];
export const LIP_RATE = 60;

/** A sound: which shape, how wide it opens and how long it lasts next to the others. */
export type Sound = { lip: Lip | null; size: number; span: number };

const sound = (lip: Lip | null, size: number, span: number): Sound => ({ lip, size, span });

const SCHWA = sound("aa", 0.5, 1.3);
const LONG_A = sound("aa", 1, 2.4);

/** Vowels by their place in the block, the letter first and its sign after a consonant second. */
const VOWELS: [number, number, Sound][] = [
  [0x05, -1, SCHWA],
  [0x06, 0x3e, LONG_A],
  [0x07, 0x3f, sound("ee", 0.7, 1.4)],
  [0x08, 0x40, sound("ee", 1, 2.2)],
  [0x09, 0x41, sound("oo", 0.8, 1.4)],
  [0x0a, 0x42, sound("oo", 1, 2.2)],
  [0x0b, 0x43, sound("ee", 0.5, 1.2)],
  [0x0d, 0x45, sound("aa", 0.8, 1.8)],
  [0x0e, 0x46, sound("ee", 0.8, 1.4)],
  [0x0f, 0x47, sound("ee", 0.9, 2.2)],
  [0x10, 0x48, sound("aa", 0.75, 2.2)],
  [0x11, 0x49, sound("oh", 0.9, 1.8)],
  [0x12, 0x4a, sound("oh", 0.8, 1.4)],
  [0x13, 0x4b, sound("oh", 1, 2.2)],
  [0x14, 0x4c, sound("oh", 0.9, 2.4)],
];
const LETTER = new Map(VOWELS.map(([letter, , s]) => [letter, s]));
const SIGN = new Map(VOWELS.filter(([, sign]) => sign > 0).map(([, sign, s]) => [sign, s]));
const VIRAMA = 0x4d;

function consonant(place: number): Sound {
  if (place === 0x2b || place === 0x35) return sound("ff", 0.8, 1);
  if (place >= 0x2a && place <= 0x2e) return sound("mm", 1, 1.1);
  if ((place >= 0x1a && place <= 0x1e) || (place >= 0x36 && place <= 0x38)) return sound("ss", 0.8, 1.1);
  return sound(null, 0.25, 0.8);
}

const LATIN: Record<string, Sound> = {
  a: sound("aa", 0.85, 1.8),
  e: sound("ee", 0.7, 1.5),
  i: sound("ee", 0.8, 1.5),
  y: sound("ee", 0.6, 1),
  o: sound("oh", 0.9, 1.8),
  u: sound("oo", 0.8, 1.6),
  w: sound("oo", 0.7, 1),
  b: sound("mm", 1, 1),
  m: sound("mm", 1, 1),
  p: sound("mm", 1, 1),
  f: sound("ff", 0.9, 1),
  v: sound("ff", 0.8, 1),
  s: sound("ss", 0.8, 1),
  z: sound("ss", 0.8, 1),
  c: sound("ss", 0.6, 1),
  j: sound("ss", 0.8, 1),
  x: sound("ss", 0.7, 1),
};

export function soundsOf(text: string): Sound[] {
  const out: Sound[] = [];
  const letters = [...text.toLowerCase()];
  for (const [i, letter] of letters.entries()) {
    const code = letter.codePointAt(0)!;
    if (code >= 0x0900 && code < 0x0d80) {
      const place = code & 0x7f;
      const vowel = LETTER.get(place) ?? SIGN.get(place);
      if (vowel) out.push(vowel);
      else if (place >= 0x15 && place <= 0x39) {
        out.push(consonant(place));
        const next = letters[i + 1]?.codePointAt(0) ?? 0;
        const after = next & 0x7f;
        const signed = next >= 0x0900 && next < 0x0d80 && (SIGN.has(after) || after === VIRAMA);
        // A bare consonant carries a short "a", which the end of a word swallows.
        if (!signed && i < letters.length - 1) out.push(SCHWA);
      }
    } else if (LATIN[letter]) out.push(LATIN[letter]);
    else if (/\p{L}/u.test(letter)) out.push(sound(null, 0.25, 0.8));
    // A number is a word or two out loud.
    else if (/\p{N}/u.test(letter)) out.push(sound(null, 0.2, 0.6), i % 2 ? sound("ee", 0.8, 1.6) : sound("aa", 0.8, 1.6));
  }
  return out;
}

/**
 * How far each lip shape is on, 60 times a second, one row of LIPS after another.
 * `loud` is how loud the voice is, 30 times a second, 0 to 1.
 */
export function lipTrack(words: Word[], loud: Float32Array): Float32Array {
  const steps = loud.length * 2;
  const n = LIPS.length;
  const raw = new Float32Array(steps * n);
  for (const word of words) {
    const sounds = soundsOf(word.text);
    const whole = sounds.reduce((sum, s) => sum + s.span, 0);
    let at = word.start;
    for (const s of sounds) {
      const end = at + (s.span / whole) * (word.end - word.start);
      const from = Math.round(at * LIP_RATE);
      // Lips that must meet stay shut long enough to be seen.
      const to = Math.max(from + (s.lip === "mm" ? 4 : 1), Math.round(end * LIP_RATE));
      for (let i = Math.max(0, from); i < Math.min(steps, to); i++) {
        for (let k = 0; k < n; k++) raw[i * n + k] = 0;
        if (s.lip) raw[i * n + LIPS.indexOf(s.lip)] = s.size;
        else raw[i * n + LIPS.indexOf("ee")] = s.size;
      }
      at = end;
    }
  }
  // The mouth is a muscle: it is on its way to the next shape before the sound comes.
  const out = new Float32Array(raw.length);
  const reach = 4;
  for (let i = 0; i < steps; i++) {
    const voice = Math.min(1, Math.max(loud[Math.min(loud.length - 1, (i + 1) >> 1)] ?? 0, loud[i >> 1] ?? 0) * 1.6);
    for (let k = 0; k < n; k++) {
      let sum = 0;
      let weight = 0;
      for (let j = -reach + 1; j <= reach + 1; j++) {
        const from = i + j;
        if (from < 0 || from >= steps) continue;
        const w = reach + 1 - Math.abs(j - 1);
        sum += raw[from * n + k]! * w;
        weight += w;
      }
      // Closed lips don't need a loud voice. Open ones do.
      out[i * n + k] = (sum / weight) * (LIPS[k] === "mm" ? 0.4 + 0.6 * voice : 0.18 + 0.82 * voice) * (voice > 0.02 ? 1 : 0.15);
    }
  }
  return out;
}

const tracks = new WeakMap<Float32Array, Float32Array>();

/** The lip shapes at a moment of a line. Worked out once for each line. */
export function lipsAt(words: Word[], loud: Float32Array, within: number): Float32Array {
  let track = tracks.get(loud);
  if (!track) tracks.set(loud, (track = lipTrack(words, loud)));
  const n = LIPS.length;
  const at = Math.min(track.length / n - 1, Math.max(0, Math.floor(within * LIP_RATE)));
  return track.subarray(at * n, (at + 1) * n);
}

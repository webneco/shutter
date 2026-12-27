import type { Mood, Who, Word } from "../types";

export const RATE = 48_000;
const GAP = 0.22;
const TAIL = 0.7;

export type Spoken = {
  by: "customer" | "owner";
  text: string;
  mood: Mood;
  words: Word[];
  /** The same line in another language, shown smaller under the captions. */
  second?: Word[];
  /** 48 kHz mono. */
  samples: Float32Array<ArrayBuffer>;
  /** An AI voice reads this line, because the owner typed it. */
  read?: boolean;
};

export type Segment = Spoken & { start: number; end: number; loud: Float32Array };

export type Film = {
  who: Who;
  segments: Segment[];
  duration: number;
  hook: string;
  shop: string;
  sells: string;
  /** Rupees, shown as a tag. Empty when there is none. */
  price: string;
  photo: ImageBitmap | null;
  label: string;
};

const LOUD_STEP = 1 / 30;

/** Loudness 30 times a second, 0 to 1. It opens the mouth. */
export function loudness(samples: Float32Array, rate = RATE): Float32Array {
  const step = Math.round(rate * LOUD_STEP);
  const out = new Float32Array(Math.ceil(samples.length / step));
  let top = 0.02;
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    const end = Math.min(samples.length, (i + 1) * step);
    for (let j = i * step; j < end; j++) sum += samples[j]! ** 2;
    out[i] = Math.sqrt(sum / Math.max(1, end - i * step));
    top = Math.max(top, out[i]!);
  }
  return out.map((v) => Math.min(1, Math.max(0, v / top - 0.08) * 1.25));
}

/** Without word times, words share the clip by length, with a beat at each pause mark. */
export function guessWords(text: string, seconds: number): Word[] {
  const words = text.split(/\s+/).filter(Boolean);
  const weigh = (w: string) => w.replace(/\p{M}/gu, "").length + 1.5 + (/[,.…।?!]$/u.test(w) ? 3 : 0);
  const total = words.reduce((sum, w) => sum + weigh(w), 0);
  let at = 0;
  return words.map((word) => {
    const start = at;
    at += (weigh(word) / total) * seconds;
    return { text: word, start, end: at };
  });
}

const letters = (word: string) => Math.max(1, word.replace(/[\p{M}\p{P}]/gu, "").length);

/**
 * Gives the written words the times of the heard ones. The two can be spelled or split differently
 * ("दो" and "2"), so they are matched by how far along the line each word is, not one to one.
 */
export function timeWords(text: string, heard: Word[], seconds: number): Word[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!heard.length || !words.length) return guessWords(text, seconds);
  const whole = (list: string[]) => list.reduce((sum, w) => sum + letters(w), 0);
  const heardTotal = whole(heard.map((w) => w.text));
  const total = whole(words);
  const timeAt = (share: number, edge: "start" | "end") => {
    let passed = 0;
    for (const word of heard) {
      const size = letters(word.text) / heardTotal;
      const inside = (share - passed) / size;
      if (edge === "start" ? inside < 0.999 : inside <= 1.001) {
        return word.start + Math.min(1, Math.max(0, inside)) * (word.end - word.start);
      }
      passed += size;
    }
    return heard.at(-1)!.end;
  };
  let at = 0;
  return words.map((word) => {
    const start = timeAt(at / total, "start");
    at += letters(word);
    return { text: word, start: Math.min(start, seconds), end: Math.min(timeAt(at / total, "end"), seconds) };
  });
}

export function layOut(lines: Spoken[]): { segments: Segment[]; duration: number } {
  let at = 0.15;
  const segments = lines.map((line) => {
    const start = at;
    const end = start + line.samples.length / RATE;
    at = end + GAP;
    return { ...line, start, end, loud: loudness(line.samples) };
  });
  return { segments, duration: at - GAP + TAIL };
}

export type Moment = { segment: Segment; within: number; speaking: boolean };

/** Who is talking at `time`. In the gaps, the line that just ended stays on screen. */
export function momentAt(segments: Segment[], time: number): Moment {
  let current = segments[0]!;
  for (const s of segments) if (time >= s.start - 0.05) current = s;
  return {
    segment: current,
    within: Math.max(0, time - current.start),
    speaking: time >= current.start && time <= current.end,
  };
}

export const loudAt = (loud: Float32Array, seconds: number): number =>
  loud[Math.min(loud.length - 1, Math.max(0, Math.floor(seconds / LOUD_STEP)))] ?? 0;

export type Caption = { words: Word[]; start: number; end: number };

/** Packs sizes into as few rows as `max` allows, then evens the rows out so no word is left alone. */
export function evenRows(sizes: number[], max: number): number[][] {
  const pack = (limit: number) => {
    const rows: number[][] = [];
    let filled = Infinity;
    for (const [i, size] of sizes.entries()) {
      if (filled + size > limit) {
        rows.push([]);
        filled = 0;
      }
      rows.at(-1)!.push(i);
      filled += size;
    }
    return rows;
  };
  const fewest = pack(max).length;
  let low = 0;
  let high = max;
  for (let step = 0; step < 16; step++) {
    const middle = (low + high) / 2;
    if (pack(middle).length > fewest) low = middle;
    else high = middle;
  }
  return pack(high);
}

/** Groups words into captions short enough to read at a glance. A sentence or a long pause ends one. */
export function captions(words: Word[], maxLetters = 26): Caption[] {
  const spoken: Word[][] = [];
  for (const word of words) {
    const last = spoken.at(-1);
    const before = last?.at(-1);
    if (!last || !before || /[.…।?!]$/u.test(before.text) || word.start - before.end > 0.6) spoken.push([word]);
    else last.push(word);
  }
  const groups = spoken.flatMap((run) =>
    evenRows(run.map((w) => w.text.replace(/\p{M}/gu, "").length + 1), maxLetters).map((row) => row.map((i) => run[i]!)),
  );
  return groups.map((g, i) => ({
    words: g,
    start: i === 0 ? 0 : g[0]!.start,
    end: groups[i + 1]?.[0]!.start ?? Infinity,
  }));
}

/** The whole soundtrack as one buffer of samples. */
export function mix(segments: Segment[], duration: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(duration * RATE));
  for (const s of segments) out.set(s.samples, Math.round(s.start * RATE));
  return out;
}

import type { Word } from "./types";

/**
 * Every item must carry the parent's exact words. The model only proposes a quote; this file
 * decides whether those words are really in the transcript. If they are not, the item is dropped.
 */

type Token = { text: string; start: number; end: number };

const WORD = /[\p{L}\p{M}\p{N}]+/gu;

/** Splits text into comparable words, remembering where each one sits in the original. */
export function tokenize(text: string): Token[] {
  return [...text.matchAll(WORD)].map((m) => ({
    text: m[0].normalize("NFC").toLowerCase(),
    start: m.index,
    end: m.index + m[0].length,
  }));
}

/** Finds `needle` as an unbroken run inside `haystack`. */
function findRun(haystack: string[], needle: string[]): number {
  if (needle.length === 0) return -1;
  for (let i = 0; i + needle.length <= haystack.length; i++) {
    if (needle.every((word, j) => haystack[i + j] === word)) return i;
  }
  return -1;
}

export type Grounded = {
  part: number;
  quote: string;
  clip: { start: number; end: number } | null;
};

/** One matching word proves little, so a quote needs at least this many. */
export const MIN_QUOTE_WORDS = 3;

export function groundQuote(
  quote: string,
  parts: { transcript: string; words: Word[] }[],
): Grounded | null {
  const needle = tokenize(quote).map((t) => t.text);
  if (needle.length < MIN_QUOTE_WORDS) return null;

  for (const [part, { transcript, words }] of parts.entries()) {
    const tokens = tokenize(transcript);
    const at = findRun(tokens.map((t) => t.text), needle);
    if (at === -1) continue;

    const first = tokens[at]!;
    const last = tokens[at + needle.length - 1]!;
    return {
      part,
      quote: transcript.slice(first.start, last.end),
      clip: findClip(needle, words),
    };
  }
  return null;
}

/** Word times come as a separate list, so the same run is looked up there to find its seconds. */
function findClip(needle: string[], words: Word[]): Grounded["clip"] {
  const timed = words.flatMap((w) =>
    tokenize(w.text).map((t) => ({ text: t.text, start: w.start, end: w.end })),
  );
  const at = findRun(timed.map((t) => t.text), needle);
  if (at === -1) return null;
  const start = timed[at]!.start;
  const end = timed[at + needle.length - 1]!.end;
  return end > start ? { start, end } : null;
}

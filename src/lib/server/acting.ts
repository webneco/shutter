import type { Mood } from "@/lib/types";

/**
 * Stage directions for Sarvam's latest TTS model, which acts a line instead of only reading it.
 * A direction is never spoken and never shown: captions use the plain line.
 */
const DIRECTION: Record<Mood, string> = {
  doubt: "<confused>",
  annoyed: "<angry>",
  hurry: "<shout>",
  surprised: "[LAUGH] ",
  satisfied: "[SIGH] ",
};

export const act = (line: string, mood: Mood) => DIRECTION[mood] + line;

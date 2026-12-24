import type { BriefLanguage } from "./languages";

export type Word = { text: string; start: number; end: number };

/** One transcribed piece of the voice note. `proof` shows the text came from our own transcription. */
export type TranscriptPart = {
  transcript: string;
  language: string | null;
  /** How sure Saaras is of the language, from 0 to 1. */
  sure: number;
  words: Word[];
  proof: string;
};

/** Text the server agreed to speak, with the proof /api/speak asks for. */
export type SpokenLine = { text: string; proof: string };

export type AskItem = {
  id: string;
  kind: "event" | "health" | "person" | "errand" | "news";
  /** What the parent said, in the brief's language. */
  said: SpokenLine;
  /** What to ask on the call, in the brief's language. */
  ask: SpokenLine;
  /** The parent's exact words, copied from the transcript and never from the model. */
  quote: string;
  part: number;
  /** Seconds from the start of that part. Null when word times are missing. */
  clip: { start: number; end: number } | null;
};

export type ItemsResponse = {
  items: AskItem[];
  /** How many items were left out because their quote was not in the note. */
  dropped: number;
  language: BriefLanguage;
};

export type ApiError = { error: string };

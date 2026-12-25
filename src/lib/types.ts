import type { Item } from "./card";
import type { Language } from "./languages";

export type Word = { text: string; start: number; end: number };

export type Who = "aunty" | "uncle";

/** How the customer says a line. It picks the face, the pace and the shape of the caption. */
export const MOODS = ["doubt", "annoyed", "hurry", "surprised", "satisfied"] as const;
export type Mood = (typeof MOODS)[number];

export type CustomerLine = {
  text: string;
  mood: Mood;
  /** The owner's words this line picks at. Empty for the first question. */
  heard: string;
  /** MP3, base64. */
  audio: string;
  /** Saaras's times for her words. Its spelling can differ from `text`, and it is empty when it couldn't listen. */
  words: Word[];
};

/** What the owner said they sell, and the language they said it in when the shop knows it. */
export type Said = { item: Item; language: Language | null };

export type Post = { hook: string; caption: string };

/** Every line of the talk in another language, in order. */
export type Subtitles = { lines: string[] };

export type TalkStarted = { line: CustomerLine; who: Who; state: string };

export type TalkAnswered = {
  answer: { transcript: string; words: Word[] };
  /** Missing when nothing could be heard, so the owner can answer again. */
  line: CustomerLine | null;
  state: string;
  /** True once the customer has given in. */
  last: boolean;
};

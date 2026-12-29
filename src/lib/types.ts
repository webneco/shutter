export type Word = { text: string; start: number; end: number };

export type Who = "aunty" | "uncle";

/** How the customer says a line. It picks the face, the pace and the shape of the caption. */
export const MOODS = ["doubt", "annoyed", "hurry", "surprised", "satisfied"] as const;
export type Mood = (typeof MOODS)[number];

/** The owner answers this many times, then the customer gives in. */
export const ANSWERS = 2;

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

export type Post = { hook: string; caption: string };

/** Every line of the talk in another language, in order. */
export type Subtitles = { lines: string[] };

export type TalkStarted = { line: CustomerLine; who: Who; state: string };

/** A line as sound: MP3 in base64, with Saaras's times for its words. The times are empty when it couldn't listen. */
export type Voice = Pick<CustomerLine, "audio" | "words">;

export type TalkAnswered = {
  answer: { transcript: string; words: Word[] };
  /** The owner's typed answer, read by an AI voice. Missing when they spoke it themselves. */
  voice: Voice | null;
  /** Missing when nothing could be heard, so the owner can answer again. */
  line: CustomerLine | null;
  state: string;
  /** True once the customer has given in. */
  last: boolean;
};

/** The sound of the sample talk, line by line, and the signed talk at its end and one answer earlier. */
export type SampleTalk = { voices: Voice[]; state: string; before: string };

/** How far a dub is, 0 to 1, and what is said in it once it is done. */
export type DubLook = { progress: number; cues: { text: string; start: number; end: number }[] | null };

/** Three ways to open the video, written by Token Factory. */
export type HookStyle = "trust" | "punchy" | "price";

export type Coach = {
  hooks: { style: HookStyle; hook: string; caption: string }[];
  /** One line on what convinced the customer. */
  coach: string;
  /** Doubts the next customer could bring tomorrow. */
  tomorrow: string[];
};

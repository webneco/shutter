import { cutOut, level } from "./sound";
import { guessWords, RATE, type Spoken } from "./scene/timeline";

/** Room between lines while they are dubbed, so a dub that runs a little long stays off the next line. */
const ROOM = 0.7;
/** A dubbed line can begin a touch early. */
const EARLY = 0.15;

export const DUB_RATE = 24_000;
export const MAX_DUB_SECONDS = 70;

/** One subtitle of the dub: what is said, and when in the whole talk. */
export type Cue = { text: string; start: number; end: number };

/** The whole talk as one sound, and where each line starts in it. */
export function joinLines(lines: Pick<Spoken, "samples">[]): { samples: Float32Array<ArrayBuffer>; starts: number[] } {
  let at = ROOM / 2;
  const starts = lines.map(({ samples }) => {
    const start = at;
    at += samples.length / RATE + ROOM;
    return start;
  });
  const whole = new Float32Array(Math.ceil(at * RATE));
  lines.forEach((line, i) => whole.set(line.samples, Math.round(starts[i]! * RATE)));
  return { samples: whole, starts };
}

const seconds = (clock: string) => {
  const [h, m, s] = clock.replace(",", ".").split(":").map(Number);
  return h! * 3600 + m! * 60 + s!;
};

/** Reads an SRT file. */
export function readCues(srt: string): Cue[] {
  return srt
    .replace(/^\uFEFF/, "")
    .replace(/\r/g, "")
    .split(/\n{2,}/)
    .flatMap((block) => {
      const rows = block.trim().split("\n");
      const at = rows.findIndex((row) => row.includes("-->"));
      const times = rows[at]?.match(/(\d+:\d+:\d+[.,]\d+)\s*-->\s*(\d+:\d+:\d+[.,]\d+)/);
      const text = rows.slice(at + 1).join(" ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      return times && text ? [{ text, start: seconds(times[1]!), end: seconds(times[2]!) }] : [];
    });
}

/**
 * Cuts the dubbed talk back into its lines, each with its own words for the captions.
 * The dub keeps to the clock of the talk, so a cue belongs to the line it overlaps most.
 * Null when a line came back empty, because a film with a silent answer is no use.
 */
export function cutLines(lines: Spoken[], starts: number[], cues: Cue[], dubbed: Float32Array<ArrayBuffer>): Spoken[] | null {
  const from = starts.map((s) => Math.max(0, s - EARLY));
  const to = starts.map((_, i) => from[i + 1] ?? dubbed.length / RATE);
  const mine = lines.map((): Cue[] => []);
  for (const cue of cues) {
    const shared = starts.map((_, i) => Math.min(cue.end, to[i]!) - Math.max(cue.start, from[i]!));
    mine[shared.indexOf(Math.max(...shared))]!.push(cue);
  }
  const cut = lines.map((line, i): Spoken | null => {
    const { samples, cut: front } = cutOut(dubbed.slice(Math.round(from[i]! * RATE), Math.round(to[i]! * RATE)));
    if (!samples.length || !mine[i]!.length) return null;
    const length = samples.length / RATE;
    const inside = (time: number) => Math.min(length, Math.max(0, time - from[i]! - front));
    const words = mine[i]!.flatMap((cue) =>
      guessWords(cue.text, cue.end - cue.start).map((w) => ({ ...w, start: inside(cue.start + w.start), end: inside(cue.start + w.end) })),
    );
    return { by: line.by, mood: line.mood, text: mine[i]!.map((c) => c.text).join(" "), words, samples: level(samples) };
  });
  return cut.every((line) => line !== null) ? cut : null;
}

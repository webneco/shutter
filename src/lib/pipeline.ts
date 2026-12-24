import { cutClip, encodeWav, SAMPLE_RATE, splitAtPauses } from "./audio";
import { audioContext, openNote, samplesToBuffer } from "./client-audio";
import { mainLanguage, type BriefLanguage } from "./languages";
import type { ApiError, AskItem, ItemsResponse, SpokenLine, TranscriptPart } from "./types";

export type Progress =
  | { step: "opening" }
  | { step: "listening"; done: number; total: number }
  | { step: "choosing" };

export type Brief = ItemsResponse & {
  name: string;
  parts: TranscriptPart[];
  noteLanguage: string | null;
  /** The parent's own recording of each quote, held in this page only. */
  clips: Record<string, Float32Array>;
};

async function errorFrom(response: Response): Promise<Error> {
  const body = (await response.json().catch(() => null)) as ApiError | null;
  return new Error(body?.error ?? "The server didn't answer. Check your connection and try again.");
}

async function send(path: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, { method: "POST", ...init });
  } catch {
    throw new Error("You seem to be offline. Check your connection and try again.");
  }
  if (!response.ok) throw await errorFrom(response);
  return response;
}

const asJson = (body: unknown): RequestInit => ({
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Voice note in, checked things to ask out. */
export async function makeBrief(
  note: Blob,
  options: { name: string; language: BriefLanguage },
  onProgress: (progress: Progress) => void,
): Promise<Brief> {
  onProgress({ step: "opening" });
  const samples = await openNote(note);
  const ranges = splitAtPauses(samples);

  let done = 0;
  onProgress({ step: "listening", done, total: ranges.length });
  const listen = async (range: (typeof ranges)[number], spoken?: string) => {
    const form = new FormData();
    const wav = encodeWav(samples.subarray(range.start, range.end));
    form.set("file", new Blob([wav], { type: "audio/wav" }), "part.wav");
    form.set("name", options.name);
    if (spoken) form.set("language", spoken);
    const response = await send("/api/transcribe", { body: form });
    return (await response.json()) as TranscriptPart;
  };
  const firstPass = await inOrder(ranges, 3, async (range) => {
    const part = await listen(range);
    onProgress({ step: "listening", done: ++done, total: ranges.length });
    return part;
  });

  // A short piece can be mistaken for another language and come out in the wrong script. The note
  // has one main language, so pieces that disagree are heard again in that one.
  const spoken = mainLanguage(firstPass);
  const pairs = firstPass.map((part, i) => ({ part, range: ranges[i]! }));
  const parts = await inOrder(pairs, 3, async ({ part, range }) =>
    spoken && part.transcript && part.language !== spoken ? listen(range, spoken) : part,
  );

  onProgress({ step: "choosing" });
  const response = await send("/api/items", asJson({ ...options, parts }));
  const result = (await response.json()) as ItemsResponse;

  const clips: Brief["clips"] = {};
  for (const item of result.items) {
    const range = ranges[item.part];
    if (!item.clip || !range) continue;
    const offset = range.start / SAMPLE_RATE;
    clips[item.id] = cutClip(samples, {
      start: offset + item.clip.start,
      end: offset + item.clip.end,
    });
  }
  return {
    ...result,
    name: options.name,
    parts,
    noteLanguage: spoken,
    clips,
  };
}

/** Runs a few at a time and keeps the results in the order they were given. */
async function inOrder<T, R>(list: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, list.length) }, async () => {
      while (next < list.length) {
        const i = next++;
        results[i] = await work(list[i]!);
      }
    }),
  );
  return results;
}

export type Stage = "said" | "quote" | "ask";
export type BriefStep = { item: AskItem; stage: Stage; load: () => Promise<AudioBuffer> };

/** The narrator says what happened, the parent's own voice follows, then comes the question. */
export function briefSteps(brief: Brief): BriefStep[] {
  const spoken = (line: SpokenLine) =>
    once(async () => {
      const response = await send("/api/speak", asJson({ ...line, language: brief.language }));
      return audioContext().decodeAudioData(await response.arrayBuffer());
    });
  return brief.items.flatMap((item) => {
    const clip = brief.clips[item.id];
    return [
      { item, stage: "said" as const, load: spoken(item.said) },
      ...(clip
        ? [{ item, stage: "quote" as const, load: once(async () => samplesToBuffer(clip)) }]
        : []),
      { item, stage: "ask" as const, load: spoken(item.ask) },
    ];
  });
}

/** Remembers a finished load, and forgets a failed one so it can be tried again. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () => {
    pending ??= load().catch((error) => {
      pending = null;
      throw error;
    });
    return pending;
  };
}

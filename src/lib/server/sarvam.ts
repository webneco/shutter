import { z } from "zod";
import { CARD_FORM, CardRead } from "@/lib/card";
import type { Language } from "@/lib/languages";
import type { Who } from "@/lib/types";

const baseUrl = () => process.env.SARVAM_BASE_URL || "https://api.sarvam.ai";

type Step = "hear" | "think" | "speak" | "translate" | "read" | "judge" | "dictate" | "dub" | "coach";

export class SarvamError extends Error {
  constructor(
    readonly step: Step,
    readonly status: number,
  ) {
    super(`Sarvam ${step} failed with ${status}`);
    this.name = "SarvamError";
  }
}

async function call(step: Step, path: string, init: () => RequestInit, timeoutMs: number) {
  const began = performance.now();
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      const options = init();
      response = await fetch(`${baseUrl()}${path}`, {
        ...options,
        headers: { ...options.headers, "api-subscription-key": process.env.SARVAM_API_KEY ?? "" },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new SarvamError(step, 504);
    }
    if (response.ok) {
      const body: unknown = await response.json();
      console.info("sarvam", step, `${Math.round(performance.now() - began)}ms`, attempt ? "after a retry" : "");
      return body;
    }
    const worthRetrying = response.status === 429 || response.status === 503;
    if (!worthRetrying || attempt >= 1) throw new SarvamError(step, response.status);
    await new Promise((r) => setTimeout(r, 1200));
  }
}

function parse<T>(step: Step, schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new SarvamError(step, 502);
  return result.data;
}

const postJson = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const Transcription = z.object({
  transcript: z.string(),
  words: z.array(z.object({ text: z.string(), start: z.number(), end: z.number() })).nullish(),
});

/** Saaras: what was said as text, with the time of every word for the captions. */
export async function hear(audio: Blob, language: Language, timeoutMs = 30_000) {
  const data = await call(
    "hear",
    "/speech-to-text",
    () => {
      const form = new FormData();
      form.set("file", audio, audio.type === "audio/mpeg" ? "line.mp3" : "answer.wav");
      form.set("model", "saaras:v4");
      form.set("mode", "transcribe");
      form.set("language_code", language);
      form.set("timestamp_granularity", "word");
      return { method: "POST", body: form };
    },
    timeoutMs,
  );
  const heard = parse("hear", Transcription, data);
  return { transcript: heard.transcript.trim(), words: heard.words ?? [] };
}

const Completion = z.object({
  choices: z.array(z.object({ finish_reason: z.string().nullish(), message: z.object({ content: z.string().nullish() }) })).min(1),
});

/** Sarvam 105B: returns JSON that follows the given schema. */
export async function think<T>(options: {
  system: string;
  /** A finished exchange to follow, shown as if it had just happened. */
  example?: { user: string; answer: unknown };
  user: string;
  name: string;
  schema: z.ZodType<T>;
  temperature?: number;
  /** Off for a plain, quick answer. */
  reason?: boolean;
  /** Room for longer answers. */
  limit?: number;
}): Promise<T> {
  const data = await call(
    "think",
    "/v2/chat/completions",
    () =>
      postJson({
        model: "sarvam-105b",
        messages: [
          { role: "system", content: options.system },
          ...(options.example
            ? [
                { role: "user", content: options.example.user },
                { role: "assistant", content: JSON.stringify(options.example.answer) },
              ]
            : []),
          { role: "user", content: options.user },
        ],
        temperature: options.temperature ?? 0.7,
        // The owner is waiting with the phone in hand, so the customer answers without a long think.
        reasoning_effort: options.reason === false ? null : "low",
        // Now and then a thought runs on until this limit and leaves no answer. A tight limit ends it sooner.
        max_tokens: options.limit ?? 1200,
        response_format: {
          type: "json_schema",
          json_schema: { name: options.name, strict: true, schema: z.toJSONSchema(options.schema) },
        },
      }),
    30_000,
  );
  const { finish_reason, message } = parse("think", Completion, data).choices[0]!;
  let json: unknown;
  try {
    json = JSON.parse(message.content ?? "");
  } catch {
    // How it failed is logged, never the words.
    console.warn("think unreadable", options.name, finish_reason, `${message.content?.length ?? 0} letters`);
    throw new SarvamError("think", 502);
  }
  const answer = options.schema.safeParse(json);
  if (answer.success) return answer.data;
  console.warn("think off the form", options.name, answer.error.issues.map((i) => `${i.path.join(".")} ${i.code}`).join(", "));
  throw new SarvamError("think", 502);
}

const Translation = z.object({ translated_text: z.string() });

/** Mayura hangs endings on borrowed words with a hyphen ("साडी-चा"), which nobody writes. "बार-बार" keeps its own. */
const joinEndings = (line: string) =>
  line.replace(/([\p{L}\p{M}]+)-([\p{L}\p{M}]{1,6})(?![\p{L}\p{M}])/gu, (whole, word: string, ending: string) =>
    /[a-z]/i.test(whole) || word === ending ? whole : word + ending,
  );

/** Mayura: a line of plain English in the everyday speech of another language, all in its own script. */
export async function translate(line: string, to: Language, by?: Who): Promise<string> {
  const data = await call(
    "translate",
    "/translate",
    () =>
      postJson({
        input: line,
        source_language_code: "en-IN",
        target_language_code: to,
        model: "mayura:v1",
        mode: "classic-colloquial",
        output_script: "fully-native",
        ...(by && { speaker_gender: by === "aunty" ? "Female" : "Male" }),
      }),
    10_000,
  );
  return joinEndings(parse("translate", Translation, data).translated_text.trim());
}

const Speech = z.object({ audios: z.array(z.string()).min(1) });

type Speaking = { text: string; language: string; speaker: string; pace?: number };

async function say(model: string, { text, language, speaker, pace = 1.05 }: Speaking, timeoutMs: number): Promise<string> {
  const data = await call(
    "speak",
    "/text-to-speech",
    () =>
      postJson({
        text,
        language_code: language,
        model,
        speaker,
        pace,
        temperature: 0.9,
        speech_sample_rate: 48_000,
        output_audio_codec: "mp3",
      }),
    timeoutMs,
  );
  return parse("speak", Speech, data).audios[0]!;
}

/**
 * Bulbul: one line in the customer's voice, as base64 MP3.
 * With ACTING_VOICE_MODEL set, that model performs `acted`, the line with its stage direction.
 * If it is slow, busy or doesn't have this voice, the plain line is read by the everyday model.
 */
export async function speak({ acted, ...line }: Speaking & { acted?: string }): Promise<string> {
  const actor = process.env.ACTING_VOICE_MODEL;
  if (actor && acted) {
    try {
      return await say(actor, { ...line, text: acted }, 15_000);
    } catch (error) {
      console.warn("acting voice skipped", error instanceof SarvamError ? error.status : "error");
    }
  }
  return say("bulbul:v4-flash", line, 30_000);
}

const Job = z.object({ job_id: z.string().regex(/^[\w-]+$/), status: z.string() });
const CARD_WAIT_MS = 45_000;
const LOOK_AGAIN_MS = 700;

/** Document AI: the items and prices on a photo of a rate card. It works as a job, so this waits for it to end. */
export async function readCard(photo: Blob): Promise<z.infer<typeof CardRead>> {
  const began = performance.now();
  const job = parse(
    "read",
    Job,
    await call(
      "read",
      "/doc-ai/v1/job/extract",
      () => {
        const form = new FormData();
        form.set("file", photo, "card.jpg");
        form.set("schema", JSON.stringify(CARD_FORM));
        form.set("output_format", "json");
        return { method: "POST", body: form };
      },
      20_000,
    ),
  );
  let { status } = job;
  while (!["completed", "partially_completed"].includes(status)) {
    if (["failed", "rejected"].includes(status)) throw new SarvamError("read", 422);
    if (performance.now() - began > CARD_WAIT_MS) throw new SarvamError("read", 504);
    await new Promise((r) => setTimeout(r, LOOK_AGAIN_MS));
    ({ status } = parse("read", Job.pick({ status: true }), await call("read", `/doc-ai/v1/job/${job.job_id}/status`, () => ({}), 10_000)));
  }
  const done = await call("read", `/doc-ai/v1/job/${job.job_id}/results`, () => ({}), 10_000);
  console.info("card read", `${Math.round(performance.now() - began)}ms`);
  return parse("read", z.object({ result: CardRead }), done).result;
}

const Answers = z.object({ answers: z.record(z.string(), z.object({ noul: z.number() })) });

/** Prism: how likely "yes" is for each question about one situation, 0 to 1. It writes nothing, so it is quick. */
export async function judge(state: unknown, questions: Record<string, { ask: string; yes: string; no: string }>, timeoutMs: number) {
  const data = await call(
    "judge",
    "/v2/systemone",
    () =>
      postJson({
        model: "sarvam-prism",
        state,
        questions: Object.fromEntries(
          Object.entries(questions).map(([id, { ask, yes, no }]) => [
            id,
            { type: "noul", instructions: ask, criteria: { true: yes, false: no } },
          ]),
        ),
      }),
    timeoutMs,
  );
  const { answers } = parse("judge", Answers, data);
  return Object.fromEntries(Object.keys(questions).map((id) => [id, answers[id]?.noul ?? 0]));
}

const Dictation = z.object({
  text: z.string(),
  output: z.object({ text: z.string().nullish(), degraded: z.unknown().optional() }).nullish(),
});
const Goods = z.object({
  name: z.string().nullish(),
  price: z.union([z.string(), z.number()]).nullish(),
});

const GOODS_RULES = `The speaker is a shopkeeper in India saying what they sell, and sometimes its price. Return only one JSON object with exactly these keys, and no other text.
"name": string | null, only the name of the goods, 1 to 6 words, the exact words the speaker used, in the same script, never another word for the same thing. Leave out "I sell", "my shop has" and the price. null if no goods were named.
"price": number | null, the price in rupees in digits ("साढ़े चार सौ" is 450). null if no price was said. Never guess one.`;

/** Dictate: a few spoken words about the goods, tidied into a name and a price. */
export async function dictate(audio: Blob, language: Language): Promise<z.infer<typeof Goods>> {
  const data = await call(
    "dictate",
    "/v2/dictate",
    () => {
      const form = new FormData();
      form.set("file", audio, "goods.wav");
      form.set("language_code", language);
      form.set("mode", "transcribe");
      form.set("output_rules", GOODS_RULES);
      return { method: "POST", body: form };
    },
    15_000,
  );
  const { text, output } = parse("dictate", Dictation, data);
  try {
    return Goods.parse(JSON.parse((output?.text ?? "").replace(/^[^{]*|[^}]*$/g, "")));
  } catch {
    // Without the tidy form, a few plain words are still a name. A whole sentence is not.
    console.warn("dictate off the form", output?.degraded ? "degraded" : "text");
    if (text.trim() && text.trim().split(/\s+/).length <= 5) return { name: text.replace(/[.।,!?]/g, "") };
    throw new SarvamError("dictate", 422);
  }
}

const reply = <T extends z.ZodRawShape>(data: T) => z.object({ data: z.object(data) });
const DubJob = reply({ job_id: z.string().regex(/^[\w-]+$/), upload_url: z.url({ protocol: /^https$/ }) });
const DubProgress = reply({ status: z.string(), progress: z.number().catch(0), error_message: z.string().nullish() });
const DubFiles = reply({
  exports: z.array(z.object({ export_type: z.string(), status: z.string(), download_url: z.url({ protocol: /^https$/ }).nullish() })),
});

/** Dubbing writes Odia differently from the rest of Sarvam. */
const dubCode = (language: Language) => (language === "od-IN" ? "or-IN" : language);

/** The storage links carry their own permission, so the key never goes with them. */
async function store(url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(40_000) }).catch(() => null);
  if (!response?.ok) {
    console.warn("dub storage", response?.status ?? "no answer");
    throw new SarvamError("dub", 502);
  }
  return response;
}

/** Content Studio dubbing: hands over the talk and gets a job number. Both people keep their own voices. */
export async function startDub(talk: Blob, from: Language, to: Language): Promise<string> {
  const { data } = parse(
    "dub",
    DubJob,
    await call(
      "dub",
      "/dubbing/jobs",
      () =>
        postJson({
          src_lang: dubCode(from),
          target_langs: [dubCode(to)],
          export_options: ["audio", "srt"],
          num_speakers: 2,
          voice_cloning: true,
          register: "classic-colloquial",
          job_name: "shutter",
        }),
      20_000,
    ),
  );
  await store(data.upload_url, { method: "PUT", body: talk, headers: { "Content-Type": "audio/wav", "x-ms-blob-type": "BlockBlob" } });
  await call("dub", `/dubbing/jobs/${data.job_id}/start`, () => ({ method: "POST" }), 20_000);
  return data.job_id;
}

/** How far a dub is, 0 to 1. The files come a moment after the job itself ends. */
export async function dubProgress(job: string): Promise<number> {
  const { data } = parse("dub", DubProgress, await call("dub", `/dubbing/jobs/${job}/live-status`, () => ({}), 10_000));
  if (["failed", "partial_failure", "deleted"].includes(data.status)) {
    console.warn("dub ended", data.status, data.error_message);
    throw new SarvamError("dub", 422);
  }
  if (data.status !== "completed") return Math.min(0.9, data.progress / 100);
  const files = await dubFiles(job);
  return files.audio && files.srt ? 1 : 0.9;
}

async function dubFiles(job: string): Promise<Record<string, string | undefined>> {
  const { data } = parse("dub", DubFiles, await call("dub", `/dubbing/jobs/${job}/export-status?limit=10`, () => ({}), 10_000));
  if (data.exports.some((e) => e.status === "failed")) throw new SarvamError("dub", 422);
  return Object.fromEntries(data.exports.map((e) => [e.export_type, (e.status === "completed" && e.download_url) || undefined]));
}

/** One finished file of a dub: the sound, or the subtitles with their times. */
export async function dubFile(job: string, kind: "audio" | "srt"): Promise<Response> {
  const url = (await dubFiles(job))[kind];
  if (!url) throw new SarvamError("dub", 404);
  return store(url);
}

/**
 * Token Factory: an open-weight model on Sarvam's OpenAI-compatible chat endpoint writes JSON.
 * Gemma 4 answers quickly and doesn't think unless asked, so the owner isn't kept waiting.
 */
export async function coach<T>(options: { system: string; user: string; schema: z.ZodType<T>; temperature?: number }): Promise<T> {
  const data = await call(
    "coach",
    "/v2/chat/completions",
    () =>
      postJson({
        model: "gemma4",
        messages: [
          { role: "system", content: options.system },
          { role: "user", content: options.user },
        ],
        temperature: options.temperature ?? 0.7,
        max_tokens: 1500,
        response_format: { type: "json_object" },
      }),
    25_000,
  );
  const { finish_reason, message } = parse("coach", Completion, data).choices[0]!;
  let json: unknown;
  try {
    json = JSON.parse((message.content ?? "").trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    console.warn("coach unreadable", finish_reason, `${message.content?.length ?? 0} letters`);
    throw new SarvamError("coach", 502);
  }
  const answer = options.schema.safeParse(json);
  if (answer.success) return answer.data;
  console.warn("coach off the form", answer.error.issues.map((i) => `${i.path.join(".")} ${i.code}`).join(", "));
  throw new SarvamError("coach", 502);
}

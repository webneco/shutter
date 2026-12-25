import { z } from "zod";
import type { Language } from "@/lib/languages";

const baseUrl = () => process.env.SARVAM_BASE_URL || "https://api.sarvam.ai";

type Step = "hear" | "think" | "speak";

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

/** Saaras: the owner's answer as text, with the time of every word for the captions. */
export async function hear(audio: Blob, language: Language) {
  const data = await call(
    "hear",
    "/speech-to-text",
    () => {
      const form = new FormData();
      form.set("file", audio, "answer.wav");
      form.set("model", "saaras:v4");
      form.set("mode", "transcribe");
      form.set("language_code", language);
      form.set("timestamp_granularity", "word");
      return { method: "POST", body: form };
    },
    30_000,
  );
  const heard = parse("hear", Transcription, data);
  return { transcript: heard.transcript.trim(), words: heard.words ?? [] };
}

const Completion = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullish() }) })).min(1),
});

/** Sarvam 105B: returns JSON that follows the given schema. */
export async function think<T>(options: {
  system: string;
  user: string;
  name: string;
  schema: z.ZodType<T>;
  temperature?: number;
}): Promise<T> {
  const data = await call(
    "think",
    "/v2/chat/completions",
    () =>
      postJson({
        model: "sarvam-105b",
        messages: [
          { role: "system", content: options.system },
          { role: "user", content: options.user },
        ],
        temperature: options.temperature ?? 0.7,
        // The owner is waiting with the phone in hand, so the customer answers without a long think.
        reasoning_effort: "low",
        max_tokens: 2048,
        response_format: {
          type: "json_schema",
          json_schema: { name: options.name, strict: true, schema: z.toJSONSchema(options.schema) },
        },
      }),
    30_000,
  );
  const content = parse("think", Completion, data).choices[0]!.message.content;
  let json: unknown;
  try {
    json = JSON.parse(content ?? "");
  } catch {
    throw new SarvamError("think", 502);
  }
  return parse("think", options.schema, json);
}

const Speech = z.object({ audios: z.array(z.string()).min(1) });

/** Bulbul: one line in the customer's voice, as base64 MP3. */
export async function speak(options: {
  text: string;
  language: string;
  speaker: string;
  pace?: number;
}): Promise<string> {
  const data = await call(
    "speak",
    "/text-to-speech",
    () =>
      postJson({
        text: options.text,
        language_code: options.language,
        model: "bulbul:v4-flash",
        speaker: options.speaker,
        pace: options.pace ?? 1.05,
        temperature: 0.9,
        speech_sample_rate: 48_000,
        output_audio_codec: "mp3",
      }),
    30_000,
  );
  return parse("speak", Speech, data).audios[0]!;
}

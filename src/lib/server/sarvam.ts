import { z } from "zod";
import { defaultSpeaker, type BriefLanguage } from "../languages";

const baseUrl = () => process.env.SARVAM_BASE_URL || "https://api.sarvam.ai";

type Step = "transcribe" | "items" | "speak";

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
    if (response.ok) return response.json() as Promise<unknown>;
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

const Transcription = z.object({
  transcript: z.string(),
  language_code: z.string().nullish(),
  language_probability: z.number().nullish(),
  words: z
    .array(z.object({ text: z.string(), start: z.number(), end: z.number() }))
    .nullish(),
});

/** Saaras: speech to text, with the time of every word so quotes can be played back. */
export async function transcribe(audio: Blob, names: string[], language = "unknown") {
  const data = await call(
    "transcribe",
    "/speech-to-text",
    () => {
      const form = new FormData();
      form.set("file", audio, "part.wav");
      form.set("model", "saaras:v4");
      form.set("mode", "transcribe");
      form.set("language_code", language);
      form.set("timestamp_granularity", "word");
      if (names.length > 0) form.set("keyterms", JSON.stringify(names));
      return { method: "POST", body: form };
    },
    40_000,
  );
  const heard = parse("transcribe", Transcription, data);
  return {
    transcript: heard.transcript.trim(),
    language: heard.language_code ?? null,
    sure: heard.language_probability ?? 0.5,
    words: heard.words ?? [],
  };
}

const Completion = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        message: z.object({ content: z.string().nullish() }),
      }),
    )
    .min(1),
});

/** Sarvam 105B: returns JSON that follows the given schema. */
export async function completeJson<T>(options: {
  system: string;
  user: string;
  name: string;
  schema: z.ZodType<T>;
}): Promise<T> {
  const data = await call(
    "items",
    "/v2/chat/completions",
    () => ({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "sarvam-105b",
        messages: [
          { role: "system", content: options.system },
          { role: "user", content: options.user },
        ],
        temperature: 0.2,
        reasoning_effort: "medium",
        // Reasoning counts towards this limit, so a small number can leave no room for the answer.
        max_tokens: 4096,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: options.name,
            strict: true,
            schema: z.toJSONSchema(options.schema),
          },
        },
      }),
    }),
    55_000,
  );
  const content = parse("items", Completion, data).choices[0]!.message.content;
  let json: unknown;
  try {
    json = JSON.parse(content ?? "");
  } catch {
    throw new SarvamError("items", 502);
  }
  return parse("items", options.schema, json);
}

const Speech = z.object({ audios: z.array(z.string()).min(1) });

/** Bulbul: speaks one line of the brief. The model and voice can be swapped by the server's settings. */
export async function speak(text: string, language: BriefLanguage): Promise<Uint8Array<ArrayBuffer>> {
  const data = await call(
    "speak",
    "/text-to-speech",
    () => ({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        language_code: language,
        model: process.env.SARVAM_TTS_MODEL || "bulbul:v4-flash",
        speaker: process.env.SARVAM_TTS_SPEAKER || defaultSpeaker(language),
        speech_sample_rate: 24_000,
        enable_preprocessing: true,
      }),
    }),
    40_000,
  );
  return Uint8Array.from(Buffer.from(parse("speak", Speech, data).audios[0]!, "base64"));
}

/** Bulbul as one named character, with more feeling than the default and MP3 for quick phones. */
export async function speakAs(options: {
  text: string;
  language: string;
  speaker: string;
  pace?: number;
}): Promise<Uint8Array<ArrayBuffer>> {
  const data = await call(
    "speak",
    "/text-to-speech",
    () => ({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: options.text,
        language_code: options.language,
        model: "bulbul:v4-flash",
        speaker: options.speaker,
        pace: options.pace ?? 1.05,
        temperature: 0.9,
        speech_sample_rate: 24_000,
        output_audio_codec: "mp3",
      }),
    }),
    40_000,
  );
  return Uint8Array.from(Buffer.from(parse("speak", Speech, data).audios[0]!, "base64"));
}

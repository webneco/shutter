import type { Item } from "./card";
import { GREETINGS } from "./greeting";
import { DUB_RATE, cutLines, joinLines } from "./dub";
import type { Language } from "./languages";
import type { Spoken } from "./scene/timeline";
import type { Problem } from "./server/http";
import type { ShopKind } from "./shops";
import { cutOut, level, openSound, toWav } from "./sound";
import type { Coach, DubLook, Post, SampleTalk, Subtitles, TalkAnswered, TalkStarted, Who } from "./types";

export class TalkError extends Error {
  constructor(readonly problem: Problem | "offline") {
    super(problem);
  }
}

async function post(path: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, { method: "POST", ...init });
  } catch {
    throw new TalkError("offline");
  }
  if (response.ok) return response;
  const body = (await response.json().catch(() => null)) as { problem?: Problem } | null;
  throw new TalkError(body?.problem ?? "broken");
}

async function send<T>(path: string, init: RequestInit): Promise<T> {
  const response = await post(path, init);
  return response.json().catch(() => {
    throw new TalkError("broken");
  });
}

export const callCustomer = (sells: string, price: string, language: Language, who: Who, doubt?: string) =>
  send<TalkStarted>("/api/talk", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sells, price: price || undefined, language, who, doubt: doubt || undefined }),
  });

/** Which of the ready shops looks like the owner's goods. A slow answer is asked for once more, and then the shop does without it. */
export async function askForShop(sells: string, tries = 2): Promise<ShopKind> {
  const asked = await send<{ shop: ShopKind }>("/api/shop", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sells }),
    signal: AbortSignal.timeout(4000),
  }).catch((error: unknown) => {
    if (tries > 1) return null;
    throw error;
  });
  return asked ? asked.shop : askForShop(sells, tries - 1);
}

/** Her spoken namaste, the same for every shop. */
export async function sheGreets(language: Language) {
  const response = await fetch(`/api/greet/${language}`);
  if (!response.ok) throw new TalkError("broken");
  const { samples } = cutOut(await openSound(await response.blob()));
  if (samples.length === 0) throw new TalkError("broken");
  return { text: GREETINGS[language], samples: level(samples) };
}

export function sendAnswer(state: string, audio: Blob) {
  const form = new FormData();
  form.set("state", state);
  form.set("audio", audio, "answer.wav");
  return send<TalkAnswered>("/api/talk/answer", { body: form });
}

/** The same answer in writing. An AI voice reads it for the video. */
export function sendTyped(state: string, text: string) {
  const form = new FormData();
  form.set("state", state);
  form.set("text", text);
  return send<TalkAnswered>("/api/talk/answer", { body: form });
}

/** The sound of the finished sample talk. Its words are in sample.ts. */
export async function fetchSample(): Promise<SampleTalk> {
  const response = await fetch("/api/sample").catch(() => {
    throw new TalkError("offline");
  });
  const body = (await response.json().catch(() => null)) as (SampleTalk & { problem?: Problem }) | null;
  if (!response.ok || !body) throw new TalkError(body?.problem ?? "broken");
  return body;
}

export const askForPost = (state: string, to?: Language) =>
  send<Post>("/api/talk/post", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state, to }) });

/** Token Factory: other openings for the video, a line of advice and tomorrow's doubts. */
export const askForCoach = (state: string, to?: Language) =>
  send<Coach>("/api/talk/coach", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state, to }) });

/** Whether the live call with a Voice Agents customer is set up on this server. */
export async function liveCallReady(): Promise<boolean> {
  const response = await fetch("/api/call").catch(() => null);
  if (!response?.ok) return false;
  const body = (await response.json().catch(() => null)) as { ready?: boolean } | null;
  return body?.ready === true;
}

export const askForSubtitles = (state: string, to: Language) =>
  send<Subtitles>("/api/talk/subtitles", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ state, to }),
  }).then((s) => s.lines);

export function readCard(photo: Blob) {
  const form = new FormData();
  form.set("photo", photo, "card.jpg");
  return send<{ items: Item[] }>("/api/card", { body: form }).then((card) => card.items);
}

export function sayGoods(audio: Blob, language: Language) {
  const form = new FormData();
  form.set("audio", audio, "goods.wav");
  form.set("language", language);
  return send<{ item: Item }>("/api/say", { body: form }).then((said) => said.item);
}

const LOOK_EVERY_MS = 4000;
/** A 30-second talk took 67 seconds to dub. */
const HALF_WAY_MS = 30_000;
const GIVE_UP_MS = 12 * 60 * 1000;

/**
 * The same talk in another language, in the voices of the two who had it.
 * It takes a minute or more. A lost connection on the way is waited out, since the dub goes on without the phone.
 */
export async function dub(
  state: string,
  lines: Spoken[],
  to: Language,
  onProgress: (done: number) => void,
  wanted: () => boolean,
): Promise<Spoken[] | null> {
  const { samples, starts } = joinLines(lines);
  const form = new FormData();
  form.set("state", state);
  form.set("to", to);
  form.set("audio", await toWav(samples, DUB_RATE), "talk.wav");
  const { job } = await send<{ job: string }>("/api/dub", { body: form });
  const ask = { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ job }) };
  const began = Date.now();
  while (wanted()) {
    if (Date.now() - began > GIVE_UP_MS) throw new TalkError("dub_failed");
    await new Promise((r) => setTimeout(r, LOOK_EVERY_MS));
    const look = await send<DubLook>("/api/dub/look", ask).catch((error: TalkError) => {
      if (error.problem === "offline" || error.problem === "busy") return null;
      throw error;
    });
    // Sarvam says 0 for most of the way, so the clock moves the bar.
    const passed = Date.now() - began;
    onProgress(Math.min(0.97, Math.max(look?.progress ?? 0, passed / (passed + HALF_WAY_MS))));
    if (!look?.cues) continue;
    const dubbed = await openSound(await (await post("/api/dub/sound", ask)).blob());
    const cut = cutLines(lines, starts, look.cues, dubbed);
    if (!cut) throw new TalkError("dub_failed");
    return cut;
  }
  return null;
}

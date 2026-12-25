import type { Item } from "./card";
import type { Language } from "./languages";
import type { Problem } from "./server/http";
import type { Post, Subtitles, TalkAnswered, TalkStarted, Who } from "./types";

export class TalkError extends Error {
  constructor(readonly problem: Problem | "offline") {
    super(problem);
  }
}

async function send<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { method: "POST", ...init });
  } catch {
    throw new TalkError("offline");
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new TalkError((body as { problem?: Problem } | null)?.problem ?? "broken");
  return body as T;
}

export const callCustomer = (sells: string, price: string, language: Language, who: Who) =>
  send<TalkStarted>("/api/talk", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sells, price: price || undefined, language, who }),
  });

export function sendAnswer(state: string, audio: Blob) {
  const form = new FormData();
  form.set("state", state);
  form.set("audio", audio, "answer.wav");
  return send<TalkAnswered>("/api/talk/answer", { body: form });
}

export const askForPost = (state: string) =>
  send<Post>("/api/talk/post", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state }) });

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

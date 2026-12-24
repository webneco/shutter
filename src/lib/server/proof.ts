import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The app has no login, so its routes are open to anyone with the link. A proof ties each step to
 * the one before it: only text we transcribed can reach the chat model, and only lines we wrote can
 * be spoken. Without this, the public link would be a free Sarvam proxy.
 */
function sign(purpose: string, fields: string[]): string {
  const secret = process.env.SARVAM_API_KEY;
  if (!secret) throw new Error("SARVAM_API_KEY is not set");
  return createHmac("sha256", secret)
    .update(JSON.stringify([purpose, ...fields]))
    .digest("base64url");
}

function matches(expected: string, given: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const signTranscript = (text: string) => sign("transcript", [text]);
export const isOurTranscript = (text: string, proof: string) =>
  matches(signTranscript(text), proof);

export const signLine = (language: string, text: string) => sign("line", [language, text]);
export const isOurLine = (language: string, text: string, proof: string) =>
  matches(signLine(language, text), proof);

import { NextResponse } from "next/server";
import { SarvamError } from "./sarvam";

export function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Turns a failure into words the person can act on. Transcripts are never written to the logs. */
export function failFrom(error: unknown) {
  if (error instanceof SarvamError) {
    console.error("sarvam", error.step, error.status);
    if (error.status === 429) return fail("Sarvam is busy right now. Try again in a minute.", 503);
    if (error.status === 402) return fail("The demo has used up its Sarvam credits.", 503);
    if (error.status === 401 || error.status === 403)
      return fail("The app's Sarvam key isn't working.", 503);
    if (error.status === 400 && error.step === "transcribe")
      return fail("Sarvam couldn't read this audio. Try another recording.", 422);
    return fail("Sarvam didn't answer properly. Try again.", 502);
  }
  console.error("unexpected", error instanceof Error ? error.name : "error");
  return fail("Something went wrong on our side. Try again.", 500);
}

const WINDOW_MS = 10 * 60 * 1000;
const hits = new Map<string, number[]>();

/**
 * Slows down one visitor who sends a lot at once. It lives in one server instance's memory, so the
 * day's spend is capped separately, in budget.ts.
 */
export function tooMany(request: Request, route: string, limit: number): boolean {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const key = `${route}:${ip}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > limit;
}

export const dayIsFull = () =>
  fail("Haal Chaal has reached its limit for today. It opens again at midnight, India time.", 429);

export function missingKey() {
  return process.env.SARVAM_API_KEY
    ? null
    : fail("The app is live, but its Sarvam key hasn't been added yet.", 503);
}

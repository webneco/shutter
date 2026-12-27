import { NextResponse } from "next/server";
import { SarvamError } from "./sarvam";

/** The phone turns these codes into words in the owner's own interface language. */
export type Problem =
  | "no_key" | "slow_down" | "day_full" | "busy" | "bad_audio" | "too_long" | "type_more" | "expired" | "bad_request" | "card_unread" | "say_unclear" | "dub_full" | "dub_failed" | "call_unset" | "call_failed" | "broken";

export function fail(problem: Problem, status: number) {
  return NextResponse.json({ problem }, { status, headers: { "Cache-Control": "no-store" } });
}

/** What people say is never written to the logs. */
export function failFrom(error: unknown) {
  if (error instanceof SarvamError) {
    console.error("sarvam", error.step, error.status);
    if (error.status === 429) return fail("busy", 503);
    if (error.status === 402) return fail("day_full", 503);
    if (error.status === 401 || error.status === 403) return fail("no_key", 503);
    if (error.step === "read" && [400, 415, 422].includes(error.status)) return fail("card_unread", 422);
    if (error.step === "dub") return fail("dub_failed", 502);
    if (error.status === 422 && error.step === "dictate") return fail("say_unclear", 422);
    if (error.status === 400 && (error.step === "hear" || error.step === "dictate")) return fail("bad_audio", 422);
    return fail("broken", 502);
  }
  console.error("unexpected", error instanceof Error ? error.name : "error");
  return fail("broken", 500);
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

export const missingKey = () => (process.env.SARVAM_API_KEY ? null : fail("no_key", 503));

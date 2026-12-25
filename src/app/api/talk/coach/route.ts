import { NextResponse } from "next/server";
import { LANGUAGE_CODES } from "@/lib/languages";
import { reelCoach } from "@/lib/server/coach";
import { ANSWERS } from "@/lib/server/customer";
import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { open } from "@/lib/server/state";

export const maxDuration = 60;

/** Offers other openings for the video, a line of advice and tomorrow's doubts, once the talk is over. */
export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "coach", 30)) return fail("slow_down", 429);
  const body = (await request.json().catch(() => null)) as { state?: unknown; to?: unknown } | null;
  try {
    const state = open(String(body?.state ?? ""));
    if (!state || state.turns.length < ANSWERS) return fail("expired", 409);
    const to = LANGUAGE_CODES.find((code) => code === body?.to);
    return NextResponse.json(await reelCoach(state, to ?? state.language), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failFrom(error);
  }
}

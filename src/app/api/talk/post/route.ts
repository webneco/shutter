import { NextResponse } from "next/server";
import { LANGUAGE_CODES } from "@/lib/languages";
import { ANSWERS, writePost } from "@/lib/server/customer";
import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { open } from "@/lib/server/state";

export const maxDuration = 60;

/** Writes the big letters for the video and the words to post with it, once the talk is over. */
export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "post", 40)) return fail("slow_down", 429);
  const body = (await request.json().catch(() => null)) as { state?: unknown; to?: unknown } | null;
  try {
    const state = open(String(body?.state ?? ""));
    if (!state || state.turns.length < ANSWERS) return fail("expired", 409);
    return NextResponse.json(await writePost(state, LANGUAGE_CODES.find((code) => code === body?.to)), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failFrom(error);
  }
}

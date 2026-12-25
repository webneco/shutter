import { NextResponse } from "next/server";
import { z } from "zod";
import { LANGUAGE_CODES } from "@/lib/languages";
import { ANSWERS, subtitles } from "@/lib/server/customer";
import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { open } from "@/lib/server/state";
import type { Subtitles } from "@/lib/types";

export const maxDuration = 60;

const Body = z.object({ state: z.string(), to: z.enum(LANGUAGE_CODES) });

/** Translates a finished talk. The words come from the signed talk, never from the request. */
export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "subtitles", 40)) return fail("slow_down", 429);
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("bad_request", 400);
  try {
    const state = open(body.data.state);
    if (!state || state.turns.length < ANSWERS || state.language === body.data.to) return fail("expired", 409);
    const lines = await subtitles(state, body.data.to);
    return NextResponse.json({ lines } satisfies Subtitles, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failFrom(error);
  }
}

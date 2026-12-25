import { NextResponse } from "next/server";
import { DUB_RATE, MAX_DUB_SECONDS } from "@/lib/dub";
import { LANGUAGE_CODES } from "@/lib/languages";
import { withinBudget } from "@/lib/server/budget";
import { ANSWERS } from "@/lib/server/customer";
import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { startDub } from "@/lib/server/sarvam";
import { open, sealJob } from "@/lib/server/state";

export const maxDuration = 60;

const MAX_BYTES = MAX_DUB_SECONDS * DUB_RATE * 2 + 1024;

/** Starts a dub of a finished talk. It takes a minute or more, so the phone looks in on it. */
export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "dub", 6)) return fail("slow_down", 429);
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  const to = LANGUAGE_CODES.find((code) => code === form?.get("to"));
  if (!to) return fail("bad_request", 400);
  if (!(audio instanceof Blob) || audio.size < 100) return fail("bad_audio", 400);
  if (audio.size > MAX_BYTES) return fail("too_long", 413);
  try {
    const state = open(String(form!.get("state") ?? ""));
    if (!state || state.turns.length < ANSWERS || state.language === to) return fail("expired", 409);
    if (!(await withinBudget("dub"))) return fail("dub_full", 429);
    return NextResponse.json({ job: sealJob(await startDub(audio, state.language, to)) });
  } catch (error) {
    return failFrom(error);
  }
}

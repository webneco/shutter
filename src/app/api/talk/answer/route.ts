import { NextResponse } from "next/server";
import { withinBudget } from "@/lib/server/budget";
import { ANSWERS, doubtAgain, giveIn, writePost } from "@/lib/server/customer";
import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { hear } from "@/lib/server/sarvam";
import { open, seal } from "@/lib/server/state";
import type { TalkAnswered } from "@/lib/types";

export const maxDuration = 60;

/** 25 seconds of 16 kHz, 16-bit mono sound plus its header. */
const MAX_BYTES = 25 * 16_000 * 2 + 1024;

/** Hears the owner's answer and lets the customer react to it. */
export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "answer", 80)) return fail("slow_down", 429);

  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size < 100) return fail("bad_audio", 400);
  if (audio.size > MAX_BYTES) return fail("too_long", 413);

  try {
    const sealed = String(form!.get("state") ?? "");
    const state = open(sealed);
    if (!state || state.turns.length >= ANSWERS) return fail("expired", 409);
    if (!(await withinBudget("answer"))) return fail("day_full", 429);

    const answer = await hear(audio, state.language);
    const reply = (body: TalkAnswered) =>
      NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
    if (answer.transcript.length < 2) return reply({ answer, line: null, state: sealed, post: null });

    const last = state.turns.length + 1 === ANSWERS;
    const [line, post] = await Promise.all([
      last ? giveIn(state, answer.transcript) : doubtAgain(state, answer.transcript),
      // A missing caption must not cost the owner the video.
      last ? writePost(state, answer.transcript).catch(() => null) : null,
    ]);
    const next = seal({
      ...state,
      turns: [...state.turns, { asked: state.asked, answered: answer.transcript }],
      asked: line.text,
    });
    return reply({ answer, line, state: next, post });
  } catch (error) {
    return failFrom(error);
  }
}

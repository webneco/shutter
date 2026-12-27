import { NextResponse } from "next/server";
import { withinBudget } from "@/lib/server/budget";
import { ANSWERS, doubtAgain, giveIn, inTalkLanguage, readAloud } from "@/lib/server/customer";
import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { hear } from "@/lib/server/sarvam";
import { open, seal } from "@/lib/server/state";
import { readTyped } from "@/lib/typed";
import type { TalkAnswered } from "@/lib/types";

export const maxDuration = 60;

/** 25 seconds of 16 kHz, 16-bit mono sound plus its header. */
const MAX_BYTES = 25 * 16_000 * 2 + 1024;

/** Hears the owner's answer, or reads the one they typed, and lets the customer react to it. */
export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "answer", 80)) return fail("slow_down", 429);

  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  const typed = readTyped(form?.get("text"));
  if (!typed) {
    if (form?.has("text")) return fail("type_more", 400);
    if (!(audio instanceof Blob) || audio.size < 100) return fail("bad_audio", 400);
    if (audio.size > MAX_BYTES) return fail("too_long", 413);
  }

  try {
    const sealed = String(form!.get("state") ?? "");
    const state = open(sealed);
    if (!state || state.turns.length >= ANSWERS) return fail("expired", 409);
    if (!(await withinBudget("answer"))) return fail("day_full", 429);

    const answer = typed
      ? { transcript: await inTalkLanguage(typed, state).catch(() => typed), words: [] }
      : await hear(audio as Blob, state.language);
    const reply = (body: TalkAnswered) =>
      NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
    if (answer.transcript.length < 2) return reply({ answer, voice: null, line: null, state: sealed, last: false });

    const last = state.turns.length + 1 === ANSWERS;
    const [line, voice] = await Promise.all([
      (last ? giveIn : doubtAgain)(state, answer.transcript),
      typed ? readAloud(state, answer.transcript) : null,
    ]);
    const next = seal({
      ...state,
      turns: [...state.turns, { asked: state.asked, answered: answer.transcript }],
      asked: line.text,
    });
    return reply({ answer, voice, line, state: next, last });
  } catch (error) {
    return failFrom(error);
  }
}

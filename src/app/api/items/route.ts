import { NextResponse } from "next/server";
import { z } from "zod";
import { BRIEF_LANGUAGE_CODES } from "@/lib/languages";
import { withinBudget } from "@/lib/server/budget";
import { dayIsFull, fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { findItems } from "@/lib/server/items";
import { isOurTranscript } from "@/lib/server/proof";

export const maxDuration = 60;

const Body = z.object({
  name: z.string().trim().min(1).max(40),
  language: z.enum(BRIEF_LANGUAGE_CODES),
  parts: z
    .array(
      z.object({
        transcript: z.string().max(4000),
        language: z.string().max(20).nullable(),
        sure: z.number(),
        words: z.array(z.object({ text: z.string(), start: z.number(), end: z.number() })).max(600),
        proof: z.string().max(100),
      }),
    )
    .min(1)
    .max(24),
});

export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "items", 20)) return fail("That's a lot of notes. Try again in ten minutes.", 429);

  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("The transcript didn't arrive in one piece. Try again.", 400);
  const { name, language, parts } = body.data;
  if (!parts.every((p) => isOurTranscript(p.transcript, p.proof)))
    return fail("The transcript changed on the way. Start again with the voice note.", 400);
  if (!parts.some((p) => p.transcript))
    return fail("No words were heard in this note. Try one with clearer speech.", 422);

  try {
    if (!(await withinBudget("items"))) return dayIsFull();
    // The name goes into the model's instructions, so it is kept to letters and simple marks.
    const safeName = name.replace(/[^\p{L}\p{M}\p{N} .'-]/gu, "").trim() || "your parent";
    return NextResponse.json(await findItems(parts, safeName, language), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return failFrom(error);
  }
}

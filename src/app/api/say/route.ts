import { NextResponse } from "next/server";
import { cleanItems, type Item } from "@/lib/card";
import { LANGUAGE_CODES } from "@/lib/languages";
import { withinBudget } from "@/lib/server/budget";
import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { dictate } from "@/lib/server/sarvam";

export const maxDuration = 30;

/** 12 seconds of 16 kHz, 16-bit mono sound plus its header. */
const MAX_BYTES = 12 * 16_000 * 2 + 1024;

/** The owner says what they sell, and the price if they like, instead of typing it. */
export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "say", 25)) return fail("slow_down", 429);
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  const language = LANGUAGE_CODES.find((code) => code === form?.get("language"));
  if (!language) return fail("bad_request", 400);
  if (!(audio instanceof Blob) || audio.size < 100) return fail("bad_audio", 400);
  if (audio.size > MAX_BYTES) return fail("too_long", 413);
  try {
    if (!(await withinBudget("say"))) return fail("day_full", 429);
    const [item] = cleanItems({ items: [await dictate(audio, language)] });
    if (!item) return fail("say_unclear", 422);
    return NextResponse.json({ item } satisfies { item: Item }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failFrom(error);
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { PRICE } from "@/lib/card";
import { LANGUAGE_CODES } from "@/lib/languages";
import { withinBudget } from "@/lib/server/budget";
import { type Base, chosenOpening, nameGoods, openingLine } from "@/lib/server/customer";
import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { seal } from "@/lib/server/state";
import type { TalkStarted } from "@/lib/types";

export const maxDuration = 60;

const Body = z.object({
  sells: z.string().trim().min(2).max(60),
  price: z.string().regex(PRICE).optional(),
  language: z.enum(LANGUAGE_CODES),
  who: z.enum(["aunty", "uncle"]),
  /** A doubt the owner picked for tomorrow's customer. */
  doubt: z.string().trim().min(4).max(120).optional(),
});

/** Her question is already written, so the goods are named while she is given her voice. */
async function chosen(base: Base, doubt: string) {
  const [line, named] = await Promise.all([chosenOpening(base, doubt), nameGoods(base).catch(() => undefined)]);
  return { ...line, named };
}

/** A customer walks in and asks the first question. */
export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "talk", 25)) return fail("slow_down", 429);
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("bad_request", 400);
  try {
    if (!(await withinBudget("talk"))) return fail("day_full", 429);
    const { doubt, ...base } = body.data;
    const { named, ...line } = doubt ? await chosen(base, doubt) : await openingLine(base);
    const state = seal({ ...base, named, turns: [], asked: line.text, at: Date.now() });
    return NextResponse.json({ line, who: body.data.who, state } satisfies TalkStarted, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return failFrom(error);
  }
}

import { NextResponse } from "next/server";
import { cleanItems, type Item } from "@/lib/card";
import { withinBudget } from "@/lib/server/budget";
import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { readCard } from "@/lib/server/sarvam";

export const maxDuration = 60;

/** The phone shrinks the photo first, so a bigger file didn't come from the page. */
const MAX_BYTES = 3 * 1024 * 1024;

/** Reads the items and prices off a photo of the shop's rate card. The photo is not kept here. */
export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "card", 10)) return fail("slow_down", 429);
  const photo = (await request.formData().catch(() => null))?.get("photo");
  if (!(photo instanceof Blob) || photo.size < 100 || photo.size > MAX_BYTES || photo.type !== "image/jpeg")
    return fail("card_unread", 400);
  try {
    if (!(await withinBudget("card"))) return fail("day_full", 429);
    const items = cleanItems(await readCard(photo));
    if (items.length === 0) return fail("card_unread", 422);
    return NextResponse.json({ items } satisfies { items: Item[] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failFrom(error);
  }
}

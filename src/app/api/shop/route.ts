import { getCache } from "@vercel/functions";
import { NextResponse } from "next/server";
import { z } from "zod";
import { SAMPLE } from "@/lib/sample";
import { withinBudget } from "@/lib/server/budget";
import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { pickShop } from "@/lib/server/shop";
import type { ShopKind } from "@/lib/shops";
import { WORDS } from "@/lib/words";

export const maxDuration = 30;

const Body = z.object({ sells: z.string().trim().min(2).max(60), way: z.number().int().min(0).max(3).optional() });
const MONTH = 30 * 24 * 60 * 60;

/** Kept answers belong to one wording of the question. A new wording starts afresh. */
const ASKED = "shop-3";
/** The page's own examples are asked by everyone, so their answers are kept. What an owner writes is not. */
const EXAMPLES = new Set<string>([...WORDS.en.examples, ...WORDS.hi.examples, SAMPLE.sells]);

/** Which of the ready shops looks like what the owner sells. */
export async function POST(request: Request) {
  if (tooMany(request, "shop", 300)) return fail("slow_down", 429);
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("bad_request", 400);
  const { sells, way } = body.data;
  try {
    const cache = EXAMPLES.has(sells) && way === undefined ? getCache({ namespace: ASKED }) : null;
    let shop = (await cache?.get(sells)) as ShopKind | undefined;
    if (!shop) {
      const noKey = missingKey();
      if (noKey) return noKey;
      if (!(await withinBudget("shop"))) return fail("day_full", 429);
      shop = await pickShop(sells, way);
      await cache?.set(sells, shop, { ttl: MONTH });
    }
    return NextResponse.json({ shop }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failFrom(error);
  }
}

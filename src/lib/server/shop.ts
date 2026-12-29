import { z } from "zod";
import { SHOPS, type ShopKind } from "@/lib/shops";
import { think } from "./sarvam";

const Picked = z.object({
  /** Said in plain English first, so a word like "kundan haar" is understood before a shop is named. */
  means: z.string(),
  shop: z.enum(SHOPS),
});

/** Sarvam 105B reads what the owner sells and names the shop that looks like it. It never draws anything. */
export async function pickShop(sells: string): Promise<ShopKind> {
  const { shop } = await think({
    reason: false,
    name: "shop",
    schema: Picked,
    temperature: 0,
    limit: 120,
    system: `A small shop owner in India says what they sell, in any Indian language or mixed with English. Choose the shop picture that suits them.
First "means": the goods in plain English, 1 to 6 words. Then "shop", the one whose list the goods belong to:
- "clothes": things to wear and cloth. Sarees, suits, kurtis, shirts, uniforms, fabric, bedsheets, tailoring, embroidery.
- "jewellery": gold, silver and imitation jewellery, anklets, bangles, rings, watches.
- "sweets": mithai, laddoo, cakes, bakery, biscuits, chocolate, namkeen, ice cream.
- "phones": phones, covers, chargers, speakers, cameras, computers, TVs, mixers, fans, coolers, lights, and repairing any of them.
- "tea": tea, coffee, juice and cooked food. Filter coffee, tea leaves, samosa, dosa, vada pav, pani puri, momos, biryani, tiffin.
- "bags": bags, purses, suitcases, wallets, belts, shoes, sandals, and repairing them.
- "general": everything else. Groceries, spices, vegetables, fruit, flowers, milk, medicine, make-up, salons, toys, books, stationery, utensils, furniture, hardware, vehicles, lessons, or words that name no goods.`,
    user: `What they sell: ${sells}`,
  });
  return shop;
}

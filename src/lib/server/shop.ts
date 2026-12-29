import { z } from "zod";
import { SHOPS, type ShopKind } from "@/lib/shops";
import { think } from "./sarvam";

const Picked = z.object({
  /** Said in plain English first, so a word like "kundan haar" is understood before a shop is named. */
  means: z.string(),
  shop: z.enum(SHOPS),
});
const Sold = z.object({ means: z.string(), sold_at: z.string(), shop: z.enum(SHOPS) });

const SHELVES = `- "clothes": things to wear and cloth. Sarees, suits, kurtis, shirts, uniforms, fabric, bedsheets, tailoring, embroidery.
- "jewellery": gold, silver and imitation jewellery, anklets, bangles, rings, watches.
- "sweets": mithai, laddoo, cakes, bakery, biscuits, chocolate, namkeen, ice cream.
- "phones": phones, covers, chargers, computers, TVs, mixers, fans, lights, and repairing any of them.
- "tea": tea, coffee, juice and cooked food. Filter coffee, tea leaves, samosa, dosa, vada pav, momos, biryani, tiffin.
- "bags": bags, purses, suitcases, wallets, belts, shoes, sandals, and repairing them.
- "general": everything else. Groceries, spices, vegetables, fruit, flowers, milk, medicine, make-up, salons, toys, books, stationery, utensils, furniture, hardware, vehicles, lessons, or words that name no goods.`;
const ASK = `A small shop owner in India says what they sell, in any Indian language or mixed with English. Choose the shop picture that suits them.
First "means": the goods in plain English, 1 to 6 words. Then "shop", the one whose list the goods belong to:
${SHELVES}`;
const ASK_SOLD = `A small shop owner in India says what they sell, in any Indian language or mixed with English. Choose the shop picture that suits them.
First "means": the goods in plain English, 1 to 6 words. Then "sold_at": the kind of shop in India that sells them, 1 to 4 words, such as jeweller, tea stall, cobbler. Then "shop", the picture closest to that kind of shop:
${SHELVES}`;

/** Sarvam 105B reads what the owner sells and names the shop that looks like it. It never draws anything. */
export async function pickShop(sells: string, way = 0): Promise<ShopKind> {
  const user = `What they sell: ${sells}`;
  if (way === 1) return (await think({ name: "shop", schema: Picked, temperature: 0, limit: 700, system: ASK, user })).shop;
  if (way === 2) return (await think({ reason: false, name: "shop", schema: Sold, temperature: 0, limit: 120, system: ASK_SOLD, user })).shop;
  if (way === 3) return (await think({ name: "shop", schema: Sold, temperature: 0, limit: 700, system: ASK_SOLD, user })).shop;
  return (await think({ reason: false, name: "shop", schema: Picked, temperature: 0, limit: 120, system: ASK, user })).shop;
}

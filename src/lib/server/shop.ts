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
    system: `A small shop owner in India says what they sell, in any Indian language or mixed with English. Decide which ready-made shop picture suits them.
First write "means": what they sell in plain English, 1 to 6 words. Then "shop", one of:
- "clothes": anything to wear or made of cloth, such as sarees, suits, kurtis, shirts, school uniforms, dupattas, fabric, bedsheets, tailoring, embroidery, dry cleaning
- "jewellery": gold, silver and imitation jewellery, bangles, anklets, rings, watches
- "sweets": mithai, laddoo, barfi, cakes, pastries, bakery, biscuits, chocolate, namkeen, ice cream
- "phones": mobile phones, covers, chargers, earphones, computers, TVs, fans and other electronics, and repairing them
- "tea": tea and coffee of every kind, as a drink, leaves or powder, juice, and food cooked to eat there, take away or send home, such as dosa, samosa, biryani, a tiffin service
- "bags": bags of every kind, purses, suitcases, wallets, belts, shoes, sandals, and repairing them
- "general": everything else, such as groceries, spices, vegetables, fruit, flowers, milk, medicine, make-up, salons, toys, books, stationery, utensils, furniture, hardware, plants, vehicles, land, lessons and other services
If it is not clearly one of the first six, or makes no sense, the answer is "general".`,
    user: sells,
  });
  return shop;
}

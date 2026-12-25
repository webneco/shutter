import { z } from "zod";

/** One line of a rate card. The price is digits only, or empty when the card shows none. */
export type Item = { name: string; price: string };

export const PRICE = /^\d{1,7}(\.\d{1,2})?$/;
const MOST = 12;

/** What Document AI is asked for. A field it can't find comes back as null. */
export const CARD_FORM = {
  type: "object",
  properties: {
    items: {
      type: "array",
      description: "Every thing for sale on this shop's rate card, menu, price board, price tag or bill, in order",
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "Name of the item exactly as written, in its own script, without the price" },
          price: { type: "string", description: "Selling price of the item in rupees, digits only" },
        },
      },
    },
  },
} as const;

export const CardRead = z.object({
  items: z
    .array(z.object({ name: z.union([z.string(), z.number()]).nullish(), price: z.union([z.string(), z.number()]).nullish() }).nullable())
    .nullish(),
});

/** "₹ १,२००/-" to "1200". A range or two sizes ("40/70") has no single price, so it stays empty. */
export function plainPrice(written: string | number | null | undefined): string {
  const latin = String(written ?? "").replace(/\p{Nd}/gu, (d) => {
    // The ten digits of every script stand in a row, so the distance to the script's zero is the value.
    let zero = d.codePointAt(0)!;
    while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && d.codePointAt(0)! - zero < 9) zero--;
    return String(d.codePointAt(0)! - zero);
  });
  const bare = latin.replace(/₹|rs\.?|inr|रु\.?|रुपये|\/-|\/=|,|\s/giu, "").replace(/\.0+$/, "");
  return PRICE.test(bare) && Number(bare) > 0 ? bare : "";
}

/** Keeps what can be sold: a real name, once each, and a price only when it is a clear one. */
export function cleanItems(read: z.infer<typeof CardRead>): Item[] {
  const seen = new Set<string>();
  const items: Item[] = [];
  for (const row of read.items ?? []) {
    const name = String(row?.name ?? "").replace(/[<>{}[\]"“”]/g, "").replace(/\s+/g, " ").trim();
    if (name.length < 2 || name.length > 60 || !/\p{L}/u.test(name) || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    items.push({ name, price: plainPrice(row?.price) });
    if (items.length === MOST) break;
  }
  return items;
}

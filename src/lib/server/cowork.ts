import { z } from "zod";
import { inOwnScript, languageOf, type Language } from "@/lib/languages";
import { readLanguage, readPrice, readSells, shutterLink } from "@/lib/link";
import { SarvamError, coach, think } from "./sarvam";

export type ShopInput = { sells: string; price: string; language: Language };

export type Opening = { style: "trust" | "punchy" | "price"; hook: string; caption: string };

export type DailyDoubt = ShopInput & { doubt: string; openings: Opening[]; shutter_url: string };

export type WeekDay = { day: number; objection: string; angle: string; shutter_url: string };

export type WeekPlan = ShopInput & { days: WeekDay[] };

const STYLES = ["trust", "punchy", "price"] as const;

const DailyDraft = z.object({
  doubt: z.string(),
  openings: z.array(z.object({ style: z.string(), hook: z.string(), caption: z.string() })),
});

const WeekDraft = z.object({
  days: z.array(z.object({ objection: z.string(), angle: z.string() })),
});

const tidy = (line: string) => line.trim().replace(/\s+/g, " ");

/** Reads the shop from a tool call. Null when the goods are missing. */
export function readShop(args: unknown): ShopInput | null {
  const input = (args && typeof args === "object" ? args : {}) as Record<string, unknown>;
  const sells = readSells(input.sells);
  if (sells.length < 2) return null;
  return { sells, price: readPrice(input.price), language: readLanguage(input.language) };
}

function goodsOf(shop: ShopInput): string {
  return `Goods: ${shop.sells}${shop.price ? `, ${shop.price} rupees` : ""}`;
}

/** Hashtags in Latin letters under a line in an Indian script look pasted on, so they go. */
function ownHashtags(line: string, language: Language): string {
  if (language === "en-IN") return line;
  return line
    .split("\n")
    .map((row) => tidy(row.replace(/#[A-Za-z0-9_]+/g, "")))
    .join("\n")
    .trim();
}

function clean(line: string, language: Language, max: number): string | null {
  const text = ownHashtags(line, language).trim();
  return text.length > 0 && text.length <= max && inOwnScript(text.replace(/#\S+/g, "") || text, language) ? text : null;
}

/** Asks Token Factory first, and Sarvam 105B if Token Factory's answer can't be read. */
async function ask<T>(options: { system: string; user: string; name: string; schema: z.ZodType<T> }): Promise<T> {
  try {
    return await coach({ system: options.system, user: options.user, schema: options.schema, temperature: 0.7 });
  } catch (error) {
    if (!(error instanceof SarvamError)) throw error;
    console.warn("cowork", options.name, "token factory", error.status);
    return await think({ ...options, reason: false, limit: 2000 });
  }
}

/**
 * Today's customer doubt for a shop, three ways to open the video about it, and the link that opens
 * Shutter with the shop already filled in.
 */
export async function dailyDoubt(shop: ShopInput): Promise<DailyDoubt> {
  const name = languageOf(shop.language).name;
  const draft = await ask({
    name: "daily_doubt",
    schema: DailyDraft,
    system: `You help a small shop owner in India post one short video today. In Shutter, a doubtful customer asks about their goods and the owner answers aloud, and that talk becomes the video.
Return only one JSON object with these keys:
- "doubt": the practical question a real buyer of exactly these goods asks before paying, such as daily use, size or fit, washing or storing, how long it stays good, exchange or repair, or whether it is worth the price. Nothing vague that would fit any shop. One or two short sentences, 6 to 16 words, in street speech.
- "openings": exactly three objects, one for each style, each with "style", "hook" and "caption".
  "trust": the doubt, answered by what the shop could promise or prove (a bill, a guarantee, the real material).
  "punchy": the same doubt in the cheeky, everyday way people at the counter talk, still polite.
  "price": the doubt as a question about whether these goods are worth their price.
  "hook" is the big letters on top of the video: one complete question of 3 to 7 words ending in "?", naming the goods.
  "caption" is one or two short sentences to post with the video, then up to three hashtags.
Write everything in ${name}, in its own script. The owner has not answered yet, so a caption must not claim anything about the goods or the shop: no guarantee, bill, purity, quality, discount, price, brand or promise. A caption asks the viewer the doubt, or invites them to hear the owner answer it. Write hashtags in the same script as the caption. No emoji.`,
    user: goodsOf(shop),
  });
  const doubt = clean(draft.doubt, shop.language, 160);
  const openings = STYLES.flatMap((style, i) => {
    const found =
      draft.openings.find((o) => o.style.trim().toLowerCase().includes(style)) ??
      (draft.openings.some((o) => STYLES.some((k) => o.style.toLowerCase().includes(k))) ? undefined : draft.openings[i]);
    const hook = found && clean(found.hook, shop.language, 60);
    const caption = found && clean(found.caption, shop.language, 400);
    return hook && caption ? [{ style, hook, caption }] : [];
  });
  if (!doubt || openings.length === 0) throw new SarvamError("coach", 502);
  return { ...shop, doubt, openings, shutter_url: shutterLink(shop) };
}

/** Seven days of posting: one different customer doubt and one angle for each day, each with its Shutter link. */
export async function weeklyPlan(shop: ShopInput): Promise<WeekPlan> {
  const name = languageOf(shop.language).name;
  const draft = await ask({
    name: "weekly_plan",
    schema: WeekDraft,
    system: `You plan one week of short videos for a small shop owner in India. Each video is a doubtful customer asking about the goods and the owner answering aloud in Shutter.
Return only one JSON object with the key "days": exactly seven objects, in order from day 1 to day 7, each with:
- "objection": a different doubt a real buyer of these goods would raise at the counter, as a question of 6 to 16 words in street speech. Each day asks another practical thing a buyer needs to know before paying: daily use, size or fit, washing or storing, how long it stays good, what is in it, when it is ready, exchange or repair, price, or whatever suits exactly these goods.
- "angle": one short sentence saying how the owner can answer that doubt in the video, in the same language as the objection.
Write every "objection" in ${name}, in its own script. The customer only asks and doubts; she never states that something about this shop is true, and never says another shop sells cheaper as a fact. Never invent a price, a discount, a brand or a promise. No emoji.`,
    user: goodsOf(shop),
  });
  const seen = new Set<string>();
  const days = draft.days
    .flatMap((d) => {
      const objection = clean(d.objection, shop.language, 160);
      const angle = tidy(d.angle).slice(0, 240);
      if (!objection || !angle || seen.has(objection)) return [];
      seen.add(objection);
      return [{ objection, angle }];
    })
    .slice(0, 7)
    .map((d, i) => ({ day: i + 1, ...d, shutter_url: shutterLink(shop) }));
  if (days.length < 7) throw new SarvamError("coach", 502);
  return { ...shop, days };
}

export function dailyText(daily: DailyDoubt): string {
  const lines = [
    `Today's customer doubt about ${daily.sells}${daily.price ? ` (₹${daily.price})` : ""}:`,
    daily.doubt,
    "",
    "Three ways to open the video:",
    ...daily.openings.map((o) => `- ${o.style}: ${o.hook}\n  ${o.caption.replace(/\n/g, " ")}`),
    "",
    `Record it in Shutter: ${daily.shutter_url}`,
  ];
  return lines.join("\n");
}

export function weekText(plan: WeekPlan): string {
  return [
    `A week of videos for ${plan.sells}${plan.price ? ` (₹${plan.price})` : ""}:`,
    ...plan.days.map((d) => `Day ${d.day}: ${d.objection}\n  Angle: ${d.angle}\n  ${d.shutter_url}`),
  ].join("\n");
}

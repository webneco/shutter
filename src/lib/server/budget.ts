import { getCache } from "@vercel/functions";

/**
 * Caps what the public link can spend in a day. The count is shared by every server instance
 * through Vercel's Runtime Cache. Two requests at the same moment can count as one, so treat the
 * limit as close, not exact.
 */
/** Reading a rate card costs more than a whole talk, and one card serves many talks. A dub costs far more than either. */
const PER_TALK = { talk: 1, answer: 3, card: 0.25, say: 1, dub: 0.03, call: 0.1, week: 0.25, greet: 0.2, sample: 0.1, shop: 4 } as const;

export function dailyLimit(step: keyof typeof PER_TALK): number {
  const talks = Number(process.env.DAILY_TALKS);
  return Math.ceil((Number.isInteger(talks) && talks > 0 ? talks : 200) * PER_TALK[step]);
}

/** The day turns over at midnight in India, not at midnight UTC. */
export function indiaDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

/** Counts this call. Returns false once the day's share is used up. */
export async function withinBudget(step: keyof typeof PER_TALK): Promise<boolean> {
  const cache = getCache({ namespace: "budget" });
  const key = `${indiaDay()}:${step}`;
  const used = Number((await cache.get(key)) ?? 0);
  if (used >= dailyLimit(step)) return false;
  await cache.set(key, used + 1, { ttl: 2 * 24 * 60 * 60 });
  return true;
}

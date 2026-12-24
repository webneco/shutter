import { getCache } from "@vercel/functions";

/**
 * Caps what the public link can spend in a day. The count is shared by every server instance
 * through Vercel's Runtime Cache. Two requests at the same moment can count as one, so treat the
 * limit as close, not exact.
 */
const PER_BRIEF = { transcribe: 3, items: 1, speak: 6 } as const;

export function dailyLimit(step: keyof typeof PER_BRIEF): number {
  const briefs = Number(process.env.DAILY_BRIEFS);
  return (Number.isInteger(briefs) && briefs > 0 ? briefs : 50) * PER_BRIEF[step];
}

/** The day turns over at midnight in India, not at midnight UTC. */
export function indiaDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

/** Counts this call. Returns false once the day's share is used up. */
export async function withinBudget(step: keyof typeof PER_BRIEF): Promise<boolean> {
  const cache = getCache({ namespace: "budget" });
  const key = `${indiaDay()}:${step}`;
  const used = Number((await cache.get(key)) ?? 0);
  if (used >= dailyLimit(step)) return false;
  await cache.set(key, used + 1, { ttl: 2 * 24 * 60 * 60 });
  return true;
}

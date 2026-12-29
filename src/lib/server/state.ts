import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { LANGUAGE_CODES } from "@/lib/languages";

/**
 * The app has no login and keeps nothing on the server. The conversation so far travels with the
 * phone, signed, so nobody can edit it and use the public link as a free Sarvam proxy.
 */
const State = z.object({
  sells: z.string(),
  /** What a shop calls the goods in the language of the talk, when the owner typed them in English. */
  named: z.string().optional(),
  /** Rupees, from the owner's rate card. */
  price: z.string().optional(),
  language: z.enum(LANGUAGE_CODES),
  who: z.enum(["aunty", "uncle"]),
  turns: z.array(z.object({ asked: z.string(), answered: z.string() })),
  asked: z.string(),
  at: z.number(),
});
export type TalkState = z.infer<typeof State>;

const TWO_HOURS = 2 * 60 * 60 * 1000;

function sign(body: string, kind = "talk"): Buffer {
  const secret = process.env.SARVAM_API_KEY;
  if (!secret) throw new Error("SARVAM_API_KEY is not set");
  return createHmac("sha256", secret).update(`${kind}:${body}`).digest();
}

export function seal(state: TalkState): string {
  const body = Buffer.from(JSON.stringify(state)).toString("base64url");
  return `${body}.${sign(body).toString("base64url")}`;
}

/** The signed part, or null when the signature isn't ours. */
function trusted(sealed: string, kind?: string): string | null {
  const [body, mark] = sealed.split(".");
  if (!body || !mark) return null;
  const given = Buffer.from(mark, "base64url");
  const expected = sign(body, kind);
  return given.length === expected.length && timingSafeEqual(given, expected) ? body : null;
}

/** A dubbing job's number, signed so only the phone that started it can ask for it. */
export const sealJob = (job: string) => `${Buffer.from(job).toString("base64url")}.${sign(Buffer.from(job).toString("base64url"), "dub").toString("base64url")}`;

export function openJob(sealed: string): string | null {
  const body = trusted(sealed, "dub");
  return body && Buffer.from(body, "base64url").toString();
}

export function open(sealed: string, now = Date.now()): TalkState | null {
  const body = trusted(sealed);
  if (!body) return null;
  const parsed = State.safeParse(JSON.parse(Buffer.from(body, "base64url").toString()));
  if (!parsed.success || now - parsed.data.at > TWO_HOURS) return null;
  return parsed.data;
}

/** The planner agent's session, signed so only the phone that started it can ask for a change. */
const Week = z.object({
  session: z.string(),
  shop: z.object({ sells: z.string(), price: z.string(), language: z.enum(LANGUAGE_CODES) }),
  dates: z.array(z.string()).length(7),
  /** Whether the agent looked anything up for this week. */
  searched: z.boolean(),
  at: z.number(),
});
export type WeekState = z.infer<typeof Week>;

export function sealWeek(state: WeekState): string {
  const body = Buffer.from(JSON.stringify(state)).toString("base64url");
  return `${body}.${sign(body, "week").toString("base64url")}`;
}

export function openWeek(sealed: string, now = Date.now()): WeekState | null {
  const body = trusted(sealed, "week");
  if (!body) return null;
  const parsed = Week.safeParse(JSON.parse(Buffer.from(body, "base64url").toString()));
  return parsed.success && now - parsed.data.at <= TWO_HOURS ? parsed.data : null;
}

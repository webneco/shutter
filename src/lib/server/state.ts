import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { LANGUAGE_CODES } from "@/lib/languages";

/**
 * The app has no login and keeps nothing on the server. The conversation so far travels with the
 * phone, signed, so nobody can edit it and use the public link as a free Sarvam proxy.
 */
const State = z.object({
  sells: z.string(),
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

function sign(body: string): Buffer {
  const secret = process.env.SARVAM_API_KEY;
  if (!secret) throw new Error("SARVAM_API_KEY is not set");
  return createHmac("sha256", secret).update(`talk:${body}`).digest();
}

export function seal(state: TalkState): string {
  const body = Buffer.from(JSON.stringify(state)).toString("base64url");
  return `${body}.${sign(body).toString("base64url")}`;
}

export function open(sealed: string, now = Date.now()): TalkState | null {
  const [body, mark] = sealed.split(".");
  if (!body || !mark) return null;
  const given = Buffer.from(mark, "base64url");
  const expected = sign(body);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const parsed = State.safeParse(JSON.parse(Buffer.from(body, "base64url").toString()));
  if (!parsed.success || now - parsed.data.at > TWO_HOURS) return null;
  return parsed.data;
}

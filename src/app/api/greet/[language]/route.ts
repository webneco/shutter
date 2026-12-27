import { getCache } from "@vercel/functions";
import { NextResponse } from "next/server";
import { GREETINGS } from "@/lib/greeting";
import { LANGUAGE_CODES, voiceFor, type Language } from "@/lib/languages";
import { withinBudget } from "@/lib/server/budget";
import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { speak } from "@/lib/server/sarvam";

export const maxDuration = 60;

const MONTH = 30 * 24 * 60 * 60;

/** Her "namaste" as MP3. It is the same for every shop, so each language is voiced once and then kept. */
export async function GET(request: Request, { params }: { params: Promise<{ language: string }> }) {
  const { language } = await params;
  if (!(LANGUAGE_CODES as readonly string[]).includes(language)) return fail("bad_request", 404);
  try {
    const cache = getCache({ namespace: "greeting" });
    const key = `${language}:${GREETINGS[language as Language]}`;
    let audio = (await cache.get(key)) as string | undefined;
    if (!audio) {
      if (tooMany(request, "greet", 20)) return fail("slow_down", 429);
      const borrowed = await fromLiveSite(language as Language);
      if (!borrowed) {
        const noKey = missingKey();
        if (noKey) return noKey;
        if (!(await withinBudget("greet"))) return fail("day_full", 429);
      }
      audio = borrowed ?? (await say(language as Language));
      await cache.set(key, audio, { ttl: MONTH });
    }
    return new NextResponse(Buffer.from(audio, "base64"), {
      headers: { "Content-Type": "audio/mpeg", "Cache-Control": `public, max-age=86400, s-maxage=${MONTH}` },
    });
  } catch (error) {
    return failFrom(error);
  }
}

function say(language: Language): Promise<string> {
  const text = GREETINGS[language];
  return speak({ text, acted: text, language, speaker: voiceFor(language, "aunty"), pace: 1 });
}

/** A preview has no Sarvam key, so it asks the live shop's customer to say the line. */
async function fromLiveSite(language: Language): Promise<string | null> {
  if (process.env.VERCEL_ENV !== "preview" || process.env.SARVAM_API_KEY) return null;
  const response = await fetch("https://shutter-dukaan.vercel.app/api/talk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sells: "Sarees", language, who: "aunty", doubt: GREETINGS[language] }),
  });
  const body = (await response.json().catch(() => null)) as { line?: { audio?: string } } | null;
  return body?.line?.audio ?? null;
}

import { getCache } from "@vercel/functions";
import { NextResponse } from "next/server";
import { SAMPLE } from "@/lib/sample";
import { withinBudget } from "@/lib/server/budget";
import { readAloud, voiced } from "@/lib/server/customer";
import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { seal } from "@/lib/server/state";
import type { SampleTalk, Voice } from "@/lib/types";

export const maxDuration = 60;

const MONTH = 30 * 24 * 60 * 60;
/** The signed talk inside lasts two hours, so a shared copy is kept for much less. */
const SHARED = 30 * 60;

/** The finished sample talk with its sound. The lines never change, so they are voiced once and then kept. */
export async function GET(request: Request) {
  try {
    const cache = getCache({ namespace: "sample" });
    const key = SAMPLE.lines.map((l) => l.text).join("|");
    let voices = (await cache.get(key)) as Voice[] | undefined;
    if (!voices) {
      if (tooMany(request, "sample", 10)) return fail("slow_down", 429);
      const borrowed = onPreview();
      if (!borrowed) {
        const noKey = missingKey();
        if (noKey) return noKey;
        if (!(await withinBudget("sample"))) return fail("day_full", 429);
      }
      voices = await Promise.all(SAMPLE.lines.map(borrowed ? fromLiveSite : say));
      // A line that came back without its word times is good enough to play once, not to keep.
      if (voices.every(({ words }) => words.length > 0)) await cache.set(key, voices, { ttl: MONTH });
    }
    const body: SampleTalk = { voices, ...signed() };
    return NextResponse.json(body, { headers: { "Cache-Control": `public, max-age=0, s-maxage=${SHARED}` } });
  } catch (error) {
    return failFrom(error);
  }
}

type Line = (typeof SAMPLE.lines)[number];

const base = { sells: SAMPLE.sells, language: SAMPLE.language, who: SAMPLE.who };

async function say({ by, text, mood, heard }: Line): Promise<Voice> {
  if (by === "owner") return readAloud(base, text);
  const { audio, words } = await voiced(base, { line: text, mood, heard });
  return { audio, words };
}

/** The talk as the phone would hold it at its end, and one answer earlier, so a visitor can take over from there. */
function signed(): Pick<SampleTalk, "state" | "before"> {
  if (!process.env.SARVAM_API_KEY) return { state: "", before: "" };
  const [asked, answered, again, answeredAgain, last] = SAMPLE.lines.map((l) => l.text) as [string, string, string, string, string];
  const at = Date.now();
  const first = { asked, answered };
  return {
    before: seal({ ...base, turns: [first], asked: again, at }),
    state: seal({ ...base, turns: [first, { asked: again, answered: answeredAgain }], asked: last, at }),
  };
}

const onPreview = () => process.env.VERCEL_ENV === "preview" && !process.env.SARVAM_API_KEY;

/** A preview has no Sarvam key, so it asks the live shop's customers to say the lines. */
async function fromLiveSite({ by, text }: Line): Promise<Voice> {
  const response = await fetch("https://shutter-dukaan.vercel.app/api/talk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sells: SAMPLE.sells, language: SAMPLE.language, who: by === "owner" ? "uncle" : "aunty", doubt: text }),
  });
  const { line } = (await response.json()) as { line: Voice };
  return { audio: line.audio, words: line.words };
}

import { withinBudget } from "@/lib/server/budget";
import { fail, failFrom, missingKey } from "@/lib/server/http";
import { PACE } from "@/lib/server/customer";
import { act } from "@/lib/server/acting";
import { speak } from "@/lib/server/sarvam";
import { TEST_ANSWERS, TEST_LINES, TEST_SPEAKER, TEST_VOICES } from "@/lib/voice-test";

export const maxDuration = 60;

/** Speaks only the fixed test lines. Each clip is made once and then served from the edge cache. */
export async function GET(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  const query = new URL(request.url).searchParams;
  const voice = TEST_VOICES.find((v) => v.id === query.get("v"));
  const line = TEST_LINES.find((l) => l.id === query.get("l"));
  const answer = TEST_ANSWERS.find((l) => l.id === query.get("l"));
  if (!voice || !(line || answer)) return fail("bad_request", 404);
  try {
    if (!(await withinBudget("talk"))) return fail("day_full", 429);
    const began = performance.now();
    const audio = answer
      ? await speak({ text: answer.text, language: "hi-IN", speaker: "ratan_hi_customer_expressive" })
      : await speak({
          text: line!.text,
          acted: voice.acts ? act(line!.text, line!.mood) : undefined,
          language: "hi-IN",
          speaker: TEST_SPEAKER,
          pace: PACE[line!.mood],
        });
    return new Response(Buffer.from(audio, "base64"), {
      headers: { "Content-Type": "audio/mpeg", "Server-Timing": `speak;dur=${Math.round(performance.now() - began)}`, "Cache-Control": "public, max-age=3600, s-maxage=604800" },
    });
  } catch (error) {
    return failFrom(error);
  }
}

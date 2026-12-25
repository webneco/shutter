import { withinBudget } from "@/lib/server/budget";
import { fail, failFrom, missingKey } from "@/lib/server/http";
import { speak } from "@/lib/server/sarvam";
import { TEST_ANSWERS, TEST_LINES, TEST_VOICES } from "@/lib/voice-test";

export const maxDuration = 60;

/** Speaks only the fixed test lines. Each clip is made once and then served from the edge cache. */
export async function GET(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  const query = new URL(request.url).searchParams;
  const voice = TEST_VOICES.find((v) => v.id === query.get("v"));
  const line = [...TEST_LINES, ...TEST_ANSWERS].find((l) => l.id === query.get("l"));
  if (!voice || !line) return fail("bad_request", 404);
  try {
    if (!(await withinBudget("talk"))) return fail("day_full", 429);
    const audio = await speak({ text: line.text, language: "hi-IN", speaker: voice.speaker });
    return new Response(Buffer.from(audio, "base64"), {
      headers: { "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=3600, s-maxage=604800" },
    });
  } catch (error) {
    return failFrom(error);
  }
}

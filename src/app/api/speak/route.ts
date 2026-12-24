import { z } from "zod";
import { BRIEF_LANGUAGE_CODES } from "@/lib/languages";
import { withinBudget } from "@/lib/server/budget";
import { dayIsFull, fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { isOurLine } from "@/lib/server/proof";
import { speak } from "@/lib/server/sarvam";

export const maxDuration = 60;

const Body = z.object({
  text: z.string().min(1).max(300),
  proof: z.string().max(100),
  language: z.enum(BRIEF_LANGUAGE_CODES),
});

export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "speak", 90)) return fail("That's a lot of briefs. Try again in ten minutes.", 429);

  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("There was nothing to say.", 400);
  const { text, proof, language } = body.data;
  if (!isOurLine(language, text, proof)) return fail("This line isn't part of a brief.", 400);

  try {
    if (!(await withinBudget("speak"))) return dayIsFull();
    return new Response(await speak(text, language), {
      headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" },
    });
  } catch (error) {
    return failFrom(error);
  }
}

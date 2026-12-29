import { z } from "zod";
import { newNumbers } from "@/lib/grounding";
import { inOwnScript, languageOf, type Language } from "@/lib/languages";
import { misspelt } from "@/lib/spelling";
import type { Coach, HookStyle } from "@/lib/types";
import { SarvamError, coach } from "./sarvam";
import type { TalkState } from "./state";

export const HOOK_STYLES = ["trust", "punchy", "price"] as const;

const Draft = z.object({
  hooks: z.array(z.object({ style: z.string(), hook: z.string(), caption: z.string() })),
  coach: z.string(),
  tomorrow: z.array(z.string()),
});

const STYLE_NOTES: Record<HookStyle, string> = {
  trust: '"trust": the doubt the customer had, answered by what the shopkeeper promised or proved (a bill, a guarantee, the real material)',
  punchy: '"punchy": the same doubt in the cheeky, everyday way people at the counter talk, still polite',
  price: '"price": the doubt as a question about whether these goods are worth their price, without naming any price nobody said',
};

const tidy = (line: string) => line.trim().replace(/\s+/g, " ");

function talkOf(state: TalkState): string {
  const goods = `Goods: ${state.sells}${state.named ? ` (${state.named})` : ""}${state.price ? `, ${state.price} rupees on the rate card` : ""}`;
  return [goods, ...state.turns.flatMap((t) => [`Customer: ${t.asked}`, `Shopkeeper: ${t.answered}`]), `Customer: ${state.asked}`].join("\n");
}

/**
 * Token Factory reads the finished talk and offers three ways to open the video, one line of advice,
 * and two doubts the next customer could bring tomorrow.
 * The hooks and captions are in the language of the video; the advice and tomorrow's doubts are in the
 * language the owner speaks, because tomorrow's talk happens in that language.
 */
export async function reelCoach(state: TalkState, video: Language = state.language): Promise<Coach> {
  const spoken = languageOf(state.language).name;
  const shown = languageOf(video).name;
  const said = talkOf(state);
  const known = { goods: state.named ?? state.sells, said };
  const draft = await coach({
    schema: Draft,
    temperature: 0.6,
    system: `You help a small shop owner in India post the short video they just made. In the video a customer doubted their goods and the owner answered.
Return only one JSON object with these keys:
- "hooks": exactly three objects, one for each style, each with "style", "hook" and "caption".
  Styles: ${STYLE_NOTES.trust}; ${STYLE_NOTES.punchy}; ${STYLE_NOTES.price}.
  "hook" is the big letters on top of the video: one complete question of 3 to 7 words ending in "?", naming the goods.
  "caption" is one or two short sentences to post with the video, then up to three hashtags.
  Write hooks and captions in ${shown}, in its own script.
- "coach": one short sentence telling the owner what in their answer convinced the customer. Write it in ${spoken}, in its own script.
- "tomorrow": exactly two other practical questions that buyers of these goods ask before paying, such as daily use, size or fit, washing or storing, how long it stays good, when it is ready, exchange or repair. Neither was asked in this talk. Each is a question the customer could ask at the counter, 5 to 14 words, that the owner can answer with one fact. Write them in ${spoken}, in its own script.
Use only facts the shopkeeper said. Never add a price, number, promise, brand or superlative nobody said. No emoji.`,
    user: said,
  });

  const clean = (line: string, language: Language, max: number) => {
    const text = tidy(line);
    return text.length > 0 && text.length <= max && inOwnScript(text.replace(/#\S+/g, "") || text, language) && !misspelt(text, known) && newNumbers(text, said).length === 0
      ? text
      : null;
  };

  const hooks = HOOK_STYLES.flatMap((style, i) => {
    // The model is asked for the style names, but now and then writes its own. Then the order it was asked in decides.
    const found = draft.hooks.find((h) => h.style.trim().toLowerCase().includes(style)) ?? (draft.hooks.some((h) => HOOK_STYLES.some((k) => h.style.toLowerCase().includes(k))) ? undefined : draft.hooks[i]);
    const hook = found && clean(found.hook, video, 60);
    const caption = found && clean(found.caption, video, 400);
    return hook && caption ? [{ style, hook, caption }] : [];
  });
  const advice = clean(draft.coach, state.language, 240);
  const tomorrow = [...new Set(draft.tomorrow.map((d) => clean(d, state.language, 120)).filter((d): d is string => d !== null))].slice(0, 2);
  if (hooks.length === 0 || !advice) throw new SarvamError("coach", 502);
  return { hooks, coach: advice, tomorrow };
}

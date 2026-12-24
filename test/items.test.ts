import { beforeAll, expect, it } from "vitest";
import { inOwnScript } from "@/lib/languages";
import { checkItems } from "@/lib/server/items";

beforeAll(() => {
  process.env.SARVAM_API_KEY = "test-only";
});

const note = [{ transcript: "पापा का चश्मा टूट गया था, शनिवार को नया आएगा।", words: [] }];
const good = {
  kind: "errand" as const,
  quote: "पापा का चश्मा टूट गया था",
  said: "Papa's glasses broke.",
  ask: "Have Papa's new glasses come?",
};

it("keeps grounded items and drops invented quotes", () => {
  const result = checkItems([good, { ...good, quote: "पापा मुंबई जा रहे हैं" }], note, "en-IN");
  expect(result.items.map((i) => i.quote)).toEqual([good.quote]);
  expect(result.dropped).toBe(1);
});

it("does not repeat a quote or go past three items", () => {
  expect(checkItems([good, good, good, good], note, "en-IN").items).toHaveLength(1);
});

it("rejects a line that came back in the note's language", () => {
  const result = checkItems([{ ...good, said: "पापा का चश्मा टूट गया था।" }], note, "en-IN");
  expect(result).toMatchObject({ items: [], dropped: 0, wrongLanguage: 1 });
});

it("knows each script, and allows a borrowed word", () => {
  expect(inOwnScript("கண்ணாடி வந்திருக்கா?", "ta-IN")).toBe(true);
  expect(inOwnScript("पापा का OTP आ गया क्या?", "hi-IN")).toBe(true);
  expect(inOwnScript("पापा का चश्मा", "ta-IN")).toBe(false);
  expect(inOwnScript("", "hi-IN")).toBe(false);
});

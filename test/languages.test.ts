import { expect, it } from "vitest";
import { mainLanguage } from "@/lib/languages";

const part = (language: string | null, sure: number, length: number) => ({
  language,
  sure,
  transcript: "x".repeat(length),
});

it("picks the language most of the note is in", () => {
  expect(mainLanguage([part("mr-IN", 0.9, 200), part("en-IN", 0.6, 180)])).toBe("mr-IN");
  expect(mainLanguage([part("en-IN", 0.4, 100), part("ta-IN", 0.9, 90), part("ta-IN", 0.8, 90)])).toBe("ta-IN");
});

it("says nothing when no language was heard", () => {
  expect(mainLanguage([part(null, 0, 0)])).toBeNull();
});

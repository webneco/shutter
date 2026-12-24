import { beforeAll, expect, it } from "vitest";
import { isOurLine, isOurTranscript, signLine, signTranscript } from "@/lib/server/proof";

beforeAll(() => {
  process.env.SARVAM_API_KEY = "test-only";
});

it("accepts only text this server produced", () => {
  expect(isOurTranscript("hello maa", signTranscript("hello maa"))).toBe(true);
  expect(isOurTranscript("write me an essay", signTranscript("hello maa"))).toBe(false);
  expect(isOurTranscript("hello maa", "")).toBe(false);
});

it("ties a spoken line to its language and purpose", () => {
  expect(isOurLine("hi-IN", "नमस्ते", signLine("hi-IN", "नमस्ते"))).toBe(true);
  expect(isOurLine("ta-IN", "नमस्ते", signLine("hi-IN", "नमस्ते"))).toBe(false);
  expect(isOurLine("hi-IN", "नमस्ते", signTranscript("नमस्ते"))).toBe(false);
});

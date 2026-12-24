import { describe, expect, it } from "vitest";
import { groundQuote, tokenize } from "@/lib/grounding";

const words = (text: string) =>
  text.split(" ").map((w, i) => ({ text: w, start: i, end: i + 0.8 }));
const part = (transcript: string) => ({ transcript, words: words(transcript) });

const marathi = part("बाळा कसा आहेस, गुरुवारी माझ्या गुडघ्याची तपासणी आहे.");
const english = part("I made the new lemon pickle. Neha's wedding shopping has started!");

describe("groundQuote", () => {
  it("finds exact words and says when they were spoken", () => {
    expect(groundQuote("गुरुवारी माझ्या गुडघ्याची तपासणी", [english, marathi])).toEqual({
      part: 1,
      quote: "गुरुवारी माझ्या गुडघ्याची तपासणी",
      clip: { start: 3, end: 6.8 },
    });
  });

  it("ignores capitals and punctuation, and returns the transcript's own text", () => {
    const found = groundQuote("the New lemon pickle neha's Wedding", [english]);
    expect(found?.quote).toBe("the new lemon pickle. Neha's wedding");
  });

  it("rejects words the parent never said", () => {
    expect(groundQuote("गुरुवारी मुंबईला जायचं आहे", [marathi])).toBeNull();
  });

  it("rejects real words joined from separate places", () => {
    expect(groundQuote("I made the wedding shopping", [english])).toBeNull();
  });

  it("rejects a quote too short to prove anything", () => {
    expect(groundQuote("Neha's", [english])).toBeNull();
    expect(groundQuote("", [english])).toBeNull();
  });

  it("does not match part of a longer word", () => {
    expect(groundQuote("made the new lem", [english])).toBeNull();
  });

  it("keeps the item without a clip when word times are missing", () => {
    expect(groundQuote("made the new lemon", [{ ...english, words: [] }])?.clip).toBeNull();
  });
});

describe("tokenize", () => {
  it("keeps Indian vowel signs attached to their letters", () => {
    expect(tokenize("गुडघ्याची, தேர்வு!").map((t) => t.text)).toEqual(["गुडघ्याची", "தேர்வு"]);
  });
});

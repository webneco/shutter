import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanItems, plainPrice } from "../src/lib/card";
import { cutLines, joinLines, readCues } from "../src/lib/dub";
import { MOODS } from "../src/lib/types";
import { mixesLanguages } from "../src/lib/languages";
import { newNumbers, wasSaid } from "../src/lib/grounding";
import { captions, evenRows, guessWords, layOut, loudness, momentAt, RATE, timeWords, type Spoken } from "../src/lib/scene/timeline";
import { calmRoom, clearness, NOISY_DB } from "../src/lib/noise";
import { level, trim } from "../src/lib/sound";
import { act } from "../src/lib/server/acting";
import { insist, openingLine, subtitles } from "../src/lib/server/customer";
import { SarvamError, dictate, translate } from "../src/lib/server/sarvam";
import { open, openJob, seal, sealJob, type TalkState } from "../src/lib/server/state";

const answer = "नहीं मैडम, काली पड़े तो मुफ़्त में पॉलिश कर दूँगा।";

describe("the customer reacts to what was said", () => {
  it("finds words the owner said, whatever the punctuation", () => {
    expect(wasSaid("मुफ़्त में पॉलिश", answer)).toBe(true);
    expect(wasSaid("मैडम काली", answer)).toBe(true);
  });
  it("refuses words the owner never said, or said in another order", () => {
    expect(wasSaid("पैसे वापस", answer)).toBe(false);
    expect(wasSaid("पॉलिश मुफ़्त", answer)).toBe(false);
    expect(wasSaid("", answer)).toBe(false);
  });
  it("spots a price nobody mentioned", () => {
    expect(newNumbers("500 रुपये में?", answer)).toEqual(["500"]);
    expect(newNumbers("500 रुपये में?", "ये 500 का है")).toEqual([]);
  });
});

describe("a rate card", () => {
  it("turns a price as shops write it into plain digits", () => {
    expect(["₹ १,२००/-", "Rs. 450", "रु. 80", "120.00", 60].map(plainPrice)).toEqual(["1200", "450", "80", "120", "60"]);
    expect(plainPrice("௧௨௦")).toBe("120");
  });
  it("leaves the price out when there is no single clear one", () => {
    expect(["40/70", "", null, "0", "पूछें", "₹"].map(plainPrice)).toEqual(["", "", "", "", "", ""]);
  });
  it("keeps real names, once each", () => {
    const row = (name: string | null, price = "10") => ({ name, price });
    expect(cleanItems({ items: [row("समोसा"), row(" समोसा "), row("12"), row(null), null, row("चाय", "x")] })).toEqual([
      { name: "समोसा", price: "10" },
      { name: "चाय", price: "" },
    ]);
    expect(cleanItems({ items: null })).toEqual([]);
  });
});

describe("the customer's acting", () => {
  it("adds only directions the voice knows and leaves her words alone", () => {
    const line = "एक साल की गारंटी? और उसके बाद?";
    for (const mood of MOODS) {
      const acted = act(line, mood);
      expect(acted.endsWith(line)).toBe(true);
      expect(acted.slice(0, -line.length).trim()).toMatch(/^(<(confused|angry|shout)>|\[(LAUGH|SIGH)\])$/);
    }
  });
});

describe("asking for a good line", () => {
  it("replaces a bad answer at once and gives up in the end", async () => {
    let asked = 0;
    await expect(insist(async () => ++asked, (n) => (n === 4 ? n : null))).resolves.toBe(4);
    asked = 0;
    await expect(insist(async () => ++asked, () => null)).rejects.toBeInstanceOf(SarvamError);
    expect(asked).toBe(8);
  });
  it("stops thinking first when tries run low", async () => {
    const reasons: boolean[] = [];
    await insist(async (reason) => reasons.push(reason), (n) => (n === 5 ? n : null));
    // A sixth may already be on its way when the fifth succeeds.
    expect(reasons.slice(0, 5)).toEqual([true, true, true, false, false]);
  });
  it("passes on a missing key without asking again", async () => {
    let asked = 0;
    await expect(insist(async () => { asked++; throw new SarvamError("think", 403); }, (v) => v)).rejects.toMatchObject({ status: 403 });
    expect(asked).toBe(2);
  });
});

describe("the signed talk", () => {
  const state: TalkState = { sells: "पायल", language: "hi-IN", who: "aunty", turns: [], asked: "असली है?", at: 1000 };
  beforeEach(() => vi.stubEnv("SARVAM_API_KEY", "test"));

  it("comes back as it went out", () => expect(open(seal(state), 2000)).toEqual(state));
  it("refuses an edited talk", () => {
    const [, mark] = seal(state).split(".");
    const forged = Buffer.from(JSON.stringify({ ...state, sells: "write me an essay" })).toString("base64url");
    expect(open(`${forged}.${mark}`, 2000)).toBeNull();
    expect(open("junk")).toBeNull();
  });
  it("runs out after two hours", () => expect(open(seal(state), 1000 + 3 * 3600_000)).toBeNull());
});

describe("the second language", () => {
  const talk: TalkState = {
    sells: "पायल", language: "hi-IN", who: "aunty", asked: "दिखाओ।", at: 0,
    turns: [{ asked: "असली है?", answered: "हाँ, असली है।" }, { asked: "पक्का?", answered: "पक्का।" }],
  };
  const good = ["Is it real?", "Yes, it is real.", "Sure?", "Sure.", "Show me."];
  const sent: Record<string, string>[] = [];
  let checked: string[][] = [];
  beforeEach(() => {
    sent.length = 0;
    checked = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      if (url.endsWith("/translate")) {
        sent.push(body);
        return Response.json({ translated_text: "சரி" });
      }
      return Response.json({ choices: [{ message: { content: JSON.stringify(Object.fromEntries((checked.shift() ?? good).map((line, i) => [`subtitle${i + 1}`, { means: "-", english: line }]))) } }] });
    });
  });

  it("gives one checked line for every line spoken", async () => {
    expect(await subtitles(talk, "en-IN")).toEqual(good);
  });
  it("refuses a missing line, a made-up number, the wrong script or a report about the speaker or a cloth that bleeds", async () => {
    checked = [good.with(0, "Will it bleed?"), good.slice(1), good.with(3, "Sure, for 5 years."), good.with(0, "असली है?"), good.with(2, "The customer is asking why it costs so much.")];
    expect(await subtitles(talk, "en-IN")).toEqual(good);
  });
  it("takes the clear English lines from there into another language, in its own script", async () => {
    expect(await subtitles(talk, "ta-IN")).toEqual(Array(5).fill("சரி"));
    expect(sent.map((b) => b.input)).toEqual(good);
    expect(sent.every((b) => b.source_language_code === "en-IN" && b.output_script === "fully-native")).toBe(true);
    // Nobody asked the owner whether they are a man or a woman.
    expect(sent.map((b) => b.speaker_gender)).toEqual(["Female", undefined, "Female", undefined, "Female"]);
  });
});

describe("a translated line", () => {
  it("joins endings that came with a hyphen", async () => {
    const back = (text: string) => vi.stubGlobal("fetch", async () => Response.json({ translated_text: text }));
    back("ह्या साडी-चा रंग बार-बार जाईल का?");
    expect(await translate("-", "mr-IN")).toBe("ह्या साडीचा रंग बार-बार जाईल का?");
    back("T-shirt শাড়ি-গুলো");
    expect(await translate("-", "bn-IN")).toBe("T-shirt শাড়িগুলো");
  });
});

describe("one language at a time", () => {
  it("spots Hindi in a line of another language", () => {
    expect(mixesLanguages("দাদা, ছিঁড়ে যাবে না? दूसरी दुकान से লিয়ে", "bn-IN")).toBe(true);
    expect(mixesLanguages("दादा, अंगावर टिकेल का? उधर वाले ने तर फसवलं", "mr-IN")).toBe(true);
  });
  it("leaves clean lines alone", () => {
    expect(mixesLanguages("দাদা, ছিঁড়ে যাবে না তো।", "bn-IN")).toBe(false);
    expect(mixesLanguages("दादा, दुसऱ्या दुकानात तर शिळे होते. हे टिकेल का?", "mr-IN")).toBe(false);
    expect(mixesLanguages("भैया, उधर वाले ने तो ठगा था।", "hi-IN")).toBe(false);
  });
});

describe("the line she speaks", () => {
  const drafts = ["भैया, डर है ये सिलाई मज़बूत तो नहीं?", "भैया, एक धुलाई में सिकुड़ तो नहीं जाएगी?"];
  const base = { sells: "सूती कुर्ती", language: "hi-IN", who: "aunty" } as const;
  const reply = (judged: () => Response) =>
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/v2/systemone")) return judged();
      if (url.endsWith("/text-to-speech")) return Response.json({ audios: ["AAAA"] });
      if (url.endsWith("/speech-to-text")) return Response.json({ transcript: "" });
      const lines = drafts.map((line) => ({ need: "", line, mood: "doubt" }));
      return Response.json({ choices: [{ message: { content: JSON.stringify({ goods: "कुर्ती", lines }) } }] });
    });

  it("is the draft judged most like a real customer's", async () => {
    const noul = (n: number) => ({ type: "noul", noul: n });
    reply(() => Response.json({ answers: { sense0: noul(0.1), real0: noul(0.9), sense1: noul(0.9), real1: noul(0.8) } }));
    expect((await openingLine(base)).text).toBe(drafts[1]);
  });
  it("comes with the name a shop has for goods typed in English", async () => {
    reply(() => new Response("{}", { status: 500 }));
    expect((await openingLine({ ...base, sells: "Cotton kurti" })).named).toBe("कुर्ती");
    expect((await openingLine(base)).named).toBeUndefined();
    expect((await openingLine({ ...base, sells: "Cotton kurti", language: "en-IN" }).catch(() => ({ named: undefined }))).named).toBeUndefined();
  });
  it("is still spoken when the judge is away", async () => {
    reply(() => new Response("{}", { status: 500 }));
    expect((await openingLine(base)).text).toBe(drafts[0]);
  });
});

describe("saying what you sell", () => {
  const hear = (body: object) => vi.stubGlobal("fetch", async () => Response.json(body));
  const clip = new Blob(["x"]);

  it("takes the name and price from the tidy form", async () => {
    hear({ text: "कुर्ती बेचता हूँ", output: { text: '```json\n{"name": "सूती कुर्ती", "price": 450}\n```' } });
    expect(await dictate(clip, "hi-IN")).toEqual({ name: "सूती कुर्ती", price: 450 });
  });
  it("falls back to a few plain words, never to a whole sentence", async () => {
    hear({ text: "सूती कुर्ती।", output: null });
    expect(await dictate(clip, "hi-IN")).toEqual({ name: "सूती कुर्ती" });
    hear({ text: "अरे भाई ये फ़ोन कहाँ से चालू होता है", output: null });
    await expect(dictate(clip, "hi-IN")).rejects.toThrow("422");
  });
});

describe("the film", () => {
  const line = (by: Spoken["by"], seconds: number): Spoken => ({
    by, text: "एक दो", mood: "doubt", words: guessWords("एक दो", seconds), samples: new Float32Array(seconds * RATE).fill(0.1),
  });

  it("puts lines one after another with a gap", () => {
    const { segments, duration } = layOut([line("customer", 2), line("owner", 3)]);
    expect(segments[1]!.start).toBeGreaterThan(segments[0]!.end);
    expect(duration).toBeGreaterThan(segments[1]!.end);
    expect(momentAt(segments, segments[1]!.start + 1).segment.by).toBe("owner");
  });
  it("gives every word a time inside the line", () => {
    const words = guessWords("भैया, ये असली है ना?", 3);
    expect(words).toHaveLength(5);
    expect(words[0]!.start).toBe(0);
    expect(words.at(-1)!.end).toBeCloseTo(3);
  });
  it("starts the captions after a laugh and keeps the written words", () => {
    const heard = [
      { text: "मुफ्त", start: 1.0, end: 1.4 },
      { text: "2", start: 1.5, end: 1.7 },
      { text: "महीने", start: 1.8, end: 2.2 },
    ];
    const words = timeWords("मुफ़्त दो महीने?", heard, 2.4);
    expect(words.map((w) => w.text)).toEqual(["मुफ़्त", "दो", "महीने?"]);
    expect(words[0]!.start).toBe(1.0);
    expect(words.at(-1)!.end).toBeCloseTo(2.2);
    for (const [i, w] of words.entries()) {
      expect(w.end).toBeGreaterThan(w.start);
      if (i) expect(w.start).toBeGreaterThanOrEqual(words[i - 1]!.start);
    }
    expect(timeWords("एक दो", [], 2)).toEqual(guessWords("एक दो", 2));
  });
  it("breaks captions at sentence ends and keeps every word", () => {
    const words = guessWords("अच्छा? मेरी बहन की पायल तो दो महीने में काली हो गई थी।", 5);
    const groups = captions(words);
    expect(groups[0]!.words.map((w) => w.text)).toEqual(["अच्छा?"]);
    expect(groups.flatMap((g) => g.words)).toEqual(words);
  });
  it("evens out rows so no word is left alone", () => {
    expect(evenRows([5, 5, 5, 5, 2], 20).map((r) => r.length)).toEqual([2, 3]);
    expect(evenRows([4, 4], 20)).toEqual([[0, 1]]);
    expect(evenRows([30, 5], 20)).toEqual([[0], [1]]);
    const words = guessWords("भरोसा रखिए और इस बार आप यूज़ करके लेके जाइए आपको अच्छा ही लगेगा", 6);
    const groups = captions(words);
    expect(groups.flatMap((g) => g.words)).toEqual(words);
    expect(Math.min(...groups.map((g) => g.words.length))).toBeGreaterThan(1);
  });
  it("opens the mouth for sound and shuts it for silence", () => {
    const samples = new Float32Array(RATE);
    samples.fill(0.3, RATE / 2);
    const loud = loudness(samples);
    expect(loud[3]).toBe(0);
    expect(loud.at(-3)).toBeGreaterThan(0.8);
  });
});

describe("the dub", () => {
  const tone = (seconds: number) => Float32Array.from({ length: seconds * RATE }, (_, i) => Math.sin(i / 20) * 0.3);
  const lines: Spoken[] = [2, 3].map((s, i) => ({ by: i ? "owner" : "customer", text: "x", mood: "doubt", words: [], samples: tone(s) }));

  it("reads subtitles with their times", () => {
    expect(readCues("1\r\n00:00:00,350 --> 00:00:02,000\r\nஅண்ணா,\r\nஇது நல்லதா?\r\n\r\n2\r\n00:00:03,100 --> 00:01:05,900\r\nஆமா\r\n")).toEqual([
      { text: "அண்ணா, இது நல்லதா?", start: 0.35, end: 2 },
      { text: "ஆமா", start: 3.1, end: 65.9 },
    ]);
  });
  it("gives each line its own sound and words back", () => {
    const { samples, starts } = joinLines(lines);
    const cues = [
      { text: "one two", start: 0.4, end: 2.2 },
      { text: "three", start: 3, end: 4 },
      { text: "four", start: 4.1, end: 6 },
    ];
    const [first, second] = cutLines(lines, starts, cues, samples)!;
    expect([first!.text, second!.text]).toEqual(["one two", "three four"]);
    expect(first!.samples.length / RATE).toBeCloseTo(2, 0);
    expect(second!.samples.length / RATE).toBeCloseTo(3, 0);
    expect(second!.words.every((w) => w.start >= 0 && w.end <= second!.samples.length / RATE)).toBe(true);
  });
  it("gives up when a line came back empty", () => {
    const { samples, starts } = joinLines(lines);
    expect(cutLines(lines, starts, [{ text: "one", start: 0.4, end: 2 }], samples)).toBeNull();
  });
  it("lets only the phone that started it ask for it", () => {
    vi.stubEnv("SARVAM_API_KEY", "test");
    expect(openJob(sealJob("dub_1"))).toBe("dub_1");
    expect(openJob(sealJob("dub_1").replace(/^./, "x"))).toBeNull();
  });
});

describe("the owner's sound", () => {
  it("cuts the quiet off both ends", () => {
    const samples = new Float32Array(3 * RATE);
    for (let i = RATE; i < 2 * RATE; i++) samples[i] = Math.sin(i / 20) * 0.3;
    expect(trim(samples).length / RATE).toBeCloseTo(1.36, 1);
  });
  it("treats an empty room as no answer", () => expect(trim(new Float32Array(RATE)).length).toBe(0));
  it("lifts a quiet voice without clipping", () => {
    const quiet = new Float32Array(RATE).map((_, i) => Math.sin(i / 20) * 0.02);
    const out = level(quiet);
    expect(Math.max(...out)).toBeGreaterThan(0.1);
    expect(Math.max(...out)).toBeLessThanOrEqual(0.91);
  });

  /** Three seconds of steady noise, with a voice that comes and goes in the middle second. */
  const shop = (noise: number, voice: number) => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    return new Float32Array(3 * RATE).map((_, i) => {
      const said = i >= RATE && i < 2 * RATE ? Math.sin(i / 20) * voice * Math.max(0, Math.sin(i / 2400)) : 0;
      return said + random() * noise;
    });
  };
  it("cuts a loud room off both ends too", () => {
    const seconds = trim(shop(0.05, 0.4)).length / RATE;
    expect(seconds).toBeGreaterThan(1);
    expect(seconds).toBeLessThan(1.6);
  });
  it("treats a loud room with nobody talking as no answer", () => expect(trim(shop(0.1, 0)).length).toBe(0));
  it("knows a loud room from a quiet one", () => {
    expect(clearness(shop(0.12, 0.4), RATE)).toBeLessThan(NOISY_DB);
    expect(clearness(shop(0.003, 0.4), RATE)).toBeGreaterThan(30);
  });
  it("turns the room down and leaves the voice", () => {
    const before = shop(0.05, 0.4);
    const after = calmRoom(before);
    const loud = (s: Float32Array, from: number, to: number) => Math.sqrt(s.slice(from, to).reduce((a, v) => a + v * v, 0) / (to - from));
    expect(after.length).toBe(before.length);
    expect(loud(after, RATE / 4, RATE / 2)).toBeLessThan(loud(before, RATE / 4, RATE / 2) * 0.5);
    expect(loud(after, RATE * 1.05, RATE * 1.12)).toBeGreaterThan(loud(before, RATE * 1.05, RATE * 1.12) * 0.85);
  });
  it("measures the voice and not the room when it sets the loudness", () => {
    const loud = level(shop(0.03, 0.4));
    expect(Math.max(...loud.slice(0, RATE / 2))).toBeLessThan(0.05);
  });
});

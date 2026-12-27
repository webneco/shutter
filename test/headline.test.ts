import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gather, writePost } from "../src/lib/server/customer";
import { SarvamError } from "../src/lib/server/sarvam";
import type { TalkState } from "../src/lib/server/state";

const talk: TalkState = {
  sells: "Sarees",
  language: "hi-IN",
  who: "aunty",
  turns: [
    { asked: "ये बॉर्डर की सिलाई खुल तो नहीं जाएगी?", answered: "नहीं मैडम, दो बार सिलते हैं।" },
    { asked: "दो बार सिलते हैं? दूसरी दुकान वाले ने भी यही बोला था।", answered: "खुले तो मुफ़्त में ठीक कर दूँगा, बिल पर लिख दूँगा।" },
  ],
  asked: "अच्छा भैया, पैक कर दो।",
  at: Date.now(),
};

const post = (hook: string, tags = "#साड़ी") => ({ hook, caption: `दो बार सिलते हैं। खुले तो मुफ़्त में ठीक कर दूँगा। ${tags}` });

/** What Sarvam 105B says next, one answer after the other, and how Prism weighs each headline. */
let drafts: { hook: string; caption: string }[];
let weights: Record<string, number>;
let asks: string[];

beforeEach(() => {
  weights = {};
  asks = [];
  vi.stubEnv("SARVAM_API_KEY", "test");
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    const body = JSON.parse(String(init.body));
    if (path === "/translate") return Response.json({ translated_text: "साड़ियाँ", source_language_code: "en-IN" });
    if (path === "/v2/chat/completions") {
      asks.push(body.messages.at(-1).content);
      const next = drafts.length > 1 ? drafts.shift()! : drafts[0]!;
      return Response.json({ choices: [{ message: { content: JSON.stringify(next) } }] });
    }
    if (path === "/v2/systemone") {
      const headlines = Object.values(body.state.headlines) as string[];
      const noul = (id: string) => weights[headlines[Number(id.replace(/\D/g, ""))]!] ?? 0.5;
      return Response.json({ answers: Object.fromEntries(Object.keys(body.questions).map((id) => [id, { noul: noul(id) }])) });
    }
    return new Response("{}", { status: 404 });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the big letters on the video", () => {
  it("never carry a word with a vowel lost when a good headline comes too", async () => {
    drafts = [post("सिल्ई की साड़ी खुल जाएगी?"), post("सड़ियाँ बॉर्डर की सिलाई खुल जाएगी?"), post("सड़ी के बॉर्डर खुल जाएंगे?"), post("साड़ी का बॉर्डर खुल जाएगा?")];
    expect((await writePost(talk)).hook).toBe("साड़ी का बॉर्डर खुल जाएगा?");
  });

  it("are the clearest of the good headlines", async () => {
    drafts = [post("सिल्क साड़ी की सिलाई खुलेगी?"), post("साड़ी की सिलाई खुल जाएगी?"), post("साड़ी की बॉर्डर सिलाई?")];
    weights = { "सिल्क साड़ी की सिलाई खुलेगी?": 0.2, "साड़ी की सिलाई खुल जाएगी?": 0.9, "साड़ी की बॉर्डर सिलाई?": 0.4 };
    expect((await writePost(talk)).hook).toBe("साड़ी की सिलाई खुल जाएगी?");
  });

  it("still come when every headline has a slip, because a video with none is worse", async () => {
    drafts = [post("सिल्ई की साड़ी खुल जाएगी?")];
    expect((await writePost(talk)).hook).toBe("सिल्ई की साड़ी खुल जाएगी?");
  });

  it("are asked for with the goods spelled in the script of the talk", async () => {
    drafts = [post("साड़ी की सिलाई खुल जाएगी?")];
    await writePost(talk);
    expect(asks[0]).toContain('These goods are called "साड़ियाँ" in Hindi.');
  });

  it("bring only hashtags that are spelled right", async () => {
    drafts = [post("साड़ी की सिलाई खुल जाएगी?", "#सिल्ई #साड़ी #सड़ियाँ_दुकान #दुकान")];
    expect((await writePost(talk)).caption).toBe("दो बार सिलते हैं। खुले तो मुफ़्त में ठीक कर दूँगा। #साड़ी #दुकान");
  });
});

describe("gathering answers", () => {
  it("doesn't wait long for more once it has one", async () => {
    let turn = 0;
    const slow = () => (turn++ === 0 ? Promise.resolve("first") : new Promise<string>(() => undefined));
    expect(await gather(slow, (x) => x, 3, 20)).toEqual(["first"]);
  });

  it("ends as an error only when nothing was any good", async () => {
    await expect(gather(async () => "no", () => null, 3, 20)).rejects.toBeInstanceOf(SarvamError);
  });
});

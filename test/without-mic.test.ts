import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as sampleTalk } from "../src/app/api/sample/route";
import { POST as answer } from "../src/app/api/talk/answer/route";
import { newNumbers, wasSaid } from "../src/lib/grounding";
import { inOwnScript, mixesLanguages, voiceFor } from "../src/lib/languages";
import { SAMPLE } from "../src/lib/sample";
import { open, seal } from "../src/lib/server/state";
import { isEnglish, MAX_TYPED, readTyped } from "../src/lib/typed";
import type { SampleTalk, TalkAnswered } from "../src/lib/types";

const asked = "भैया, ये चांदी काली तो नहीं पड़ेगी ना?";
const written = "नहीं मैडम, काली पड़े तो मुफ़्त में पॉलिश कर दूँगा।";
const comeBack = "मुफ़्त में पॉलिश? और दुकान बंद मिली तो किसे पकड़ूँगी?";

/** What each Sarvam address was asked, in order. */
let sent: { path: string; body: unknown }[];

const replies: Record<string, unknown> = {
  come_back: { lines: [{ heard: "मुफ़्त में पॉलिश", open: "who does it when the shop is shut", line: comeBack, mood: "annoyed" }] },
  rewrite: { line: written },
};
type Asked = { messages: { content: string }[]; response_format: { json_schema: { name: string } } };

const answers: Record<string, unknown> = {
  "/text-to-speech": { audios: [Buffer.from("sound").toString("base64")] },
  "/speech-to-text": { transcript: "नहीं मैडम", words: [{ text: "नहीं", start: 0.1, end: 0.4 }, { text: "मैडम", start: 0.4, end: 0.9 }] },
};

beforeEach(() => {
  sent = [];
  vi.stubEnv("SARVAM_API_KEY", "test");
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    const body = typeof init.body === "string" ? JSON.parse(init.body) : init.body;
    sent.push({ path, body });
    if (path === "/v2/chat/completions") {
      const content = JSON.stringify(replies[(body as Asked).response_format.json_schema.name]);
      return Response.json({ choices: [{ message: { content } }] });
    }
    const said = answers[path];
    return Response.json((typeof said === "function" ? said(body) : said) ?? {}, { status: said ? 200 : 404 });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const state = () => seal({ sells: "चांदी की पायल", language: "hi-IN", who: "aunty", turns: [], asked, at: Date.now() });

function write(text: string, sealed = state()) {
  const body = new FormData();
  body.set("state", sealed);
  body.set("text", text);
  return answer(new Request("http://localhost/api/talk/answer", { method: "POST", body }));
}

describe("a typed answer", () => {
  it("is tidied, and an empty or very long one is refused", () => {
    expect(readTyped("  एक साल की \n गारंटी ")).toBe("एक साल की गारंटी");
    expect(readTyped("<shout>One year [LAUGH] guarantee")).toBe("shout One year LAUGH guarantee");
    expect([readTyped(""), readTyped(" ?! "), readTyped(null), readTyped("a".repeat(MAX_TYPED + 1))]).toEqual([null, null, null, null]);
  });

  it("reaches the customer word for word, and comes back with a voice that isn't hers", async () => {
    const response = await write(written);
    expect(response.status).toBe(200);
    const reply = (await response.json()) as TalkAnswered;
    expect(reply.answer.transcript).toBe(written);
    expect(reply.line?.text).toBe(comeBack);
    expect(reply.voice?.audio).toBeTruthy();
    expect(reply.voice?.words).toHaveLength(2);
    expect(open(reply.state)?.turns).toEqual([{ asked, answered: written }]);

    const spoken = sent.filter((s) => s.path === "/text-to-speech").map((s) => s.body as { text: string; speaker: string });
    expect(spoken.find((s) => s.text === written)?.speaker).toBe(voiceFor("hi-IN", "uncle"));
    expect(spoken.find((s) => s.text !== written)?.speaker).toBe(voiceFor("hi-IN", "aunty"));
  });

  it("is told apart: an English sentence, or an Indian language in English letters", () => {
    expect(["No madam, it is pure silver", "Taste it first, then pay", "Beans are roasted every morning", "I will write it on the bill"].map(isEnglish)).toEqual([true, true, true, true]);
    expect(["Nahi madam, bill par likh ke deta hoon", "Is saree mein do silai hai", "Purane the, ab naye hain", "Illa madam, nalla irukku", "नहीं, it is pure"].map(isEnglish)).toEqual([false, false, false, false, false]);
  });

  describe("in English", () => {
    const english = "No madam, if it turns black I'll polish it free";
    const plain = "No madam, if the anklet turns black I will polish it for free.";
    const eaten = "नहीं मैडम, काली पड़े तो मुफ़्त में पॉलिश खा लूँगा।";
    const spelledOut = "नो मैडम, इफ़ इट टर्न्स ब्लैक आई विल पॉलिश इट फ़्री";
    /** Prism's answers for the tries, by their words. */
    let weights: Record<string, [same: number, said: number]>;
    const lineFor = (input: string) => ({ translated_text: input === plain ? written : eaten });

    beforeEach(() => {
      weights = { [written]: [0.9, 0.9], [eaten]: [0.2, 0.95], [spelledOut]: [0.9, 0.1] };
      replies.plainly = { plain, line: spelledOut };
      answers["/translate"] = ({ input }: { input: string }) => lineFor(input);
      answers["/v2/systemone"] = ({ state: { lines }, questions }: { state: { lines?: Record<string, string> }; questions: object }) => ({
        answers: Object.fromEntries(
          Object.keys(questions).map((id) => [id, { noul: weights[lines?.[`line ${Number(id.at(-1)) + 1}`] ?? ""]?.[id.startsWith("same") ? 0 : 1] ?? 0.5 }]),
        ),
      });
    });
    afterEach(() => {
      delete replies.plainly;
      delete answers["/v2/systemone"];
    });

    const told = async () => ((await (await write(english)).json()) as TalkAnswered).answer.transcript;

    it("reaches her as the try that says the same, not the one that reads best", async () => {
      expect(await told()).toBe(written);
      const asks = sent.filter((s) => s.path === "/translate").map((s) => s.body);
      expect(asks).toContainEqual(expect.objectContaining({ input: english, target_language_code: "hi-IN", speaker_gender: "Male" }));
      expect(asks).toContainEqual(expect.objectContaining({ input: plain, speaker_gender: "Male" }));
      const asked = sent.find((s) => s.path === "/v2/chat/completions" && (s.body as Asked).response_format.json_schema.name === "plainly")!.body as Asked;
      expect(asked.messages.at(-1)!.content).toContain("चांदी की पायल");
      expect(asked.messages.at(-1)!.content).toContain(english);
    });

    it("still reaches her when 105B gives no plain English, or Prism no answer", async () => {
      delete replies.plainly;
      expect(await told()).toBe(eaten);
      replies.plainly = { plain, line: spelledOut };
      delete answers["/v2/systemone"];
      expect(await told()).toBe(written);
    });

    it("never carries a number nobody typed, or a letter from another script", async () => {
      replies.plainly = { plain: "No madam, the 2 year polish is free.", line: spelledOut };
      expect(await told()).toBe(eaten);
      replies.plainly = { plain, line: "नहीं मैडम, काली पड़े तो पॉলিশ कर दूँगा।" };
      weights["नहीं मैडम, काली पड़े तो पॉলিশ कर दूँगा।"] = [1, 1];
      expect(await told()).toBe(written);
    });
  });

  it("in Hindi with English letters is put into the script of the talk before she hears it", async () => {
    const reply = (await (await write("Nahi madam, kaali pade to muft mein polish kar doonga")).json()) as TalkAnswered;
    expect(reply.answer.transcript).toBe(written);
    expect(open(reply.state)?.turns[0]?.answered).toBe(written);
    const heard = sent.filter((s) => s.path === "/v2/chat/completions" && (s.body as Asked).response_format.json_schema.name === "come_back");
    expect((heard[0]!.body as Asked).messages.at(-1)!.content).toContain(`Shopkeeper: ${written}`);
  });

  it("that says nothing never reaches Sarvam", async () => {
    const response = await write(" ... ");
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ problem: "type_more" });
    expect(sent).toHaveLength(0);
  });
});

describe("the finished sample talk", () => {
  const { lines, language } = SAMPLE;

  it("keeps the rules of a live one", () => {
    expect(lines.map((l) => l.by)).toEqual(["customer", "owner", "customer", "owner", "customer"]);
    lines.forEach((line, i) => {
      expect(inOwnScript(line.text, language)).toBe(true);
      expect(mixesLanguages(line.text, language)).toBe(false);
      expect(newNumbers(line.text, SAMPLE.sells)).toEqual([]);
      if (line.heard) expect(wasSaid(line.heard, lines[i - 1]!.text)).toBe(true);
    });
    expect(lines.at(-1)!.mood).toBe("satisfied");
  });

  it("is voiced once, and can be taken over by the visitor", async () => {
    const get = async () => (await (await sampleTalk(new Request("http://localhost/api/sample"))).json()) as SampleTalk;
    const first = await get();
    expect(first.voices).toHaveLength(lines.length);
    expect(sent.filter((s) => s.path === "/text-to-speech")).toHaveLength(lines.length);
    expect(open(first.state)?.turns).toHaveLength(2);
    expect(open(first.before)).toMatchObject({ asked: lines[2]!.text, turns: [{ asked: lines[0]!.text, answered: lines[1]!.text }] });

    await get();
    expect(sent.filter((s) => s.path === "/text-to-speech")).toHaveLength(lines.length);
  });
});

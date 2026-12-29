/**
 * Stands in for Sarvam during local checks, so the whole talk can run without a key or credits.
 * The shop in it is invented. Start it with `npm run mock:sarvam`.
 */
import { createServer } from "node:http";

const ANSWER = "नहीं मैडम ये असली चांदी है काली पड़े तो मुफ़्त में पॉलिश कर दूँगा";
const REPLIES = {
  opening: { goods: "चांदी की पायल", lines: [{ need: "whether it turns black", line: "भैया, ये चांदी काली तो नहीं पड़ेगी ना?", mood: "doubt" }] },
  come_back: { lines: [{ heard: "मुफ़्त में पॉलिश", open: "who does it when the shop is shut", line: "मुफ़्त में पॉलिश? और दुकान बंद मिली तो किसे पकड़ूँगी?", mood: "annoyed" }] },
  give_in: { lines: [{ heard: "असली चांदी है", line: "चलो ठीक है, दिखाओ ज़रा।", mood: "satisfied" }] },
  subtitles: Object.fromEntries(["Brother, this silver won't turn black, will it?", "No madam, it is real silver. If it turns black I will polish it for free.", "Polish for free? And if the shop is shut, who do I catch?", "No madam, it is real silver. If it turns black I will polish it for free.", "Fine, show me."].map((line, i) => [`subtitle${i + 1}`, { means: "-", english: line }])),
  goods: { goods: "चांदी की पायल" },
  shop: { means: "silver anklets", shop: "jewellery" },
  rewrite: { line: ANSWER },
  post: { hook: "चांदी काली पड़ेगी?", caption: "असली चांदी है। काली पड़े तो मुफ़्त में पॉलिश।\n#चांदी #पायल #दुकान" },
};

function wav(seconds, hz) {
  const rate = 24_000;
  const count = Math.round(seconds * rate);
  const out = Buffer.alloc(44 + count * 2);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + count * 2, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i++) {
    const syllable = Math.max(0, Math.sin((2 * Math.PI * 3 * i) / rate));
    out.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / rate) * 7000 * syllable), 44 + i * 2);
  }
  return out;
}

const CARD = { items: [{ name: "चांदी की पायल", price: "₹ १,२००/-" }, { name: "बिछिया जोड़ी", price: "450" }, { name: "अंगूठी", price: null }] };

const routes = {
  "/doc-ai/v1/job/extract": () => ({ job_id: "mock", status: "pending" }),
  "/doc-ai/v1/job/mock/status": () => ({ status: "completed" }),
  "/doc-ai/v1/job/mock/results": () => ({ result: CARD }),
  "/speech-to-text": () => ({
    transcript: ANSWER,
    words: ANSWER.split(" ").map((text, i) => ({ text, start: 0.1 + i * 0.3, end: 0.38 + i * 0.3 })),
  }),
  "/v2/chat/completions": (body) => ({
    choices: [{ message: { content: JSON.stringify(REPLIES[JSON.parse(body).response_format.json_schema.name]) } }],
  }),
  "/v2/systemone": (body) => ({
    model: "sarvam-prism",
    answers: Object.fromEntries(Object.keys(JSON.parse(body).questions).map((id) => [id, { type: "noul", noul: 0.9 }])),
  }),
  "/v2/dictate": () => ({
    text: "मैं चांदी की पायल बेचता हूँ, बारह सौ की",
    language_code: "hi-IN",
    output: { text: '{"name": "चांदी की पायल", "price": 1200}', degraded: null },
  }),
  "/translate": (body) => ({ translated_text: `[${JSON.parse(body).target_language_code}] ${JSON.parse(body).input}`, source_language_code: "en-IN" }),
  "/text-to-speech": () => ({ audios: [wav(2.6, 230).toString("base64")] }),
};

const port = Number(process.env.MOCK_PORT ?? 4010);
createServer((request, response) => {
  const parts = [];
  request.on("data", (part) => parts.push(part));
  request.on("end", () => {
    const route = routes[request.url];
    if (!route || !request.headers["api-subscription-key"]) return response.writeHead(route ? 403 : 404).end("{}");
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(route(Buffer.concat(parts).toString())));
  });
}).listen(port, () => console.log(`Mock Sarvam on http://localhost:${port}`));

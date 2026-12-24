/**
 * Stands in for Sarvam during local checks, so the whole flow can run without a key or credits.
 * The family in it is invented. Start it with `npm run mock:sarvam`.
 */
import { createServer } from "node:http";

const PARTS = [
  "बाळा कसा आहेस गुरुवारी माझ्या गुडघ्याची तपासणी आहे डॉक्टरांकडे सकाळी जायचं आहे",
  "नेहाच्या लग्नाची खरेदी सुरू झाली आहे आणि मी यंदा लिंबाचं नवीन लोणचं घातलंय",
];
const ITEMS = [
  {
    kind: "health",
    quote: "गुरुवारी माझ्या गुडघ्याची तपासणी आहे",
    said: "माँ ने बताया कि गुरुवार को उनके घुटने की जाँच है।",
    ask: "घुटने की जाँच के लिए डॉक्टर के पास कब जाना है?",
  },
  {
    kind: "event",
    quote: "नेहाच्या लग्नाची खरेदी सुरू झाली आहे",
    said: "नेहा की शादी की ख़रीदारी शुरू हो गई है।",
    ask: "नेहा की शादी के लिए अब तक क्या-क्या लिया?",
  },
  {
    kind: "news",
    quote: "मुंबईला परवा येणार आहे असं म्हणाली",
    said: "यह बात नोट में नहीं है।",
    ask: "यह सवाल दिखना नहीं चाहिए?",
  },
];

let heard = 0;

function tone(seconds, hz) {
  const rate = 24_000;
  const count = Math.round(seconds * rate);
  const wav = Buffer.alloc(44 + count * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + count * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i++)
    wav.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / rate) * 6000), 44 + i * 2);
  return wav;
}

const routes = {
  "/speech-to-text": () => {
    const transcript = PARTS[heard++ % PARTS.length];
    const words = transcript.split(" ").map((text, i) => ({ text, start: 0.5 + i * 0.6, end: 1 + i * 0.6 }));
    return { request_id: "mock", transcript, language_code: "mr-IN", language_probability: 0.9, words };
  },
  "/v2/chat/completions": () => ({
    choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify({ noticed: ["knee check-up"], items: ITEMS }) } }],
  }),
  "/text-to-speech": () => ({ request_id: "mock", audios: [tone(0.8, 330).toString("base64")] }),
};

const port = Number(process.env.MOCK_PORT ?? 4010);
createServer((request, response) => {
  request.resume();
  request.on("end", () => {
    const route = routes[request.url];
    if (!route || !request.headers["api-subscription-key"]) {
      response.writeHead(route ? 403 : 404).end("{}");
      return;
    }
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(route()));
  });
}).listen(port, () => console.log(`Mock Sarvam on http://localhost:${port}`));

# Shutter (शटर)

**Answer one doubtful customer by voice, get today's shop video.**

[**Try it live**](https://shutter-dukaan.vercel.app) · [**Watch a finished talk**](https://shutter-dukaan.vercel.app/?sample=1) · no login, no microphone needed

![The Shutter home page: a box asking what you sell, the buttons Raise the shutter and Watch a finished talk, and a 3D shop with today's customer waiting across the street under a half-raised shutter](docs/shutter.jpg)

Small shop owners answer the same questions at the counter all day, yet many rarely post online. There's no time, and a script and a camera feel like work. In Shutter an AI customer does the asking. She speaks with real doubt, listens to the answer, and picks at the exact words the owner used. The two voices, live captions and a photo become a vertical video for Instagram and WhatsApp Status. No face, no script, no editing.

The name is the shop's shutter and the camera's: raise one and the other starts.

Built for the Sarvam Year-End Hackathon, December 2026. Track: Post More Online.

## Try it in one minute

1. Open [the finished talk](https://shutter-dukaan.vercel.app/?sample=1) and press play. That is the kind of video an owner gets.
2. Press **Try it with what you sell**, tap **Sarees** and press **Raise the shutter**. The customer walks in and asks her first doubt.
3. Answer her twice. Speak, or press **Type it instead**. English is fine: she hears it in her own language.
4. Press **Make the video**. The phone or laptop builds the MP4 itself, ready to share or save.

| She asks, you type | Or you speak, and she doubts your words | The talk is a video | What people see |
| --- | --- | --- | --- |
| ![The customer asks in Hindi whether the anklets will turn black, and the owner types an answer](docs/type.webp) | ![The page shows the answer it heard, and the customer doubts those same words](docs/answer.webp) | ![The finished video with a play button and the button Make the video](docs/video-ready.webp) | ![A frame of the finished talk with a painted headline, Hindi captions and English captions](docs/finished-talk.webp) |

## What was tested, and what came out

Times are from the live site on a laptop, on 27 December 2026 unless a row says otherwise.

| What | Result | How |
| --- | --- | --- |
| Her first doubt | 3.4 to 5.1 seconds | 3 talks |
| Her reply to an answer | 2.0 to 5.1 seconds | 8 answers |
| English captions | under 1 second | 3 talks |
| Three other openings for the video | about 2 seconds | 3 talks |
| A 7-day plan | 30 to 50 seconds, and 7 to 12 for a change to it | the agent looks up festivals and weather first |
| The talk dubbed into another language | 67 to 72 seconds | 2 dubs, 25 December |
| Hearing in a loud shop | At 10 dB above the noise, every word that was right in a quiet room was still right. At 5 dB and below, words go wrong, and the page says it is too loud | computer-made voices and noise |
| The code | 92 automated tests | `npm test` |

**A stranger's try.** On 27 December someone new to Shutter used the live site on a real Android phone. They finished a talk alone, saved the video and called it "very easy and interactive". They got stuck once: they tapped **Not right? Say it again** although the page had heard them correctly, and landed back on the old question. Now that note is smaller, **Answer** is the clear next step, and Shutter asks before it goes back.

**Not tested yet:** a busy shop at rush hour, and a rate card photographed in a real shop.

## How a talk works

1. The owner types or simply says what they sell ("cotton kurti, four hundred fifty") and raises the shutter. Today's customer crosses the street, folds her hands and says namaste in her own language. Or they add a photo of their rate card and pick an item, and the customer argues over its real price.
2. The customer asks the doubt that buyers of those goods really have.
3. The owner answers aloud, as they would at the counter. Without a microphone, or in a quiet place, they can type. An answer typed in English or in English letters is put into her language, and an AI voice reads it in the video.
4. The customer picks up the owner's own words and doubts them again. The page shows what it heard, so a word lost in a noisy shop can be said again before it reaches the video. It asks before going back.
5. After two answers she gives in. The phone builds the MP4 itself, with captions timed to each word, and offers a line to post with it.
6. A second row of captions carries the talk in English, or in any other of the languages below.
7. On the finished video, three other openings can be tapped, and the line on top and the words to post change with them.

Or the owner takes a live call instead. The customer talks with them in real time. When the call ends, they can pick a doubt she raised and turn it into the usual video.

It works in 11 languages: Hindi, Marathi, English, Gujarati, Tamil, Telugu, Kannada, Bengali, Malayalam, Punjabi and Odia.

## What Sarvam does

| Product | Its part |
| --- | --- |
| Saaras | Writes the owner's answer down, and times every word both of them say for the captions |
| Sarvam 105B | Thinks as the customer: what to doubt, when to give in, and the words for the post. It also puts an answer typed in English into her language |
| Sarvam Prism | Weighs every line she could say, for sense and for how real it sounds, and the best one is spoken. A rule can catch a made-up price; it can't catch a line that makes no sense |
| Dictate | Turns the owner's spoken words about the goods into a clean name and a price, so nobody has to type |
| Mayura | Carries the talk into a second Indian language under the captions, and the words of a dubbed video into its language, so a Marathi shop also reaches people who read Tamil. Sarvam 105B first writes the talk in plain English with the whole talk in view, because one short line of street speech on its own is easy to take the wrong way |
| Document AI | Reads the items and prices off a photo of the rate card, in any script, so the talk is about the owner's own goods and the price tag in the video is the real one |
| Content Studio | Dubs the finished talk into another language. The owner keeps their own voice, so a Hindi shop can speak Tamil to its buyers there. The app cuts the dub back into lines and writes its captions (`src/lib/dub.ts`) |
| Bulbul | Gives the customer her voice. With a voice model that takes stage directions, she acts the line: confused, cross, a laugh, a sigh (`src/lib/server/acting.ts`). It reads a typed answer aloud too |
| Token Factory | Once the video is ready, an open-weight model (`gemma4`) offers three other lines for the top of the video: trust, punchy and price. Tapping one changes the big letters and the words to post. It also says, in one line, what convinced the customer, and gives two doubts tomorrow's customer could bring. Tapping one of those starts the next talk with that doubt (`src/lib/server/coach.ts`) |
| Voice Agents | A live call. The owner takes a call from a doubtful customer and talks freely, and she can cut in. What was said shows as it happens. After the call, a doubt she raised can become today's video (`src/lib/call.ts`) |
| Cowork, with Managed Agents | Plans the owner's week. A managed agent looks up the festivals, wedding season and weather ahead, then plans seven videos for these goods around them, one doubt a day, and says what the week is built on. The owner can answer back in their own words ("my shop is shut on Sunday"), and the same agent session changes that plan (`src/lib/server/planner.ts`, `src/app/api/week/route.ts`) |
| Cowork, as an app | Reminds the owner every morning. Shutter is a connector Cowork can add by its address, with no sign-in (`src/app/api/mcp/route.ts`). A Cowork agent asks it for today's customer doubt and three openings for the video, or for a week of posts, and sends the owner a link that opens Shutter with the shop already filled in. The skill for that agent is in `cowork/SKILL.md` |


### The week planner agent

The agent lives in code as an `AgentSpec` (`src/lib/server/planner.ts`): its instructions, `sarvam-105b` as the model, web search as its only tool, and the shape of its answer. With `SARVAM_MANAGED_AGENTS_API_KEY` set, the server creates it, saves a version and deploys it on the first run, and does so again whenever the spec changes. Nothing has to be clicked in a dashboard.

- The page shows each step as it happens, because `/api/week` passes the agent's events on as lines of JSON.
- The session's id goes to the phone signed, so only the phone that asked for a plan can change it.
- A festival is shown on a day only if the agent looked it up in that session and it falls within three weeks of that day, because a date from memory can be wrong.

### Set up Cowork

1. In [Sarvam Cowork](https://indus.sarvam.ai/indus), open **Connectors** and press **Add Custom MCP**.
2. Paste `https://shutter-dukaan.vercel.app/api/mcp` and pick **No sign-in**. Opening that address in a browser shows the connector and its three tools.
3. Open the **Custom** tab. From the **⋯** menu on Shutter, press **Check** (it should find three tools) and turn on **Use in my chats**. Cowork can say "Couldn't save the MCP server" after 30 seconds and still have saved it, so look here before adding it again.
4. Open **Agents**, press **Create agent** and describe it with the instructions in [`cowork/agent-prompt.md`](cowork/agent-prompt.md). The builder attaches the Shutter connector by itself. `cowork/SKILL.md` can be added as a skill.
5. Open **Scheduled tasks**, press **New task**, pick that agent, set 9 AM every day and paste the reminder from the same file. **Run now** tries it once, and the answer lands in **Recent chats**.

The closed drawer under the form on the page, **Plan your week with Cowork**, lets the owner preview a week of videos: **Preview my 7-day plan** asks the week planner, a Sarvam Managed Agent, for seven dated videos, and the box under the plan takes a change in the owner's own words. **Use this today** on any day starts the talk with that day's doubt. If the agent isn't set up or can't answer, the plan comes from the connector instead, without dates or festivals. For the daily reminder, the owner picks a time (8 AM, 9 AM, 11 AM or 7 PM) and where it should come (Email, Slack or Cowork), and the reminder changes to match, with the shop filled in. The drawer also has the connector address, ready to copy, and a **Download Cowork Skill** button that saves `shutter-cowork-skill.md`. **Test Cowork connector** talks to the connector the way Cowork does (`initialize`, then `tools/list`) and shows the tools it finds, so anyone can check the connector from the page.

| Tool | What it gives the agent |
| --- | --- |
| `get_daily_doubt` | Today's customer doubt, three openings (trust, punchy, price) and the Shutter link |
| `generate_weekly_reel_plan` | Seven days, each with a different customer objection, an angle and the Shutter link |
| `get_shutter_link` | The Shutter link, filled in with the goods, the price and the language |

## The shop in 3D

The owner stands behind the counter of a small Indian shop, the way a game would show it. It is drawn live in the browser with three.js, and the same scene goes into the saved MP4.

- **She listens.** While the owner records, she leans in, nods when a word is stressed and tilts her head when they stop. The fairy lights over the counter carry the last second of their voice (`src/lib/world/actor.ts`, `world.ts`).
- **Her lips follow the words, not just the loudness.** One small table covers nine Indian scripts and Latin, because those scripts share a layout in Unicode (`src/lib/world/lips.ts`).
- **It suits the phone.** The shop's surroundings are pictures thrown back onto simple shapes, so only the customer is heavy. The page watches how long each picture takes and gives up size and shadows before smoothness (`src/lib/world/pace.ts`). Where there is no WebGL 2, very little memory or data saving is on, the hand-drawn shop takes over. `?3d=0` shows it anywhere.

Where the pictures and shapes come from is in [`src/lib/world/shop/README.md`](src/lib/world/shop/README.md).

## How it stays honest

- The model must name the words it doubts, and the server checks that the owner really said them (`src/lib/grounding.ts`).
- The customer never praises the shop and never says a price nobody mentioned. A price comes only from the owner or their rate card, and an unclear one ("40/70") is left out.
- In a loud shop words get lost. The app measures how far the voice stands above the room, says so when it is too little, and turns the room down in the video's sound (`src/lib/noise.ts`).
- The video marks the customer as an AI voice, and a dubbed video as dubbed with AI voices. When an answer was typed, it says "AI voices", because both sides are read out. That voice is a man's for now.
- The finished talk is a sample, and the page says so. The shop is made up and its two answers were written for it. The customer's lines, the headline and the words to post came out of the live app (`src/lib/sample.ts`).
- A dub copies the voice in the talk, so the page asks owners to do it only with their own.

## Run it

```sh
npm install
cp .env.example .env.local   # add your Sarvam key
npm run dev
```

Without a key: `npm run mock:sarvam` in one terminal, then `SARVAM_API_KEY=test SARVAM_BASE_URL=http://localhost:4010 npm run dev` in another.

`npm test` checks the quote check, the choice of her line, typed answers, the finished sample, spoken goods, rate card prices, the signed talk, the translated lines, caption timing, cutting up a dub, sound clean-up in a loud room, the customer's movements and lips in 3D, and the Cowork connector.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/lib/server` | The customer's thinking, the Sarvam calls, the signed talk and the daily limit |
| `src/lib/world` | The 3D shop and customer: her movements, her lips, the light and the speed control |
| `src/lib/scene` | The page's scene, the captions, the MP4 export and the drawn shop for phones without 3D |
| `src/lib/sound.ts` | The microphone and sound clean-up |
| `src/components/Shop.tsx` | The page the owner uses |
| `src/lib/sample.ts`, `src/app/api/sample` | The finished talk anyone can watch |
| `src/lib/call.ts` | The live call, through the Voice Agents browser SDK |
| `src/app/api/mcp/route.ts` | The Cowork connector, an MCP server with three tools |
| `cowork` | The Cowork skill and the agent setup |

## What is kept

The server keeps no talk, only a count of the day's customers. The talk travels with the phone, signed so it can't be edited. The owner's voice goes to Sarvam to be written down, and a typed answer goes there to be read aloud. A rate card photo is made smaller, loses its place and date, and goes to Sarvam to be read; the server doesn't keep it. For a dub, the sound of the whole talk goes to Sarvam, which keeps the finished files behind signed links; this server only passes them on. The photo of the goods and the finished video never leave the phone unless the owner shares them.

## License

MIT

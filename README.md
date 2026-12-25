# Shutter (शटर)

**Answer one doubtful customer by voice, get today's shop video.**

[Try it live](https://shutter-dukaan.vercel.app) on a phone or a laptop. No login.

![The Shutter home page: a red signboard, a box asking what you sell, and a doubtful customer looking in under a half-raised shutter](docs/shutter.jpg)

Small shop owners answer the same questions at the counter all day, yet many rarely post online. There's no time, and a script and a camera feel like work. In Shutter an AI customer does the asking. She speaks with real doubt, listens to the answer, and picks at the exact words the owner used. The two voices, live captions and a photo become a vertical video for Instagram and WhatsApp Status. No face, no script, no editing.

The name is the shop's shutter and the camera's: raise one and the other starts.

Built for the Sarvam Year-End Hackathon, December 2026. Track: Post More Online.

## How a talk works

1. The owner types or simply says what they sell ("cotton kurti, four hundred fifty") and raises the shutter. Or they add a photo of their rate card and pick an item, and the customer argues over its real price.
2. The customer asks the doubt that buyers of those goods really have.
3. The owner answers aloud, as they would at the counter.
4. The customer picks up the owner's own words and doubts them again.
5. After two answers she gives in. The phone builds the MP4 itself, with captions timed to each word, and offers a line to post with it.
6. A second row of captions carries the talk in English, or in any other of the languages below.

It works in 11 languages: Hindi, Marathi, English, Gujarati, Tamil, Telugu, Kannada, Bengali, Malayalam, Punjabi and Odia.

## What Sarvam does

| Product | Its part |
| --- | --- |
| Saaras | Writes the owner's answer down, and times every word both of them say for the captions |
| Sarvam 105B | Thinks as the customer: what to doubt, when to give in, and the words for the post |
| Prism | Weighs every line she could say, for sense and for how real it sounds, and the best one is spoken. A rule can catch a made-up price; it can't catch a line that makes no sense |
| Dictate | Turns the owner's spoken words about the goods into a clean name and a price, so nobody has to type |
| Mayura | Carries the talk into a second Indian language under the captions, and the words of a dubbed video into its language, so a Marathi shop also reaches people who read Tamil. Sarvam 105B first writes the talk in plain English with the whole talk in view, because one short line of street speech on its own is easy to take the wrong way |
| Document AI | Reads the items and prices off a photo of the rate card, in any script, so the talk is about the owner's own goods and the price tag in the video is the real one |
| Content Studio | Dubs the finished talk into another language. The owner keeps their own voice, so a Hindi shop can speak Tamil to its buyers there. The app cuts the dub back into lines and writes its captions (`src/lib/dub.ts`) |
| Bulbul | Gives the customer her voice. With a voice model that takes stage directions, she acts the line: confused, cross, a laugh, a sigh (`src/lib/server/acting.ts`) |

## How it stays honest

- The model must name the words it doubts, and the server checks that the owner really said them (`src/lib/grounding.ts`).
- The customer never praises the shop and never says a price nobody mentioned. A price comes only from the owner or their rate card, and an unclear one ("40/70") is left out.
- The video marks the customer as an AI voice, and a dubbed video as dubbed with AI voices.
- A dub copies the voice in the talk, so the page asks owners to do it only with their own.

## Run it

```sh
npm install
cp .env.example .env.local   # add your Sarvam key
npm run dev
```

Without a key: `npm run mock:sarvam` in one terminal, then `SARVAM_API_KEY=test SARVAM_BASE_URL=http://localhost:4010 npm run dev` in another.

`npm test` checks the quote check, the choice of her line, spoken goods, rate card prices, the signed talk, the translated lines, caption timing, cutting up a dub and sound clean-up.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/lib/server` | The customer's thinking, the Sarvam calls, the signed talk and the daily limit |
| `src/lib/scene` | The drawn shop and customer, the captions and the MP4 export |
| `src/lib/sound.ts` | The microphone and sound clean-up |
| `src/components/Shop.tsx` | The page the owner uses |

## What is kept

The server keeps no talk, only a count of the day's customers. The talk travels with the phone, signed so it can't be edited. The owner's voice goes to Sarvam to be written down. A rate card photo is made smaller, loses its place and date, and goes to Sarvam to be read; the server doesn't keep it. For a dub, the sound of the whole talk goes to Sarvam, which keeps the finished files behind signed links; this server only passes them on. The photo of the goods and the finished video never leave the phone unless the owner shares them.

## License

MIT

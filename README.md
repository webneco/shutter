<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/banner-dark.svg">
  <img src="docs/img/banner-light.svg" alt="Shutter. Answer one customer by voice, get today&#x27;s shop video." width="100%">
</picture>

# Shutter (शटर)

**Answer one doubtful customer by voice, get today's shop video.**

[**Try it live**](https://shutter-dukaan.vercel.app) · [**Watch a finished talk**](https://shutter-dukaan.vercel.app/?sample=1) · no login, no microphone needed

![The Shutter home page: the line Answer one customer, get today's video, one box asking what you sell, one big button Raise the shutter, and a 3D shop where today's customer says which language she speaks](docs/shutter.jpg)

Built for the Sarvam Year-End Hackathon, December 2026. Track: **Post More Online**.

## The New Year resolution it keeps

"This year I'll post about my shop" is easy to promise and hard to keep from behind a counter. In a [2026 study of 60 small firms in Navi Mumbai](https://www.irejournals.com/paperhtml/1725506/1725506.html), 42 never or rarely posted online, and 25 named time as their main problem.

Yet the owner does the hard part all day: answering doubtful customers. Shutter turns one of those answers into the day's post, and then helps with the next day.

- **Today:** two spoken answers become a finished video. No script, no face, no editing.
- **Tomorrow:** after each video, two new doubts wait for the next customer to bring.
- **This week:** an agent plans seven videos around the festivals, wedding season and weather ahead, and Cowork can send each morning's doubt.
- **All year:** under **My week**, the owner promises 3, 5 or 7 days a week, and a row of seven small shutters shows which days they posted. Sharing a video raises the day's shutter.

<img src="docs/promise.webp" width="448" alt="My New Year promise with three choices, 3 days, 5 days and every day. Under them seven small shutters from Monday to Sunday; the ones that are up are lit, and a line counts the days posted this week">

## What is new

Video tools for shops tend to hand the owner an empty script box, or write the script and read it out themselves. Shutter turns that round. The AI is the customer, and the owner is the one who knows.

She asks the practical things buyers of those goods need to know before they pay: whether it suits daily use, how to look after it, what happens if the size is wrong. Then she listens, and picks at the exact words the owner used. So the video is an argument the owner wins in their own voice, not an advert. A search on 25 December 2026 of 989 public GitHub repositories that mention Sarvam, by name, description and README, found none that joins these four: a customer who argues back, the owner's real voice, a finished video, and Indian languages.

## Try it in one minute

1. Open [the finished talk](https://shutter-dukaan.vercel.app/?sample=1) and press play. That is the kind of video an owner gets.
2. Press **Try it with what you sell**, tap **Sarees** and press **Raise the shutter**. The customer walks in and asks her first doubt.
3. Answer her twice. Speak, or press **Type**. English is fine: she hears it in her own language.
4. Press **Make the video**. The phone or laptop builds the MP4 itself, ready to share or save.

Every screen has one big button. The rest is one tap away: a photo, the shop's name, other headlines, captions and dubs sit along the edge of the video, and the promise, the seven-day plan and the morning reminder live under **My week**.

| She asks, you type | Or you speak, and she picks at your words | The talk is a video | What people see |
| --- | --- | --- | --- |
| ![The customer asks in Hindi whether the anklets will turn black, and the owner types an answer](docs/type.webp) | ![The page shows the answer it heard, and the customer asks what follows from those same words](docs/answer.webp) | ![The finished video with a play button and the button Make the video](docs/video-ready.webp) | ![A frame of the finished talk with a painted headline, Hindi captions and English captions](docs/finished-talk.webp) |

It works in 11 languages: Hindi, Marathi, English, Gujarati, Tamil, Telugu, Kannada, Bengali, Malayalam, Punjabi and Odia.

On a phone it behaves like an app: **My week** offers to put it on the home screen, it opens there without a browser bar, and Back closes what is open instead of leaving. The layout fits phones held upright or sideways, tablets and laptops.

## How it works

```mermaid
flowchart LR
  plan["The week ahead<br/><b>Cowork</b>"] --> doubt
  goods["The goods and price<br/><b>Dictate</b><br/><b>Document AI</b>"] --> doubt
  call["A live call<br/><b>Voice Agents</b>"] --> doubt
  doubt["She doubts<br/><b>Sarvam 105B</b> writes<br/><b>Sarvam Prism</b> picks<br/><b>Bulbul</b> speaks"] --> answer
  answer["The owner answers<br/><b>Saaras</b> writes it down"] -- "again" --> doubt
  answer --> video["The video<br/>built on the phone"]
  video --> hooks["Openings, and<br/>tomorrow's doubts<br/><b>Token Factory</b>"]
  video --> reach["More languages<br/><b>Mayura</b><br/><b>Content Studio</b>"]
  video ~~~ room[" "]
  style room fill:none,stroke:none
```

| Sarvam product | Its part | Where |
| --- | --- | --- |
| Sarvam 105B | Thinks as the customer, writes the post, and puts an answer typed in English letters ("bill par likh doonga") into her script. It also picks which of seven 3D shops suits the goods | [`customer.ts`](src/lib/server/customer.ts), [`shop.ts`](src/lib/server/shop.ts) |
| Sarvam Prism | Weighs every line and headline for sense, so the best one is used. When English is typed, it keeps the one of three tries that still says the same. A rule catches a made-up price; it can't catch a line that makes no sense | [`customer.ts`](src/lib/server/customer.ts) |
| Bulbul | Her voice, acted with stage directions: confused, cross, a laugh, a sigh. It also reads a typed answer aloud | [`acting.ts`](src/lib/server/acting.ts) |
| Saaras | Writes the owner's answer down, and times both voices for the captions | [`sarvam.ts`](src/lib/server/sarvam.ts) |
| Dictate | Turns "cotton kurti, four hundred fifty" into a name and a price | [`sarvam.ts`](src/lib/server/sarvam.ts) |
| Document AI | Reads goods and prices off a photo of the rate card, so she argues over the real price | [`sarvam.ts`](src/lib/server/sarvam.ts) |
| Mayura | Puts a typed English answer into her language, and makes the captions in a second language. For both, Sarvam 105B first writes plain English with the whole talk in view, because one short line of counter speech is easy to take wrongly | [`sarvam.ts`](src/lib/server/sarvam.ts) |
| Content Studio | Dubs the talk into another language in the owner's own voice | [`dub.ts`](src/lib/dub.ts) |
| Token Factory | An open-weight model offers three openings, says what convinced her, and gives two doubts for tomorrow | [`coach.ts`](src/lib/server/coach.ts) |
| Voice Agents | A live call with a customer who can cut in. A doubt she raised can become today's video | [`call.ts`](src/lib/call.ts) |
| Cowork, with Managed Agents | Plans the week, changes the plan when the owner answers back, and sends the morning reminder through Shutter's own connector. [Setup and details](cowork/README.md) | [`planner.ts`](src/lib/server/planner.ts), [`api/mcp`](src/app/api/mcp/route.ts) |

The 3D shop is drawn live in the browser and goes into the video too. It fills with what the owner sells: name sarees, laddoos or phone repair, and the shelves, paint and awning change. She leans in while the owner speaks, and her lips follow the words in nine Indian scripts. Phones without 3D get a drawn shop. [More on the shop](docs/3d-shop.md).

![The same customer in six shops: clothes, jewellery, sweets, phones, tea and snacks, and bags and shoes](docs/shops.webp)

## How it stays honest

- **She only doubts what was said.** The model must name the owner's words it picks at, and the server checks that they were really said ([`grounding.ts`](src/lib/grounding.ts)).
- **No made-up prices or praise.** A price comes only from the owner or the rate card.
- **The page shows what it heard.** A word lost in a loud shop can be said again before it reaches the video.
- **The headline is checked for spelling** before it goes on the video in big letters ([`spelling.ts`](src/lib/spelling.ts)).
- **AI voices are marked** on every video. A dub copies the owner's voice, so the page asks people to use only their own.

## What was tested

Times are from the live site on a laptop, on 27 December 2026 unless a row says otherwise.

| What | Result |
| --- | --- |
| Her first question | 3.2 to 9.6 seconds in nine talks on 29 December, two or three at a time, half of them under 4.5 |
| Her reply to an answer | 2.0 to 5.1 seconds, 8 spoken answers; 3.8 to 6.6 seconds for nine typed ones on 29 December |
| English typed in 10 languages | On 28 December, 20 short answers, two in each language, all became real sentences. Put back into English, all 20 kept their meaning. An earlier test that day had 16 of 18 right: coffee beans "roasted every morning" were also eaten in Telugu, and both that and an umbrella in the wind are right now. Each answer took 1.7 to 12.8 seconds, half of them under 5.3, and the slow ones waited for the voice. No native speaker has checked them yet |
| A 7-day plan | 30 to 50 seconds, and 7 to 12 for a change to it |
| A dub into another language | 67 and 72 seconds, 2 dubs on 25 December |
| Hearing in a loud shop | At 10 dB above the noise, every word that was right in a quiet room was still right. At 5 dB words go wrong. Computer-made voices and noise |
| Spelling of the headline | In one talk about sarees, 7 of 14 headlines had a misspelt word before the spelling check, and none of 14 after it |
| Picking the shop | 70 kinds of goods typed in several Indian languages and English, on 29 December: Sarvam 105B named the right shop for 66 in about a quarter of a second, and the other 4 got the general store. Those 4 were then added to its list, and the live site gets them right |
| The code | 125 automated tests |

**On a real phone.** On 27 December a tester used the live site on an Android phone, finished a talk, saved the video and called it "very easy and interactive". They got stuck once: they tapped **Not right? Say it again** although the page had heard them correctly, and landed back on the old question. Now that note is smaller, **Answer** is the clear next step, and Shutter asks before it goes back. The page was made simpler on 29 December, after that test.

## Limits

- Not tested yet: a busy shop at rush hour, and a rate card photographed in a real shop.
- A typed answer is read in a man's voice for now.
- A short typed answer can change its meaning on the way into another language. The page shows what she was told, so check it before the video.
- The finished talk is a sample. Its shop is made up and its two answers were written for it; the customer's lines, the headline and the post came out of the live app.
- All visitors share a daily limit of 200 talks and 6 dubs.

## Privacy

The server keeps no talk, only a count of the day's customers. The talk travels with the phone, signed so it can't be edited. What the owner says, types or photographs for a rate card goes to Sarvam to be read, and isn't kept here. For a dub, Sarvam keeps the finished files behind signed links. The photo of the goods and the video never leave the phone unless the owner shares them. The days they posted are kept in that browser only.

## Run it

```sh
npm install
cp .env.example .env.local   # add your Sarvam key
npm run dev
```

Without a key: `npm run mock:sarvam` in one terminal, then `SARVAM_API_KEY=test SARVAM_BASE_URL=http://localhost:4010 npm run dev` in another. `npm test` runs the tests.

Next.js and TypeScript. The talk and the video are in [`Shop.tsx`](src/components/Shop.tsx), My week in [`Week.tsx`](src/components/Week.tsx), the customer's thinking is in [`src/lib/server`](src/lib/server), the MP4 and captions in [`src/lib/scene`](src/lib/scene), and the 3D shop in [`src/lib/world`](src/lib/world).

## License

MIT

---

If Shutter is useful to you, please give this repo a star. It helps other people find it.

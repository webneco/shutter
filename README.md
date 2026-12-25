# Shutter (शटर)

**A doubtful customer walks into your shop. You answer, and the talk becomes today's post.**

Small shop owners answer the same questions at the counter all day, yet most rarely post online: there's no time, and a script and a camera feel like work. Here an AI customer does the asking. It speaks with real doubt, listens to the owner's answer, and picks at the exact words he used. The two voices, live captions and a photo become a vertical video for Instagram and WhatsApp Status. No face, no script, no editing.

The name is the shop's shutter and the camera's: raise one and the other starts.

Live: https://shutter-dukaan.vercel.app

Built for the Sarvam Year-End Hackathon, December 2026. Track: Post More Online.

## How a talk works

1. The owner says what he sells and raises the shutter.
2. **Sarvam 105B** writes the doubt customers of those goods really have. **Bulbul** speaks it.
3. The owner answers aloud. **Saaras** writes the answer down with the time of every word.
4. Sarvam 105B must name the words it doubts. The server checks that the owner really said them (`src/lib/grounding.ts`) before the customer throws them back.
5. After two answers the customer gives in. The phone builds the MP4 itself, with captions timed to each word.

The customer never praises the shop, never says a price nobody mentioned, and is marked "AI voice" on the video.

## Run it

```sh
npm install
cp .env.example .env.local   # add your Sarvam key
npm run dev
```

Without a key: `npm run mock:sarvam` in one terminal, then `SARVAM_API_KEY=test SARVAM_BASE_URL=http://localhost:4010 npm run dev` in another.

`npm test` checks the quote check, the signed talk, caption timing and sound clean-up.

## What is kept

Nothing on our server. The talk travels with the phone, signed so it can't be edited. The owner's answer goes to Sarvam to be written down. The photo and the finished video never leave the phone unless the owner shares them.

## License

MIT

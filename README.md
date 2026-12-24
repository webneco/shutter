# Haal Chaal (हाल चाल)

Haal Chaal turns your parent's voice note into a short spoken brief, so you know what to ask before you ring home.

People who live away from home put off calling because they run out of things to say. The answers are often already in the family's voice notes, played once and forgotten. Your parent changes nothing. They send a note the way they always do, in their own language, and you hear up to three things to ask, in yours.

Built for the Sarvam Year-End Hackathon, 25 to 30 December 2026. This is work in progress.

## How it works

1. The browser opens the note and cuts it at pauses into pieces under 30 seconds.
2. **Saaras** writes down each piece and gives the time of every word.
3. **Sarvam 105B** suggests up to three things to ask, each with the parent's exact words.
4. The server looks for those words in the transcript. If they aren't there, the item is dropped.
5. **Bulbul** speaks the brief. After each line you hear your parent's own voice saying the words it came from.

A note can be in any of the 22 Indian languages Saaras hears, or English. The brief can be spoken in Hindi, English, Marathi, Bengali, Gujarati, Kannada, Malayalam, Odia, Punjabi, Tamil or Telugu.

## Privacy

- The app has no login and no database. The recording, transcript and brief live in the open page and clear when it closes.
- Audio and text go to Sarvam to be processed. Sarvam's own data settings decide how long it keeps them, so set your workspace's Model API policy to no retention before using real notes.
- Transcripts are never written to the server's logs.
- The person who recorded the note should know and agree. The app asks before it starts.

## Run it

You need Node 20.9 or newer and a key from [Indus](https://indus.sarvam.ai).

```bash
npm install
cp .env.example .env.local   # add your SARVAM_API_KEY
npm run dev
```

To try the flow without a key, run `npm run mock:sarvam` in a second terminal, then set `SARVAM_BASE_URL=http://localhost:4010` and any value for `SARVAM_API_KEY`. The mock returns an invented family's note, whatever you upload.

```bash
npm test           # quote checking, audio splitting, request proofs, daily limit
npm run typecheck
```

## Where things are

| Path | What it does |
| --- | --- |
| `src/lib/grounding.ts` | Decides whether a quote is really in the note |
| `src/lib/audio.ts` | Cuts notes at pauses and lifts out the parent's words |
| `src/lib/pipeline.ts` | Runs the steps in the browser and orders the brief |
| `src/lib/server/sarvam.ts` | The three Sarvam calls |
| `src/lib/server/budget.ts` | Caps what the public link can spend in a day |
| `src/lib/server/proof.ts` | Stops the public link being used as a free Sarvam proxy |

## Licence

MIT

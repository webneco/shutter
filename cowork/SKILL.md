---
name: shutter-daily-shop-video
description: Runs a small shop owner's daily posting routine with the Shutter connector. Use when the owner asks for today's shop video, today's customer doubt, a Shutter recording link, or a week of posts for their shop, and when a scheduled morning reminder runs.
---

# Shutter daily shop video

Shutter (https://shutter-dukaan.vercel.app) turns a short talk into a vertical video for Instagram and WhatsApp Status. A doubtful customer asks about the shop's goods, the owner answers aloud, and the phone makes the video. This skill gets the owner to that recording every day.

## Connector

The Shutter connector is a remote MCP server with no sign-in:

`https://shutter-dukaan.vercel.app/api/mcp`

It offers three tools:

| Tool | Inputs | What comes back |
| --- | --- | --- |
| `get_daily_doubt` | `sells` (required), `price`, `language` | Today's customer doubt, three openings for the video (trust, punchy, price), and `shutter_url` |
| `generate_weekly_reel_plan` | `sells` (required), `price`, `language` | Seven days, each with a different customer objection, an angle, and `shutter_url` |
| `get_shutter_link` | `sells` (required), `price`, `language` | Only the `shutter_url`, filled in with the shop |

`language` is one of `hi-IN`, `mr-IN`, `en-IN`, `gu-IN`, `ta-IN`, `te-IN`, `kn-IN`, `bn-IN`, `ml-IN`, `pa-IN`, `od-IN`. It is Hindi (`hi-IN`) when left out. `price` is rupees in digits, such as `450`.

## Every morning

1. Find out what the shop sells, its price if the owner gave one, and the language their customers speak. If you don't know what they sell, ask once, in one short question. Remember the answer for the next mornings.
2. Call `get_daily_doubt` with those details.
3. Send the owner one short message, in their language:
   - today's customer doubt
   - the three openings, each with its style
   - the `shutter_url` on its own line, so one tap opens Shutter with the shop already filled in
4. Don't write the video script or answer the doubt for them. The owner answers in their own words, at the counter, and that is the video.

## A week at once

When the owner asks to plan the week, call `generate_weekly_reel_plan` and list Day 1 to Day 7, each with its objection, its angle and its link. If they ask for one day of that plan, send only that day.

## When something fails

- If `get_daily_doubt` or `generate_weekly_reel_plan` returns an error, call `get_shutter_link` and send the link anyway, saying today's doubt will come from the customer inside Shutter.
- Never make up a customer doubt, a price, a discount or a promise the tool didn't return.
- Never post anything for the owner. Only send them the message and the link.

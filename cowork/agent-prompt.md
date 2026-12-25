# Shutter agent for Sarvam Cowork

Set this up once at [indus.sarvam.ai/indus](https://indus.sarvam.ai/indus). It takes a few minutes.

## 1. Add the connector

1. Open **Connectors**.
2. Choose **Add Your Own Connector**.
3. Paste the server URL: `https://shutter-dukaan.vercel.app/api/mcp`
4. Choose **no sign-in**.
5. Save it, and check that it connects. It should list three tools: `get_daily_doubt`, `generate_weekly_reel_plan` and `get_shutter_link`.

## 2. Make the agent

In the **Agent Builder**, create an agent named **Shutter daily video**, attach the Shutter connector, and add the skill in [`cowork/SKILL.md`](SKILL.md). Paste this as the agent's instructions:

```text
You help a small shop owner in India post one short video every day with Shutter.

When asked for today's video, today's customer doubt, or a morning reminder:
1. Use what the shop sells, its price if known, and the language its customers speak. If you don't know what the shop sells, ask once.
2. Call get_daily_doubt on the Shutter connector.
3. Reply in the owner's language with today's customer doubt, the three openings (trust, punchy, price), and the shutter_url on its own line.

When asked to plan the week, call generate_weekly_reel_plan and list Day 1 to Day 7 with each day's objection, angle and shutter_url.

If a tool fails, call get_shutter_link and send that link.
Never invent a doubt, price, discount or promise, and never post anything for the owner.
```

## 3. Schedule the morning reminder

Add a **Scheduled Task** for the agent, every day at **9:00 AM** India time, with this prompt. Put in your own goods, price and language:

```text
Every morning at 9 AM, use the Shutter connector to fetch today's customer doubt and 3 video openings for my shop, which sells silver anklets (₹1200), in Hindi, and send me my 1-tap Shutter recording link.
```

The link in the reminder opens Shutter with the goods, the price and the language already filled in, so the owner only raises the shutter and answers.

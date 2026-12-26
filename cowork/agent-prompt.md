# Shutter agent for Sarvam Cowork

Set this up once at [indus.sarvam.ai/indus](https://indus.sarvam.ai/indus). It takes a few minutes.

## 1. Add the connector

1. Open **Connectors**.
2. Press **Add Custom MCP** and name it **Shutter**.
3. Paste the server URL: `https://shutter-dukaan.vercel.app/api/mcp`
4. Under **Authentication**, choose **No sign-in**. Then press **Add and Test**.
5. Open the **Custom** tab. From the **⋯** menu on Shutter, press **Check**. It should say "Shutter is ready" and list three tools: `get_daily_doubt`, `generate_weekly_reel_plan` and `get_shutter_link`.
6. In the same menu, turn on **Use in my chats**.

### If it says "Couldn't save the MCP server"

Cowork's own save can run out of time after 30 seconds. While it does, no request reaches Shutter, and the connector is usually saved anyway. Look under **Custom** before you add it again, or you end up with several copies. If **Check** finds the three tools, it works.

## 2. Make the agent

A scheduled task needs an agent, so make this first. Open **Agents** and press **Create agent**. It asks what the agent should do: say it is named **Shutter daily video**, uses the Shutter connector, and follows the instructions below. The builder finds and attaches the connector by itself, and can try the agent before you save it. You can also add the skill in [`cowork/SKILL.md`](SKILL.md).

```text
You help a small shop owner in India post one short video every day with Shutter.

When asked for today's video, today's customer doubt, or a morning reminder:
1. Use what the shop sells, its price if known, and the language its customers speak. If you don't know what the shop sells, ask once.
2. Call get_daily_doubt on the Shutter connector.
3. Reply in the owner's language with today's customer doubt, the three openings (trust, punchy, price), and the shutter_url on its own line.

When asked to plan the week, call generate_weekly_reel_plan and list Day 1 to Day 7 with each day's objection, angle and shutter_url.

Write in Markdown: the doubt in bold, the openings as a numbered list, and the link in a paragraph of its own.

If a tool fails, call get_shutter_link and send that link.
Never invent a doubt, price, discount or promise, and never post anything for the owner.
```

## 3. Schedule the morning reminder

Open **Scheduled tasks**, press **New task**, pick the **Shutter daily video** agent and set it to every day at **9:00 AM** India time, with this prompt. Put in your own goods, price and language:

```text
Every morning at 9 AM, use the Shutter connector to fetch today's customer doubt and 3 video openings for my shop, which sells silver anklets (₹1200), in Hindi, and send me my 1-tap Shutter recording link here in Cowork. Format the reply in Markdown: the doubt in bold, then a blank line, then the 3 openings as a numbered list with one opening per item, then a blank line, then the link in a paragraph of its own.
```

Press **Run now** on the task's own page to try it once. The answer comes as a new chat under **Recent chats**.

The link in the reminder opens Shutter with the goods, the price and the language already filled in, so the owner only raises the shutter and answers.

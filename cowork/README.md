# Shutter and Cowork

Cowork keeps the owner posting after the first day. A Sarvam Managed Agent plans the week on Shutter's own page, and a Cowork agent sends the day's customer doubt every morning.

## The week planner agent

The agent lives in code as an `AgentSpec` (`src/lib/server/planner.ts`): its instructions, `sarvam-105b` as the model, web search as its only tool, and the shape of its answer. With `SARVAM_MANAGED_AGENTS_API_KEY` set, the server creates it, saves a version and deploys it on the first run, and does so again whenever the spec changes. Nothing has to be clicked in a dashboard.

- The page shows each step as it happens, because `/api/week` passes the agent's events on as lines of JSON.
- The session's id goes to the phone signed, so only the phone that asked for a plan can change it.
- A festival is shown on a day only if the agent looked it up in that session and it falls within three weeks of that day, because a date from memory can be wrong.

## Set up the morning reminder

1. In [Sarvam Cowork](https://indus.sarvam.ai/indus), open **Connectors** and press **Add Custom MCP**.
2. Paste `https://shutter-dukaan.vercel.app/api/mcp` and pick **No sign-in**. Opening that address in a browser shows the connector and its three tools.
3. Open the **Custom** tab. From the **⋯** menu on Shutter, press **Check** (it should find three tools) and turn on **Use in my chats**. Cowork can say "Couldn't save the MCP server" after 30 seconds and still have saved it, so look here before adding it again.
4. Open **Agents**, press **Create agent** and describe it with the instructions in [`agent-prompt.md`](agent-prompt.md). The builder attaches the Shutter connector by itself. `SKILL.md` can be added as a skill.
5. Open **Scheduled tasks**, press **New task**, pick that agent, set 9 AM every day and paste the reminder from the same file. **Run now** tries it once, and the answer lands in **Recent chats**.

## On the page

The closed drawer under the form on the page, **Plan your week with Cowork**, lets the owner preview a week of videos: **Preview my 7-day plan** asks the week planner, a Sarvam Managed Agent, for seven dated videos, and the box under the plan takes a change in the owner's own words. **Use this today** on any day starts the talk with that day's doubt. If the agent isn't set up or can't answer, the plan comes from the connector instead, without dates or festivals. For the daily reminder, the owner picks a time (8 AM, 9 AM, 11 AM or 7 PM) and where it should come (Email, Slack or Cowork), and the reminder changes to match, with the shop filled in. The drawer also has the connector address, ready to copy, and a **Download Cowork Skill** button that saves `shutter-cowork-skill.md`. **Test Cowork connector** talks to the connector the way Cowork does (`initialize`, then `tools/list`) and shows the tools it finds, so anyone can check the connector from the page.

## The connector's tools

| Tool | What it gives the agent |
| --- | --- |
| `get_daily_doubt` | Today's customer doubt, three openings (trust, punchy, price) and the Shutter link |
| `generate_weekly_reel_plan` | Seven days, each with a different customer objection, an angle and the Shutter link |
| `get_shutter_link` | The Shutter link, filled in with the goods, the price and the language |

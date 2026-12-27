import type { SarvamManagedAgents } from "@sarvam/managed-agents";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "../src/app/api/week/route";
import { WEEK_PLANNER, firstMessage, planWeek, readWeek, weekDates } from "../src/lib/server/planner";
import { openWeek, sealWeek, type WeekState } from "../src/lib/server/state";
import { readLines } from "../src/lib/week";

const shop = { sells: "चांदी की पायल", price: "1200", language: "hi-IN" as const };
const dates = weekDates(new Date("2026-12-27T04:00:00Z"));
const doubts = ["काली तो नहीं पड़ेगी?", "असली चांदी है ना?", "घुंघरू टूट गया तो?", "इतना हल्का क्यों है?", "बिल मिलेगा क्या?", "बच्ची को चुभेगी तो नहीं?", "वापस लोगे क्या?"];
const draft = { note: "ये हफ़्ता लोहड़ी के लिए है।", days: doubts.map((objection, i) => ({ objection, angle: "सीधा जवाब दो।", occasion: i > 4 ? "लोहड़ी" : "", occasion_date: i > 4 ? "2027-01-13" : "" })) };

const post = (body: unknown) => POST(new Request("http://localhost/api/week", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => vi.stubEnv("SARVAM_API_KEY", "test"));
afterEach(() => vi.unstubAllEnvs());

/** Stands in for the agent: sends these events, then ends with this answer. */
function fakeAgent(events: unknown[], finalOutput: unknown) {
  const run = vi.fn(async (...call: unknown[]) => {
    void call;
    return {
      completed: Promise.resolve(),
      finalOutput,
      conversationId: "session-1",
      async *[Symbol.asyncIterator]() {
        yield* events;
      },
    };
  });
  return { agent: { agents: { run } } as unknown as SarvamManagedAgents, run };
}

const searchEvents = [
  { type: "run_item_stream_event", name: "tool_called", item: { kind: "tool_called", callId: "c1", name: "web_search", arguments: {} } },
  { type: "run_item_stream_event", name: "tool_output", item: { kind: "tool_output", callId: "c1", output: "" } },
];

describe("the week planner", () => {
  it("plans from today in India, and tells the agent the dates", () => {
    expect(dates).toEqual(["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    // Past midnight in India, it is still the evening before in UTC.
    expect(weekDates(new Date("2026-12-27T19:00:00Z"))[0]).toBe("2026-12-28");
    const message = firstMessage(shop, dates);
    expect(message).toContain("Goods: चांदी की पायल, 1200 rupees");
    expect(message).toContain("Day 1: Sunday");
    expect(message).toContain("Language: Hindi");
  });

  it("is an agent with only web search", () => {
    const settings = WEEK_PLANNER.toSettings() as { model?: string; builtin_tools?: Record<string, unknown>; output_schema?: unknown };
    expect(settings.model).toBe("sarvam-105b");
    expect(settings.builtin_tools?.web_search).toBeTruthy();
    expect(settings.builtin_tools?.sandbox).toBe(false);
    expect(settings.output_schema).toBeTruthy();
  });

  it("puts a date on each day, and shows a festival only after a search", () => {
    expect(readWeek(draft, shop, dates, true)?.days[6]).toEqual({ day: 7, date: "2027-01-02", objection: "वापस लोगे क्या?", angle: "सीधा जवाब दो।", occasion: "लोहड़ी" });
    expect(readWeek(draft, shop, dates, false)?.days[6]?.occasion).toBe("");
  });

  it("drops a festival that is over, far off or has no date, and tidies the question", () => {
    const with6 = (occasion_date: string) => readWeek({ note: "ये हफ़्ता,,,", days: draft.days.map((d, i) => (i === 6 ? { ...d, objection: "वापस लोगे क्या।", occasion_date } : d)) }, shop, dates, true);
    expect(with6("2026-12-25")?.days[6]?.occasion).toBe("");
    expect(with6("2027-03-22")?.days[6]?.occasion).toBe("");
    expect(with6("")?.days[6]?.occasion).toBe("");
    expect(with6("2027-01-02")?.days[6]).toMatchObject({ occasion: "लोहड़ी", objection: "वापस लोगे क्या?" });
    expect(with6("")?.note).toBe("ये हफ़्ता");
  });

  it("refuses a week with a repeated doubt, a missing day or the wrong script", () => {
    const changed = (i: number, objection: string) => ({ ...draft, days: draft.days.map((d, j) => (j === i ? { ...d, objection } : d)) });
    expect(readWeek(changed(3, doubts[0]!), shop, dates, true)).toBeNull();
    expect(readWeek(changed(3, "Is this real silver?"), shop, dates, true)).toBeNull();
    expect(readWeek({ ...draft, days: draft.days.slice(1) }, shop, dates, true)).toBeNull();
  });

  it("reports the search and the writing, and signs the session", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T10:00:00+05:30") });
    const { agent } = fakeAgent(searchEvents, draft);
    const steps: string[] = [];
    const plan = await planWeek(agent, { shop }, (step) => steps.push(step), new AbortController().signal);
    expect(steps).toEqual(["search", "search", "write"]);
    expect(plan.days[6]?.occasion).toBe("लोहड़ी");
    expect(openWeek(plan.state)).toMatchObject({ session: "session-1", shop, dates, searched: true });
    vi.useRealTimers();
  });

  it("changes the plan in the same session and keeps its dates", async () => {
    const { agent, run } = fakeAgent([], draft);
    const before: WeekState = { session: "session-1", shop, dates, searched: true, at: Date.now() };
    const plan = await planWeek(agent, { before, change: "रविवार को दुकान बंद है" }, () => undefined, new AbortController().signal);
    expect(run.mock.calls[0]?.[1]).toContain("रविवार को दुकान बंद है");
    expect(run.mock.calls[0]?.[2]).toMatchObject({ session: "session-1" });
    expect(plan.days[0]?.date).toBe("2026-12-27");
    expect(plan.days[6]?.occasion).toBe("लोहड़ी");
  });

  it("fails when the agent gives no answer", async () => {
    const { agent } = fakeAgent(searchEvents, undefined);
    await expect(planWeek(agent, { shop }, () => undefined, new AbortController().signal)).rejects.toThrow("unreadable");
  });
});

describe("the planner's session on the phone", () => {
  const state: WeekState = { session: "session-1", shop, dates, searched: true, at: Date.now() };
  it("opens only what this server signed, for two hours", () => {
    const sealed = sealWeek(state);
    expect(openWeek(sealed)).toEqual(state);
    const forged = `${Buffer.from(JSON.stringify({ ...state, session: "someone-else" })).toString("base64url")}.${sealed.split(".")[1]}`;
    expect(openWeek(forged)).toBeNull();
    expect(openWeek(sealed, Date.now() + 3 * 60 * 60 * 1000)).toBeNull();
  });
});

describe("the week route", () => {
  it("is off until the agent has a key", async () => {
    expect(await (await GET()).json()).toEqual({ ready: false });
    const response = await post(shop);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ problem: "no_key" });
  });
  it("turns away a missing shop and a session it didn't sign", async () => {
    vi.stubEnv("SARVAM_MANAGED_AGENTS_API_KEY", "test");
    expect(await (await GET()).json()).toEqual({ ready: true });
    expect((await post({ sells: "" })).status).toBe(400);
    expect((await post({ state: "a.b", change: "रविवार बंद" })).status).toBe(410);
  });
});

describe("the plan as it arrives", () => {
  it("reads whole lines and keeps the unfinished one", () => {
    const { events, rest } = readLines('{"step":"search"}\n{"step":"write"}\n{"pl');
    expect(events).toEqual([{ step: "search" }, { step: "write" }]);
    expect(rest).toBe('{"pl');
  });
});

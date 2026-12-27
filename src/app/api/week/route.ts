import { NextResponse } from "next/server";
import { withinBudget } from "@/lib/server/budget";
import { readShop } from "@/lib/server/cowork";
import { fail, missingKey, tooMany } from "@/lib/server/http";
import { planWeek, planner } from "@/lib/server/planner";
import { openWeek } from "@/lib/server/state";
import { MAX_CHANGE, type PlanEvent } from "@/lib/week";

/** The agent searches before it writes, so a week takes longer than one model call. */
export const maxDuration = 120;

const NO_STORE = { "Cache-Control": "no-store" };

/** Whether the planner agent is set up. Without it the page makes its plan through the connector, as before. */
export async function GET() {
  return NextResponse.json({ ready: planner() !== null && missingKey() === null }, { headers: NO_STORE });
}

/** Sends one line of JSON for each step the agent takes, then the plan. */
export async function POST(request: Request) {
  const agent = planner();
  if (!agent || missingKey()) return fail("no_key", 503);
  if (tooMany(request, "week", 12)) return fail("slow_down", 429);

  const body = (await request.json().catch(() => null)) as { state?: unknown; change?: unknown } | null;
  let ask: Parameters<typeof planWeek>[1];
  if (typeof body?.state === "string") {
    const before = openWeek(body.state);
    const change = typeof body.change === "string" ? body.change.trim().replace(/\s+/g, " ").slice(0, MAX_CHANGE) : "";
    if (!before) return fail("expired", 410);
    if (change.length < 2) return fail("bad_request", 400);
    ask = { before, change };
  } else {
    const shop = readShop(body);
    if (!shop) return fail("bad_request", 400);
    ask = { shop };
  }
  if (!(await withinBudget("week"))) return fail("day_full", 429);

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(110_000)]);
  const lines = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(out) {
      const send = (event: PlanEvent) => {
        if (!request.signal.aborted) out.enqueue(lines.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        send({ plan: await planWeek(agent, ask, (step) => send({ step }), signal) });
      } catch (error) {
        logProblem(error);
        send({ problem: "broken" });
      }
      if (!request.signal.aborted) out.close();
    },
  });
  return new Response(stream, { headers: { ...NO_STORE, "Content-Type": "application/x-ndjson; charset=utf-8" } });
}

/** The agent's own words for a refused key say what to fix. Nothing the owner typed is logged. */
function logProblem(error: unknown) {
  const { name, status, code, reason, message } = (error ?? {}) as { name?: string; status?: number; code?: string; reason?: string; message?: string };
  const refused = status === 401 || status === 403 || name === "PlannerError" || name === "UserError";
  console.error("[week]", { name, status, code, reason, ...(refused || status === 400 || status === 422 ? { message: message?.slice(0, 200) } : {}) });
}

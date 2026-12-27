import type { Language } from "./languages";

/** One day of the week the planner agent wrote. `date` is a day in India, as 2026-12-27. */
export type PlannedDay = { day: number; date: string; objection: string; angle: string; occasion: string };

/** `state` is the agent's session, signed, so the owner can ask for a change and the agent still knows the plan. */
export type AgentPlan = { note: string; days: PlannedDay[]; state: string };

/** What the agent is doing now: looking things up, or writing the week. */
export type PlanStep = "search" | "write";

export type PlanEvent = { step: PlanStep } | { plan: AgentPlan } | { problem: string };

/** The longest change an owner can ask for in one go. */
export const MAX_CHANGE = 200;

export type PlanRequest = { sells: string; price: string; language: Language } | { state: string; change: string };

/** True when this site has a planner agent. Without one the page makes its plan the way it always has. */
export async function plannerReady(): Promise<boolean> {
  const response = await fetch("/api/week");
  return response.ok && ((await response.json()) as { ready?: boolean }).ready === true;
}

/** Splits what has arrived so far into whole lines and the unfinished rest. */
export function readLines(buffer: string): { events: PlanEvent[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  return { events: lines.filter((line) => line.trim()).map((line) => JSON.parse(line) as PlanEvent), rest };
}

/** Asks the agent for a week, or for a change to one, and passes on each step while it works. */
export async function askPlanner(request: PlanRequest, onStep: (step: PlanStep) => void): Promise<AgentPlan> {
  const response = await fetch("/api/week", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  if (!response.ok || !response.body) throw new Error("no plan");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    const { events, rest } = readLines(done ? `${buffer}\n` : buffer + value);
    buffer = rest;
    for (const event of events) {
      if ("plan" in event) return event.plan;
      if ("problem" in event) throw new Error(event.problem);
      onStep(event.step);
    }
    if (done) throw new Error("no plan");
  }
}

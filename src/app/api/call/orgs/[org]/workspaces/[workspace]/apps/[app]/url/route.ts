import { NextResponse } from "next/server";
import { withinBudget } from "@/lib/server/budget";
import { callSetup, signedCallUrl } from "@/lib/server/call";
import { fail, tooMany } from "@/lib/server/http";

export const maxDuration = 30;

/**
 * Hands the phone a signed address for one live call. The path is the one the Voice Agents SDK asks for;
 * the ids in it are ignored, and the agent set on the server is used instead.
 */
export async function GET(request: Request) {
  const setup = callSetup();
  if (!setup) return fail("call_unset", 503);
  if (tooMany(request, "call", 12)) return fail("slow_down", 429);
  if (!(await withinBudget("call"))) return fail("day_full", 429);
  let response: Response;
  try {
    response = await signedCallUrl(setup, new URL(request.url).searchParams);
  } catch {
    return fail("call_failed", 504);
  }
  const body = (await response.json().catch(() => null)) as { url?: unknown; reference_id?: unknown } | null;
  if (!response.ok || typeof body?.url !== "string" || typeof body.reference_id !== "string") {
    console.error("voice agents", response.status);
    if (response.status === 429) return fail("busy", 503);
    if (response.status === 401 || response.status === 403) return fail("no_key", 503);
    return fail("call_failed", 502);
  }
  return NextResponse.json({ url: body.url, reference_id: body.reference_id }, { headers: { "Cache-Control": "no-store" } });
}

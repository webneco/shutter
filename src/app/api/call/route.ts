import { NextResponse } from "next/server";
import { callSetup } from "@/lib/server/call";

/** Whether a live call can be taken, so the page offers it only when the agent is set up. */
export async function GET() {
  return NextResponse.json({ ready: callSetup() !== null }, { headers: { "Cache-Control": "no-store" } });
}

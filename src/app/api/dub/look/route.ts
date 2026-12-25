import { NextResponse } from "next/server";
import { readCues } from "@/lib/dub";
import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { dubFile, dubProgress } from "@/lib/server/sarvam";
import { openJob } from "@/lib/server/state";
import type { DubLook } from "@/lib/types";

export const maxDuration = 60;

/** How far the dub is, and its words once it is done. */
export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "look", 400)) return fail("slow_down", 429);
  const body = (await request.json().catch(() => null)) as { job?: unknown } | null;
  try {
    const job = openJob(String(body?.job ?? ""));
    if (!job) return fail("expired", 409);
    const progress = await dubProgress(job);
    const cues = progress === 1 ? readCues(await (await dubFile(job, "srt")).text()) : null;
    return NextResponse.json({ progress, cues } satisfies DubLook, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failFrom(error);
  }
}

import { fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { dubFile } from "@/lib/server/sarvam";
import { openJob } from "@/lib/server/state";

export const maxDuration = 60;

/** Passes the dubbed sound on to the phone as it arrives. Nothing is kept here. */
export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "sound", 30)) return fail("slow_down", 429);
  const body = (await request.json().catch(() => null)) as { job?: unknown } | null;
  try {
    const job = openJob(String(body?.job ?? ""));
    if (!job) return fail("expired", 409);
    const file = await dubFile(job, "audio");
    return new Response(file.body, { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
  } catch (error) {
    return failFrom(error);
  }
}

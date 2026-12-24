import { NextResponse } from "next/server";
import { withinBudget } from "@/lib/server/budget";
import { dayIsFull, fail, failFrom, missingKey, tooMany } from "@/lib/server/http";
import { signTranscript } from "@/lib/server/proof";
import { transcribe } from "@/lib/server/sarvam";
import type { TranscriptPart } from "@/lib/types";

export const maxDuration = 60;

/** 30 seconds of 16 kHz, 16-bit mono sound plus its header. */
const MAX_BYTES = 30 * 16_000 * 2 + 1024;

export async function POST(request: Request) {
  const noKey = missingKey();
  if (noKey) return noKey;
  if (tooMany(request, "transcribe", 60)) return fail("That's a lot of notes. Try again in ten minutes.", 429);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("No recording arrived.", 400);
  }
  const file = form.get("file");
  if (!(file instanceof Blob) || file.size < 100) return fail("No recording arrived.", 400);
  if (file.size > MAX_BYTES) return fail("This piece of the note is too long.", 413);
  const name = String(form.get("name") ?? "").trim().slice(0, 40);

  try {
    if (!(await withinBudget("transcribe"))) return dayIsFull();
    const { transcript, language, words } = await transcribe(file, name ? [name] : []);
    const body: TranscriptPart = { transcript, language, words, proof: signTranscript(transcript) };
    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failFrom(error);
  }
}

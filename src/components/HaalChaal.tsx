"use client";

import { useState } from "react";
import { audioContext } from "@/lib/client-audio";
import { makeBrief, type Brief, type Progress } from "@/lib/pipeline";
import { BriefView } from "./BriefView";
import { NoteForm, type NoteInput } from "./NoteForm";

export function HaalChaal() {
  const [brief, setBrief] = useState<Brief | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const start = async ({ note, name, language }: NoteInput) => {
    audioContext();
    setProblem(null);
    setBrief(null);
    try {
      setBrief(await makeBrief(note, { name, language }, setProgress));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Something went wrong. Try again.");
    } finally {
      setProgress(null);
    }
  };

  return (
    <>
      <div hidden={brief !== null}>
        <NoteForm busy={progress !== null} onSubmit={start} />
      </div>
      <p className="progress" role="status">
        {progress && describe(progress)}
      </p>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      {brief && <BriefView brief={brief} onAgain={() => setBrief(null)} />}
    </>
  );
}

function describe(progress: Progress): string {
  if (progress.step === "opening") return "Opening the note";
  if (progress.step === "choosing") return "Finding what to ask, and checking every quote";
  if (progress.total === 1) return "Listening to the note";
  return `Listening to the note, ${progress.done} of ${progress.total} parts done`;
}

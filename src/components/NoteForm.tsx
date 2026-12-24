"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_NOTE_SECONDS } from "@/lib/audio";
import { BRIEF_LANGUAGES, type BriefLanguage } from "@/lib/languages";

export type NoteInput = { note: Blob; name: string; language: BriefLanguage };

export function NoteForm({ busy, onSubmit }: { busy: boolean; onSubmit: (input: NoteInput) => void }) {
  const [name, setName] = useState("Maa");
  const [language, setLanguage] = useState<BriefLanguage>("hi-IN");
  const [agreed, setAgreed] = useState(false);
  const [note, setNote] = useState<{ blob: Blob; label: string } | null>(null);
  const recorder = useRecorder((blob, seconds) =>
    setNote({ blob, label: `Recorded note, ${clock(seconds)}` }),
  );

  const ready = note && name.trim() && agreed && !busy && !recorder.on;

  return (
    <form
      className="sheet"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onSubmit({ note: note.blob, name: name.trim(), language });
      }}
    >
      <label className="field">
        <span>Who sent the note?</span>
        <input
          value={name}
          maxLength={40}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
          required
        />
      </label>

      <fieldset className="field">
        <legend>Their voice note</legend>
        <div className="note-actions">
          <label className="button quiet">
            Choose a file
            <input
              type="file"
              accept="audio/*,.ogg,.opus,.m4a,.mp3,.wav"
              className="visually-hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setNote({ blob: file, label: file.name });
                e.target.value = "";
              }}
            />
          </label>
          <button
            type="button"
            className={recorder.on ? "button recording" : "button quiet"}
            onClick={recorder.on ? recorder.stop : recorder.start}
          >
            {recorder.on ? `Stop, ${clock(recorder.seconds)}` : "Record"}
          </button>
        </div>
        <p className="hint" aria-live="polite">
          {recorder.problem ?? note?.label ?? "Up to five minutes, in any Indian language or English."}
        </p>
      </fieldset>

      <label className="field">
        <span>Hear the brief in</span>
        <select value={language} onChange={(e) => setLanguage(e.target.value as BriefLanguage)}>
          {BRIEF_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.native === l.name ? l.name : `${l.native} (${l.name})`}
            </option>
          ))}
        </select>
      </label>

      <label className="consent">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>{name.trim() || "The sender"} knows I use this app with their notes and is fine with it.</span>
      </label>

      <button className="button main" disabled={!ready}>
        {busy ? "Working on it" : "Make my brief"}
      </button>
    </form>
  );
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

function useRecorder(onDone: (blob: Blob, seconds: number) => void) {
  const [on, setOn] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const active = useRef<MediaRecorder | null>(null);

  const stop = () => {
    if (active.current?.state === "recording") active.current.stop();
  };

  useEffect(() => {
    if (!on) return;
    const started = Date.now();
    const timer = setInterval(() => {
      const passed = (Date.now() - started) / 1000;
      setSeconds(passed);
      if (passed >= MAX_NOTE_SECONDS - 1) stop();
    }, 250);
    return () => clearInterval(timer);
  }, [on]);

  useEffect(() => stop, []);

  const start = async () => {
    setProblem(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setProblem("The microphone is off for this site. Allow it in the browser, or choose a file.");
      return;
    }
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const started = Date.now();
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      setOn(false);
      onDone(new Blob(chunks, { type: recorder.mimeType }), (Date.now() - started) / 1000);
    };
    active.current = recorder;
    recorder.start();
    setSeconds(0);
    setOn(true);
  };

  return { on, seconds, problem, start, stop };
}

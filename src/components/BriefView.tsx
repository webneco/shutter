"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { audioContext, Player, samplesToBuffer } from "@/lib/client-audio";
import { languageName } from "@/lib/languages";
import { briefSteps, type Brief, type Stage } from "@/lib/pipeline";
import type { AskItem } from "@/lib/types";

type Now = { id: string; stage: Stage } | null;

export function BriefView({ brief, onAgain }: { brief: Brief; onAgain: () => void }) {
  const steps = useMemo(() => briefSteps(brief), [brief]);
  const player = useRef(new Player());
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const [now, setNow] = useState<Now>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const p = player.current;
    // The form disappears when the brief arrives, so screen readers are taken to the result.
    heading.current?.focus();
    return () => p.stop();
  }, []);

  const run = async (list: { load: () => Promise<AudioBuffer>; now: Now }[]) => {
    audioContext();
    setProblem(null);
    setState("loading");
    // Ask for every line at once, so there is no gap between one voice and the next.
    list.forEach((s) => s.load().catch(() => {}));
    try {
      const finished = await player.current.play(
        list.map((s) => ({
          load: s.load,
          onStart: () => {
            setState("playing");
            setNow(s.now);
          },
        })),
      );
      if (!finished) return;
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The brief couldn't be played.");
    }
    setState("idle");
    setNow(null);
  };

  const stop = () => {
    player.current.stop();
    setState("idle");
    setNow(null);
  };

  const playAll = () =>
    run(steps.map((s) => ({ load: s.load, now: { id: s.item.id, stage: s.stage } })));

  const playQuote = (item: AskItem) => {
    const clip = brief.clips[item.id];
    if (clip)
      void run([{ load: async () => samplesToBuffer(clip), now: { id: item.id, stage: "quote" } }]);
  };

  const spokenIn = languageName(brief.noteLanguage);

  if (brief.items.length === 0) {
    return (
      <section className="sheet" aria-labelledby="result">
        <h2 id="result" ref={heading} tabIndex={-1}>Nothing to ask about in this note</h2>
        <p>
          The note came through, but it had no news or plans to follow up. That can be a good reason
          to ring {brief.name} anyway.
        </p>
        <Transcript brief={brief} />
        <button className="button quiet" onClick={onAgain}>
          Try another note
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby="result">
      <div className="result-head">
        <h2 id="result" ref={heading} tabIndex={-1}>
          Ask {brief.name} about
        </h2>
        <button className="button main" onClick={state === "idle" ? playAll : stop}>
          {state === "idle" ? "Play the brief" : state === "loading" ? "Getting it ready" : "Stop"}
        </button>
      </div>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}

      <ol className="cards">
        {brief.items.map((item) => {
          const stage = now?.id === item.id ? now.stage : null;
          return (
            <li key={item.id} className="card" data-stage={stage ?? undefined}>
              <p className="said" lang={brief.language}>
                {item.said.text}
              </p>
              <h3 className="ask" lang={brief.language}>
                {item.ask.text}
              </h3>
              <figure className="quote">
                <blockquote lang={brief.parts[item.part]?.language ?? undefined}>{item.quote}</blockquote>
                <figcaption>
                  {brief.name}&rsquo;s own words
                  {spokenIn ? `, in ${spokenIn}` : ""}
                </figcaption>
                {brief.clips[item.id] && (
                  <button className="hear" onClick={() => (stage === "quote" ? stop() : playQuote(item))}>
                    {stage === "quote" ? "Stop" : `Hear ${brief.name}`}
                  </button>
                )}
              </figure>
            </li>
          );
        })}
      </ol>

      {brief.dropped > 0 && (
        <p className="hint">
          {brief.dropped === 1 ? "One more idea was" : `${brief.dropped} more ideas were`} left out,
          because the words weren&rsquo;t in the note.
        </p>
      )}
      <Transcript brief={brief} />
      <button className="button quiet" onClick={onAgain}>
        Start with another note
      </button>
    </section>
  );
}

function Transcript({ brief }: { brief: Brief }) {
  return (
    <details className="transcript">
      <summary>Read the whole note</summary>
      {brief.parts.map((part, i) => (
        <p key={i} lang={part.language ?? undefined}>
          {highlight(
            part.transcript,
            brief.items.filter((item) => item.part === i).map((item) => item.quote),
          )}
        </p>
      ))}
    </details>
  );
}

/** Marks each quote where it stands in the transcript. */
function highlight(text: string, quotes: string[]) {
  const marks = quotes
    .map((q) => ({ start: text.indexOf(q), end: text.indexOf(q) + q.length }))
    .filter((m) => m.start >= 0)
    .sort((a, b) => a.start - b.start);
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const { start, end } of marks) {
    if (start < at) continue;
    out.push(text.slice(at, start), <mark key={start}>{text.slice(start, end)}</mark>);
    at = end;
  }
  out.push(text.slice(at));
  return out;
}

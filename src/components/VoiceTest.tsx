"use client";

import { useRef, useState } from "react";
import { TEST_LINES, TEST_VOICES } from "@/lib/voice-test";
import styles from "./VoiceTest.module.css";

type State = "idle" | "loading" | "playing";

export function VoiceTest() {
  const [lineId, setLineId] = useState<string>(TEST_LINES[0].id);
  const [active, setActive] = useState<{ voice: string; state: State }>({ voice: "", state: "idle" });
  const [problem, setProblem] = useState("");
  const audio = useRef<HTMLAudioElement>(null);
  const line = TEST_LINES.find((l) => l.id === lineId)!;

  function stop() {
    audio.current?.pause();
    setActive({ voice: "", state: "idle" });
  }

  async function play(voice: string) {
    const player = audio.current!;
    if (active.voice === voice) return stop();
    setProblem("");
    setActive({ voice, state: "loading" });
    player.src = `/api/awaaz?v=${voice}&l=${lineId}`;
    try {
      await player.play();
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setActive({ voice: "", state: "idle" });
      setProblem("ये आवाज़ नहीं बन पाई। एक बार फिर दबाएँ।");
    }
  }

  return (
    <main className={styles.page}>
      <h1>ग्राहक की कौन सी आवाज़ बेहतर है?</h1>
      <p className={styles.lede}>अंदाज़ चुनें, फिर दोनों आवाज़ें सुनें।</p>

      <div className={styles.moods} role="group" aria-label="अंदाज़">
        {TEST_LINES.map((l) => (
          <button
            key={l.id}
            aria-pressed={l.id === lineId}
            onClick={() => {
              stop();
              setLineId(l.id);
            }}
          >
            {l.label}
          </button>
        ))}
      </div>

      <blockquote className={styles.line}>{line.text}</blockquote>

      <ul className={styles.voices}>
        {TEST_VOICES.map((v) => {
          const state = active.voice === v.id ? active.state : "idle";
          return (
            <li key={v.id}>
              <button data-state={state} onClick={() => play(v.id)}>
                <span className={styles.icon} aria-hidden="true" />
                <span>
                  <b>{v.label}</b>
                  <small>{state === "loading" ? "बन रही है…" : v.who}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p role="status" className={styles.problem}>{problem}</p>
      <audio
        ref={audio}
        onPlaying={() => setActive((a) => ({ ...a, state: "playing" }))}
        onEnded={() => setActive({ voice: "", state: "idle" })}
      />
    </main>
  );
}

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./Sheet.module.css";

/** Slides up over the video on a phone. On a laptop it takes the place of the list beside the video. */
export function Sheet({ title, done, onClose, children }: { title: string; done: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  // The keyboard goes into the sheet, and back to the button that opened it.
  useEffect(() => {
    const opener = document.activeElement;
    (box.current?.querySelector<HTMLElement>("[data-first]") ?? box.current)?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <>
      <div className={styles.scrim} onClick={onClose} />
      <section ref={box} className={styles.sheet} role="dialog" aria-label={title} tabIndex={-1}>
        <header>
          <h2>{title}</h2>
          <button type="button" onClick={onClose}>{done}</button>
        </header>
        {children}
      </section>
    </>
  );
}

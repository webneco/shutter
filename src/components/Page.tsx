import { useEffect, useRef, type ReactNode } from "react";
import { WORDS, type Tongue } from "@/lib/words";
import { Icon } from "./Icon";
import styles from "./Page.module.css";

/** A page of its own over the shop on a phone, and beside the shop on a laptop. `onBack` makes it a page inside a page. */
export function Page({ title, tongue, onBack, children }: { title: string; tongue: Tongue; onBack?: () => void; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  // The page has changed under the visitor, so the reading starts at its title.
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section className={styles.page} data-inner={!!onBack}>
      <header>
        {onBack && (
          <button type="button" onClick={onBack} aria-label={WORDS[tongue].back} title={WORDS[tongue].back}>
            <Icon name="back" />
          </button>
        )}
        <h2 ref={heading} tabIndex={-1}>{title}</h2>
      </header>
      {children}
    </section>
  );
}

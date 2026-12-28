import { useEffect, useState } from "react";
import { dayOf, GOALS, mark, noon, postedIn, weekOf, weeksKept, type Kept } from "@/lib/days";
import { WORDS, type Tongue } from "@/lib/words";
import styles from "./Days.module.css";

/** The day on this phone. It moves on when the page is opened again after midnight. */
function useToday(): string {
  const [today, setToday] = useState(() => dayOf(new Date()));
  useEffect(() => {
    const look = () => setToday(dayOf(new Date()));
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);
  return today;
}

/** The week as seven small shutters. One is up for each day the owner posted, and a tap puts a day right. */
export function Days({ kept, onChange, tongue, ask }: { kept: Kept; onChange: (kept: Kept) => void; tongue: Tongue; ask?: boolean }) {
  const t = WORDS[tongue];
  const today = useToday();
  const week = weekOf(today);
  const posted = postedIn(kept, week);
  const weeks = weeksKept(kept, today);
  const place = tongue === "hi" ? "hi-IN" : "en-IN";
  const name = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(place, { ...options, timeZone: "UTC" }).format(noon(day));

  return (
    <section className={styles.days} aria-label={t.days}>
      <div className={styles.promise}>
        <label htmlFor="goal">{t.daysPromise}</label>
        <select id="goal" value={kept.goal} onChange={(e) => onChange({ ...kept, goal: Number(e.target.value) })}>
          {GOALS.map((goal) => (
            <option key={goal} value={goal}>{t.daysGoal(goal)}</option>
          ))}
        </select>
      </div>
      <ol>
        {week.map((day) => {
          const up = kept.days.includes(day);
          return (
            <li key={day} data-today={day === today}>
              <button
                type="button"
                aria-pressed={up}
                aria-label={`${name(day, { weekday: "long", day: "numeric", month: "long" })}: ${up ? t.daysUp : t.daysDown}`}
                disabled={day > today}
                onClick={() => onChange(mark(kept, day, !up))}
              >
                <i />
              </button>
              <small aria-hidden="true">{name(day, { weekday: "short" })}</small>
            </li>
          );
        })}
      </ol>
      <p role="status">
        <b>{t.daysCount(posted, kept.goal)}</b> {ask && !kept.days.includes(today) ? t.daysAsk : posted >= kept.goal ? t.daysDone : posted === 0 ? t.daysNone : ""}
        {weeks > 1 && <> {t.daysWeeks(weeks)}</>}
      </p>
      <small>{t.daysWhy}</small>
    </section>
  );
}

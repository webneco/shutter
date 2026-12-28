/**
 * The New Year promise, kept in this browser only: how many days a week the owner wants to post, and the days
 * they did. A day is written as 2026-12-28, in the phone's own time.
 */
export type Kept = { goal: number; days: string[] };

export const GOALS = [3, 5, 7] as const;
const EMPTY: Kept = { goal: GOALS[0], days: [] };
const PLACE = "shutter-days";
/** A little over a year, enough to count the weeks in a row. */
const MOST = 371;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export function dayOf(at: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

/** The same day in every time zone, so a day is never lost to a clock. */
export const noon = (day: string) => new Date(`${day}T12:00:00Z`);
const later = (day: string, by: number) => new Date(noon(day).getTime() + by * DAY_MS).toISOString().slice(0, 10);

/** Monday to Sunday, for the week that holds `day`. */
export function weekOf(day: string): string[] {
  const monday = later(day, -((noon(day).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => later(monday, i));
}

export const postedIn = ({ days }: Kept, week: string[]) => week.filter((day) => days.includes(day)).length;

/** Weeks in a row in which the promise was kept. This week counts once it is kept, and until then breaks nothing. */
export function weeksKept(kept: Kept, today: string): number {
  let weeks = postedIn(kept, weekOf(today)) >= kept.goal ? 1 : 0;
  for (let back = 7; back < MOST && postedIn(kept, weekOf(later(today, -back))) >= kept.goal; back += 7) weeks++;
  return weeks;
}

export function mark(kept: Kept, day: string, posted: boolean): Kept {
  const others = kept.days.filter((d) => d !== day);
  return { ...kept, days: (posted ? [...others, day] : others).sort().slice(-MOST) };
}

/** What was stored, or a fresh start when it is missing or not ours. */
export function readKept(stored: string | null): Kept {
  try {
    const { goal, days } = JSON.parse(stored ?? "") as Partial<Kept>;
    if (!GOALS.some((g) => g === goal) || !Array.isArray(days)) return EMPTY;
    return { goal: goal!, days: [...new Set(days.filter((d) => typeof d === "string" && DAY.test(d)))].sort().slice(-MOST) };
  } catch {
    return EMPTY;
  }
}

/** A browser can refuse to store anything. The row then lasts until the page is closed. */
export function loadKept(): Kept {
  try {
    return readKept(localStorage.getItem(PLACE));
  } catch {
    return EMPTY;
  }
}
export function saveKept(kept: Kept) {
  try {
    localStorage.setItem(PLACE, JSON.stringify(kept));
  } catch {
    // Nothing to do: the row still shows this visit's days.
  }
}

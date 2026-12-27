import { describe, expect, it } from "vitest";
import { dayOf, mark, postedIn, readKept, weekOf, weeksKept, type Kept } from "../src/lib/days";

const none: Kept = { goal: 3, days: [] };
const kept = (...days: string[]): Kept => ({ goal: 3, days });

describe("the days an owner posted", () => {
  it("makes a week from Monday to Sunday, over the end of a year too", () => {
    const week = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"];
    expect(weekOf("2026-12-28")).toEqual(week);
    expect(weekOf("2027-01-03")).toEqual(week);
    expect(weekOf("2027-01-04")[0]).toBe("2027-01-04");
  });

  it("goes by the phone's own day, so a post at one in the morning is today's", () => {
    expect(dayOf(new Date(2026, 11, 28, 1, 5))).toBe("2026-12-28");
  });

  it("marks a day once, and takes it back", () => {
    const once = mark(mark(none, "2026-12-29", true), "2026-12-28", true);
    expect(once.days).toEqual(["2026-12-28", "2026-12-29"]);
    expect(mark(once, "2026-12-28", true)).toEqual(once);
    expect(mark(once, "2026-12-28", false).days).toEqual(["2026-12-29"]);
    expect(postedIn(once, weekOf("2026-12-30"))).toBe(2);
  });

  it("counts the weeks in a row, and an unfinished week breaks nothing", () => {
    const two = kept("2026-12-14", "2026-12-15", "2026-12-16", "2026-12-21", "2026-12-23", "2026-12-25");
    expect(weeksKept(two, "2026-12-28")).toBe(2);
    expect(weeksKept({ ...two, days: [...two.days, "2026-12-28", "2026-12-29", "2026-12-30"] }, "2026-12-30")).toBe(3);
    expect(weeksKept({ ...two, goal: 5 }, "2026-12-28")).toBe(0);
    expect(weeksKept(two, "2027-01-04")).toBe(0);
  });

  it("starts fresh when what was stored isn't ours", () => {
    expect([null, "", "{}", "[]", "null", '{"goal":99,"days":[]}', '{"goal":3,"days":"no"}'].map(readKept)).toEqual(Array(7).fill(none));
    expect(readKept('{"goal":5,"days":["2026-12-28","<b>",7,"2026-12-28"]}')).toEqual({ goal: 5, days: ["2026-12-28"] });
  });
});

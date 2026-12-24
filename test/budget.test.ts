import { afterEach, expect, it } from "vitest";
import { dailyLimit, indiaDay, withinBudget } from "@/lib/server/budget";

afterEach(() => {
  delete process.env.DAILY_BRIEFS;
});

it("stops at the day's limit, and counts each step on its own", async () => {
  process.env.DAILY_BRIEFS = "1";
  expect(await withinBudget("items")).toBe(true);
  expect(await withinBudget("items")).toBe(false);
  expect(await withinBudget("speak")).toBe(true);
});

it("falls back to 50 briefs when the setting makes no sense", () => {
  for (const value of ["", "-3", "lots"]) {
    process.env.DAILY_BRIEFS = value;
    expect(dailyLimit("items")).toBe(50);
  }
});

it("starts a new day at midnight in India", () => {
  expect(indiaDay(new Date("2026-12-25T18:29:00Z"))).toBe("2026-12-25");
  expect(indiaDay(new Date("2026-12-25T18:31:00Z"))).toBe("2026-12-26");
});

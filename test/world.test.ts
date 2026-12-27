import { describe, expect, it } from "vitest";
import { GREETINGS } from "../src/lib/greeting";
import { LANGUAGE_CODES, inOwnScript, mixesLanguages } from "../src/lib/languages";
import { Actor, ARRIVE_SECONDS, WALK_SECONDS, type Mind } from "../src/lib/world/actor";
import { LIPS, lipTrack } from "../src/lib/world/lips";
import { Pace } from "../src/lib/world/pace";
import { QUIET } from "../src/lib/world/play";

const FRAME = 1 / 30;
const act = (actor: Actor, seconds: number, mind: (at: number) => Partial<Mind>) => {
  let body = actor.step({ ...QUIET, ...mind(0) }, FRAME);
  for (let at = FRAME; at <= seconds; at += FRAME) body = actor.step({ ...QUIET, ...mind(at) }, FRAME);
  return body;
};

describe("the customer in 3D", () => {
  it("waits across the street, walks in and folds her hands at the counter", () => {
    const waiting = act(new Actor(), 1, () => ({ walking: 0 }));
    expect(waiting.at[2]).toBeLessThan(-4);
    expect(waiting.at[1]).toBeLessThan(-0.4);
    expect(waiting.gait).toBe(0);

    const onTheWay = act(new Actor(), WALK_SECONDS / 2, (at) => ({ walking: at }));
    expect(onTheWay.gait).toBeGreaterThan(0.5);

    const there = act(new Actor(), WALK_SECONDS + 0.5, (at) => ({ walking: at }));
    expect(there.hands).toBe("namaste");
    expect(Math.hypot(...there.at)).toBeLessThan(0.01);

    const settled = act(new Actor(), 1, () => ({ walking: ARRIVE_SECONDS }));
    expect(settled.hands).toBe("counter");
  });

  it("leans in while the owner speaks and nods when they lean on a word", () => {
    const still = act(new Actor(), 3, () => ({}));
    const actor = new Actor();
    let lowest = 0;
    let deepest = 0;
    for (let at = 0; at < 4; at += FRAME) {
      // Words with short gaps between them.
      const body = actor.step({ ...QUIET, hearing: at % 0.9 < 0.6 ? 0.8 : 0 }, FRAME);
      lowest = Math.min(lowest, body.pitch);
      deepest = Math.max(deepest, body.pitch);
      if (at > 3) expect(body.lean).toBeGreaterThan(still.lean);
    }
    expect(deepest - lowest).toBeGreaterThan(0.06);
  });

  it("closes her lips for m, b and p in every script", () => {
    const closed = LIPS.indexOf("mm");
    const loud = new Float32Array(12).fill(0.8);
    for (const word of ["माँ", "মা", "મા", "ਮਾਂ", "ಮಾ", "മാ", "ମା", "மா", "మా", "mama"]) {
      const track = lipTrack([{ text: word, start: 0, end: 0.4 }], loud);
      expect(Math.max(...track.filter((_, i) => i % LIPS.length === closed)), word).toBeGreaterThan(0.5);
    }
  });

  it("greets in the script of each language", () => {
    for (const language of LANGUAGE_CODES) {
      expect(inOwnScript(GREETINGS[language], language), language).toBe(true);
      expect(mixesLanguages(GREETINGS[language], language), language).toBe(false);
    }
  });
});

describe("keeping a slow phone smooth", () => {
  const run = (pace: Pace, seconds: number, times: number) => Array.from({ length: times }, () => pace.tooSlow(seconds)).some(Boolean);

  it("leaves a quick phone alone", () => {
    const pace = new Pace();
    expect(run(pace, 1 / 60, 400)).toBe(false);
    expect(pace.easy).toBe(true);
    expect(pace.fit(720, 1280)).toEqual({ width: 720, height: 1280 });
  });

  it("makes the shop smaller before it gives up on it", () => {
    const pace = new Pace();
    expect(run(pace, 1 / 20, 45)).toBe(false);
    expect(pace.fit(1000, 2000).width).toBeLessThan(1000);
    // Slow but steady at the smallest size is still better than the drawing.
    expect(run(pace, 1 / 20, 600)).toBe(false);
    expect(run(new Pace(), 0.09, 600)).toBe(true);
    expect(run(new Pace(), 0.25, 600)).toBe(true);
    // Coming back to the tab is not slowness.
    expect(run(new Pace(), 30, 600)).toBe(false);
  });
});

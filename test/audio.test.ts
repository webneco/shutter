import { describe, expect, it } from "vitest";
import { cutClip, encodeWav, splitAtPauses } from "@/lib/audio";

const RATE = 1000;
/** A steady hum with silence between the given seconds. */
function hum(seconds: number, pauses: [number, number][]) {
  return Float32Array.from({ length: seconds * RATE }, (_, i) =>
    pauses.some(([a, b]) => i >= a * RATE && i < b * RATE) ? 0 : i % 2 ? 0.5 : -0.5,
  );
}

describe("splitAtPauses", () => {
  it("leaves a short note whole", () => {
    expect(splitAtPauses(hum(20, []), RATE)).toEqual([{ start: 0, end: 20_000 }]);
  });

  it("cuts long notes inside the pauses and loses nothing", () => {
    const parts = splitAtPauses(hum(60, [[20, 21], [40, 41]]), RATE);
    expect(parts).toHaveLength(3);
    expect(parts[0]!.end).toBeGreaterThanOrEqual(20_000);
    expect(parts[0]!.end).toBeLessThanOrEqual(21_000);
    expect(parts[1]!.end).toBeGreaterThanOrEqual(40_000);
    expect(parts[1]!.end).toBeLessThanOrEqual(41_000);
    parts.slice(1).forEach((p, i) => expect(p.start).toBe(parts[i]!.end));
    expect(parts.at(-1)!.end).toBe(60_000);
  });

  it("stays under Sarvam's 30 seconds even when nobody pauses", () => {
    for (const { start, end } of splitAtPauses(hum(300, []), RATE))
      expect((end - start) / RATE).toBeLessThan(30);
  });
});

describe("encodeWav", () => {
  it("writes a 16-bit mono header and clamps loud samples", () => {
    const view = new DataView(encodeWav(Float32Array.from([0, 2, -2]), 16_000));
    expect(view.byteLength).toBe(50);
    expect(view.getUint32(24, true)).toBe(16_000);
    expect([44, 46, 48].map((i) => view.getInt16(i, true))).toEqual([0, 32767, -32768]);
  });
});

describe("cutClip", () => {
  it("adds a little air and stays inside the note", () => {
    const note = new Float32Array(5 * RATE);
    expect(cutClip(note, { start: 1, end: 2 }, RATE)).toHaveLength(1400);
    expect(cutClip(note, { start: 0, end: 5 }, RATE)).toHaveLength(5000);
  });
});

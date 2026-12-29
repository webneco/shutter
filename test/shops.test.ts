import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SHOPS } from "../src/lib/shops";

const open = readFileSync("src/lib/world/open.ts", "utf8");
const GOODS = ["frame", "counter", "awning", "inside"];

describe("a shop for each kind of goods", () => {
  it("has all four of its pictures, each under the name the 3D world asks for", () => {
    for (const shop of SHOPS) {
      for (const n of GOODS) {
        const [name, file] = shop === "general" ? [n, `${n}.webp`] : [`"${shop}-${n}"`, `${shop}/${n}.webp`];
        expect(open, name).toContain(`${name}: new URL("./shop/${file}", import.meta.url)`);
        expect(existsSync(`src/lib/world/shop/${file}`), file).toBe(true);
      }
    }
  });

  it("stays light enough for a phone on mobile data", () => {
    for (const shop of SHOPS.slice(1)) {
      const size = GOODS.reduce((sum, n) => sum + readFileSync(`src/lib/world/shop/${shop}/${n}.webp`).length, 0);
      expect(size, shop).toBeLessThan(350 * 1024);
    }
  });
});

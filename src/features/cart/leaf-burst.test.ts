import { describe, expect, it } from "vitest";
import { leafPath } from "./leaf-burst";

describe("where the leaves of the add-to-cart burst fly", () => {
  const paths = Array.from({ length: 9 }, (_, index) => leafPath(index));

  it("is upwards, for every one of the nine", () => {
    for (const { y } of paths) expect(y).toBeLessThan(0);
  });

  it("is a fan from the right to the left, the same on both sides", () => {
    expect(paths[0].x).toBeGreaterThan(0);
    expect(paths[8].x).toBeLessThan(0);
    // The middle leaf goes straight up; four go to either side of it.
    expect(Math.abs(paths[4].x)).toBeLessThan(0.001);
    for (const { x } of paths.slice(0, 4)) expect(x).toBeGreaterThan(0);
    for (const { x } of paths.slice(5)) expect(x).toBeLessThan(0);
  });

  it("never reaches farther than a small card has room for", () => {
    for (const { x, y } of paths) {
      expect(Math.hypot(x, y)).toBeLessThan(62.01);
      expect(Math.hypot(x, y)).toBeGreaterThan(35.99);
    }
  });
});

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Tailwind 4 moves and sizes an element with the properties `translate`
// and `scale` (`hover:-translate-y-1`, `active:scale-95`), not with
// `transform`. A transition that lists its properties by hand and names
// only `transform` therefore animates none of them: the card of a product
// jumped instead of gliding, and shook under a pointer on its lower edge
// (owner, 2026-12-20). This test reads the source, so that a list written
// from habit does not bring the jump back.

const SRC = resolve(__dirname, "..");

function sourceFiles(dir: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourceFiles(path, found);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) found.push(path);
  }
  return found;
}

/** Every hand-written list of transition properties, with its file. */
function transitionLists(): { file: string; properties: string[] }[] {
  return sourceFiles(SRC).flatMap((path) =>
    [...readFileSync(path, "utf8").matchAll(/transition-\[([a-z,-]+)\]/g)].map(
      (match) => ({
        file: relative(SRC, path).replaceAll("\\", "/"),
        properties: match[1].split(","),
      }),
    ),
  );
}

describe("hand-written transition lists", () => {
  const lists = transitionLists();

  it("are found by this test", () => {
    expect(lists.length).toBeGreaterThan(20);
  });

  it("name translate and scale wherever they name transform", () => {
    const incomplete = lists
      .filter(
        ({ properties }) =>
          properties.includes("transform") &&
          !(properties.includes("translate") && properties.includes("scale")),
      )
      .map(({ file, properties }) => `${file}: ${properties.join(",")}`);
    expect(incomplete).toEqual([]);
  });
});

/**
 * How far below an element the lowest of a shadow's layers still falls:
 * its way down, its blur and its spread together. Layers drawn inside the
 * element (`inset`) fall nowhere.
 */
function fallOf(shadow: string): number {
  return Math.max(
    ...shadow
      .split(/,(?![^(]*\))/)
      .map((layer) => layer.trim())
      .filter((layer) => !layer.startsWith("inset"))
      .map((layer) => {
        // The lengths of the layer, without the numbers of its colour.
        const lengths = layer.replace(/[a-z]+\([^)]*\)|#[0-9a-f]+/gi, "");
        const [, y = 0, blur = 0, spread = 0] = (
          lengths.match(/-?\d*\.?\d+/g) ?? []
        ).map(Number);
        return y + blur + spread;
      }),
  );
}

describe("the shadow of a card in a row", () => {
  // A row of cards scrolls sideways, and a box that scrolls cuts what
  // leaves it. A shadow that reaches further than the room the row leaves
  // under its cards ends in a straight edge: a dark band under the card
  // that the owner read as a box (2026-12-25).
  const css = readFileSync(join(SRC, "app/globals.css"), "utf8");
  const shadow = (name: string) => {
    const found = css.match(new RegExp(`--shadow-${name}:([^;]+);`));
    expect(found, name).not.toBeNull();
    return found![1].replace(/\s+/g, " ").trim();
  };
  /** `py-4` of the row's scroller, and how far a hovered card rises. */
  const ROOM = 16;
  const LIFT = 4;

  it("leaves the row the room this test counts with", () => {
    const row = readFileSync(
      join(SRC, "components/home/product-row.tsx"),
      "utf8",
    );
    expect(row).toMatch(/overflow-x-auto[^"]* py-4\b/);
    expect(css).toMatch(/height: var\(--lift, 0\.25rem\)/);
  });

  it("is read by this test as it is written", () => {
    expect(fallOf("0 0 0 1px rgb(0 0 0 / 0.1)")).toBe(1);
    expect(
      fallOf("inset 0 1px 0 #fff, 0 22px 44px -22px rgb(0 0 0 / 0.3)"),
    ).toBe(44);
  });

  it("ends inside the row at rest", () => {
    expect(fallOf(shadow("card"))).toBeLessThanOrEqual(ROOM);
  });

  it("ends inside the row while the card is lifted", () => {
    expect(fallOf(shadow("lift"))).toBeLessThanOrEqual(ROOM + LIFT);
  });
});

describe("a card that lifts under the pointer", () => {
  it("keeps the pointer that rests on its lower edge", () => {
    // `hold-pointer` (globals.css) gives the hovered card the strip its
    // lift uncovers; without it the hover ends there and the card shakes.
    // The rows of the account (an order, a report) are no cards since
    // 2026-12-25 and do not lift: they change their ground only.
    const cards = [
      "components/catalogue/product-card.tsx",
      "components/catalogue/category-card.tsx",
      "components/blog/post-card.tsx",
    ];
    for (const file of cards) {
      const lifting = readFileSync(join(SRC, file), "utf8")
        .split("\n")
        .filter((line) => /hover:-translate-y-/.test(line));
      expect(lifting.length, file).toBeGreaterThan(0);
      for (const line of lifting) {
        expect(line, file).toContain("hold-pointer");
        expect(line, file).toContain("relative");
        expect(line, file).not.toContain("overflow-hidden");
      }
    }
  });
});

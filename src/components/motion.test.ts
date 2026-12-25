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

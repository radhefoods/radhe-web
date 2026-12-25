import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { textAction, textActionLabel } from "./text-action";

// "Back to the cart" and "Add an address" of the checkout are words with
// an icon (owner, 2026-12-25); they stood in pills with a ground, a rim
// and a shadow before. This test reads the two places, so that a pill
// does not come back from habit.

const SRC = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(SRC, path), "utf8");

/** The element that holds `needle`, from its opening tag to the needle. */
function elementBefore(source: string, needle: string, tag: string): string {
  const end = source.indexOf(needle);
  expect(end).toBeGreaterThan(-1);
  const start = source.lastIndexOf(`<${tag}`, end);
  expect(start).toBeGreaterThan(-1);
  return source.slice(start, end);
}

describe("textAction", () => {
  it("has no ground, rim, shadow or pill", () => {
    // Class by class, whatever state it is for: `ease-[var(--ease-glass)]`
    // is a curve, not a pane of glass.
    const boxed = textAction
      .split(/\s+/)
      .map((name) => name.slice(name.lastIndexOf(":") + 1))
      .filter((name) =>
        /^(bg-|shadow|border|ring|glass|rounded-full)/.test(name),
      );
    expect(boxed).toEqual([]);
  });

  it("is leaf, 44 px high, and answers the pointer", () => {
    expect(textAction).toContain("text-leaf-700");
    expect(textAction).toContain("hover:text-leaf-800");
    expect(textAction).toContain("min-h-11");
    expect(textActionLabel).toContain("group-hover/action:underline");
  });
});

describe("the checkout", () => {
  it('shows "Back to the cart" as a text link with its arrow', () => {
    const link = elementBefore(
      read("app/[locale]/(checkout)/checkout/page.tsx"),
      '{t("back")}',
      "Link",
    );
    expect(link).toContain('href="/cart"');
    expect(link).toContain("textAction");
    expect(link).toContain("<ChevronLeft");
    expect(link).not.toMatch(/\b(bg-white|shadow-|buttonStyles)/);
  });

  it('shows "Add an address" as a text button with its plus', () => {
    const button = elementBefore(
      read("components/checkout/checkout-view.tsx"),
      '{tAddress("add")}',
      "button",
    );
    expect(button).toContain('type="button"');
    expect(button).toContain("textAction");
    expect(button).toContain("<Plus");
    expect(button).not.toMatch(/\b(variant=|glass|shadow-|buttonStyles)/);
  });
});

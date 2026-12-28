import { describe, expect, it } from "vitest";
import { textAction, textActionLabel } from "./text-action";

// A text action is words with an icon (owner, 2026-12-25: "Back to the
// cart" and "Add an address" of the checkout page stood in pills with a
// ground, a rim and a shadow before). The checkout page is gone since the
// order moved to Stripe's page (store-api.md 37); the style stays for the
// places that use it, and this test keeps a pill from coming back.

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

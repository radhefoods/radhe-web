import { describe, expect, it } from "vitest";
import type { BasePriceUnit } from "@/lib/api/types";
import { bestValueOf } from "./best-value";

const size = (id: string, amount: number, per: BasePriceUnit = "kg") => ({
  id,
  pricing: { basePrice: { amount, per } },
});
type Sizes = Parameters<typeof bestValueOf>[0];
const best = (...sizes: ReturnType<typeof size>[]) =>
  bestValueOf(sizes as unknown as Sizes);

describe("the pack size that costs least per unit", () => {
  it("is the one with the lowest price per unit", () => {
    expect(best(size("1kg", 599), size("5kg", 400))).toBe("5kg");
    expect(best(size("100g", 1990), size("400g", 975), size("1kg", 1250))).toBe(
      "400g",
    );
    // The first of the list can be it too.
    expect(best(size("1kg", 300), size("5kg", 400))).toBe("1kg");
  });

  it("is none where a product comes in one size", () => {
    expect(best(size("1kg", 599))).toBeNull();
    expect(best()).toBeNull();
  });

  it("is none where the lowest price per unit is shared", () => {
    expect(best(size("1kg", 400), size("5kg", 400))).toBeNull();
    expect(
      best(size("1kg", 599), size("2kg", 400), size("5kg", 400)),
    ).toBeNull();
    // A price that only the dearer sizes share does not matter.
    expect(best(size("1kg", 599), size("2kg", 599), size("5kg", 400))).toBe(
      "5kg",
    );
  });

  it("is none where the sizes are priced in different units", () => {
    expect(best(size("1kg", 599), size("1l", 400, "l"))).toBeNull();
  });
});

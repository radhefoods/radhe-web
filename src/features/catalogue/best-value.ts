import type { Id, ProductVariant } from "@/lib/api/types";

/**
 * The pack size that costs least per kilogram, litre or piece, for the
 * note "Best value" under the sizes of the product page. Read from the
 * prices per unit the API states with every size; nothing is worked out
 * here. `null` unless one size is cheaper per unit than every other: with
 * one size only, with sizes priced in different units (a bag by the
 * kilogram, a bottle by the litre), or when the lowest price per unit is
 * shared.
 */
export function bestValueOf(
  variants: Pick<ProductVariant, "id" | "pricing">[],
): Id | null {
  if (variants.length < 2) return null;
  const [first, ...others] = variants;
  const { per } = first.pricing.basePrice;
  if (others.some((size) => size.pricing.basePrice.per !== per)) return null;

  let best = first;
  let shared = false;
  for (const size of others) {
    const amount = size.pricing.basePrice.amount;
    if (amount < best.pricing.basePrice.amount) {
      best = size;
      shared = false;
    } else if (amount === best.pricing.basePrice.amount) {
      shared = true;
    }
  }
  return shared ? null : best.id;
}

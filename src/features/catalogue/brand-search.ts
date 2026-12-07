import { brandOf } from "@/lib/format/product-name";
import { fold } from "./category-search";

// The brands the search suggests while the customer types (owner,
// 2026-12-07). The API answers with every brand that has at least one
// product for the words, most products first (`GET
// /v1/store/products/facets`). Until that day the panel showed the first
// three of that list whatever their share, so a word that found 94
// products of one brand and one product each of seven others named two of
// the seven beside it: brands that had next to nothing to do with the
// search, and always three of them. This module chooses the ones that
// belong.

/** A brand of the facets: its name, and how many products the words find. */
export interface BrandCount {
  value: string;
  count: number;
}

/** The words of a text: "India Gate" is "india" and "gate". */
function wordsOf(text: string): string[] {
  return fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * The brands that belong to a search, the nearest first, `limit` at most
 * and none at all where none belongs:
 *
 * 1. a brand the customer is typing: its name has, for every word typed, a
 *    word that begins with it ("ind ga" names "India Gate");
 * 2. a brand that stands out among the products found: it has at least two
 *    of them, and at least half as many as the brand with the most.
 *
 * Within each kind the brand with more products comes first. A placeholder
 * of the admin ("N/A") is no brand.
 */
export function relevantBrands(
  facets: readonly BrandCount[],
  q: string,
  limit: number,
): string[] {
  const typed = wordsOf(q);
  const brands = facets
    .map(({ value, count }) => ({ name: brandOf(value), count }))
    .filter(
      (brand): brand is { name: string; count: number } =>
        Boolean(brand.name) && brand.count > 0,
    )
    .sort((a, b) => b.count - a.count);
  if (brands.length === 0) return [];

  const named = (name: string) => {
    if (typed.length === 0) return false;
    const words = wordsOf(name);
    return typed.every((part) => words.some((word) => word.startsWith(part)));
  };
  const most = brands[0].count;
  const standsOut = (count: number) => count >= 2 && count * 2 >= most;

  const typedBrands = brands.filter((brand) => named(brand.name));
  const leading = brands.filter(
    (brand) => !named(brand.name) && standsOut(brand.count),
  );
  return [...typedBrands, ...leading]
    .slice(0, Math.max(0, limit))
    .map((brand) => brand.name);
}

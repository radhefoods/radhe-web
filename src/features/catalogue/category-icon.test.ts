import { describe, expect, it } from "vitest";
import type { Category } from "@/lib/api/types";
import { categoryIconKey } from "./category-icon";

function category(
  slug: string,
  name: string,
  productCount: number,
  children: Category[] = [],
): Category {
  return {
    id: slug,
    slug,
    slugs: { en: slug, de: slug },
    name,
    tagline: null,
    description: null,
    parentId: null,
    level: 1,
    listingView: "variants_by_size",
    image: null,
    productCount,
    seo: { title: name, description: null },
    children,
  };
}

const TREE = [
  category("rice", "Rice", 75, [
    category("basmati-rice", "Basmati Rice", 16),
    category("south-indian-rice", "South Indian & Other Rice", 26),
  ]),
  category("spices-masalas", "Spices & Masalas", 228, [
    category("masala-blends", "Masala Blends", 74),
    category("recipe-mixes", "Recipe Mixes", 0),
  ]),
  category("dals-pulses", "Dals & Pulses", 74),
  category("sweets-biscuits", "Süßes & Kekse", 12),
];

describe("categoryIconKey", () => {
  it("chooses by the words of the English slug", () => {
    expect(categoryIconKey(TREE[0])).toBe("grain");
    expect(categoryIconKey(TREE[1])).toBe("spices");
    expect(categoryIconKey(TREE[2])).toBe("pulses");
    expect(categoryIconKey(TREE[3])).toBe("sweets");
  });

  it("falls back to a tag for a slug it does not know", () => {
    expect(categoryIconKey(category("new-arrivals", "New", 1))).toBe("tag");
  });
});

import type { Category } from "@/lib/api/types";

// The categories the search suggests while the customer types (owner,
// 2026-11-30, with the search "Prism Edge"). The category tree is on the
// page already (the header's menus are drawn from it), so the names are
// matched in the browser, without a request: the API has no search of
// categories.

/** Lower case without accents, as the API matches products (doc 7.2). */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** A category that matches, and the category it stands under. */
export interface CategoryMatch {
  category: Category;
  parent: Category | null;
}

function walk(
  categories: readonly Category[],
  parent: Category | null,
  into: CategoryMatch[],
): void {
  for (const category of categories) {
    into.push({ category, parent });
    walk(category.children, category, into);
  }
}

/** The words of a name: "Dals & Pulses" is "dals" and "pulses". */
function wordsOf(name: string): string[] {
  return fold(name)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * The categories of any level whose name has, for every word typed, a
 * word that begins with it ("bas ri" finds "Basmati Rice"). A name that
 * begins with the first word typed comes first, then the category with
 * more products; a category without products is left out.
 */
export function matchCategories(
  categories: readonly Category[],
  q: string,
  limit: number,
): CategoryMatch[] {
  const typed = wordsOf(q);
  if (typed.length === 0) return [];
  const all: CategoryMatch[] = [];
  walk(categories, null, all);
  const leads = (match: CategoryMatch) =>
    fold(match.category.name).startsWith(typed[0]) ? 0 : 1;
  return all
    .filter(({ category }) => {
      if (category.productCount <= 0) return false;
      const words = wordsOf(category.name);
      return typed.every((part) => words.some((word) => word.startsWith(part)));
    })
    .sort(
      (a, b) =>
        leads(a) - leads(b) ||
        b.category.productCount - a.category.productCount,
    )
    .slice(0, limit);
}

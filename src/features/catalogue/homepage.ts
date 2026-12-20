import type { ComponentProps } from "react";
import type { Link } from "@/i18n/navigation";
import type {
  Homepage,
  HomepageLayout,
  HomepageSection,
} from "@/lib/api/types";
import { shopLink, type ShopLink } from "@/lib/navigation/shop-link";

type Href = ComponentProps<typeof Link>["href"];

// The home page as the admin arranges it (doc 30): which sections the page
// renders, and where "See all" and a brand lead. What a section holds, in
// which order and how much of it, is the API's: nothing here sorts,
// filters, cuts or fills up the items.

const TYPES: readonly string[] = ["products", "categories", "brands"];

/**
 * The sections the home page renders, in the order answered. An empty list
 * means the built-in home page: the admin's page is switched off, holds no
 * section, or could not be read. A section the page cannot show is passed
 * over (a type this shop does not know yet; the API leaves a section
 * without items out itself), and when none is left the built-in page shows
 * too, so the home page is never empty.
 */
export function homepageSections(
  homepage: Homepage | null | undefined,
): HomepageSection[] {
  if (!homepage?.enabled || !Array.isArray(homepage.sections)) return [];
  return homepage.sections.filter(
    (section) =>
      TYPES.includes(section.type) &&
      Array.isArray(section.items) &&
      section.items.length > 0,
  );
}

/**
 * How a section lays its items out (homepage.md 1.4): every item at once
 * in rows (`full_grid`), or one row that moves sideways. The row is also
 * what a section without the field shows (an API older than 2026-12-20)
 * and what any value this shop does not know is laid out as.
 */
export function sectionLayout(
  section: Pick<HomepageSection, "displayLayout">,
): HomepageLayout {
  return section.displayLayout === "full_grid"
    ? "full_grid"
    : "horizontal_scroll";
}

/**
 * Where "See all" of a section leads; `null` for a section without one.
 * With an address of the admin: another site (`isExternal`, an `https://`
 * address for a new tab) or a path of the shop, linked like the `linkUrl`
 * of a banner and keeping its query string. Without one: the list the
 * section's `target` names, which the shop knows the address of.
 */
export function seeAllLink(
  section: Pick<HomepageSection, "seeAll" | "category">,
): ShopLink | null {
  const seeAll = section.seeAll;
  if (!seeAll) return null;
  if (seeAll.linkUrl) {
    if (!seeAll.isExternal) return shopLink(seeAll.linkUrl);
    return /^https:\/\//i.test(seeAll.linkUrl)
      ? { url: seeAll.linkUrl, external: true }
      : null;
  }
  switch (seeAll.target) {
    case "products":
      return "/products";
    case "deals":
      return { pathname: "/products", query: { onSale: "1" } };
    case "new_arrivals":
      return { pathname: "/products", query: { sort: "newest" } };
    case "category":
      // Without its category (hidden meanwhile) the API answers no section.
      return section.category
        ? {
            pathname: "/category/[slug]",
            params: { slug: section.category.slug },
          }
        : null;
    case "categories":
      return "/categories";
    default:
      return null;
  }
}

/** The product list filtered by a brand, by the name the products carry. */
export function brandLink(name: string): Href {
  return { pathname: "/products", query: { brand: name } };
}

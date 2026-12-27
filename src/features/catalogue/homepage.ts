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
// renders, where "View all" and a brand lead, and which products are the
// bestsellers. What a section holds, in which order and how much of it, is
// the API's: nothing here sorts, filters, cuts or fills up the items.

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

/** The page of one section: every item of it at once. */
export const sectionHref = (id: string) => ({
  pathname: "/selection/[id]" as const,
  params: { id },
});

/**
 * Where "View all" of a section leads; `null` for a section without one.
 * Every section laid out as a row has it, whether or not the admin
 * switched "See all" on, and a grid has none, since it shows every item
 * already (owner, 2026-12-27). It leads, in this order, to:
 *
 * 1. the address the admin named: another site (`isExternal`, an
 *    `https://` address for a new tab) or a path of the shop, linked like
 *    the `linkUrl` of a banner and keeping its query string;
 * 2. the list the section follows, where the shop has that list and it
 *    holds more than the section's limit lets through: the reduced
 *    products, the newest ones, the page of its category, the page of all
 *    categories;
 * 3. the page of the section itself (`sectionHref`), which shows all its
 *    items at once: what a section picked by hand, the bestsellers, the
 *    featured products and the brands have no other list for.
 */
export function viewAllLink(
  section: Pick<
    HomepageSection,
    "id" | "type" | "source" | "displayLayout" | "seeAll" | "category"
  >,
): ShopLink | null {
  if (sectionLayout(section) === "full_grid") return null;
  const address = section.seeAll?.linkUrl;
  if (address) {
    // The API takes no other address; one that is none is passed over.
    const named: ShopLink | null = !section.seeAll?.isExternal
      ? shopLink(address)
      : /^https:\/\//i.test(address)
        ? { url: address, external: true }
        : null;
    if (named) return named;
  }
  if (section.type === "products") {
    if (section.source === "deals") {
      return { pathname: "/products", query: { onSale: "1" } };
    }
    if (section.source === "new_arrivals") {
      return { pathname: "/products", query: { sort: "newest" } };
    }
    // Without its category (hidden meanwhile) the API answers no section.
    if (section.source === "category" && section.category) {
      return {
        pathname: "/category/[slug]",
        params: { slug: section.category.slug },
      };
    }
  }
  if (section.type === "categories" && section.source === "main") {
    return "/categories";
  }
  return sectionHref(section.id);
}

/**
 * The products that carry the "Bestseller" tag (owner, 2026-12-27): those
 * of the live sections whose content the admin set to "Bestsellers"
 * (`source: "bestsellers"`, homepage.md 1.3), which the API fills with
 * what sold most. By product, as the API counts the sales: every pack
 * size of such a product carries the tag. A section picked by hand is not
 * one of them whatever its title says, and while the homepage is switched
 * off or holds no such section, no product carries the tag.
 */
export function bestsellerIds(homepage: Homepage | null | undefined): string[] {
  const ids = new Set<string>();
  for (const section of homepageSections(homepage)) {
    if (section.type !== "products" || section.source !== "bestsellers") {
      continue;
    }
    for (const product of section.items) ids.add(product.id);
  }
  return [...ids];
}

/** The product list filtered by a brand, by the name the products carry. */
export function brandLink(name: string): Href {
  return { pathname: "/products", query: { brand: name } };
}

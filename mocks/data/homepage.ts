// Fixture sections of the mock API (doc 30, homepage.md): the homepage as
// the admin arranges it, sections of products, categories or brands. A
// section names what it shows and copies nothing: names, prices, pictures
// and stock are read from the catalogue when the page is put together.
// The homepage starts switched off, as in the API, so the shop shows its
// built-in home page until `POST /__mock/homepage { enabled: true }`.
// Everything here is invented sample data for development and tests.

import { categories } from "./catalogue.ts";

export type HomepageSectionType = "products" | "categories" | "brands";

export type HomepageSource =
  | "manual"
  | "bestsellers"
  | "deals"
  | "new_arrivals"
  | "featured"
  | "category"
  | "main"
  | "all";

/** One thing the admin picked for a manual section. */
export interface HomepageItemRecord {
  productId?: string;
  /** With `productId`: exactly this pack size; without: the default one. */
  variantId?: string | null;
  categoryId?: string;
  brand?: string;
}

export interface HomepageSectionRecord {
  id: string;
  /** English is required; German falls back to English. */
  title: { en: string; de?: string };
  type: HomepageSectionType;
  source: HomepageSource;
  /** Read while `source` is `manual`, in the admin's order. */
  items: HomepageItemRecord[];
  /** The category of the source `category`. */
  categoryId: string | null;
  /** The days of sales the source `bestsellers` counts. */
  salesPeriodDays: number;
  maxItems: number;
  /**
   * How the shop lays the items out (homepage.md 1.4): `horizontal_scroll`
   * or `full_grid`. A section stored before 2026-12-20 carries none and is
   * answered as `horizontal_scroll`. The control of the mock keeps any
   * text, so a test can play an API that knows a later layout.
   */
  displayLayout?: string;
  /**
   * The admin's switch "Bestseller tag" (homepage.md 1.5): the shop marks
   * the products of the section. Only a section of products has it; a
   * section stored before 2026-12-27 carries none and reads as `false`.
   * `null` is the mock's own: the answer then leaves the field out, as an
   * API older than that day does.
   */
  bestsellerTag?: boolean | null;
  hideSoldOut: boolean;
  showSeeAll: boolean;
  /** A path of the shop, an `https://` address, or the list behind the section. */
  seeAllUrl: string | null;
  isActive: boolean;
}

/** The fields a section has when nothing else is said (homepage.md 3). */
export const HOMEPAGE_SECTION_DEFAULTS = {
  source: "manual",
  items: [],
  categoryId: null,
  salesPeriodDays: 30,
  maxItems: 8,
  displayLayout: "horizontal_scroll",
  bestsellerTag: false,
  hideSoldOut: false,
  showSeeAll: false,
  seeAllUrl: null,
} as const satisfies Partial<HomepageSectionRecord>;

const categoryId = (slug: string): string => {
  const record = categories.find((c) => c.slug.en === slug);
  if (!record) throw new Error(`No category "${slug}" in the fixtures.`);
  return record.id;
};

function section(
  number: number,
  fields: Pick<HomepageSectionRecord, "title" | "type"> &
    Partial<HomepageSectionRecord>,
): HomepageSectionRecord {
  return {
    ...HOMEPAGE_SECTION_DEFAULTS,
    id: `676400000000000000000a${number.toString().padStart(2, "0")}`,
    isActive: true,
    ...fields,
  };
}

/** The sections in display order. The array's order is the page's. */
export const homepageSections: HomepageSectionRecord[] = [
  section(1, {
    title: { en: "Top Categories", de: "Beliebte Kategorien" },
    type: "categories",
    items: ["rice", "spices", "snacks", "fresh-fruit", "ghee-and-dairy"].map(
      (slug) => ({ categoryId: categoryId(slug) }),
    ),
    // Every category at once, in rows: the other sections are rows.
    displayLayout: "full_grid",
    showSeeAll: true,
  }),
  // Nothing is sold in the fixtures, so this section has nothing to show
  // and is left out of the answer until an order is paid.
  section(2, {
    title: { en: "Bestsellers", de: "Bestseller" },
    type: "products",
    source: "bestsellers",
    showSeeAll: true,
  }),
  section(3, {
    title: { en: "Deals & Offers", de: "Angebote" },
    type: "products",
    source: "deals",
    showSeeAll: true,
  }),
  section(4, {
    title: { en: "Featured Brands", de: "Unsere Marken" },
    type: "brands",
    items: ["MDH", "Amul", "Haldiram's", "Radhe", "Wagh Bakri"].map(
      (brand) => ({ brand }),
    ),
  }),
  section(5, {
    title: { en: "New Arrivals", de: "Neu im Shop" },
    type: "products",
    source: "new_arrivals",
    showSeeAll: true,
  }),
  section(6, {
    title: { en: "Rice", de: "Reis" },
    type: "products",
    source: "category",
    categoryId: categoryId("rice"),
    showSeeAll: true,
  }),
];

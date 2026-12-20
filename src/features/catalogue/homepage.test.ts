import { describe, expect, it } from "vitest";
import type {
  CategoryEntry,
  Homepage,
  HomepageSeeAll,
  HomepageSection,
  ProductSummary,
} from "@/lib/api/types";
import {
  brandLink,
  homepageSections,
  sectionLayout,
  seeAllLink,
} from "./homepage";

const product = (id: string) => ({ id, variantId: id }) as ProductSummary;

const section = (
  id: string,
  fields: Partial<HomepageSection> = {},
): HomepageSection =>
  ({
    id,
    type: "products",
    source: "manual",
    title: `Section ${id}`,
    seeAll: null,
    category: null,
    items: [product(`${id}-1`)],
    ...fields,
  }) as HomepageSection;

describe("homepageSections", () => {
  it("answers none while the built-in home page is to show", () => {
    // Switched off, whatever the sections say.
    expect(
      homepageSections({ enabled: false, sections: [section("a")] }),
    ).toEqual([]);
    // Switched on without a section.
    expect(homepageSections({ enabled: true, sections: [] })).toEqual([]);
    // An answer that is none.
    expect(homepageSections(null)).toEqual([]);
    expect(homepageSections(undefined)).toEqual([]);
    expect(homepageSections({ enabled: true } as Homepage)).toEqual([]);
  });

  it("keeps the sections and their items in the order answered", () => {
    const sections = [
      section("c", {
        type: "categories",
        items: [{ id: "z" }, { id: "a" }] as CategoryEntry[],
      }),
      section("a", { items: [product("9"), product("1"), product("5")] }),
      section("b", {
        type: "brands",
        items: [{ name: "MDH", productCount: 5, image: null }],
      }),
    ];
    const shown = homepageSections({ enabled: true, sections });
    expect(shown).toEqual(sections);
    expect(shown.map((s) => s.id)).toEqual(["c", "a", "b"]);
    expect(shown[1].items.map((item) => (item as ProductSummary).id)).toEqual([
      "9",
      "1",
      "5",
    ]);
  });

  it("passes over a section the page cannot show", () => {
    const shown = homepageSections({
      enabled: true,
      sections: [
        section("text", { type: "text" } as unknown as HomepageSection),
        section("empty", { items: [] }),
        section("rows"),
      ],
    });
    expect(shown.map((s) => s.id)).toEqual(["rows"]);
  });

  it("answers none when no section can be shown: the built-in page shows", () => {
    expect(
      homepageSections({
        enabled: true,
        sections: [section("empty", { items: [] })],
      }),
    ).toEqual([]);
  });
});

describe("seeAllLink", () => {
  const seeAll = (fields: Partial<HomepageSeeAll>): HomepageSeeAll => ({
    linkUrl: null,
    isExternal: false,
    target: "products",
    ...fields,
  });
  const rice = { id: "c1", slug: "reis", name: "Reis" };

  it("is no link for a section without See all", () => {
    expect(seeAllLink({ seeAll: null, category: null })).toBeNull();
  });

  it("leads to the list the target names", () => {
    const to = (target: HomepageSeeAll["target"], category = null as never) =>
      seeAllLink({ seeAll: seeAll({ target }), category });
    expect(to("products")).toBe("/products");
    expect(to("deals")).toEqual({
      pathname: "/products",
      query: { onSale: "1" },
    });
    expect(to("new_arrivals")).toEqual({
      pathname: "/products",
      query: { sort: "newest" },
    });
    expect(to("categories")).toBe("/categories");
    expect(to("category", rice as never)).toEqual({
      pathname: "/category/[slug]",
      params: { slug: "reis" },
    });
  });

  it("is no link for a category target without its category, or an unknown target", () => {
    expect(
      seeAllLink({ seeAll: seeAll({ target: "category" }), category: null }),
    ).toBeNull();
    expect(
      seeAllLink({
        seeAll: seeAll({ target: "offers" as HomepageSeeAll["target"] }),
        category: null,
      }),
    ).toBeNull();
  });

  it("opens the admin's address of another site in a new tab", () => {
    expect(
      seeAllLink({
        seeAll: seeAll({
          linkUrl: "https://example.com/recipes?x=1",
          isExternal: true,
        }),
        category: rice,
      }),
    ).toEqual({ url: "https://example.com/recipes?x=1", external: true });
  });

  it("refuses an outside address that is not https", () => {
    for (const linkUrl of ["http://example.com", "javascript:alert(1)"]) {
      expect(
        seeAllLink({
          seeAll: seeAll({ linkUrl, isExternal: true }),
          category: null,
        }),
      ).toBeNull();
    }
  });

  it("turns the admin's path of the shop into a link, before the target", () => {
    const to = (linkUrl: string) =>
      seeAllLink({
        seeAll: seeAll({ linkUrl, target: "deals" }),
        category: null,
      });
    expect(to("/categories/rice")).toEqual({
      pathname: "/category/[slug]",
      params: { slug: "rice" },
    });
    // The query string of the path goes with it.
    expect(to("/products?brand=MDH&onSale=1")).toEqual({
      pathname: "/products",
      query: { brand: "MDH", onSale: "1" },
    });
    // A path the shop does not know by name stays as it is.
    expect(to("/offers/diwali")).toEqual({
      url: "/offers/diwali",
      external: false,
    });
  });
});

describe("brandLink", () => {
  it("leads to the product list filtered by the brand's name", () => {
    expect(brandLink("Haldiram's")).toEqual({
      pathname: "/products",
      query: { brand: "Haldiram's" },
    });
  });
});

describe("sectionLayout", () => {
  it("is the layout the admin chose for the section", () => {
    expect(sectionLayout({ displayLayout: "full_grid" })).toBe("full_grid");
    expect(sectionLayout({ displayLayout: "horizontal_scroll" })).toBe(
      "horizontal_scroll",
    );
  });

  it("is the row for a section without one and for a value the shop does not know", () => {
    // An API older than 2026-12-20.
    expect(sectionLayout({})).toBe("horizontal_scroll");
    expect(sectionLayout({ displayLayout: undefined })).toBe(
      "horizontal_scroll",
    );
    // A layout of a later API, and a value that is none.
    expect(sectionLayout({ displayLayout: "masonry" })).toBe(
      "horizontal_scroll",
    );
    expect(sectionLayout({ displayLayout: "FULL_GRID" })).toBe(
      "horizontal_scroll",
    );
    expect(sectionLayout({ displayLayout: "" })).toBe("horizontal_scroll");
    expect(sectionLayout({ displayLayout: null } as never)).toBe(
      "horizontal_scroll",
    );
  });

  it("is the same for every type of section", () => {
    const of = (type: HomepageSection["type"]) =>
      sectionLayout(section("a", { type, displayLayout: "full_grid" }));
    expect([of("products"), of("categories"), of("brands")]).toEqual([
      "full_grid",
      "full_grid",
      "full_grid",
    ]);
  });
});

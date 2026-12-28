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
  marksBestsellers,
  sectionLayout,
  viewAllLink,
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

describe("viewAllLink", () => {
  const seeAll = (fields: Partial<HomepageSeeAll>): HomepageSeeAll => ({
    linkUrl: null,
    isExternal: false,
    target: "products",
    ...fields,
  });
  const rice = { id: "c1", slug: "reis", name: "Reis" };
  const own = (id: string) => ({
    pathname: "/selection/[id]",
    params: { id },
  });

  it("gives every row one, whether or not the admin switched See all on", () => {
    expect(viewAllLink(section("a"))).toEqual(own("a"));
    expect(
      viewAllLink(section("a", { displayLayout: "horizontal_scroll" })),
    ).toEqual(own("a"));
    expect(viewAllLink(section("a", { seeAll: seeAll({}) }))).toEqual(own("a"));
    // A layout this shop does not know is laid out as the row.
    expect(viewAllLink(section("a", { displayLayout: "mosaic" }))).toEqual(
      own("a"),
    );
  });

  it("gives a grid none, whatever the section offers", () => {
    const grid = { displayLayout: "full_grid" };
    expect(viewAllLink(section("a", grid))).toBeNull();
    expect(
      viewAllLink(section("a", { ...grid, seeAll: seeAll({}) })),
    ).toBeNull();
    expect(
      viewAllLink(
        section("a", { ...grid, seeAll: seeAll({ linkUrl: "/products" }) }),
      ),
    ).toBeNull();
    expect(viewAllLink(section("a", { ...grid, source: "deals" }))).toBeNull();
  });

  it("leads to the list a section follows, where the shop has that list", () => {
    expect(viewAllLink(section("a", { source: "deals" }))).toEqual({
      pathname: "/products",
      query: { onSale: "1" },
    });
    expect(viewAllLink(section("a", { source: "new_arrivals" }))).toEqual({
      pathname: "/products",
      query: { sort: "newest" },
    });
    expect(
      viewAllLink(section("a", { source: "category", category: rice })),
    ).toEqual({ pathname: "/category/[slug]", params: { slug: "reis" } });
    expect(
      viewAllLink(
        section("a", {
          type: "categories",
          source: "main",
          items: [{ id: "z" }] as CategoryEntry[],
        }),
      ),
    ).toBe("/categories");
    // The same with the admin's switch on: the target says nothing more.
    expect(
      viewAllLink(
        section("a", { source: "deals", seeAll: seeAll({ target: "deals" }) }),
      ),
    ).toEqual({ pathname: "/products", query: { onSale: "1" } });
  });

  it("leads to the page of the section where the shop has no other list of it", () => {
    for (const source of ["manual", "bestsellers", "featured", "later"]) {
      expect(viewAllLink(section("a", { source }))).toEqual(own("a"));
    }
    // A category section whose category is not answered.
    expect(viewAllLink(section("a", { source: "category" }))).toEqual(own("a"));
    // Categories picked by hand, or all of them with their sub-categories:
    // the page of all categories lists other ones.
    for (const source of ["manual", "all"]) {
      expect(
        viewAllLink(
          section("c", {
            type: "categories",
            source,
            items: [{ id: "z" }] as CategoryEntry[],
          }),
        ),
      ).toEqual(own("c"));
    }
    // A source of the products says nothing about categories or brands.
    expect(
      viewAllLink(
        section("b", {
          type: "brands",
          source: "deals",
          items: [{ name: "MDH", productCount: 5, image: null }],
        }),
      ),
    ).toEqual(own("b"));
  });

  it("opens the admin's address of another site in a new tab", () => {
    expect(
      viewAllLink(
        section("a", {
          seeAll: seeAll({
            linkUrl: "https://example.com/recipes?x=1",
            isExternal: true,
          }),
          category: rice,
        }),
      ),
    ).toEqual({ url: "https://example.com/recipes?x=1", external: true });
  });

  it("passes over an address that is none, and leads where it would without", () => {
    for (const linkUrl of ["http://example.com", "javascript:alert(1)"]) {
      expect(
        viewAllLink(
          section("a", { seeAll: seeAll({ linkUrl, isExternal: true }) }),
        ),
      ).toEqual(own("a"));
    }
    expect(
      viewAllLink(
        section("a", {
          source: "deals",
          seeAll: seeAll({ linkUrl: "//example.com/x" }),
        }),
      ),
    ).toEqual({ pathname: "/products", query: { onSale: "1" } });
  });

  it("turns the admin's path of the shop into a link, before the list of the source", () => {
    const to = (linkUrl: string) =>
      viewAllLink(
        section("a", {
          source: "deals",
          seeAll: seeAll({ linkUrl, target: "deals" }),
        }),
      );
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

describe("marksBestsellers", () => {
  it("is what the API says of the section", () => {
    expect(marksBestsellers({ bestsellerTag: true })).toBe(true);
    expect(marksBestsellers({ bestsellerTag: false })).toBe(false);
  });

  it("reads a section without the field as not marked", () => {
    // An API older than 2026-12-27.
    expect(marksBestsellers({})).toBe(false);
    expect(marksBestsellers(section("old"))).toBe(false);
  });

  it("is not derived from the source or from the title", () => {
    expect(marksBestsellers(section("b", { source: "bestsellers" }))).toBe(
      false,
    );
    expect(marksBestsellers(section("t", { title: "Bestsellers" }))).toBe(
      false,
    );
    // A section picked by hand that the admin marked.
    expect(marksBestsellers(section("hand", { bestsellerTag: true }))).toBe(
      true,
    );
    // A Bestsellers section, as the API answers it.
    expect(
      marksBestsellers(
        section("b", { source: "bestsellers", bestsellerTag: true }),
      ),
    ).toBe(true);
  });

  it("takes nothing but true for a yes", () => {
    for (const other of [null, undefined, "true", 1, {}, []]) {
      expect(marksBestsellers({ bestsellerTag: other as never })).toBe(false);
    }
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

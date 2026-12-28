import { describe, expect, it } from "vitest";
import type {
  CategoryEntry,
  HomepageBrand,
  ProductSummary,
} from "../src/lib/api/types.ts";
import { startMockApi } from "./testing.ts";

// The homepage as the admin arranges it (doc 30) through the shop's API
// client: off at the start, then the sections that are switched on and
// have something to show, in display order, each with its items ready.

const mock = startMockApi();

const titles = async (locale: "en" | "de" = "en") =>
  (await mock.guestApi().getHomepage({ locale })).sections.map((s) => s.title);

/** The first section of the answer, after the mock was given these sections. */
async function only(section: Record<string, unknown>) {
  await mock.control("homepage", { enabled: true, sections: [section] });
  return (await mock.guestApi().getHomepage()).sections[0];
}

describe("the switch of the page", () => {
  it("is off at the start: no section is answered", async () => {
    expect(await mock.guestApi().getHomepage()).toEqual({
      enabled: false,
      sections: [],
    });
  });

  it("answers the sections that have something to show once it is on", async () => {
    await mock.control("homepage", { enabled: true });
    const homepage = await mock.guestApi().getHomepage();
    expect(homepage.enabled).toBe(true);
    // "Bestsellers" has nothing to show: nothing is sold in the fixtures.
    expect(homepage.sections.map((s) => [s.title, s.type, s.source])).toEqual([
      ["Top Categories", "categories", "manual"],
      ["Deals & Offers", "products", "deals"],
      ["Featured Brands", "brands", "manual"],
      ["New Arrivals", "products", "new_arrivals"],
      ["Rice", "products", "category"],
    ]);
    expect(await titles("de")).toEqual([
      "Beliebte Kategorien",
      "Angebote",
      "Unsere Marken",
      "Neu im Shop",
      "Reis",
    ]);
  });

  it("goes back to nothing when it is switched off again", async () => {
    await mock.control("homepage", { enabled: true });
    await mock.control("homepage", { enabled: false });
    expect((await mock.guestApi().getHomepage()).sections).toEqual([]);
  });

  it("answers an error while the control says so", async () => {
    await mock.control("homepage", { enabled: true, failing: true });
    await expect(mock.guestApi().getHomepage()).rejects.toMatchObject({
      status: 500,
    });
  });
});

describe("what a section holds", () => {
  it("says where See all leads", async () => {
    await mock.control("homepage", { enabled: true });
    const { sections } = await mock.guestApi().getHomepage({ locale: "de" });
    const bySource = Object.fromEntries(sections.map((s) => [s.title, s]));
    expect(bySource["Beliebte Kategorien"].seeAll).toEqual({
      linkUrl: null,
      isExternal: false,
      target: "categories",
    });
    expect(bySource["Angebote"].seeAll?.target).toBe("deals");
    expect(bySource["Neu im Shop"].seeAll?.target).toBe("new_arrivals");
    expect(bySource["Unsere Marken"].seeAll).toBeNull();
    expect(bySource["Reis"].seeAll?.target).toBe("category");
    expect(bySource["Reis"].category).toMatchObject({
      slug: "reis",
      name: "Reis",
    });
    expect(bySource["Angebote"].category).toBeNull();
  });

  it("names the admin's address, and whether it is another site", async () => {
    const inside = await only({
      title: "Staples",
      type: "products",
      source: "featured",
      showSeeAll: true,
      seeAllUrl: "/products?onSale=1",
    });
    expect(inside.seeAll).toEqual({
      linkUrl: "/products?onSale=1",
      isExternal: false,
      target: "products",
    });
    const outside = await only({
      title: "Staples",
      type: "products",
      source: "featured",
      showSeeAll: true,
      seeAllUrl: "https://example.com/recipes",
    });
    expect(outside.seeAll).toMatchObject({
      linkUrl: "https://example.com/recipes",
      isExternal: true,
    });
  });

  it("answers products as the lists do, reduced ones for the deals", async () => {
    const deals = await only({
      title: "Deals",
      type: "products",
      source: "deals",
    });
    const items = deals.items as ProductSummary[];
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((p) => p.pricing.onSale)).toBe(true);
    const reductions = items.map((p) => p.pricing.discountPercent);
    expect(reductions).toEqual([...reductions].sort((a, b) => b - a));
    // The same object as an entry of the product list.
    const listed = await mock.guestApi().listProducts({ limit: 100 });
    const twin = listed.items.find((p) => p.id === items[0].id)!;
    expect(Object.keys(items[0]).sort()).toEqual(Object.keys(twin).sort());
  });

  it("answers the category's products as its page lists them", async () => {
    const rice = await only({
      title: "Rice",
      type: "products",
      source: "category",
      category: "rice",
      maxItems: 100,
    });
    const page = await mock.guestApi().listProducts({
      category: "rice",
      limit: 100,
    });
    expect((rice.items as ProductSummary[]).map((p) => p.variantId)).toEqual(
      page.items.map((p) => p.variantId),
    );
  });

  it("answers categories without their sub-categories, and brands with a picture", async () => {
    await mock.control("homepage", { enabled: true });
    const { sections } = await mock.guestApi().getHomepage();
    const categories = sections[0].items as CategoryEntry[];
    expect(categories.map((c) => c.slug)).toEqual([
      "rice",
      "spices",
      "snacks",
      "fresh-fruit",
      "ghee-and-dairy",
    ]);
    expect(categories.every((c) => !("children" in c))).toBe(true);
    // The one category of the fixtures with a picture of its own.
    expect(categories[0].image).not.toBeNull();
    expect(categories[1].image).toBeNull();

    const brands = sections[2].items as HomepageBrand[];
    expect(brands.map((b) => b.name)).toEqual([
      "MDH",
      "Amul",
      "Haldiram's",
      "Radhe",
      "Wagh Bakri",
    ]);
    expect(brands[0].productCount).toBeGreaterThan(0);
    expect(brands[0].image).toMatchObject({ alt: "MDH" });
    expect(brands[0].image?.sizes.medium.url).toContain("/media/");
  });
});

describe("the rules of a section", () => {
  /** Three products of the list, as the entries of a manual section. */
  async function picked() {
    const { items } = await mock.guestApi().listProducts({ limit: 3 });
    return items.map((p) => ({ productId: p.id, variantId: p.variantId }));
  }

  it("keeps the admin's order and cuts at the limit", async () => {
    const [a, b, c] = await picked();
    const manual = await only({
      title: "Picked",
      type: "products",
      items: [c, a, b],
      maxItems: 2,
    });
    expect((manual.items as ProductSummary[]).map((p) => p.variantId)).toEqual([
      c.variantId,
      a.variantId,
    ]);
  });

  it("shows a sold-out product as the lists do, unless the section hides it", async () => {
    const [a, b, c] = await picked();
    await mock.control("stock", { variantId: a.variantId, quantity: 0 });
    const shown = await only({
      title: "Picked",
      type: "products",
      items: [a, b, c],
      maxItems: 2,
    });
    const items = shown.items as ProductSummary[];
    expect(items.map((p) => p.variantId)).toEqual([a.variantId, b.variantId]);
    expect(items[0].ordering).toMatchObject({
      canOrder: false,
      reason: "sold_out",
    });
    // Left out, and not using up a place of the limit.
    const hidden = await only({
      title: "Picked",
      type: "products",
      items: [a, b, c],
      maxItems: 2,
      hideSoldOut: true,
    });
    expect((hidden.items as ProductSummary[]).map((p) => p.variantId)).toEqual([
      b.variantId,
      c.variantId,
    ]);
  });

  it("shows an entry once, and leaves out what the catalogue does not have", async () => {
    const [a, b] = await picked();
    const manual = await only({
      title: "Picked",
      type: "products",
      items: [
        a,
        { productId: "000000000000000000000000" },
        a,
        { productId: b.productId, variantId: "000000000000000000000000" },
        b,
      ],
    });
    expect((manual.items as ProductSummary[]).map((p) => p.variantId)).toEqual([
      a.variantId,
      b.variantId,
    ]);
  });

  it("leaves out a section that is switched off or has nothing to show", async () => {
    const [a] = await picked();
    await mock.control("homepage", {
      enabled: true,
      sections: [
        { title: "Off", type: "products", items: [a], isActive: false },
        { title: "Empty", type: "products", items: [] },
        {
          title: "No such brand",
          type: "brands",
          items: [{ brand: "Nobody" }],
        },
        { title: "Shown", type: "products", items: [a] },
      ],
    });
    expect(await titles()).toEqual(["Shown"]);
  });

  it("fills the bestsellers with what a test says was sold, most units first", async () => {
    const [a, b, c] = await picked();
    await mock.control("homepage", {
      sold: { [a.productId]: 2, [c.productId]: 5 },
    });
    const bestsellers = await only({
      title: "Bestsellers",
      type: "products",
      source: "bestsellers",
    });
    expect(bestsellers.source).toBe("bestsellers");
    expect((bestsellers.items as ProductSummary[]).map((p) => p.id)).toEqual([
      c.productId,
      a.productId,
    ]);
    expect(b.productId).not.toBe(a.productId);
    // Taken back: the section has nothing to show and is left out.
    await mock.control("homepage", { sold: {} });
    expect(await titles()).toEqual([]);
  });

  it("lists the main categories that hold a product", async () => {
    const main = await only({
      title: "All of the shop",
      type: "categories",
      source: "main",
      maxItems: 100,
    });
    const tree = await mock.guestApi().listCategories();
    expect((main.items as CategoryEntry[]).map((c) => c.slug)).toEqual(
      tree.items.filter((c) => c.productCount > 0).map((c) => c.slug),
    );
  });
});

describe("the bestseller tag of a section", () => {
  async function picked() {
    const { items } = await mock.guestApi().listProducts({ limit: 3 });
    return items.map((p) => ({ productId: p.id, variantId: p.variantId }));
  }

  it("is false unless the admin switched it on", async () => {
    const [a] = await picked();
    const plain = await only({
      title: "Picked",
      type: "products",
      items: [a],
    });
    expect(plain.bestsellerTag).toBe(false);
    const off = await only({
      title: "Picked",
      type: "products",
      items: [a],
      bestsellerTag: false,
    });
    expect(off.bestsellerTag).toBe(false);
  });

  it("is true for a section of products the admin switched it on for", async () => {
    const [a, b] = await picked();
    const on = await only({
      title: "Favourites",
      type: "products",
      items: [a, b],
      bestsellerTag: true,
    });
    expect(on.bestsellerTag).toBe(true);
    // Nothing else of the answer changes with it.
    const off = await only({
      title: "Favourites",
      type: "products",
      items: [a, b],
    });
    expect({ ...on, bestsellerTag: false }).toEqual(off);
  });

  it("is always true for a Bestsellers section, whatever the switch says", async () => {
    const [a] = await picked();
    await mock.control("homepage", { sold: { [a.productId]: 2 } });
    for (const bestsellerTag of [undefined, false, true]) {
      const section = await only({
        title: "Top",
        type: "products",
        source: "bestsellers",
        ...(bestsellerTag === undefined ? {} : { bestsellerTag }),
      });
      expect(section.bestsellerTag).toBe(true);
    }
  });

  it("is false for categories and brands, which cannot switch it on", async () => {
    const categories = await only({
      title: "All of the shop",
      type: "categories",
      source: "main",
    });
    expect(categories.bestsellerTag).toBe(false);
    const brands = await only({
      title: "Brands",
      type: "brands",
      items: [{ brand: "MDH" }],
    });
    expect(brands.bestsellerTag).toBe(false);
    for (const type of ["categories", "brands"]) {
      const refused = await fetch(`${mock.base()}/__mock/homepage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sections: [{ title: "No", type, bestsellerTag: true }],
        }),
      });
      expect(refused.status).toBe(400);
    }
  });

  it("is left out when a test plays an API that does not send it yet", async () => {
    const [a] = await picked();
    const old = await only({
      title: "Picked",
      type: "products",
      items: [a],
      bestsellerTag: null,
    });
    expect("bestsellerTag" in old).toBe(false);
  });

  it("stands on every section of the fixtures", async () => {
    await mock.control("homepage", { enabled: true });
    const { sections } = await mock.guestApi().getHomepage();
    expect(sections.length).toBeGreaterThan(0);
    for (const section of sections) {
      expect(section.bestsellerTag).toBe(section.source === "bestsellers");
    }
  });
});

describe("the display layout of a section", () => {
  it("is answered with every section: the row unless the admin chose the grid", async () => {
    await mock.control("homepage", { enabled: true });
    const { sections } = await mock.guestApi().getHomepage();
    expect(sections.map((s) => [s.title, s.displayLayout])).toEqual([
      ["Top Categories", "full_grid"],
      ["Deals & Offers", "horizontal_scroll"],
      ["Featured Brands", "horizontal_scroll"],
      ["New Arrivals", "horizontal_scroll"],
      ["Rice", "horizontal_scroll"],
    ]);
  });

  it("is taken by every type, and changes nothing but the layout", async () => {
    const { items } = await mock.guestApi().listProducts({ limit: 3 });
    const picks = items.map((p) => ({
      productId: p.id,
      variantId: p.variantId,
    }));
    const of = async (displayLayout?: string) => {
      await mock.control("homepage", {
        enabled: true,
        sections: [
          { title: "Products", type: "products", items: picks, displayLayout },
          {
            title: "Aisles",
            type: "categories",
            source: "main",
            displayLayout,
          },
          {
            title: "Brands",
            type: "brands",
            items: [{ brand: "MDH" }, { brand: "Amul" }],
            displayLayout,
          },
        ],
      });
      return (await mock.guestApi().getHomepage()).sections;
    };
    const rows = await of();
    const grids = await of("full_grid");
    expect(rows.map((s) => s.displayLayout)).toEqual([
      "horizontal_scroll",
      "horizontal_scroll",
      "horizontal_scroll",
    ]);
    expect(grids.map((s) => s.displayLayout)).toEqual([
      "full_grid",
      "full_grid",
      "full_grid",
    ]);
    // The same items in the same order, whichever the layout.
    expect(grids.map((s) => s.items)).toEqual(rows.map((s) => s.items));
  });
});

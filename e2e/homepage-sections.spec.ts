import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";
import { MOCK, missingTexts } from "./helpers";

// The home page as the admin arranges it (doc 30): sections of products,
// categories or brands between the hero and the reviews, in the place of
// "Popular categories", "Popular right now" and the rows of the categories.
// While the admin's page is off, empty or cannot be read, the built-in
// page stays.
//
// The shop reads the sections on its server and keeps the answer for five
// minutes, like the catalogue. `next dev` reads it afresh for a page that
// is asked for the way a hard reload asks (`Cache-Control: no-cache`), so
// every page of this spec is opened that way and shows the homepage as the
// mock has it. Run this spec against `next dev`.

// The first visit of a page compiles it in `next dev`.
test.describe.configure({ timeout: 180_000 });
const COMPILED = { timeout: 120_000 };

test.beforeEach(async ({ page, request }) => {
  await request.post(`${MOCK}/__mock/reset`);
  await page.route("http://localhost:3001/**", async (route) => {
    const sent = route.request();
    await route.continue(
      sent.isNavigationRequest()
        ? { headers: { ...sent.headers(), "cache-control": "no-cache" } }
        : {},
    );
  });
});

// The mock and the shop's server are shared with the specs that follow:
// the mock goes back to its start, and the home page is asked for once
// more in each language the same way, so that the answer the server keeps
// for the next five minutes is the one of a homepage that is switched off.
test.afterAll(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
  for (const home of ["/en", "/de"]) {
    await request.get(home, { headers: { "cache-control": "no-cache" } });
  }
});

/** The homepage as the admin would set it: the switch, the sections. */
const arrange = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${MOCK}/__mock/homepage`, { data });

const region = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });

/** The headings of the regions of the page, in reading order. */
const headings = (page: Page) =>
  page.getByRole("main").getByRole("heading", { level: 2 }).allTextContents();

/**
 * Brings a link into view and waits until it stands still, for a click:
 * the page scrolls smoothly, and the arrows beside the link go once the
 * row is measured and fits. A click sent while the link still moves is
 * pressed on it and let go beside it.
 */
async function atRest(link: Locator) {
  await link.scrollIntoViewIfNeeded();
  let before = "";
  await expect(async () => {
    const now = JSON.stringify(await link.boundingBox());
    const still = now === before;
    before = now;
    expect(still).toBe(true);
  }).toPass({ intervals: [300] });
}

/** The id of a section of the page, which its heading carries. */
async function sectionId(page: Page, title: string) {
  const id = await region(page, title)
    .getByRole("heading", { name: title, exact: true })
    .getAttribute("id");
  return (id ?? "").replace("home-section-", "");
}

/** Three products of the catalogue, as the entries of a manual section. */
async function picked(request: APIRequestContext) {
  const response = await request.get(`${MOCK}/v1/store/products?limit=3`);
  const { items } = (await response.json()) as {
    items: { id: string; variantId: string; slug: string }[];
  };
  return items.map((product) => ({
    // A card is one link to the page of its pack size.
    href: `/en/products/${product.slug}`,
    entry: { productId: product.id, variantId: product.variantId },
  }));
}

test.describe("the built-in home page stays", () => {
  const cases: [string, Record<string, unknown> | null][] = [
    ["while the admin's page is switched off", null],
    [
      "while it is switched on without a section",
      { enabled: true, sections: [] },
    ],
    ["while its sections cannot be read", { enabled: true, failing: true }],
  ];
  for (const [name, state] of cases) {
    test(name, async ({ page, request }) => {
      if (state) await arrange(request, state);
      await page.goto("/en");
      await expect(
        region(page, "Popular categories").getByRole("link", { name: /^Rice/ }),
      ).toHaveAttribute("href", "/en/category/rice");
      await expect(
        region(page, "Popular right now").getByRole("article").first(),
      ).toBeVisible();
      // A row of a category, with its pack sizes in rounds.
      await expect(region(page, "Rice").getByRole("article")).toHaveCount(5);
      expect(await headings(page)).toEqual(
        expect.arrayContaining(["Popular categories", "Popular right now"]),
      );
      await expect(region(page, "Top Categories")).toHaveCount(0);
    });
  }
});

test.describe("the sections of the admin", () => {
  test("stand in their order under the hero, in the place of the built-in regions", async ({
    page,
    request,
  }) => {
    const missing = missingTexts(page);
    // What the browser asks the API for: a section has no further pages.
    const asked: string[] = [];
    page.on("request", (sent) => {
      if (sent.url().includes("/v1/store/products")) asked.push(sent.url());
    });
    await arrange(request, { enabled: true });
    await page.goto("/en");
    // "Bestsellers" has nothing to show (nothing is sold) and has no heading.
    expect(await headings(page)).toEqual([
      "Top Categories",
      "Deals & Offers",
      "Featured Brands",
      "New Arrivals",
      "Rice",
    ]);
    // The hero is where it was.
    await expect(
      page.getByRole("region", { name: "Offers and news" }),
    ).toBeVisible();

    // Categories: the category cards, in the admin's order.
    const categories = region(page, "Top Categories");
    await expect(categories.getByRole("listitem")).toHaveCount(5);
    await expect(
      categories.getByRole("listitem").first().getByRole("link"),
    ).toHaveAttribute("href", "/en/category/rice");
    // A category without a picture shows the mark: no product stands in.
    await expect(
      categories.getByRole("link", { name: /^Spices/ }).locator("img"),
    ).toHaveAttribute("src", /radhe-logo/);

    // Products: the cards of the lists, every one of the answer.
    const deals = region(page, "Deals & Offers");
    const offered = (await (
      await request.get(`${MOCK}/v1/store/homepage`)
    ).json()) as { sections: { title: string; items: unknown[] }[] };
    const count = (title: string) =>
      offered.sections.find((s) => s.title === title)!.items.length;
    await expect(deals.getByRole("article")).toHaveCount(
      count("Deals & Offers"),
    );
    await expect(region(page, "New Arrivals").getByRole("article")).toHaveCount(
      count("New Arrivals"),
    );
    await expect(region(page, "Rice").getByRole("article")).toHaveCount(
      count("Rice"),
    );

    // The row is complete: turning to its end asks the API for nothing.
    await region(page, "New Arrivals")
      .getByRole("list")
      .evaluate((list) => list.scrollTo({ left: list.scrollWidth }));
    await page.waitForTimeout(500);
    expect(asked).toEqual([]);
    expect(missing).toEqual([]);

    const { violations } = await new AxeBuilder({ page })
      .include("main")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      violations.map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([]);
  });

  test("carry their German titles on the German page", async ({
    page,
    request,
  }) => {
    await arrange(request, { enabled: true });
    await page.goto("/de");
    expect(await headings(page)).toEqual([
      "Beliebte Kategorien",
      "Angebote",
      "Unsere Marken",
      "Neu im Shop",
      "Reis",
    ]);
    await expect(
      region(page, "Reis").getByRole("link", { name: "Reis: alle ansehen" }),
    ).toHaveAttribute("href", "/de/kategorie/reis");
    await expect(
      region(page, "Angebote").getByRole("link", {
        name: "Angebote: alle ansehen",
      }),
    ).toHaveAttribute("href", "/de/produkte?onSale=1");
  });

  test("View all stands beside every row and leads to what the section holds", async ({
    page,
    request,
  }) => {
    const featured = { type: "products", source: "featured" };
    await arrange(request, {
      enabled: true,
      sections: [
        { title: "All of it", ...featured, showSeeAll: true },
        { title: "Deals", type: "products", source: "deals", showSeeAll: true },
        { title: "New", type: "products", source: "new_arrivals" },
        {
          title: "Snack shelf",
          type: "products",
          source: "category",
          category: "snacks",
        },
        { title: "Aisles", type: "categories", source: "main" },
        {
          title: "Recipes",
          ...featured,
          showSeeAll: true,
          seeAllUrl: "https://example.com/recipes",
        },
        {
          title: "MDH week",
          ...featured,
          showSeeAll: true,
          seeAllUrl: "/products?brand=MDH",
        },
        {
          title: "Spice rack",
          ...featured,
          showSeeAll: true,
          seeAllUrl: "/categories/spices",
        },
        // The admin's switch is off: the row has its link all the same.
        { title: "No switch", ...featured },
        {
          title: "Shown whole",
          ...featured,
          displayLayout: "full_grid",
          showSeeAll: true,
        },
      ],
    });
    await page.goto("/en");
    const link = (title: string) =>
      region(page, title).getByRole("link", { name: `View all ${title}` });
    // What the shop has no other list of: the page of the section itself.
    await expect(link("All of it")).toHaveAttribute(
      "href",
      `/en/selection/${await sectionId(page, "All of it")}`,
    );
    await expect(link("No switch")).toHaveAttribute(
      "href",
      `/en/selection/${await sectionId(page, "No switch")}`,
    );
    // The list a section follows, with or without the admin's switch.
    await expect(link("Deals")).toHaveAttribute(
      "href",
      "/en/products?onSale=1",
    );
    await expect(link("New")).toHaveAttribute(
      "href",
      "/en/products?sort=newest",
    );
    await expect(link("Snack shelf")).toHaveAttribute(
      "href",
      "/en/category/snacks",
    );
    await expect(link("Aisles")).toHaveAttribute("href", "/en/categories");
    // Another site: a new tab that cannot reach back.
    await expect(link("Recipes")).toHaveAttribute(
      "href",
      "https://example.com/recipes",
    );
    await expect(link("Recipes")).toHaveAttribute("target", "_blank");
    await expect(link("Recipes")).toHaveAttribute("rel", "noopener noreferrer");
    // A path of the shop keeps its query string.
    await expect(link("MDH week")).toHaveAttribute(
      "href",
      "/en/products?brand=MDH",
    );
    await expect(link("Spice rack")).toHaveAttribute(
      "href",
      "/en/category/spices",
    );
    await expect(link("All of it")).toHaveText("View all");
    // A grid shows every item already: its heading stands alone.
    await expect(
      region(page, "Shown whole").getByRole("heading", { name: "Shown whole" }),
    ).toBeVisible();
    await expect(
      region(page, "Shown whole").getByRole("link", { name: /View all/ }),
    ).toHaveCount(0);

    // The German page builds the same links in German.
    await page.goto("/de");
    const german = (title: string) =>
      region(page, title).getByRole("link", { name: `${title}: alle ansehen` });
    await expect(german("Snack shelf")).toHaveAttribute(
      "href",
      "/de/kategorie/snacks",
    );
    await expect(german("MDH week")).toHaveAttribute(
      "href",
      "/de/produkte?brand=MDH",
    );
    await expect(german("New")).toHaveAttribute(
      "href",
      "/de/produkte?sort=newest",
    );

    // The link of the deals opens the list of the reduced products.
    await atRest(german("Deals"));
    await german("Deals").click();
    await expect(page).toHaveURL(/\/de\/produkte\?onSale=1$/, COMPILED);
  });

  test("a sold-out product is shown as the lists show it, in its place", async ({
    page,
    request,
  }) => {
    const [first, second, third] = await picked(request);
    await request.post(`${MOCK}/__mock/stock`, {
      data: { variantId: first.entry.variantId, quantity: 0 },
    });
    await arrange(request, {
      enabled: true,
      sections: [
        {
          title: "Picked for you",
          type: "products",
          items: [third.entry, first.entry, second.entry],
        },
      ],
    });
    await page.goto("/en");
    const cards = region(page, "Picked for you").getByRole("article");
    // The admin's order, the sold-out one not moved to the end.
    await expect(cards).toHaveCount(3);
    const linkOf = (place: number) =>
      cards.nth(place).getByRole("link").first();
    await expect(linkOf(0)).toHaveAttribute("href", third.href);
    await expect(linkOf(1)).toHaveAttribute("href", first.href);
    await expect(cards.nth(1)).toContainText("Sold out");
    await expect(cards.nth(0)).not.toContainText("Sold out");
    await expect(linkOf(2)).toHaveAttribute("href", second.href);
  });

  test("a brand is a tile that leads to the products of the brand", async ({
    page,
    request,
  }) => {
    await arrange(request, { enabled: true });
    await page.goto("/en");
    const brands = region(page, "Featured Brands");
    await expect(brands.getByRole("listitem")).toHaveCount(5);
    // A row: "View all" leads to the page of the section.
    await expect(
      brands.getByRole("link", { name: "View all Featured Brands" }),
    ).toHaveAttribute(
      "href",
      `/en/selection/${await sectionId(page, "Featured Brands")}`,
    );
    const tile = brands.getByRole("link", { name: "MDH", exact: true });
    await expect(tile).toHaveAttribute("href", "/en/products?brand=MDH");
    // The picture of one of the brand's products, in the API's widths.
    await expect(tile.locator("img")).toHaveAttribute("srcset", /\/media\//);
    await expect(
      brands.getByRole("link", { name: "Wagh Bakri", exact: true }),
    ).toHaveAttribute("href", /\/en\/products\?brand=Wagh(\+|%20)Bakri$/);

    await atRest(tile);
    await tile.click();
    await expect(page).toHaveURL(/\/en\/products\?brand=MDH$/, COMPILED);
    const cards = page.getByRole("main").getByRole("article");
    await expect(cards.first()).toBeVisible();
    for (const card of await cards.all()) {
      await expect(card).toContainText("MDH");
    }
  });

  test("the first pictures of the first section load at once, the rest lazily", async ({
    page,
    request,
  }) => {
    await arrange(request, {
      enabled: true,
      sections: [
        { title: "First", type: "products", source: "new_arrivals" },
        { title: "Second", type: "products", source: "new_arrivals" },
        { title: "Aisles", type: "categories", source: "main" },
      ],
    });
    await page.goto("/en");
    const loading = (title: string) =>
      region(page, title)
        .getByRole("listitem")
        .locator("img")
        .evaluateAll((pictures) =>
          pictures.map((picture) => picture.getAttribute("loading")),
        );
    // The rows are on the page before their pictures are read.
    await expect(
      region(page, "Aisles").getByRole("listitem").first(),
    ).toBeVisible();
    await expect(region(page, "First").getByRole("article")).not.toHaveCount(0);
    const first = await loading("First");
    expect(first.slice(0, 4)).toEqual(["eager", "eager", "eager", "eager"]);
    expect(first.slice(4).every((value) => value === "lazy")).toBe(true);
    expect((await loading("Second")).every((value) => value === "lazy")).toBe(
      true,
    );
    expect((await loading("Aisles")).every((value) => value === "lazy")).toBe(
      true,
    );
  });
});

// The layout of a section (homepage.md 1.4), chosen by the admin for that
// section alone: one row that moves sideways, or every item at once in a
// grid. The cards and what they show are the same in both.
test.describe("the page of one section", () => {
  test("shows every item of the section at once, as the cards of the row", async ({
    page,
    request,
  }) => {
    const [first, second, third] = await picked(request);
    await arrange(request, {
      enabled: true,
      sections: [
        {
          title: "Picked for you",
          type: "products",
          items: [third.entry, first.entry, second.entry],
        },
      ],
    });
    await page.goto("/en");
    const id = await sectionId(page, "Picked for you");
    const link = region(page, "Picked for you").getByRole("link", {
      name: "View all Picked for you",
    });
    await atRest(link);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/en/selection/${id}$`), COMPILED);
    await expect(
      page.getByRole("heading", { level: 1, name: "Picked for you" }),
    ).toBeVisible();
    // The items of the row, in the admin's order, as one grid.
    const grid = page.getByRole("main").locator('ul[data-layout="grid"]');
    await expect(grid.getByRole("article")).toHaveCount(3);
    expect(
      await grid
        .getByRole("article")
        .evaluateAll((cards) =>
          cards.map((card) => card.querySelector("a")?.getAttribute("href")),
        ),
    ).toEqual([third.href, first.href, second.href]);
    // Not a page for a search engine: its items stand in the lists.
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );

    // The same page in German, under its German address.
    await page.goto(`/de/auswahl/${id}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Picked for you" }),
    ).toBeVisible();
    await expect(page.getByRole("main").getByRole("article")).toHaveCount(3);
  });

  test("lists the categories and the brands of a section too", async ({
    page,
    request,
  }) => {
    // The sections of the fixtures: categories and brands picked by hand.
    await arrange(request, { enabled: true });
    await page.goto("/en");
    const brands = await sectionId(page, "Featured Brands");
    const categories = await sectionId(page, "Top Categories");

    await page.goto(`/en/selection/${brands}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Featured Brands" }),
    ).toBeVisible(COMPILED);
    const grid = page.getByRole("main").locator('ul[data-layout="grid"]');
    await expect(grid.getByRole("listitem")).toHaveCount(5);
    await expect(
      grid.getByRole("link", { name: "MDH", exact: true }),
    ).toHaveAttribute("href", "/en/products?brand=MDH");

    // A section that is a grid on the home page has its page all the same.
    await page.goto(`/en/selection/${categories}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Top Categories" }),
    ).toBeVisible();
    await expect(grid.getByRole("listitem")).toHaveCount(5);
    await expect(grid.getByRole("link").first()).toHaveAttribute(
      "href",
      "/en/category/rice",
    );
  });

  test("is not found for a section that is not live", async ({
    page,
    request,
  }) => {
    await arrange(request, { enabled: true });
    await page.goto("/en");
    const id = await sectionId(page, "Featured Brands");
    const unknown = await page.goto("/en/selection/000000000000000000000000");
    expect(unknown?.status()).toBe(404);
    // The homepage is switched off: its sections have no page any more.
    await arrange(request, { enabled: false });
    const off = await page.goto(`/en/selection/${id}`);
    expect(off?.status()).toBe(404);
  });
});

test.describe("the Bestseller tag", () => {
  // The mark follows `bestsellerTag` of the section a card stands in
  // (homepage.md 1.5; owner, 2026-12-28), and nothing else.
  const marks = (page: Page, title: string) =>
    region(page, title).locator("[data-bestseller]");

  test("marks every card of a section the API marks, in a row and in a grid, and no other card", async ({
    page,
    request,
  }) => {
    const [first, second] = await picked(request);
    const items = [first.entry, second.entry];
    await arrange(request, {
      enabled: true,
      sold: { [first.entry.productId]: 3 },
      sections: [
        // Picked by hand and switched on by the admin, as on the live shop.
        { title: "Favourites", type: "products", items, bestsellerTag: true },
        {
          title: "Grid of favourites",
          type: "products",
          items,
          bestsellerTag: true,
          displayLayout: "full_grid",
        },
        // The same products without the switch: not marked here.
        { title: "Picked for you", type: "products", items },
        // The API answers such a section with `true` by itself.
        { title: "Top sellers", type: "products", source: "bestsellers" },
        {
          title: "Top Categories",
          type: "categories",
          source: "main",
        },
        { title: "Our brands", type: "brands", items: [{ brand: "MDH" }] },
      ],
    });
    await page.goto("/en");
    for (const title of ["Favourites", "Grid of favourites"]) {
      await expect(region(page, title).getByRole("article")).toHaveCount(2);
      await expect(marks(page, title)).toHaveCount(2, COMPILED);
      await expect(marks(page, title).first()).toHaveText("Bestseller");
    }
    await expect(marks(page, "Picked for you")).toHaveCount(0);
    await expect(region(page, "Top sellers").getByRole("article")).toHaveCount(
      1,
    );
    await expect(marks(page, "Top sellers")).toHaveCount(1);
    await expect(marks(page, "Top Categories")).toHaveCount(0);
    await expect(marks(page, "Our brands")).toHaveCount(0);

    // The page of the section is the section: marked there too.
    await page.goto(`/en/selection/${await sectionId(page, "Favourites")}`);
    await expect(page.getByRole("article")).toHaveCount(2);
    await expect(page.locator("[data-bestseller]")).toHaveCount(2);

    // The mark is the section's: none on the product's own page, in the
    // product list or in the search.
    await page.goto(first.href);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("[data-bestseller]")).toHaveCount(0);
    await page.goto("/en/products");
    await expect(page.getByRole("article").first()).toBeVisible();
    await expect(page.locator("[data-bestseller]")).toHaveCount(0);

    // The German page says it in German (the same word).
    await page.goto("/de");
    await expect(marks(page, "Favourites").first()).toHaveText("Bestseller");
  });

  test("gives none where the API does not say so: the source, the title and an older API", async ({
    page,
    request,
  }) => {
    const [first] = await picked(request);
    await arrange(request, {
      enabled: true,
      sold: { [first.entry.productId]: 3 },
      sections: [
        // Named like one, but not switched on.
        { title: "Bestsellers", type: "products", items: [first.entry] },
        // An API that does not send the field yet, also for this source.
        {
          title: "Top sellers",
          type: "products",
          source: "bestsellers",
          bestsellerTag: null,
        },
      ],
    });
    await page.goto("/en");
    await expect(region(page, "Bestsellers").getByRole("article")).toHaveCount(
      1,
    );
    await expect(region(page, "Top sellers").getByRole("article")).toHaveCount(
      1,
    );
    await expect(page.locator("[data-bestseller]")).toHaveCount(0);
  });

  test("stands beside the badge of an offer and the pill of a sold-out size without covering them", async ({
    page,
    request,
  }) => {
    const [first, second] = await picked(request);
    await arrange(request, {
      enabled: true,
      sections: [
        {
          title: "Offers",
          type: "products",
          source: "deals",
          bestsellerTag: true,
        },
        {
          title: "Favourites",
          type: "products",
          items: [first.entry, second.entry],
          bestsellerTag: true,
        },
      ],
    });
    await request.post(`${MOCK}/__mock/stock`, {
      data: { variantId: first.entry.variantId, quantity: 0 },
    });
    await page.goto("/en");

    /** Whether two boxes of the page lie over one another. */
    const overlap = (
      a: { x: number; y: number; width: number; height: number },
      b: { x: number; y: number; width: number; height: number },
    ) =>
      a.x < b.x + b.width &&
      b.x < a.x + a.width &&
      a.y < b.y + b.height &&
      b.y < a.y + a.height;

    // A reduced card: the mark first in the upper left corner of the
    // picture, the offer's badge under it, both starting at one edge, and
    // the heart beside them.
    const reduced = region(page, "Offers").getByRole("article").first();
    const mark = await reduced.locator("[data-bestseller]").boundingBox();
    const offer = await reduced.locator(".deal-shimmer").boundingBox();
    const beside = await reduced.getByRole("button").first().boundingBox();
    expect(mark && offer && !overlap(mark, offer)).toBe(true);
    expect(mark && offer && mark.y + mark.height <= offer.y).toBe(true);
    expect(mark && offer && Math.abs(mark.x - offer.x) < 1).toBe(true);
    expect(mark && beside && !overlap(mark, beside)).toBe(true);
    // The word alone: no icon stands before it.
    await expect(reduced.locator("[data-bestseller] svg")).toHaveCount(0);

    // A sold-out card: the mark in the same corner, its pill at the
    // lower edge, the heart beside.
    const soldOut = region(page, "Favourites").getByRole("article").first();
    await expect(soldOut.getByText("Sold out").first()).toBeVisible();
    const tag = await soldOut.locator("[data-bestseller]").boundingBox();
    const pill = await soldOut.getByText("Sold out").first().boundingBox();
    const heart = await soldOut.getByRole("button").first().boundingBox();
    expect(tag && pill && !overlap(tag, pill)).toBe(true);
    expect(tag && heart && !overlap(tag, heart)).toBe(true);
  });
});

test.describe("the display layout of a section", () => {
  /** Where the cards of a region stand: one box per card, in reading order. */
  const boxes = (page: Page, title: string) =>
    region(page, title)
      .getByRole("listitem")
      .evaluateAll((items) =>
        items.map((item) => {
          const box = item.getBoundingClientRect();
          return {
            x: Math.round(box.x),
            y: Math.round(box.y + window.scrollY),
            width: Math.round(box.width),
            height: Math.round(box.height),
          };
        }),
      );

  /** How far the list of a region is scrolled, and how far it could be. */
  const scrolled = (page: Page, title: string) =>
    region(page, title)
      .getByRole("list")
      .evaluate((list) => ({
        left: Math.round(list.scrollLeft),
        most: Math.round(list.scrollWidth - list.clientWidth),
      }));

  const arrows = (page: Page, title: string) =>
    region(page, title).getByRole("button", {
      name: /^Scroll (back|forward)$/,
    });

  test("a grid shows every item at once in rows, without arrows and without scrolling sideways", async ({
    page,
    request,
    isMobile,
  }) => {
    const grid = { displayLayout: "full_grid", maxItems: 12 };
    await arrange(request, {
      enabled: true,
      sections: [
        {
          title: "Grid of products",
          type: "products",
          source: "new_arrivals",
          showSeeAll: true,
          ...grid,
        },
        {
          title: "Grid of aisles",
          type: "categories",
          source: "main",
          ...grid,
        },
        {
          title: "Grid of brands",
          type: "brands",
          items: [
            "MDH",
            "Amul",
            "Haldiram's",
            "Radhe",
            "Wagh Bakri",
            "India Gate",
            "Aashirvaad",
            "Frooti",
          ].map((brand) => ({ brand })),
          ...grid,
        },
        {
          title: "Row of products",
          type: "products",
          source: "new_arrivals",
          maxItems: 12,
        },
      ],
    });
    const offered = (await (
      await request.get(`${MOCK}/v1/store/homepage`)
    ).json()) as {
      sections: { title: string; displayLayout: string; items: unknown[] }[];
    };
    const answered = (title: string) =>
      offered.sections.find((s) => s.title === title)!;
    expect(answered("Grid of products").displayLayout).toBe("full_grid");
    expect(answered("Row of products").displayLayout).toBe("horizontal_scroll");

    await page.goto("/en");
    // The columns the row shows at rest: two on a phone, five at 1280 px.
    const columns = isMobile ? 2 : 5;
    for (const title of [
      "Grid of products",
      "Grid of aisles",
      "Grid of brands",
    ]) {
      const cards = await boxes(page, title);
      // Every item of the answer, none left for a turn.
      expect(cards, title).toHaveLength(answered(title).items.length);
      expect(cards.length, title).toBeGreaterThan(columns);
      await expect(arrows(page, title), title).toHaveCount(0);
      expect((await scrolled(page, title)).most, title).toBe(0);

      // Lines of `columns` cards: one width, one left edge per column, and
      // one top and one height per line.
      const width = cards[0].width;
      cards.forEach((card, place) => {
        const first = cards[place - (place % columns)];
        expect(Math.abs(card.width - width), title).toBeLessThanOrEqual(1);
        expect(card.x, title).toBe(cards[place % columns].x);
        expect(card.y, title).toBe(first.y);
        expect(card.height, title).toBe(first.height);
      });
      // The lines follow each other with the gap of the columns.
      const gap = cards[1].x - (cards[0].x + cards[0].width);
      const below = cards[columns];
      expect(
        Math.abs(below.y - (cards[0].y + cards[0].height) - gap),
        title,
      ).toBeLessThanOrEqual(1);
    }

    // The same cards as the row beside it: the items, and their size
    // (on a phone the row shows a sliver of a third card, so its cards
    // are a little narrower).
    const inGrid = region(page, "Grid of products").getByRole("article");
    const inRow = region(page, "Row of products").getByRole("article");
    expect(
      await inGrid.evaluateAll((cards) =>
        cards.map((card) => card.querySelector("a")?.getAttribute("href")),
      ),
    ).toEqual(
      await inRow.evaluateAll((cards) =>
        cards.map((card) => card.querySelector("a")?.getAttribute("href")),
      ),
    );
    if (!isMobile) {
      const gridCard = (await boxes(page, "Grid of products"))[0];
      const rowCard = (await boxes(page, "Row of products"))[0];
      expect(Math.abs(gridCard.width - rowCard.width)).toBeLessThanOrEqual(1);
      expect(gridCard.x).toBe(rowCard.x);
      // The row has its arrows, the grid has none.
      await expect(arrows(page, "Row of products")).toHaveCount(2);
    }
    // "View all" stands in the head of the row and not in the head of the
    // grid, which shows every item already.
    await expect(
      region(page, "Row of products").getByRole("link", {
        name: "View all Row of products",
      }),
    ).toHaveAttribute("href", "/en/products?sort=newest");
    await expect(
      region(page, "Grid of products").getByRole("link", { name: /View all/ }),
    ).toHaveCount(0);

    const { violations } = await new AxeBuilder({ page })
      .include("main")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      violations.map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([]);
  });

  test("an arrow moves a row of a section by one card", async ({
    page,
    request,
    isMobile,
  }) => {
    test.skip(isMobile, "the arrows show from medium screens on");
    await arrange(request, {
      enabled: true,
      sections: [
        {
          title: "Newest",
          type: "products",
          source: "new_arrivals",
          maxItems: 12,
        },
        { title: "Aisles", type: "categories", source: "main", maxItems: 12 },
      ],
    });
    await page.goto("/en");
    for (const title of ["Newest", "Aisles"]) {
      const cards = await boxes(page, title);
      // From one card's left edge to the next one's.
      const card = cards[1].x - cards[0].x;
      // A card's width has a fraction of a pixel: within two of the place.
      const at = async (cardsOn: number) =>
        expect
          .poll(
            async () =>
              Math.abs((await scrolled(page, title)).left - cardsOn * card),
            { message: `${title} stands ${cardsOn} card(s) on` },
          )
          .toBeLessThanOrEqual(2);
      const forward = region(page, title).getByRole("button", {
        name: "Scroll forward",
      });
      const back = region(page, title).getByRole("button", {
        name: "Scroll back",
      });
      await forward.scrollIntoViewIfNeeded();
      await expect(back).toBeDisabled();
      // The first press waits for the page to take presses (`next dev`
      // sends the page before its script).
      await expect(async () => {
        if ((await scrolled(page, title)).left === 0) await forward.click();
        await at(1);
      }).toPass();
      await forward.click();
      await at(2);
      await back.click();
      await at(1);
      await back.click();
      await at(0);
      await expect(back).toBeDisabled();
    }
  });

  test("a row of the built-in page moves by one card too", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the arrows show from medium screens on");
    // Three cards per screen at this width; "Spices" has seven cards.
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto("/en");
    const title = "Spices";
    await expect(region(page, title).getByRole("article")).toHaveCount(7);
    const cards = await boxes(page, title);
    const card = cards[1].x - cards[0].x;
    const forward = region(page, title).getByRole("button", {
      name: "Scroll forward",
    });
    await forward.scrollIntoViewIfNeeded();
    // One press moves the row one card on, not the three of a screen
    // (every row of the shop since 2026-12-20). Pressed again while the
    // page does not take presses yet (`next dev` sends the page before its
    // script).
    const at = (cardsOn: number) =>
      expect
        .poll(
          async () =>
            Math.abs((await scrolled(page, title)).left - cardsOn * card),
          { timeout: 2000 },
        )
        .toBeLessThanOrEqual(2);
    await expect(async () => {
      if ((await scrolled(page, title)).left === 0) await forward.click();
      await at(1);
    }).toPass();
    await forward.click();
    await at(2);
    await region(page, title)
      .getByRole("button", { name: "Scroll back" })
      .click();
    await at(1);
  });

  test("a layout the shop does not know is laid out as the row", async ({
    page,
    request,
    isMobile,
  }) => {
    await arrange(request, {
      enabled: true,
      sections: [
        {
          title: "Later layout",
          type: "products",
          source: "new_arrivals",
          maxItems: 12,
          displayLayout: "masonry",
        },
      ],
    });
    await page.goto("/en");
    const cards = await boxes(page, "Later layout");
    expect(cards.length).toBeGreaterThan(5);
    // One line of cards that scrolls sideways.
    expect(new Set(cards.map((card) => card.y)).size).toBe(1);
    expect((await scrolled(page, "Later layout")).most).toBeGreaterThan(0);
    if (!isMobile) {
      await expect(arrows(page, "Later layout")).toHaveCount(2);
    }
  });
});

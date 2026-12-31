import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { cartControl, signupCode } from "./helpers";

/**
 * How many products a list holds. It is said to a screen reader and is no
 * longer on the screen (owner, 2026-12-25: "22 products" stood beside the
 * sorting until then).
 */
const listCount = (page: Page) =>
  page
    .getByRole("main")
    .getByRole("status")
    .filter({ hasText: /products?$/ });

const MOCK = "http://localhost:3000";
const PASSWORD = "Mangoes-in-May-2026";

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
});

function card(page: Page, name: string) {
  return page.getByRole("article").filter({ hasText: name });
}

/** The id of the pack size a product page stands for (doc 7). */
async function variantIdOf(page: Page, slug: string): Promise<string> {
  const response = await page.request.get(`${MOCK}/v1/store/products/${slug}`);
  return (await response.json()).product.variantId;
}

test.describe("the category navigation", () => {
  test("the bar is one row of groups; a group opens its categories on hover, by a press and by keyboard", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "The bar exists on wide screens only.");
    await page.goto("/en");
    const nav = page.getByRole("navigation", {
      name: "Categories",
      exact: true,
    });
    // The groups of the catalogue; a category that is the only one of its
    // group stands in the bar as itself. "All categories" is the first
    // item (owner, 2026-12-07): its menu lists every group and leads on
    // to all products and to the page of all categories, side by side
    // (owner, 2026-12-25).
    const everything = nav.getByRole("button", { name: "All categories" });
    await expect(nav.locator("[data-top]").first()).toHaveText(
      "All categories",
    );
    await expect(everything).toHaveAttribute("aria-expanded", "false");
    await everything.click();
    await expect(everything).toHaveAttribute("aria-expanded", "true");
    const staplesGroup = nav.getByRole("group", { name: "Rice, Flour & Dal" });
    await expect(staplesGroup).toContainText("Pulses & Lentils");
    // A menu names categories, and counts nothing (owner, 2026-12-07).
    await expect(staplesGroup).not.toContainText(/\d/);
    await expect(nav).not.toContainText(/\d+ (categories|products)/);
    const allProducts = nav.getByRole("link", { name: "All products" });
    const allCategories = nav.getByRole("link", { name: "All categories" });
    await expect(allProducts).toHaveAttribute("href", "/en/products");
    await expect(allCategories).toHaveAttribute("href", "/en/categories");
    // One line, one height, one size of type.
    const [productsBox, categoriesBox] = await Promise.all([
      allProducts.boundingBox(),
      allCategories.boundingBox(),
    ]);
    expect(productsBox?.y).toBe(categoriesBox?.y);
    expect(productsBox?.height).toBe(categoriesBox?.height);
    expect(productsBox!.x).toBeLessThan(categoriesBox!.x);
    await expect(allCategories).toHaveCSS(
      "font-size",
      await allProducts.evaluate((link) => getComputedStyle(link).fontSize),
    );
    await everything.click();
    await expect(everything).toHaveAttribute("aria-expanded", "false");
    // The items stand in the middle of the bar.
    const [before, after] = await nav.evaluate((bar) => {
      const tops = [...bar.querySelectorAll<HTMLElement>("[data-top]")].filter(
        (top) => top.offsetParent !== null,
      );
      const edge = bar.getBoundingClientRect();
      return [
        tops[0].getBoundingClientRect().left - edge.left,
        edge.right - tops.at(-1)!.getBoundingClientRect().right,
      ];
    });
    expect(Math.abs(before - after)).toBeLessThan(8);
    const staples = nav.getByRole("button", { name: "Rice, Flour & Dal" });
    const snacks = nav.getByRole("button", { name: "Snacks & Drinks" });
    await expect(staples).toHaveAttribute("aria-expanded", "false");
    await expect(snacks).toBeVisible();
    await expect(
      nav.getByRole("button", { name: "Fresh & Frozen" }),
    ).toBeVisible();
    const spices = nav.getByRole("link", { name: "Spices", exact: true });
    await expect(spices).toHaveAttribute("href", "/en/category/spices");
    // One row, whatever the catalogue holds.
    const rows = await nav.locator("[data-top]").evaluateAll(
      (tops) =>
        new Set(
          tops
            .filter((top) => (top as HTMLElement).offsetParent !== null)
            .map((top) => {
              const box = top.getBoundingClientRect();
              return Math.round(box.top + box.height / 2);
            }),
        ).size,
    );
    expect(rows).toBe(1);
    // Nothing but the catalogue.
    await expect(
      nav.getByRole("link", { name: /offers|how it works/i }),
    ).toHaveCount(0);

    // Every category is a link of the page from the start, in a panel
    // that is closed.
    const rice = nav.getByRole("link", { name: "Rice", exact: true });
    const basmati = nav.getByRole("link", { name: "Basmati Rice" });
    await expect(rice).toBeHidden();
    await expect(
      nav.locator('a[href="/en/category/basmati-rice"]'),
    ).toHaveCount(1);

    // Resting on a group opens its panel: its categories side by side,
    // each over its sub-categories; moving down into it keeps it.
    await staples.hover();
    await expect(rice).toBeVisible();
    // The columns of the menu stand in the middle of the page, too.
    const [menuLeft, menuRight] = await rice.evaluate((link) => {
      const columns = link.closest(
        "[class*=grid-rows-subgrid]",
      )!.parentElement!;
      const blocks = [...columns.children].map((block) =>
        block.getBoundingClientRect(),
      );
      const width = document.documentElement.clientWidth;
      return [
        Math.min(...blocks.map((box) => box.left)),
        width - Math.max(...blocks.map((box) => box.right)),
      ];
    });
    expect(Math.abs(menuLeft - menuRight)).toBeLessThan(8);
    await expect(staples).toHaveAttribute("aria-expanded", "true");
    await expect(rice).toHaveAttribute("href", "/en/category/rice");
    await basmati.hover();
    await expect(basmati).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "Pulses & Lentils" }),
    ).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "All categories" }),
    ).toHaveAttribute("href", "/en/categories");
    await basmati.click();
    await expect(page).toHaveURL(/\/en\/category\/basmati-rice$/);
    // On the page of one of its categories the group is marked; the panel
    // is closed again.
    await expect(staples).toHaveAttribute("aria-current", "true");
    await expect(basmati).toBeHidden();

    // A press opens and closes: a touch screen has no hover.
    await page.mouse.move(0, 0);
    await snacks.click();
    await expect(snacks).toHaveAttribute("aria-expanded", "true");
    await expect(nav.getByRole("link", { name: "Tea & Drinks" })).toBeVisible();
    await snacks.click();
    await expect(snacks).toHaveAttribute("aria-expanded", "false");

    // By keyboard: Enter opens, the arrow down leads into the panel,
    // Escape closes and gives the focus back; the arrows walk the bar.
    await page.mouse.move(0, 0);
    await staples.focus();
    await page.keyboard.press("Enter");
    await expect(staples).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("ArrowDown");
    await expect(rice).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(staples).toHaveAttribute("aria-expanded", "false");
    await expect(staples).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(spices).toBeFocused();

    // The category that stands alone: its name leads to its page, its
    // chevron opens its sub-categories; a press elsewhere closes them.
    const chevron = nav.getByRole("button", {
      name: "Subcategories of Spices",
    });
    await page.keyboard.press("ArrowRight");
    await expect(chevron).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(chevron).toHaveAttribute("aria-expanded", "true");
    await expect(
      nav.getByRole("link", { name: "Masala Blends" }),
    ).toBeVisible();
    await page.mouse.click(4, 500);
    await expect(chevron).toHaveAttribute("aria-expanded", "false");
  });
});

test.describe("the shop at a glance", () => {
  test("without a live banner the home page says what the shop promises, in both languages", async ({
    page,
    request,
  }) => {
    await request.post(`${MOCK}/__mock/banners`, {
      data: { enabled: false },
    });
    await page.goto("/en");
    // No carousel at all; the woven band with its ticket stands in.
    await expect(
      page.getByRole("region", { name: "Offers and news" }),
    ).toHaveCount(0);
    // The ticket in the hero: delivery, payment and returns from the settings.
    const card = page.getByRole("region", {
      name: "Delivery and payment at a glance",
    });
    await expect(card).toContainText("In stock now");
    await expect(card).toContainText("2 to 4 working days to your door.");
    await expect(card).toContainText("€4.99");
    await expect(card).toContainText("€50.00");
    await expect(card).toContainText("14");
    await expect(card).toContainText("Securely at checkout");
    await expect(card).toContainText("Secure checkout");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "From our shelf to your door",
    );
    await expect(page.getByRole("link", { name: "Shop now" })).toBeVisible();
    // The categories first (owner, 2026-10-24): a row of cards, each one
    // link to its category, "View all" leading to the page of all categories.
    const categories = page.getByRole("region", {
      name: "Popular categories",
    });
    await expect(
      categories.getByRole("link", { name: /^Rice/ }),
    ).toHaveAttribute("href", "/en/category/rice");
    await expect(
      categories.getByRole("link", { name: /^Flour/ }),
    ).toBeVisible();
    await expect(
      categories.getByRole("link", { name: "View all categories" }),
    ).toHaveAttribute("href", "/en/categories");
    // Then the popular products and a row per category with "View all"; no
    // offers section (owner, 2026-10-16).
    const popular = page.getByRole("region", { name: "Popular right now" });
    await expect(popular.getByRole("article").first()).toBeVisible();
    await expect(
      popular.getByRole("link", { name: "View all products" }),
    ).toHaveAttribute("href", "/en/products");
    // A row holds one card per pack size in rounds (doc PRODUCT_DISPLAY_ORDER):
    // the three rice products have five sizes between them.
    const rice = page.getByRole("region", { name: "Rice", exact: true });
    await expect(rice.getByRole("article")).toHaveCount(5);
    await expect(
      rice.getByRole("link", { name: "View all Rice" }),
    ).toHaveAttribute("href", "/en/category/rice");
    await expect(page.getByRole("heading", { name: "Offers" })).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Shop by category" }),
    ).toHaveCount(0);

    await page.goto("/de");
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    const karte = page.getByRole("region", {
      name: "Lieferung und Zahlung auf einen Blick",
    });
    await expect(karte).toContainText("2 bis 4 Werktage bis vor Ihre Tür.");
    await expect(karte).toContainText("Sicher bezahlen");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Von unserem Regal bis vor Ihre Tür",
    );
    await expect(
      page.getByRole("region", { name: "Gerade beliebt" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Reis", exact: true })
        .getByRole("link", {
          name: "Alle in Reis ansehen",
        }),
    ).toHaveAttribute("href", "/de/kategorie/reis");
  });

  test("the home page opens with the banners of the admin as its hero, each in its own ratio, linked as the API says", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/en");
    const carousel = page.getByRole("region", { name: "Offers and news" });
    const slides = carousel.getByRole("group");
    await expect(slides).toHaveCount(4);
    // The carousel took the place of the woven band (owner, 2026-10-19).
    await expect(page.getByRole("link", { name: "Shop now" })).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "Delivery and payment at a glance" }),
    ).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Indian groceries, delivered across Germany",
    );
    await expect(
      page.getByRole("region", { name: "Popular right now" }),
    ).toBeVisible();
    // The ratio of the upload, from the API; never a fixed height.
    const first = slides.first();
    await expect(first.locator("[style*='aspect-ratio']")).toHaveAttribute(
      "style",
      /aspect-ratio:\s*2400 \/ 1000/,
    );
    await expect(
      slides.nth(3).locator("[style*='aspect-ratio']"),
    ).toHaveAttribute("style", /aspect-ratio:\s*1800 \/ 750/);
    await expect(first.getByRole("img")).toHaveAttribute(
      "srcset",
      /768w.*1536w.*2400w/,
    );
    // A path of the shop navigates in the shop; an address opens a new tab.
    await expect(first.getByRole("link")).toHaveAttribute(
      "href",
      "/en/category/snacks",
    );
    // Slides that are not shown are inert: look at the elements themselves.
    await expect(slides.nth(1).locator("a")).toHaveAttribute(
      "href",
      "/en/products/basmati-rice-1kg",
    );
    const external = slides.nth(2).locator("a");
    await expect(external).toHaveAttribute("target", "_blank");
    await expect(external).toHaveAttribute("rel", /noopener/);
    await expect(slides.nth(3).locator("a")).toHaveCount(0);
    // It moves on by itself under a pointer that rests on it (owner,
    // 2026-12-25; it waited there until then): six seconds a slide.
    if (!isMobile) {
      const shown = () =>
        carousel
          .locator('button[aria-current="true"]')
          .getAttribute("aria-label");
      await carousel.hover();
      const before = await shown();
      await expect.poll(shown, { timeout: 15_000 }).not.toBe(before);
    }
    // The dots turn it; the arrows exist on wide screens.
    await carousel.getByRole("button", { name: "Go to slide 4 of 4" }).click();
    await expect(
      carousel.getByRole("button", { name: "Go to slide 4 of 4" }),
    ).toHaveAttribute("aria-current", "true");
    // No arrows: the dots, a swipe or a mouse drag (owner, 2026-10-19). A
    // drag turns the slide and is not a click. Each dot says which slide
    // of how many it leads to.
    await expect(carousel.getByRole("button", { name: /slide/ })).toHaveCount(
      4,
    );
    // The slideshow can be stopped and started again with a button whose
    // name says what a press does (accessibility audit of 2026-12-26).
    const pause = carousel.getByRole("button", { name: "Pause", exact: true });
    await expect(pause).toBeVisible();
    const size = (await pause.boundingBox())!;
    expect(size.width).toBeGreaterThanOrEqual(24);
    expect(size.height).toBeGreaterThanOrEqual(24);
    await pause.click();
    const play = carousel.getByRole("button", { name: "Play", exact: true });
    await expect(play).toBeVisible();
    await expect(pause).toHaveCount(0);
    // Stopped, it stays on its slide for longer than a slide lasts.
    await page.waitForTimeout(7500);
    await expect(
      carousel.getByRole("button", { name: "Go to slide 4 of 4" }),
    ).toHaveAttribute("aria-current", "true");
    await play.click();
    await expect(pause).toBeVisible();
    if (!isMobile) {
      await carousel
        .getByRole("button", { name: "Go to slide 1 of 4" })
        .click();
      await expect(
        carousel.getByRole("button", { name: "Go to slide 1 of 4" }),
      ).toHaveAttribute("aria-current", "true");
      // The glide from the fourth slide to the first has ended: a hand
      // that takes the track on its way carries on from where it stands,
      // which is another slide than the first.
      await page.waitForTimeout(900);
      const box = (await slides.first().boundingBox())!;
      const y = box.y + box.height / 2;
      await page.mouse.move(box.x + box.width * 0.7, y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.5, y, { steps: 8 });
      await page.mouse.move(box.x + box.width * 0.3, y, { steps: 8 });
      await page.mouse.up();
      await expect(
        carousel.getByRole("button", { name: "Go to slide 2 of 4" }),
      ).toHaveAttribute("aria-current", "true");
      await expect(page).toHaveURL(/\/en$/);
      // After a dot and a swipe the slideshow goes on by itself (owner,
      // 2026-12-26: it stopped for good until then).
      const dot = () =>
        carousel
          .locator('button[aria-current="true"]')
          .getAttribute("aria-label");
      const chosen = await dot();
      await expect.poll(dot, { timeout: 15_000 }).not.toBe(chosen);
      // Swipes in quick succession, each cutting the glide of the one
      // before short, across the end of the slides and on: the track
      // never leaves its pictures (owner, 2026-12-26: after two or three
      // of them the carousel showed an empty area).
      const covered = () =>
        carousel.evaluate((region) => {
          const viewport = region.firstElementChild!;
          const slides = [...viewport.firstElementChild!.children];
          const window = viewport.getBoundingClientRect();
          const left = slides[0].getBoundingClientRect().left;
          const right = slides.at(-1)!.getBoundingClientRect().right;
          return left <= window.left + 0.5 && right >= window.right - 0.5;
        });
      for (let turn = 0; turn < 7; turn += 1) {
        await page.mouse.move(box.x + box.width * 0.7, y);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.5, y, { steps: 3 });
        await page.mouse.move(box.x + box.width * 0.3, y, { steps: 3 });
        await page.mouse.up();
        expect(await covered(), `swipe ${turn + 1}`).toBe(true);
      }
      await expect(carousel.locator('button[aria-current="true"]')).toHaveCount(
        1,
      );
      await expect.poll(covered).toBe(true);
      await expect(page).toHaveURL(/\/en$/);
    }
  });

  test("a press on a banner follows its link, with the mouse, a finger and the keyboard", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/en");
    const carousel = page.getByRole("region", { name: "Offers and news" });
    const first = carousel.getByRole("group").first();
    const link = first.getByRole("link");
    await expect(link).toBeVisible();
    // The whole picture is the link, and says so under a mouse.
    const picture = (await first.getByRole("img").boundingBox())!;
    const area = (await link.boundingBox())!;
    expect(Math.abs(area.width - picture.width)).toBeLessThan(1);
    expect(Math.abs(area.height - picture.height)).toBeLessThan(1);
    await expect(link).toHaveCSS("cursor", "pointer");
    // Stopped, so that the pressed slide is the first one for sure.
    await carousel.getByRole("button", { name: "Pause", exact: true }).click();
    // A press that does not move is a click (owner, 2026-12-31: the
    // banners could not be clicked: the carousel took every press for
    // itself, to follow a drag, and the click never reached the link).
    const x = area.x + area.width * 0.3;
    const y = area.y + area.height * 0.4;
    if (isMobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await expect(page).toHaveURL(/\/en\/category\/snacks$/);

    // The keyboard: Enter on the link of the shown slide.
    await page.goto("/en");
    await carousel.getByRole("group").first().getByRole("link").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/en\/category\/snacks$/);

    if (isMobile) return;
    // A link to another site opens in a new tab; the shop stays.
    await page.goto("/en");
    await carousel.getByRole("button", { name: "Pause", exact: true }).click();
    await carousel.getByRole("button", { name: "Go to slide 3 of 4" }).click();
    const third = carousel.getByRole("group").nth(2);
    await expect(third.getByRole("link")).toBeVisible();
    // The glide of the track has ended.
    await page.waitForTimeout(900);
    const [tab] = await Promise.all([
      page.context().waitForEvent("page"),
      page.mouse.click(x, y),
    ]);
    await tab.close();
    await expect(page).toHaveURL(/\/en$/);
    // A drag still turns the slide and opens nothing.
    await page.mouse.move(area.x + area.width * 0.7, y);
    await page.mouse.down();
    await page.mouse.move(area.x + area.width * 0.5, y, { steps: 8 });
    await page.mouse.move(area.x + area.width * 0.3, y, { steps: 8 });
    await page.mouse.up();
    await expect(
      carousel.getByRole("button", { name: "Go to slide 4 of 4" }),
    ).toHaveAttribute("aria-current", "true");
    await expect(page).toHaveURL(/\/en$/);
    expect(page.context().pages()).toHaveLength(1);
  });

  test("a product row turns by its arrows on wide screens", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "The arrows exist from medium screens on.");
    // Three cards per page at this width; "Spices" has four products with
    // seven pack sizes, so seven cards: more than two pages.
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto("/en");
    const spices = page.getByRole("region", { name: "Spices", exact: true });
    await expect(spices.getByRole("article")).toHaveCount(7);
    const back = spices.getByRole("button", { name: "Scroll back" });
    const forward = spices.getByRole("button", { name: "Scroll forward" });
    await expect(back).toBeDisabled();
    await expect(forward).toBeEnabled();
    await forward.click();
    await expect(back).toBeEnabled();
    // Page by page to the end of the row, where nothing is left ahead.
    await expect(async () => {
      if (await forward.isEnabled()) await forward.click();
      await expect(forward).toBeDisabled({ timeout: 1500 });
    }).toPass();
    await expect(back).toBeEnabled();
    // And back to its start.
    await expect(async () => {
      if (await back.isEnabled()) await back.click();
      await expect(back).toBeDisabled({ timeout: 1500 });
    }).toPass();
    await expect(forward).toBeEnabled();
  });

  test("a sold-out product says so; few units left are counted", async ({
    page,
  }) => {
    await page.goto("/en/products");
    const mango = card(page, "Kesar Mango");
    await expect(mango).toContainText("Sold out");
    await expect(mango.getByRole("button", { name: /Add/ })).toHaveCount(0);
    const khakhra = card(page, "Methi Khakhra");
    await expect(khakhra).toContainText("Only 8 left");
    await expect(
      khakhra.getByRole("button", { name: /Add to cart: Methi Khakhra/ }),
    ).toBeVisible();
  });

  test("stock that ran out shows on a product page that was cached before", async ({
    page,
    request,
  }) => {
    await page.goto("/en/products/chakki-atta-5kg");
    await expect(
      page
        .getByRole("main")
        .getByRole("button", { name: "Add to cart: Chakki Atta (5kg)" })
        .first(),
    ).toBeVisible();
    await request.post(`${MOCK}/__mock/stock`, {
      data: {
        variantId: await variantIdOf(page, "chakki-atta-5kg"),
        quantity: 0,
      },
    });
    // The page is cached for minutes; the buying part asks the API again.
    await page.reload();
    await expect(
      page.getByRole("main").getByText("Sold out").first(),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Add to cart: Chakki Atta (5kg)" }),
    ).toHaveCount(0);
  });
});

/**
 * Where the add button and the figures of the price beside it stand, from
 * the card's corner (the card itself lifts under the pointer).
 */
function buttonAndPrice(button: Locator) {
  return button.evaluate((control) => {
    const origin = control.closest("article")!.getBoundingClientRect();
    const price = control.parentElement!.previousElementSibling!;
    const range = document.createRange();
    let right = 0;
    for (const line of price.children) {
      range.selectNodeContents(line);
      for (const box of range.getClientRects()) {
        if (box.width < 2) continue; // words for screen readers only
        right = Math.max(right, box.right - origin.left);
      }
    }
    const own = control.getBoundingClientRect();
    return {
      card: [origin.width, origin.height].map(Math.round),
      priceRight: Math.round(right),
      left: own.left - origin.left,
      size: [own.width, own.height],
      radius: getComputedStyle(control).borderRadius,
      text: control.textContent ?? "",
    };
  });
}

test.describe("the add button of a product card", () => {
  test("a round trolley that keeps its size under the pointer and under the keyboard", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/en/products");
    const khakhra = card(page, "Methi Khakhra");
    const add = khakhra.getByRole("button", {
      name: /Add to cart: Methi Khakhra/,
    });
    await add.scrollIntoViewIfNeeded();
    const rest = await buttonAndPrice(add);
    // A circle of 40 px with an icon and no word (owner, 2026-12-07:
    // "Trolley Roll"; it opened and said "Add" before).
    expect(rest.size).toEqual([40, 40]);
    expect(rest.text).toBe("");
    await expect(add.locator("svg.lucide-shopping-cart")).toBeVisible();
    expect(rest.left).toBeGreaterThan(rest.priceRight);

    if (!isMobile) {
      await add.hover();
      const hovered = await buttonAndPrice(add);
      expect(hovered.size).toEqual([40, 40]);
      expect(hovered.card).toEqual(rest.card);
      expect(hovered.priceRight).toBe(rest.priceRight);
      await page.mouse.move(0, 0);
      await khakhra.getByRole("link", { name: /Methi Khakhra/ }).focus();
      await page.keyboard.press("Tab");
      await expect(add).toBeFocused();
      expect((await buttonAndPrice(add)).size).toEqual([40, 40]);
    }

    // The tap: leaves burst from the button (nine of them, on a layer
    // that takes no click and goes when they are gone), and the stepper
    // takes the button's place.
    await add.click();
    const burst = page.locator("[data-leaf-burst]");
    await expect(burst.locator("span")).toHaveCount(9);
    await expect(burst).toHaveCSS("pointer-events", "none");
    await expect(
      khakhra.getByRole("group", { name: /Quantity of Methi Khakhra/ }),
    ).toBeVisible();
    await expect(burst).toHaveCount(0);
    // The khakhra is sold from two packs on: the first press puts two in.
    await expect(cartControl(page, "Cart, 2 items").first()).toBeAttached();
  });

  test.describe("for a customer who asked for less motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("nothing bursts, and the product is in the cart all the same", async ({
      page,
    }) => {
      await page.goto("/en/products");
      const khakhra = card(page, "Methi Khakhra");
      await khakhra
        .getByRole("button", { name: /Add to cart: Methi Khakhra/ })
        .click();
      await expect(
        khakhra.getByRole("group", { name: /Quantity of Methi Khakhra/ }),
      ).toBeVisible();
      await expect(page.locator("[data-leaf-burst]")).toHaveCount(0);
      await expect(cartControl(page, "Cart, 2 items").first()).toBeAttached();
    });
  });

  test("a reduced price wears the deal badge with the discount of the API", async ({
    page,
  }) => {
    await page.goto("/en/products/basmati-rice-5kg");
    // The mock sells the 5 kg bag for 19.99 instead of 24.99: 20 %.
    const main = page.getByRole("main");
    await expect(main.getByText("Deal −20%").first()).toBeVisible();
    await page.goto("/en/products?onSale=1");
    const rice = card(page, "Basmati Rice");
    await expect(rice).toContainText("−20%");
    const badge = rice.locator(".deal-shimmer");
    await expect(badge).toBeVisible();
    await expect(badge.locator("svg.lucide-flame")).toBeVisible();
    // The band of light is a transform on a layer of its own.
    const sheen = await badge.evaluate(
      (pill) => getComputedStyle(pill, "::after").animationName,
    );
    expect(sheen).toBe("deal-sheen");
    await page.goto("/de/produkte?onSale=1");
    await expect(
      page.getByRole("article").filter({ hasText: "Basmati" }).first(),
    ).toContainText("−20 %");
  });
});

test.describe("languages and addresses", () => {
  test("a pack size has one address per language, whatever slug was used", async ({
    page,
  }) => {
    // The English slug under the German address: goes to the German slug.
    await page.goto("/de/produkte/basmati-rice-5kg");
    await expect(page).toHaveURL(/\/de\/produkte\/basmati-reis-5kg$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Basmati-Reis (5kg)",
    );
    // The base slug of the product opens its default size.
    await page.goto("/en/products/basmati-rice");
    await expect(page).toHaveURL(/\/en\/products\/basmati-rice-1kg$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Basmati Rice (1kg)",
    );
  });

  test("the language switch keeps the product and its size", async ({
    page,
  }) => {
    await page.goto("/de/produkte/basmati-reis-5kg");
    const toEnglish = page
      .getByRole("navigation", { name: "Sprache wechseln" })
      .getByRole("link", { name: "English" });
    await toEnglish.click();
    await expect(page).toHaveURL(/\/en\/products\/basmati-rice-5kg$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Basmati Rice (5kg)",
    );

    // A size chosen on the page is kept too. The segment of the picker
    // begins with the size; the cards of the rows below end with one.
    await page.goto("/de/produkte/basmati-reis-5kg");
    await page.getByRole("link", { name: /^1kg/ }).click();
    await expect(page).toHaveURL(/\/de\/produkte\/basmati-reis-1kg$/);
    await toEnglish.click();
    await expect(page).toHaveURL(/\/en\/products\/basmati-rice-1kg$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Basmati Rice (1kg)",
    );
  });

  test("pack sizes switch on the product page in place: headline, price, address", async ({
    page,
  }) => {
    await page.goto("/en/products/basmati-rice-1kg");
    const heading = page.getByRole("heading", { level: 1 });
    const main = page.getByRole("main");
    await expect(heading).toHaveText("Basmati Rice (1kg)");
    await expect(main.getByText("€5.99 / kg").first()).toBeVisible();
    // The item number stands in the details, which are folded at first
    // (owner, 2026-10-22).
    await expect(main.getByText("RF-00041")).toBeAttached();
    // A mark that only a page that was not reloaded still carries.
    await page.evaluate(() => {
      (window as unknown as { stayed: boolean }).stayed = true;
    });

    // The segment of the picker begins with the size; the cards of the
    // rows below end with one.
    const bigger = page.getByRole("link", { name: /^5kg/ });
    await bigger.click();
    await expect(heading).toHaveText("Basmati Rice (5kg)");
    await expect(page).toHaveURL(/\/en\/products\/basmati-rice-5kg$/);
    // The tab names the size as the shop writes it (owner, 2026-10-18).
    await expect(page).toHaveTitle(/^Basmati Rice \(5kg\)/);
    await expect(main.getByText("€19.99").first()).toBeVisible();
    await expect(main.getByText("€4.00 / kg").first()).toBeVisible();
    await expect(main.getByText("RF-00042")).toBeAttached();
    await expect(main.getByText("RF-00041")).toHaveCount(0);
    await expect(bigger).toHaveAttribute("aria-current", "page");
    await expect(
      main
        .getByRole("button", { name: "Add to cart: Basmati Rice (5kg)" })
        .first(),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => (window as unknown as { stayed: boolean }).stayed,
      ),
    ).toBe(true);

    // Back leads to the size from before, still on the same page.
    await page.goBack();
    await expect(page).toHaveURL(/\/en\/products\/basmati-rice-1kg$/);
    await expect(heading).toHaveText("Basmati Rice (1kg)");
    expect(
      await page.evaluate(
        () => (window as unknown as { stayed: boolean }).stayed,
      ),
    ).toBe(true);
  });

  test("an unknown address answers 404 in the language of the address", async ({
    page,
  }) => {
    const response = await page.goto("/de/gibt-es-nicht");
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { name: "Seite nicht gefunden" }),
    ).toBeVisible();
    await expect(
      page.getByRole("main").getByRole("link", { name: "Zurück zum Shop" }),
    ).toHaveAttribute("href", "/de");
  });

  test("the page of an unknown address leads back to shopping", async ({
    page,
  }) => {
    const response = await page.goto("/en/no-such-page");
    expect(response?.status()).toBe(404);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText(
      "Page not found",
    );
    // The two ways most visitors want.
    await expect(
      main.getByRole("link", { name: "Back to the shop" }),
    ).toHaveAttribute("href", "/en");
    await expect(
      main.getByRole("link", { name: "View all products" }),
    ).toHaveAttribute("href", "/en/products");
    // Four tiles lead on.
    const ways = main.getByRole("navigation", { name: "Where to next" });
    await expect(ways.getByRole("link")).toHaveCount(4);
    for (const [name, href] of [
      ["All categories", "/en/categories"],
      ["Your wishlist", "/en/wishlist"],
      ["Delivery and payment", "/en/delivery-and-payment"],
      ["Questions and answers", "/en/faq"],
    ]) {
      await expect(
        ways.getByRole("link", { name: new RegExp(`^${name}`) }),
      ).toHaveAttribute("href", href);
    }
    // The first categories of the shop, as pills.
    const popular = main.getByRole("region", { name: "Popular categories" });
    await expect(popular.getByRole("link", { name: "Rice" })).toHaveAttribute(
      "href",
      "/en/category/rice",
    );
    // The header's search is there too: the page stands in the shop's frame.
    await expect(
      page.getByRole("banner").getByRole("combobox").first(),
    ).toBeVisible();
  });

  test.describe("with a German browser", () => {
    test.use({ locale: "de-DE" });

    test("the start page and links from emails go to German", async ({
      page,
    }) => {
      await page.goto("/");
      await expect(page).toHaveURL(/\/de$/);
      // The API's emails link products by their English slug, no language.
      await page.goto("/products/basmati-rice-5kg");
      await expect(page).toHaveURL(/\/de\/produkte\/basmati-reis-5kg$/);
    });
  });
});

test.describe("finding products", () => {
  test("search finds by word beginnings and says when nothing matches", async ({
    page,
  }) => {
    await page.goto("/en/products?q=dal");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Results for “dal”",
    );
    // A search shows every size of a matching product as a card of its own.
    await expect(card(page, "Toor Dal (1kg)")).toBeVisible();
    await expect(card(page, "Toor Dal (2kg)")).toBeVisible();
    await expect(card(page, "Basmati Rice")).toHaveCount(0);

    await page.goto("/en/products?q=zzzz");
    await expect(
      page.getByRole("heading", { name: "Nothing found" }),
    ).toBeVisible();
    await expect(page.getByText("Try:")).toHaveCount(0);
  });

  test("the results page says how the API read the words, and puts the best answer first", async ({
    page,
    isMobile,
  }) => {
    const main = page.getByRole("main");
    // A slip: the heading keeps the typed words, the line under it names
    // the words the products are for.
    await page.goto("/en/products?q=Basmti");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Results for “Basmti”",
    );
    await expect(main).toContainText("Showing results for basmati");
    await expect(card(page, "Basmati Rice (1kg)")).toBeVisible();
    await page.goto("/de/produkte?q=Tuwar%20Dal");
    await expect(main).toContainText("Ergebnisse für toor dal");
    await expect(card(page, "Toor Dal (1kg)")).toBeVisible();

    // Another name of the thing finds it; nothing is said about that.
    await page.goto("/en/products?q=Chickpeas");
    await expect(card(page, "Chana Dal (1kg)")).toBeVisible();
    await expect(main).not.toContainText("Showing results for");

    // A pack size in the search: the product shows the card of that size.
    await page.goto("/en/products?q=basmati%205kg");
    await expect(card(page, "Basmati Rice (5kg)")).toBeVisible();
    await expect(card(page, "Basmati Rice (1kg)")).toHaveCount(0);

    // The best answer first without a sorting: the brand that is typed
    // before the product that only has the word as a search keyword. The
    // menu calls that order "Relevance"; without a search there is none.
    await page.goto("/en/products?q=hald");
    await expect(
      page.getByRole("article").getByRole("heading", { level: 2 }).first(),
    ).toHaveText(/^Aloo Bhujia/);
    if (!isMobile) {
      await expect(page.getByText("Sort by: Relevance")).toBeVisible();
      await page.getByText(/^Sort by:/).click();
      await expect(
        page.getByRole("radio", { name: "Relevance" }),
      ).toBeChecked();
      await expect(
        page.getByRole("radio", { name: "Recommended" }),
      ).toHaveCount(0);
      await page.getByLabel("Name A–Z").check();
      await expect(page).toHaveURL(/q=hald&sort=name$/);
      await page.goto("/en/products");
      await expect(page.getByText("Sort by: Recommended")).toBeVisible();
    }

    // Words that find products of their own, while others find more: a
    // question whose link searches for the other words.
    await page.goto("/en/products?q=Flower");
    await expect(card(page, "Methi Khakhra")).toBeVisible();
    await expect(main).toContainText("Did you mean flour?");
    await main.getByRole("link", { name: "flour", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/products\?q=flour$/);
    await expect(card(page, "Besan")).toBeVisible();

    // Nothing for the words together: the shorter searches of the API.
    await page.goto("/en/products?q=basmati%20chips");
    await expect(main).toContainText("No products match “basmati chips”.");
    await expect(main).toContainText("Try:");
    await expect(main.getByRole("link", { name: "basmati (1)" })).toBeVisible();
    await main.getByRole("link", { name: "chips (1)" }).click();
    await expect(page).toHaveURL(/\/en\/products\?q=chips$/);
    await expect(card(page, "Banana Chips")).toBeVisible();
  });

  test("the field suggests products while the customer types", async ({
    page,
  }) => {
    await page.goto("/en");
    const field = page.getByRole("combobox", { name: "Search" });
    const list = page.getByRole("listbox", { name: "Suggestions" });

    // The focus alone opens the dropdown, with the products of the home
    // page's rows; one character keeps them.
    await field.click();
    await expect(list).toBeVisible();
    await expect(list).toContainText(/Recommended for you|Popular right now/);
    await expect(list.getByRole("option").first()).toBeVisible();
    await field.fill("m");
    await expect(list).toContainText(/Recommended for you|Popular right now/);

    // A word that matches more: the products, the terms they lead to,
    // and the way to all results.
    await field.fill("ma");
    const all = list.getByRole("option", { name: "View all results for “ma”" });
    await expect(all).toBeVisible();
    await expect(list).toContainText("Products");
    const garam = list.getByRole("option", { name: /Garam Masala \(100g\)/ });
    await expect(garam).toBeVisible();
    await expect(garam).toContainText("€2.49");

    // The panel ends inside the window (on a phone above the tab bar),
    // and the way to all results stays at its foot (owner, 2026-12-13).
    const panel = list.locator("xpath=ancestor::*[@data-state][1]");
    const panelBox = (await panel.boundingBox())!;
    const seen = page.viewportSize()!.height;
    expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(seen);
    const tabBar = page.locator("[data-tab-bar]");
    if (await tabBar.isVisible()) {
      expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(
        (await tabBar.boundingBox())!.y,
      );
    }
    await expect(all).toBeInViewport();

    // The arrows walk the list; Enter opens the chosen product.
    const garamId = (await garam.getAttribute("id")) ?? "";
    for (let step = 0; step < 24; step++) {
      await field.press("ArrowDown");
      if ((await field.getAttribute("aria-activedescendant")) === garamId) {
        break;
      }
    }
    await expect(field).toHaveAttribute("aria-activedescendant", garamId);
    await field.press("Enter");
    await expect(page).toHaveURL(/\/en\/products\/garam-masala-100g$/);

    // "View all results" leads where Enter leads; Escape closes the list.
    await field.fill("ma");
    await all.click();
    await expect(page).toHaveURL(/\/en\/products\?q=ma$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Results for “ma”",
    );
    await field.fill("dal");
    await expect(list).toContainText("Toor Dal (1kg)");
    await field.press("Escape");
    await expect(list).toHaveCount(0);

    // A word that matches nothing says so, and offers categories.
    await field.fill("zzzz");
    await expect(list).toContainText("No products match “zzzz”");
    await expect(
      list.getByRole("group", { name: "Browse a category" }),
    ).toBeVisible();
  });

  test("the dropdown shows what the search of the API answers: kinds, marks, corrections", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/en");
    const field = page.getByRole("combobox", { name: "Search" });
    const list = page.getByRole("listbox", { name: "Suggestions" });
    const said = page
      .getByRole("search", { name: "Search" })
      .getByRole("status");

    // One call answers every kind; each is a group named by its heading,
    // and a kind with nothing in it is not drawn.
    const asked: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/v1/store/")) asked.push(url.pathname);
    });
    await field.click();
    await expect(list.getByRole("option").first()).toBeVisible();
    asked.length = 0;
    await field.fill("basm");
    const terms = list.getByRole("group", { name: "Suggestions" });
    const categories = list.getByRole("group", { name: "Categories" });
    const products = list.getByRole("group", { name: /^Products/ });
    await expect(terms.getByRole("option").first()).toHaveAccessibleName(
      "basmati",
    );
    await expect(
      categories.getByRole("option", { name: /Basmati Rice in Rice/ }),
    ).toBeVisible();
    await expect(products.getByRole("option")).toHaveCount(1);
    await expect(list.getByRole("group", { name: "Brands" })).toHaveCount(0);
    expect(asked).toEqual(["/v1/store/search/suggest"]);
    // The typed part is marked as the API says; a screen reader gets the
    // name once and whole, and hears what arrived.
    await expect(terms.locator("mark").first()).toHaveText("basm");
    await expect(products.locator("mark")).toHaveText("Basm");
    await expect(said).toHaveText("1 product, 3 suggestions");
    // On a phone the products follow the terms; on wide screens they are
    // the column beside the words.
    const order = await list
      .getByRole("group")
      .evaluateAll((groups) =>
        groups.map(
          (group) =>
            document.getElementById(group.getAttribute("aria-labelledby")!)!
              .firstChild!.textContent,
        ),
      );
    expect(order).toEqual(
      isMobile
        ? ["Suggestions", "Products", "Categories"]
        : ["Suggestions", "Categories", "Products"],
    );

    // A brand that is being typed, found by a beginning in another
    // spelling: marked whole.
    await field.fill("Ashir");
    const brand = list
      .getByRole("group", { name: "Brands" })
      .getByRole("option", { name: "Aashirvaad" });
    await expect(brand).toBeVisible();
    await expect(brand.locator("mark")).toHaveText("Aashirvaad");
    await expect(
      list.getByRole("option", { name: /AASHIRVAAD Chakki Atta/i }),
    ).toBeVisible();

    // A slip: the entries are those of the corrected word, which is
    // marked whole; the way to all results keeps the typed words.
    await field.fill("Basmti");
    await expect(list).toContainText("Showing results for basmati");
    const rice = list.getByRole("option", { name: /Basmati Rice \(1kg\)/ });
    await expect(rice.locator("mark")).toHaveText("Basmati");
    await expect(said).toContainText("Showing results for basmati.");
    await expect(
      list.getByRole("option", { name: "View all results for “Basmti”" }),
    ).toBeVisible();

    // A product found by another name of the thing carries no marks.
    await field.fill("Chickpeas");
    const chana = list.getByRole("option", { name: /Chana Dal/ });
    await expect(chana).toBeVisible();
    await expect(chana.locator("mark")).toHaveCount(0);

    // A pack size in the search: the entry is that size.
    await field.fill("basmati 5kg");
    await expect(
      list.getByRole("option", { name: /Basmati Rice \(5kg\)/ }),
    ).toBeVisible();

    // "Did you mean?" is the first entry the arrow keys reach.
    await field.fill("Flower");
    const meant = list.getByRole("option", { name: "Did you mean flour?" });
    await expect(meant).toBeVisible();
    await field.press("ArrowDown");
    await expect(field).toHaveAttribute(
      "aria-activedescendant",
      (await meant.getAttribute("id"))!,
    );
    await field.press("Enter");
    await expect(page).toHaveURL(/\/en\/products\?q=flour$/);
    // The page arrived while the focus was elsewhere: the field takes
    // the words of the address.
    await expect(field).toHaveValue("flour");

    // Nothing for the words together: the shorter searches of the API,
    // each an entry; no hint about spelling, no categories.
    await field.fill("basmati chips");
    await expect(list).toContainText("No products match “basmati chips”");
    const tries = list.getByRole("group", { name: "Try:" });
    await expect(tries.getByRole("option")).toHaveText([
      "basmati (1)",
      "chips (1)",
    ]);
    await expect(list).not.toContainText("Check the spelling");
    await tries.getByRole("option", { name: "chips (1)" }).click();
    await expect(page).toHaveURL(/\/en\/products\?q=chips$/);

    // German: the same lines in German.
    await page.goto("/de");
    const feld = page.getByRole("combobox", { name: "Suche" });
    const liste = page.getByRole("listbox", { name: "Vorschläge" });
    await feld.fill("Tuwar Dal");
    await expect(liste).toContainText("Ergebnisse für toor dal");
    await feld.fill("Flower");
    await expect(
      liste.getByRole("option", { name: "Meinten Sie flour?" }),
    ).toBeVisible();
  });

  test("the field never loses a letter: it asks once per pause, cancels what is outdated, keeps the last answer", async ({
    page,
  }) => {
    // A slow API: every answer of the search takes 700 ms, and the one
    // for "toor" does not come at all while the test runs.
    const sent: string[] = [];
    const cancelled: string[] = [];
    const wordsOf = (url: string) => new URL(url).searchParams.get("q") ?? "";
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await page.route("**/v1/store/search/suggest**", async (route) => {
      const words = wordsOf(route.request().url());
      sent.push(words);
      await (words === "toor"
        ? held
        : new Promise((done) => setTimeout(done, 700)));
      await route.continue().catch(() => undefined);
    });
    page.on("requestfailed", (request) => {
      if (request.url().includes("/search/suggest")) {
        cancelled.push(wordsOf(request.url()));
      }
    });
    await page.goto("/en");
    const field = page.getByRole("combobox", { name: "Search" });
    const list = page.getByRole("listbox", { name: "Suggestions" });

    // Typed fast: one request, for the words after the pause.
    await field.click();
    await field.pressSequentially("basma", { delay: 40 });
    await expect(field).toHaveValue("basma");
    await expect(list).toContainText("Searching …");
    await expect(
      list.getByRole("option", { name: /Basmati Rice \(1kg\)/ }),
    ).toBeVisible();
    expect(sent).toEqual(["basma"]);

    // More letters while the answer of before is on show: it stays,
    // dimmed, until the next one is there; nothing empties in between.
    await field.pressSequentially("ti", { delay: 40 });
    await expect(list).toHaveAttribute("aria-busy", "true");
    await expect(
      list.getByRole("option", { name: /Basmati Rice \(1kg\)/ }),
    ).toBeVisible();
    await expect(list).not.toContainText("Searching …");
    await expect(list).not.toHaveAttribute("aria-busy", "true");
    expect(sent).toEqual(["basma", "basmati"]);

    // New words before the answer is there: the request of the old ones
    // is cancelled, and its answer never shows.
    await field.fill("toor");
    await expect.poll(() => sent).toEqual(["basma", "basmati", "toor"]);
    await field.pressSequentially(" dal", { delay: 40 });
    await expect(
      list.getByRole("option", { name: /Toor Dal \(1kg\)/ }),
    ).toBeVisible();
    expect(sent).toEqual(["basma", "basmati", "toor", "toor dal"]);
    await expect.poll(() => cancelled).toEqual(["toor"]);

    // Deleting and typing again, a blank at the end: the field is the
    // customer's, letter for letter; only the copy that is sent is tidied.
    for (let i = 0; i < 4; i += 1) await field.press("Backspace");
    await field.pressSequentially("  dal ", { delay: 30 });
    await expect(field).toHaveValue("toor  dal ");
    await expect(
      list.getByRole("option", { name: /Toor Dal \(1kg\)/ }),
    ).toBeVisible();
    // Nothing but words that stood in the field was ever asked for, and
    // never fewer than two characters.
    await page.waitForTimeout(400);
    for (const words of sent) {
      expect(words.length).toBeGreaterThanOrEqual(2);
      expect("basmati".startsWith(words) || "toor dal".startsWith(words)).toBe(
        true,
      );
    }
    await expect(field).toHaveValue("toor  dal ");

    // The keys: the arrows walk the entries and leave the text alone,
    // End and Home go to the last and the first, Escape folds the panel
    // up and keeps the text, a second Escape clears it, Tab leaves.
    await field.press("ArrowDown");
    const first = await field.getAttribute("aria-activedescendant");
    await field.press("End");
    await expect(field).toHaveAttribute(
      "aria-activedescendant",
      (await list.getByRole("option").last().getAttribute("id"))!,
    );
    await field.press("ArrowDown");
    await expect(field).toHaveAttribute("aria-activedescendant", first!);
    await field.press("End");
    await field.press("Home");
    await expect(field).toHaveAttribute("aria-activedescendant", first!);
    await expect(field).toHaveValue("toor  dal ");
    await field.press("Escape");
    await expect(list).toHaveCount(0);
    await expect(field).toHaveValue("toor  dal ");
    await expect(field).toHaveAttribute("aria-expanded", "false");
    await field.press("Escape");
    await expect(field).toHaveValue("");
    await field.pressSequentially("da");
    await expect(list).toBeVisible();
    await field.press("Tab");
    await expect(list).toHaveCount(0);
    await expect(field).toHaveValue("da");
    release();
  });

  test("letters typed before the script of the page has taken over stay in the field", async ({
    page,
  }) => {
    // A slow connection: the scripts of the page arrive two seconds late.
    let late = true;
    await page.route("**/_next/static/**", async (route) => {
      if (late && route.request().resourceType() === "script") {
        await new Promise((done) => setTimeout(done, 2000));
      }
      await route.continue().catch(() => undefined);
    });
    await page.goto("/en", { waitUntil: "commit" });
    const field = page.getByRole("combobox", { name: "Search" });
    // The field is on the page before any script runs.
    await field.click();
    await field.pressSequentially("bas");
    await expect(field).toHaveValue("bas");
    late = false;
    // Once the script is there the panel opens for the letters typed, and
    // not one of them is gone.
    const list = page.getByRole("listbox", { name: "Suggestions" });
    await expect(
      list.getByRole("option", { name: /Basmati Rice \(1kg\)/ }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(field).toHaveValue("bas");
    await field.pressSequentially("m");
    await expect(field).toHaveValue("basm");
  });

  test("filters apply at once, live in the address and come off one by one", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the panel of wide screens");
    await page.goto("/en/products");
    await expect(listCount(page)).toHaveText("22 products");
    // Said, not shown: nothing stands beside the sorting.
    await expect(listCount(page)).toHaveClass(/sr-only/);

    // Two brands are "any of them"; the counts say what each would leave.
    await page.getByText("Brand", { exact: true }).click();
    await page.getByLabel("MDH").check();
    await expect(page).toHaveURL(/brand=MDH/);
    await expect(listCount(page)).toHaveText("3 products");
    await expect(page.getByLabel("Amul")).toBeEnabled();
    await page.getByLabel("Amul").check();
    await expect(page).toHaveURL(/brand=MDH&brand=Amul/);
    await expect(listCount(page)).toHaveText("4 products");
    await expect(card(page, "Pure Ghee (500ml)")).toBeVisible();
    await expect(card(page, "Basmati Rice")).toHaveCount(0);
    // The one that was ticked keeps the focus.
    await expect(page.getByRole("checkbox", { name: "Amul" })).toBeFocused();

    // The chips take one filter off each (the open list lies over them).
    await page.keyboard.press("Escape");
    const applied = page.getByRole("list", { name: "Applied filters" });
    await expect(applied.getByRole("link")).toHaveText([
      "MDH",
      "Amul",
      "Clear all filters",
    ]);
    await applied.getByRole("link", { name: "Remove filter: Amul" }).click();
    await expect(page).toHaveURL(/brand=MDH$/);
    await expect(listCount(page)).toHaveText("3 products");

    await applied.getByRole("link", { name: "Clear all filters" }).click();
    await expect(page).toHaveURL(/\/en\/products$/);
    await expect(listCount(page)).toHaveText("22 products");
  });

  test("the offers switch narrows the list and the sorting reorders it", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the panel of wide screens");
    await page.goto("/en/products");
    await page.getByLabel("Offers").check();
    await expect(page).toHaveURL(/onSale=1/);
    await expect(listCount(page)).toHaveText("3 products");
    await page.getByText(/^Sort by:/).click();
    await page.getByLabel("Price: low to high").check();
    await expect(page).toHaveURL(/sort=price_asc/);
    await expect(
      page.getByRole("article").getByRole("heading", { level: 2 }),
    ).toHaveText([
      // The reduced sizes themselves, cheapest first (not the default sizes
      // of their products).
      "Chana Dal (1kg)",
      "Pure Ghee (1l)",
      "Basmati Rice (5kg)",
    ]);
  });

  test("when nothing is left, the page says which filter to drop", async ({
    page,
  }) => {
    await page.goto("/en/products?brand=MDH&storageType=chilled");
    await expect(
      page.getByRole("heading", { name: "No products match" }),
    ).toBeVisible();
    await page
      .getByRole("link", {
        name: "Remove \u201cChilled\u201d to see 3 products",
      })
      .click();
    await expect(page).toHaveURL(/\/en\/products\?brand=MDH$/);
    await expect(listCount(page)).toHaveText("3 products");
  });

  test("a list shows only the filters its products support, in German too", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the panel of wide screens");
    await page.goto("/de/kategorie/gewuerze");
    const list = page.getByRole("region", { name: "Gew\u00fcrze" });
    await expect(list.getByText("Marke", { exact: true })).toBeVisible();
    // One storage type, no offers: nothing to choose.
    await expect(list.getByText("Lagerung", { exact: true })).toHaveCount(0);
    await expect(list.getByText("Angebote", { exact: true })).toHaveCount(0);
    await list.getByText("Packungsgr\u00f6\u00dfe", { exact: true }).click();
    // The box of the filter, not a button of a card that names "(400g)".
    await page.getByRole("checkbox", { name: "400g" }).check();
    await expect(page).toHaveURL(/packSize=400g/);
    await expect(page.getByText("2 Produkte", { exact: true })).toBeVisible();
    // The matching size stands for its product.
    await expect(
      card(page, "Kurkuma, gemahlen").getByRole("heading"),
    ).toContainText("(400g)");
  });

  test("on a phone the filters live in a sheet that counts as you choose", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "phones only");
    await page.goto("/en/products");
    await page.getByRole("button", { name: "Filters" }).click();
    const sheet = page.getByRole("dialog", { name: "Filters" });
    await expect(
      sheet.getByRole("button", { name: "Show 22 products" }),
    ).toBeVisible();
    await sheet.getByLabel("MDH").check();
    await expect(page).toHaveURL(/brand=MDH/);
    await sheet.getByRole("button", { name: "Show 3 products" }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole("button", { name: "Filters 1" })).toBeFocused();
    await expect(
      page
        .getByRole("list", { name: "Applied filters" })
        .getByRole("link", { name: "Remove filter: MDH" }),
    ).toBeVisible();
    await expect(card(page, "Garam Masala")).toBeVisible();
    await expect(card(page, "Basmati Rice")).toHaveCount(0);
  });

  test("a category lists its products and those of its sub-categories", async ({
    page,
  }) => {
    await page.goto("/en/category/spices");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Spices");
    // The count names products; the cards are the pack sizes (one per
    // size in rounds, the way the category is set in the admin).
    await expect(listCount(page)).toHaveText("4 products");
    await expect(page.getByRole("article")).toHaveCount(7);
    await expect(card(page, "Garam Masala")).toBeVisible();
    await expect(card(page, "Cumin Seeds (100g)")).toBeVisible();
    await expect(card(page, "Cumin Seeds (400g)")).toBeVisible();
    await page
      .getByRole("navigation", { name: "In this category" })
      .getByRole("link", { name: "Masala Blends" })
      .click();
    await expect(page).toHaveURL(/\/en\/category\/masala-blends$/);
    await expect(card(page, "Cumin Seeds")).toHaveCount(0);
  });

  test("a category shows the admin's long description below its list, in the HTML the server sends", async ({
    page,
  }) => {
    // The first HTML of the page, before a script ran: the whole text, in
    // the language of the page, under the one `h1` of the page.
    const source = async (path: string) =>
      (await page.request.get(path)).text();
    const english = await source("/en/category/rice");
    expect(english).toContain("<h2>Rice from India, for every dish</h2>");
    expect(english).toContain(
      '<p style="text-align:justify">Store rice in a dry, cool place',
    );
    expect(english).toContain("Let the rice rest for 5 minutes");
    expect(english.match(/<h1[\s>]/g)).toHaveLength(1);
    const german = await source("/de/kategorie/reis");
    expect(german).toContain("<h2>Reis aus Indien, für jedes Gericht</h2>");
    expect(german).not.toContain("Rice from India");
    // Written in English only: the German page has no section, and the
    // English text does not stand in. A category without one has none.
    expect(await source("/en/category/spices")).toContain(
      "<h2>Spices, whole and ground</h2>",
    );
    for (const path of [
      "/de/kategorie/gewuerze",
      "/en/category/basmati-rice",
    ]) {
      const html = await source(path);
      expect(html).not.toContain("rich-text");
      expect(html).not.toContain("Spices, whole and ground");
    }

    await page.goto("/en/category/rice");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rice");
    const about = page.getByRole("region", { name: "About Rice", exact: true });
    await expect(about).toBeVisible();
    // Below the list, above the footer.
    const edges = async (locator: Locator) => {
      const box = (await locator.boundingBox())!;
      return { top: box.y, bottom: box.y + box.height };
    };
    const section = await edges(about);
    expect(section.top).toBeGreaterThanOrEqual(
      (await edges(page.getByRole("article").last())).bottom,
    );
    expect(section.bottom).toBeLessThanOrEqual(
      (await edges(page.getByRole("contentinfo"))).top,
    );

    // The text brings its headings, from the second level down.
    await expect(
      about.getByRole("heading", {
        level: 2,
        name: "Rice from India, for every dish",
      }),
    ).toBeVisible();
    await expect(
      about.getByRole("heading", { level: 3, name: "How to cook basmati" }),
    ).toBeVisible();
    await expect(
      about.getByRole("heading", { level: 4, name: "Water and time" }),
    ).toBeVisible();
    await expect(about.getByRole("listitem")).toHaveCount(6);
    // The alignment the admin set takes effect.
    await expect(about.getByText("Looking for one kind?")).toHaveCSS(
      "text-align",
      "center",
    );
    await expect(about.getByText("are per pack.")).toHaveCSS(
      "text-align",
      "right",
    );
    await expect(about.getByText("Store rice in a dry")).toHaveCSS(
      "text-align",
      "justify",
    );
    await expect(about.getByRole("columnheader", { name: "Water" })).toHaveCSS(
      "text-align",
      "right",
    );
    // Links stay as they are, and look like links.
    const inside = about.getByRole("link", { name: "basmati rice" });
    await expect(inside).toHaveAttribute("href", "/en/category/basmati-rice");
    await expect(inside).toHaveCSS("text-decoration-line", "underline");
    const outside = about.getByRole("link", { name: /wikipedia/ });
    await expect(outside).toHaveAttribute("target", "_blank");
    await expect(outside).toHaveAttribute("rel", "noopener noreferrer");

    // The table is a table, in a box that scrolls sideways when the table
    // is wider than the screen; the page itself never does.
    await expect(
      about.getByRole("table", { name: "For 1 cup of rice in a covered pot" }),
    ).toBeVisible();
    const box = about.getByRole("group", { name: "Table" });
    const widths = await box.evaluate((element) => ({
      content: element.scrollWidth,
      room: element.clientWidth,
      scrolls: getComputedStyle(element).overflowX,
    }));
    expect(widths.scrolls).toBe("auto");
    if ((page.viewportSize()?.width ?? 0) < 500) {
      expect(widths.content).toBeGreaterThan(widths.room);
    }
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);

    const { violations } = await new AxeBuilder({ page })
      .include("[aria-label='About Rice']")
      .analyze();
    expect(violations).toEqual([]);

    // A sorted or filtered first page keeps the text; a category without
    // one has no section, no box and no heading of it.
    await page.goto("/en/category/rice?sort=name");
    await expect(about).toBeVisible();
    await page.goto("/en/category/basmati-rice");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Basmati Rice",
    );
    await expect(page.locator(".rich-text")).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "About Basmati Rice", exact: true }),
    ).toHaveCount(0);
  });
});

test.describe("the cart of a visitor", () => {
  test("a product is added on its card, counted, and remembered", async ({
    page,
  }) => {
    await page.goto("/en/products");
    const atta = card(page, "Chakki Atta (5kg)");
    await atta
      .getByRole("button", { name: "Add to cart: Chakki Atta (5kg)" })
      .click();
    const quantity = atta.getByRole("group", {
      name: "Quantity of Chakki Atta (5kg)",
    });
    await expect(quantity).toContainText("1");
    await quantity.getByRole("button", { name: "One more" }).click();
    await expect(quantity).toContainText("2");
    await expect(cartControl(page, "Cart, 2 items").first()).toBeAttached();

    await page.reload();
    await expect(
      card(page, "Chakki Atta (5kg)").getByRole("group", {
        name: "Quantity of Chakki Atta (5kg)",
      }),
    ).toContainText("2");

    // At quantity one, "less" removes the product.
    const again = card(page, "Chakki Atta (5kg)");
    await again.getByRole("button", { name: "One less" }).click();
    await again.getByRole("button", { name: "Remove from cart" }).click();
    await expect(
      again.getByRole("button", { name: "Add to cart: Chakki Atta (5kg)" }),
    ).toBeVisible();
  });

  test("a card shows one size: the brand, the name, the price, the price per unit, add", async ({
    page,
  }) => {
    await page.goto("/en/products");
    const rice = card(page, "Basmati Rice (1kg)");
    // Each size is a card of its own here; its name links to the page of
    // that size.
    const heading = rice.getByRole("heading");
    await expect(heading).toHaveText("Basmati Rice (1kg)");
    await expect(heading.getByRole("link")).toHaveAttribute(
      "href",
      "/en/products/basmati-rice-1kg",
    );
    // The brand over the name (owner, 2026-10-19), then the price, then
    // the price per kilogram under it.
    // The brand is set in capitals by the style sheet since 2026-10-31.
    expect(await rice.innerText()).toMatch(
      /India Gate\s+Basmati Rice \(1kg\)\s+€5\.99\s+€5\.99 \/ kg/i,
    );
    // Nothing else: the sizes are chosen on the product page, and the card
    // does not say "in stock".
    await expect(rice.getByRole("button", { name: "5kg" })).toHaveCount(0);
    await expect(rice).not.toContainText("In stock");
    await expect(rice).not.toContainText(/radhe/i);
    // No card says how its product is kept (owner, 2026-10-18).
    await expect(page.getByRole("article")).not.toHaveCount(0);
    await expect(
      page.getByRole("article").filter({ hasText: /Chilled|Frozen/ }),
    ).toHaveCount(0);
    await rice
      .getByRole("button", { name: "Add to cart: Basmati Rice (1kg)" })
      .click();
    await expect(
      rice.getByRole("group", { name: "Quantity of Basmati Rice (1kg)" }),
    ).toBeVisible();
    // The picture flew to the one cart pill on screen: the header's, or on
    // phones the cart tab.
    await expect(page.locator("[data-cart-target]:visible")).toHaveCount(1);
  });

  test("a product without a picture shows the Radhe mark instead", async ({
    page,
  }) => {
    await page.goto("/en/category/pulses-and-lentils");
    const dal = card(page, "Moong Dal");
    await expect(dal.locator('img[src*="radhe-logo"]')).toBeVisible();
    await expect(dal).toContainText("coming soon");
    // The product page too, in both languages.
    await dal.getByRole("heading").getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Moong Dal / Green Gram (1kg)",
    );
    const main = page.getByRole("main");
    await expect(main.locator('img[src*="radhe-logo"]').first()).toBeVisible();
    await expect(main).toContainText("coming soon");
    await page.goto("/de/produkte/moong-dal-1kg");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Moong Dal / Mungbohnen (1kg)",
    );
    await expect(page.getByRole("main")).toContainText("Bild folgt in Kürze");
  });

  test("the product page shows the pictures of the chosen pack size", async ({
    page,
  }) => {
    // Turmeric: the 100 g box has one picture, the 400 g bag three, the
    // 1 kg bag none (doc VARIANT_IMAGES).
    await page.goto("/en/products/turmeric-powder-100g");
    const main = page.getByRole("main");
    const tile = main.locator("[data-gallery-tile]").first();
    const photo = tile.locator('img[src*="/media/products/"]');
    const mark = tile.locator('img[src*="radhe-logo"]');
    const thumbnails = main.getByRole("list", { name: "Pictures" });

    // The picture of the size the address names is the page's main
    // picture: loaded first, and the one of a shared link.
    await expect(photo).toHaveAttribute("alt", "Turmeric Powder (100 g)");
    await expect(photo).toHaveAttribute("fetchpriority", "high");
    const boxPicture = await photo.getAttribute("src");
    await expect(thumbnails).toHaveCount(0);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      boxPicture!.replace("medium", "large"),
    );

    // The 400 g bag: its own three pictures, in place.
    await page.evaluate(() => {
      (window as unknown as { stayed: boolean }).stayed = true;
    });
    await main.getByRole("link", { name: /^400g/ }).click();
    await expect(page).toHaveURL(/\/en\/products\/turmeric-powder-400g$/);
    await expect(photo).toHaveAttribute("alt", "Turmeric Powder (400 g)");
    expect(await photo.getAttribute("src")).not.toBe(boxPicture);
    await expect(photo).toHaveAttribute("loading", "eager");
    await expect(thumbnails.getByRole("button")).toHaveCount(3);
    await expect(
      thumbnails.getByRole("button", { name: "Picture 1 of 3" }),
    ).toHaveAttribute("aria-pressed", "true");
    await thumbnails.getByRole("button", { name: "Picture 2 of 3" }).click();
    await expect(photo).toHaveAttribute("alt", "Back of the 400 g bag");
    // The arrows on the picture turn to the next and the one before, and
    // around the ends.
    const third = thumbnails.getByRole("button", { name: "Picture 3 of 3" });
    await tile.getByRole("button", { name: "Next picture" }).click();
    await expect(third).toHaveAttribute("aria-pressed", "true");
    await tile.getByRole("button", { name: "Next picture" }).click();
    await expect(photo).toHaveAttribute("alt", "Turmeric Powder (400 g)");
    await tile.getByRole("button", { name: "Previous picture" }).click();
    await expect(third).toHaveAttribute("aria-pressed", "true");

    // The 1 kg bag has no picture: the mark of the shop, no thumbnails,
    // and never the picture of another size.
    await main.getByRole("link", { name: /^1kg/ }).click();
    await expect(page).toHaveURL(/\/en\/products\/turmeric-powder-1kg$/);
    await expect(mark).toBeVisible();
    await expect(tile).toContainText("coming soon");
    await expect(photo).toHaveCount(0);
    await expect(thumbnails).toHaveCount(0);

    // Back: the 400 g bag again, at its first picture, whatever was
    // chosen there before; back once more: the box.
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Turmeric Powder (400g)",
    );
    await expect(photo).toHaveAttribute("alt", "Turmeric Powder (400 g)");
    await expect(
      thumbnails.getByRole("button", { name: "Picture 1 of 3" }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.goBack();
    await expect(photo).toHaveAttribute("src", boxPicture!);
    await expect(thumbnails).toHaveCount(0);
    expect(
      await page.evaluate(
        () => (window as unknown as { stayed?: boolean }).stayed,
      ),
    ).toBe(true);

    // The heart of the wishlist stands in the buying row (2026-11-30;
    // in the corner of the picture before), and follows the size.
    await expect(
      main.getByRole("button", {
        name: "Save to wishlist: Turmeric Powder (100g)",
      }),
    ).toBeVisible();
    await expect(tile.getByRole("button", { name: /wishlist/ })).toHaveCount(0);

    // In German, opened on the size without a picture, then to one with.
    await page.goto("/de/produkte/kurkuma-gemahlen-1kg");
    await expect(mark).toBeVisible();
    await expect(tile).toContainText("Bild folgt in K\u00fcrze");
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      /radhe-social/,
    );
    await main.getByRole("link", { name: /^400g/ }).click();
    await expect(photo).toHaveAttribute("alt", "Kurkuma, gemahlen (400 g)");
    await expect(main.getByRole("list", { name: "Bilder" })).toBeVisible();
  });

  test("cards and the cart show the picture of their own pack size", async ({
    page,
  }) => {
    // One card per size: the bag without a picture stands beside its
    // sisters with the mark of the shop, not with their picture.
    await page.goto("/en/products?q=turmeric");
    const bag = card(page, "Turmeric Powder (400g)");
    const kilo = card(page, "Turmeric Powder (1kg)");
    const box = card(page, "Turmeric Powder (100g)");
    const photoOf = (scope: Locator) =>
      scope.locator('img[src*="/media/products/"]');
    await expect(photoOf(bag)).toHaveCount(1);
    await expect(photoOf(box)).toHaveCount(1);
    expect(await photoOf(bag).getAttribute("src")).not.toBe(
      await photoOf(box).getAttribute("src"),
    );
    await expect(photoOf(kilo)).toHaveCount(0);
    await expect(kilo.locator('img[src*="radhe-logo"]')).toBeVisible();
    await expect(kilo).toContainText("coming soon");

    const bagPicture = (await photoOf(bag).getAttribute("src"))!.replace(
      /[^/]+$/,
      "",
    );
    await bag
      .getByRole("button", { name: "Add to cart: Turmeric Powder (400g)" })
      .click();
    await kilo
      .getByRole("button", { name: "Add to cart: Turmeric Powder (1kg)" })
      .click();
    await expect(
      kilo.getByRole("group", { name: "Quantity of Turmeric Powder (1kg)" }),
    ).toBeVisible();

    // The cart: each line with the picture of its own size.
    await page.goto("/en/cart");
    const lines = page.getByRole("main").getByRole("listitem");
    const bagLine = lines.filter({ hasText: "Turmeric Powder (400g)" });
    const kiloLine = lines.filter({ hasText: "Turmeric Powder (1kg)" });
    await expect(photoOf(bagLine)).toHaveAttribute(
      "src",
      new RegExp(`^${bagPicture}`),
    );
    await expect(photoOf(kiloLine)).toHaveCount(0);
    await expect(kiloLine.locator('img[src*="radhe-logo"]')).toBeVisible();
  });

  test("a picture whose file is gone shows the Radhe mark, not a broken picture", async ({
    page,
  }) => {
    // The admin replaced the picture of the 400 g bag. The API deleted the
    // old files at once (the CDN then answers 403), and the list of the
    // last five minutes still names them.
    const { product } = await (
      await page.request.get(`${MOCK}/v1/store/products/turmeric-powder-400g`)
    ).json();
    const gone = product.images[0].sizes.medium.url.replace(/[^/]+$/, "");
    await page.route(`${gone}*`, (route) =>
      route.fulfill({
        status: 403,
        contentType: "application/xml",
        body: "<Error><Code>AccessDenied</Code></Error>",
      }),
    );

    await page.goto("/en/products?q=turmeric");
    const bag = card(page, "Turmeric Powder (400g)");
    const box = card(page, "Turmeric Powder (100g)");
    const photoOf = (scope: Locator) =>
      scope.locator('img[src*="/media/products/"]');
    await expect(bag.locator('img[src*="radhe-logo"]')).toBeVisible();
    await expect(bag).toContainText("coming soon");
    await expect(photoOf(bag)).toHaveCount(0);
    // A picture that loads stays what it is.
    await expect(photoOf(box)).toHaveCount(1);
    await expect(box.locator('img[src*="radhe-logo"]')).toHaveCount(0);
    expect(
      await photoOf(box).evaluate(
        (picture: HTMLImageElement) => picture.naturalWidth,
      ),
    ).toBeGreaterThan(0);

    // Also when the file failed before the scripts of the page ran: the
    // browser tells an error once, and nobody was listening yet.
    await page.route("**/_next/static/**/*.js", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.reload();
    await expect(bag.locator('img[src*="radhe-logo"]')).toBeVisible();
    await expect(photoOf(bag)).toHaveCount(0);
    await expect(photoOf(box)).toHaveCount(1);
  });

  test("the product page shows the pictures the API has now, not those of the page of before", async ({
    page,
  }) => {
    // The page is up to five minutes old. Since it was rendered the admin
    // replaced the picture of the 100 g box (its old files are gone) and
    // gave the 1 kg bag its first picture. The page asks the API again
    // when it opens, as for the stock, and shows the pictures of that
    // answer. Two pictures of the 400 g bag stand in for the new ones.
    const { product } = await (
      await page.request.get(`${MOCK}/v1/store/products/turmeric-powder-100g`)
    ).json();
    type Size = { slug: string; image: unknown; images: { alt: string }[] };
    const [, back, third] = product.variants.find(
      (size: Size) => size.slug === "turmeric-powder-400g",
    ).images;
    const gone = product.images[0].sizes.medium.url.replace(/[^/]+$/, "");
    await page.route(`${gone}*`, (route) => route.fulfill({ status: 403 }));
    await page.route(
      (url) => url.pathname === "/v1/store/products/turmeric-powder-100g",
      async (route) => {
        const response = await route.fetch();
        const answer = await response.json();
        const give = (slug: string, picture: unknown) => {
          const size = answer.product.variants.find(
            (entry: Size) => entry.slug === slug,
          );
          size.image = picture;
          size.images = [picture];
        };
        give("turmeric-powder-100g", back);
        give("turmeric-powder-1kg", third);
        answer.product.image = back;
        answer.product.images = [back];
        await route.fulfill({ response, json: answer });
      },
    );

    await page.goto("/en/products/turmeric-powder-100g");
    const main = page.getByRole("main");
    const tile = main.locator("[data-gallery-tile]").first();
    const photo = tile.locator('img[src*="/media/products/"]');
    const mark = tile.locator('img[src*="radhe-logo"]');

    // The replaced picture, not the file that is gone and not the mark.
    await expect(photo).toHaveAttribute("alt", back.alt);
    await expect(photo).toHaveAttribute("src", back.sizes.medium.url);
    await expect(mark).toHaveCount(0);
    expect(
      await photo.evaluate((picture: HTMLImageElement) => picture.naturalWidth),
    ).toBeGreaterThan(0);

    // The size the page knew without a picture has one now.
    await main.getByRole("link", { name: /^1kg/ }).click();
    await expect(page).toHaveURL(/\/en\/products\/turmeric-powder-1kg$/);
    await expect(photo).toHaveAttribute("src", third.sizes.medium.url);
    await expect(mark).toHaveCount(0);

    // A size nothing changed for keeps its gallery.
    await main.getByRole("link", { name: /^400g/ }).click();
    await expect(photo).toHaveAttribute("alt", "Turmeric Powder (400 g)");
    await expect(
      main.getByRole("list", { name: "Pictures" }).getByRole("button"),
    ).toHaveCount(3);
  });

  test("a product with a minimum quantity starts at the minimum", async ({
    page,
  }) => {
    await page.goto("/en/category/snacks");
    const khakhra = card(page, "Methi Khakhra");
    await khakhra
      .getByRole("button", { name: /Add to cart: Methi Khakhra/ })
      .click();
    await expect(
      khakhra.getByRole("group", { name: /Quantity of Methi Khakhra/ }),
    ).toContainText("2");
  });

  test("a sold-out product says so and cannot be added", async ({ page }) => {
    await page.goto("/en/category/fresh-fruit");
    const mango = card(page, "Kesar Mango");
    await expect(mango).toContainText("Sold out");
    await expect(mango.getByRole("button", { name: /Add/ })).toHaveCount(0);
    await expect(card(page, "Alphonso Mango")).toContainText(
      "Currently not available",
    );
  });

  test("the product page: stock, limits, tabs, more from the category, popular items, the categories", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/en/products/aloo-bhujia-400g");
    const main = page.getByRole("main");
    // Under the sizes: the stock and the delivery estimate of the settings.
    await expect(main.getByText("In stock", { exact: true })).toBeVisible();
    await expect(main.getByText("2 to 4 working days")).toBeVisible();
    await expect(page.getByText("At most 12 per order")).toBeVisible();

    // Delivery and payment, from the settings, with the accepted methods;
    // no return policy here (owner, 2026-10-22), it stays on the full page;
    // no fee per order since 2026-11-02, the free delivery leads.
    const info = page.getByRole("region", { name: "Delivery and payment" });
    await expect(info).toContainText("Free delivery across Germany");
    await expect(info).toContainText("Free delivery from €50.00");
    await expect(info).not.toContainText("per order");
    await expect(info).toContainText("Secure payment at checkout");
    // The sentence and the marks are made from the API's answer (doc
    // 10.6); the mock answers all five ways of paying.
    await expect(info).toContainText(
      "Pay by credit or debit card, Apple Pay, PayPal, Klarna or Google Pay on the secure page of Stripe.",
    );
    await expect(info).not.toContainText("days to return");
    const methods = info.getByRole("list", {
      name: "Accepted payment methods",
    });
    for (const name of [
      "Visa",
      "Mastercard",
      "American Express",
      "Apple Pay",
      "PayPal",
      "Klarna",
      "Google Pay",
    ]) {
      await expect(methods.getByRole("img", { name })).toBeVisible();
    }

    // The texts are drawers under the card of delivery and payment
    // (owner, 2026-12-25; tabs over a large pane under both columns from
    // 2026-11-30 until then): the details open on a tap.
    await expect(main.getByRole("tablist")).toHaveCount(0);
    const information = main.getByRole("region", {
      name: "Product information",
    });
    const details = information.locator("#product-details");
    await expect(details).not.toHaveAttribute("open");
    await expect(information.getByText("Item number")).toBeHidden();
    await details.locator("summary").click();
    await expect(details).toHaveAttribute("open", "");
    await expect(information.getByText("Item number")).toBeVisible();
    // The facts are a table whose rows are by turns tinted and plain.
    const facts = details.getByRole("table", { name: "Product details" });
    await expect(facts.getByRole("rowheader").last()).toHaveText("Item number");
    const tints = await facts
      .getByRole("row")
      .evaluateAll((rows) =>
        rows.map(
          (row) => getComputedStyle(row.firstElementChild!).backgroundColor,
        ),
      );
    expect(tints[0]).not.toBe("rgba(0, 0, 0, 0)");
    if (tints.length > 1) expect(tints[1]).toBe("rgba(0, 0, 0, 0)");
    // The drawers stand under the card, in the column of the decision.
    const [card, drawers] = await Promise.all([
      info.boundingBox(),
      information.boundingBox(),
    ]);
    expect(drawers!.y).toBeGreaterThanOrEqual(card!.y + card!.height);
    expect(Math.abs(drawers!.x - card!.x)).toBeLessThan(2);

    // Three rows close the page (owner, 2026-11-30): more from the
    // category, with the way to the whole category; the popular products;
    // the popular categories, as on the home page.
    const related = page.getByRole("region", { name: /^More from / });
    await expect(related.getByRole("article").first()).toBeVisible();
    await expect(
      related.getByRole("link", { name: /^View all / }),
    ).toHaveAttribute("href", /\/en\/category\//);
    const popular = page.getByRole("region", { name: "Popular items" });
    await expect(popular.getByRole("article").first()).toBeVisible();
    // The product of the page is not among them.
    await expect(
      popular.getByRole("heading", { name: /^Aloo Bhujia/ }),
    ).toHaveCount(0);
    const categories = page.getByRole("region", {
      name: "Popular categories",
    });
    await expect(
      categories.getByRole("link", { name: /Rice/ }).first(),
    ).toHaveAttribute("href", "/en/category/rice");
    if (!isMobile) {
      await expect(
        popular.getByRole("link", { name: "View all products" }),
      ).toHaveAttribute("href", "/en/products");
      await expect(
        categories.getByRole("link", { name: "View all categories" }),
      ).toHaveAttribute("href", "/en/categories");
    }
    // In this order.
    await expect(
      main.locator("#product-related, #product-popular, #product-categories"),
    ).toHaveText([/^More from /, "Popular items", "Popular categories"]);

    // Every drawer is shut when the page opens, "About this product"
    // too (owner, 2026-12-25). Each opens and shuts by itself: opening
    // the details leaves "About this product" open, and that one shuts
    // on a tap on its own title.
    await page.goto("/en/products/basmati-rice-1kg");
    const about = page.getByRole("main").getByText("Biryani");
    const riceInfo = page
      .getByRole("main")
      .getByRole("region", { name: "Product information" });
    await expect(riceInfo.locator("details")).not.toHaveCount(0);
    await expect(riceInfo.locator("details[open]")).toHaveCount(0);
    await expect(about).toBeHidden();
    await riceInfo.locator("#product-about summary").click();
    await expect(about).toBeVisible();
    await riceInfo.locator("#product-details summary").click();
    await expect(riceInfo.locator("#product-details")).toHaveAttribute(
      "open",
      "",
    );
    await expect(about).toBeVisible();
    await riceInfo.locator("#product-about summary").click();
    await expect(about).toBeHidden();
    await expect(riceInfo.locator("#product-details")).toHaveAttribute(
      "open",
      "",
    );
    // The title of a drawer is in the keyboard's way and opens with it.
    await riceInfo.locator("#product-about summary").focus();
    await page.keyboard.press("Enter");
    await expect(about).toBeVisible();
    // While the page scrolls through the drawers the pictures stay in
    // view beside them (wide screens), and never over what follows.
    if (!isMobile) {
      const gallery = page.getByRole("main").locator(".md\\:sticky").first();
      await riceInfo.locator("#product-details").scrollIntoViewIfNeeded();
      const top = (await gallery.boundingBox())!.y;
      expect(top).toBeGreaterThanOrEqual(0);
      const related = page.locator("#product-related");
      if ((await related.count()) > 0) {
        await related.scrollIntoViewIfNeeded();
        const [picture, next] = await Promise.all([
          gallery.boundingBox(),
          related.boundingBox(),
        ]);
        expect(picture!.y + picture!.height).toBeLessThanOrEqual(next!.y);
      }
    }
    // The button of the page puts its product into the cart.
    await page
      .getByRole("main")
      .getByRole("button", { name: "Add to cart: Basmati Rice (1kg)" })
      .filter({ visible: true })
      .first()
      .click();
    await expect(cartControl(page, "Cart, 1 item").first()).toBeAttached();
  });

  test("the buying row of the product page: a number, the button, then the number of the cart", async ({
    page,
  }) => {
    await page.goto("/en/products/chakki-atta-5kg");
    const main = page.getByRole("main");
    const quantity = main
      .getByRole("group", { name: "Quantity of Chakki Atta (5kg)" })
      .first();
    const add = main
      .getByRole("button", { name: "Add to cart: Chakki Atta (5kg)" })
      .first();
    const inCart = main.getByRole("link", {
      name: "In your cart: Chakki Atta (5kg). View cart",
    });

    // Before the size is in the cart, the number is chosen on the page:
    // nothing is put into the cart by it.
    await expect(quantity).toContainText("1");
    await expect(
      quantity.getByRole("button", { name: "One less" }),
    ).toBeDisabled();
    await quantity.getByRole("button", { name: "One more" }).click();
    await expect(quantity).toContainText("2");
    await expect(inCart).toHaveCount(0);
    await expect(cartControl(page, "Cart, 2 items")).toHaveCount(0);

    // The button puts that many into the cart; its place then leads to
    // the cart, and the number is the cart's own.
    await add.click();
    await expect(cartControl(page, "Cart, 2 items").first()).toBeAttached();
    await expect(inCart).toHaveAttribute("href", "/en/cart");
    await quantity.getByRole("button", { name: "One more" }).click();
    await expect(quantity).toContainText("3");
    await expect(cartControl(page, "Cart, 3 items").first()).toBeAttached();

    // Still so when the page is opened again.
    await page.reload();
    await expect(quantity).toContainText("3");
    await expect(inCart).toBeVisible();

    // Down to nothing: the button is back, and the number starts at one.
    await quantity.getByRole("button", { name: "One less" }).click();
    await quantity.getByRole("button", { name: "One less" }).click();
    await quantity.getByRole("button", { name: "Remove from cart" }).click();
    await expect(add).toBeVisible();
    await expect(inCart).toHaveCount(0);
    await expect(quantity).toContainText("1");
  });
});

test.describe("the wishlist", () => {
  test("a visitor saves a product with the heart, sees it counted and on the wishlist page, and takes it off again", async ({
    page,
  }) => {
    await page.goto("/en/products");
    const rice = card(page, "Basmati Rice (1kg)");
    await rice
      .getByRole("button", { name: "Save to wishlist: Basmati Rice (1kg)" })
      .click();
    await expect(
      rice.getByRole("button", {
        name: "Remove from wishlist: Basmati Rice (1kg)",
      }),
    ).toHaveAttribute("aria-pressed", "true");
    const heart = page.getByRole("link", { name: "Wishlist, 1 product" });
    await expect(heart).toBeVisible();

    // Remembered by the browser.
    await page.reload();
    await expect(
      card(page, "Basmati Rice").getByRole("button", {
        name: /Remove from wishlist/,
      }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Wishlist, 1 product" }).click();
    await expect(page).toHaveURL(/\/en\/wishlist$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Your wishlist" }),
    ).toBeVisible();
    await expect(page.getByText("1 product", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Sign in to keep your wishlist on every device."),
    ).toBeVisible();
    const saved = card(page, "Basmati Rice");
    await expect(saved.getByRole("heading")).toHaveText("Basmati Rice (1kg)");
    await saved.getByRole("button", { name: /Remove from wishlist/ }).click();
    await expect(
      page.getByRole("heading", { name: "Nothing saved yet" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Wishlist, empty" }),
    ).toBeVisible();
  });

  test("the product page remembers the open pack size; the list shows that size", async ({
    page,
  }) => {
    await page.goto("/en/products/basmati-rice-5kg");
    await page
      .getByRole("main")
      .getByRole("button", { name: "Save to wishlist: Basmati Rice (5kg)" })
      .click();
    await page.goto("/en/wishlist");
    await expect(card(page, "Basmati Rice").getByRole("heading")).toHaveText(
      "Basmati Rice (5kg)",
    );
    // "Remove all" asks once.
    await page.getByRole("button", { name: "Remove all" }).click();
    await page.getByRole("button", { name: "Keep" }).click();
    await expect(card(page, "Basmati Rice")).toBeVisible();
    await page.getByRole("button", { name: "Remove all" }).click();
    await page.getByRole("button", { name: "Yes, remove" }).click();
    await expect(
      page.getByRole("heading", { name: "Nothing saved yet" }),
    ).toBeVisible();
  });

  test("after signing up the visitor's list is taken over by the account and the browser's copy goes", async ({
    page,
  }) => {
    await page.goto("/en/products");
    await card(page, "Chakki Atta (5kg)")
      .getByRole("button", { name: /Save to wishlist/ })
      .click();
    await page.goto("/en/wishlist");
    await page.getByRole("link", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/sign-in\?returnTo=%2Fwishlist$/);
    await page.getByRole("link", { name: "Create an account" }).click();
    await page.getByLabel("First name").fill("Priya");
    await page.getByLabel("Last name").fill("Shah");
    await page.getByLabel("Email address").fill("wish@example.com");
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    // The code from the email makes the account (doc 1).
    await page
      .getByLabel("Code")
      .fill(await signupCode(page.request, "wish@example.com"));
    await page.getByRole("button", { name: "Confirm" }).click();
    // The new account's welcome coins are announced first (REWARDS 8).
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/en\/wishlist$/);
    await expect(card(page, "Chakki Atta")).toBeVisible();
    await expect(
      page.getByText("Sign in to keep your wishlist on every device."),
    ).toHaveCount(0);
    // The server has it now; the browser's copy is gone.
    const stored = await page.request.get(`${MOCK}/v1/store/wishlist`);
    expect((await stored.json()).count).toBe(1);
    expect(
      await page.evaluate(() => window.localStorage.getItem("rf.wishlist.v1")),
    ).toBeNull();
  });
});

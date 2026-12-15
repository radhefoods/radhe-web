import { expect, test, type Page } from "@playwright/test";
import { MOCK, createAccount, discountCode } from "./helpers";

// The discounts of 2026-12-14 (docs/reference/backend/automatic-discounts.md
// and discount-codes.md 2.1): a price the admin reduced for a brand or a
// category arrives like a sale price and shows wherever a price stands;
// the product page names the lowest price of the 30 days before where the
// API says it was lower than the regular price; a code for some categories
// or brands says what it is for; and a cart with none of its products is
// told so.
//
// The shop keeps catalogue answers on its server for minutes. `next dev`
// reads them afresh for a page that is asked for the way a hard reload asks
// (`Cache-Control: no-cache`), so every page of this spec is opened that
// way and shows the prices as the mock has them now. Run this spec against
// `next dev`.

const TURMERIC = "Turmeric Powder";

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

/** The id of the pack size a product page stands for: the cart's key. */
async function variantId(page: Page, slug: string): Promise<string> {
  const response = await page.request.get(`${MOCK}/v1/store/products/${slug}`);
  return (await response.json()).product.variantId;
}

/**
 * A signed-in customer with an address; the browser gets the session, and
 * the hint by which the shop knows to ask for it outside the checkout.
 */
async function seedCustomer(page: Page, email = "priya@example.com") {
  const api = page.request;
  await createAccount(api, { email });
  await page.addInitScript(() => {
    window.localStorage.setItem("rf.session.v1", "1");
  });
  await api.post(`${MOCK}/v1/store/me/addresses`, {
    data: {
      firstName: "Priya",
      lastName: "Shah",
      street: "Hauptstraße",
      houseNumber: "12",
      postalCode: "60311",
      city: "Frankfurt am Main",
    },
  });
}

const put = (page: Page, id: string, quantity: number) =>
  page.request.put(`${MOCK}/v1/store/cart/items/${id}`, { data: { quantity } });

const order = (page: Page) =>
  page.getByRole("complementary", { name: "Your order" });

/** The card of one pack size on a list. */
const card = (page: Page, size: string) =>
  page
    .getByRole("main")
    .locator("article")
    .filter({ hasText: `${TURMERIC} (${size})` })
    .first();

test.describe("an automatic discount", () => {
  /**
   * The admin takes 20 % off the brand MDH and leaves the 1 kg bag of
   * turmeric out; the 400 g bag cost 4.99 at some point of the 30 days
   * before, less than its regular 5.49.
   */
  async function reduceTheBrand(page: Page) {
    const big = await variantId(page, "turmeric-powder-1kg");
    const middle = await variantId(page, "turmeric-powder-400g");
    await page.request.post(`${MOCK}/__mock/automatic-discount`, {
      data: {
        percent: 20,
        brand: "MDH",
        exclude: [big],
        priorPrices: { [middle]: 499 },
      },
    });
  }

  test("shows on every list like a sale price: the home page, a category, a brand, the search and its dropdown", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await reduceTheBrand(page);

    for (const address of [
      "/en",
      "/en/category/ground-spices",
      "/en/products?brand=MDH",
      "/en/products?q=turmeric",
    ]) {
      await page.goto(address);
      const small = card(page, "100g");
      await expect(small, address).toContainText("€1.43");
      await expect(small, address).toContainText(/Regular price:\s*€1\.79/);
      await expect(small, address).toContainText("−20%");
    }

    // The search lists every pack size: the one the rule leaves out keeps
    // its regular price beside its reduced siblings.
    const excluded = card(page, "1kg");
    await expect(excluded).toContainText("€11.99");
    await expect(excluded).not.toContainText("Regular price");
    await expect(excluded).not.toContainText("−20%");
    await expect(card(page, "400g")).toContainText("€4.39");

    // The dropdown of the search field.
    const field = page.getByRole("combobox", { name: "Search" });
    await field.click();
    await field.fill("turmeric");
    const found = page
      .getByRole("listbox", { name: "Suggestions" })
      .getByRole("option", { name: /Turmeric Powder \(100g\)/ });
    await expect(found).toContainText("€1.43");
    await expect(found).toContainText("€1.79");
  });

  test("the product page gives each pack size its own price, and names the lowest price of the 30 days before only where the API says it was lower", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await reduceTheBrand(page);
    const reference = page.getByText(/Lowest price of the last 30 days/);

    await page.goto("/en/products/turmeric-powder-100g");
    const main = page.getByRole("main");
    const column = main.getByRole("heading", { level: 1 }).locator("xpath=..");
    await expect(column).toContainText(/Price:\s*€1\.43/);
    await expect(column).toContainText(/Regular price:\s*€1\.79/);
    await expect(column).toContainText("−20%");
    // Its reference price is the regular price: nothing new to say.
    await expect(reference).toHaveCount(0);

    // The 400 g bag was cheaper in those 30 days than its regular price.
    await main.getByRole("link", { name: /^400g/ }).click();
    await expect(page).toHaveURL(/turmeric-powder-400g$/);
    await expect(column).toContainText(/Price:\s*€4\.39/);
    await expect(column).toContainText(/Regular price:\s*€5\.49/);
    await expect(reference).toHaveText(
      "Lowest price of the last 30 days: €4.99",
    );

    // The 1 kg bag is left out of the rule: its regular price, no badge.
    await main.getByRole("link", { name: /^1kg/ }).click();
    await expect(page).toHaveURL(/turmeric-powder-1kg$/);
    await expect(column).toContainText("€11.99");
    await expect(column).not.toContainText("Regular price");
    await expect(column).not.toContainText("−20%");
    await expect(reference).toHaveCount(0);

    // In German.
    await page.goto("/de/produkte/kurkuma-gemahlen-400g");
    await expect(
      page.getByText("Niedrigster Preis der letzten 30 Tage: 4,99 €"),
    ).toBeVisible();
  });

  test("is what the cart and the checkout charge, and the payment page asks for the total of the bill", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await reduceTheBrand(page);
    await seedCustomer(page);
    await put(page, await variantId(page, "turmeric-powder-100g"), 2);
    await put(page, await variantId(page, "turmeric-powder-1kg"), 1);

    // 2 × 1.43 + 11.99 of goods, 4.99 of delivery.
    await page.goto("/en/cart");
    const lines = page.getByRole("list", { name: "Your cart" });
    const reduced = lines
      .getByRole("listitem")
      .filter({ hasText: `${TURMERIC} (100g)` });
    await expect(reduced).toContainText("€1.43", { timeout: 60_000 });
    await expect(reduced).toContainText(/Regular price:\s*€1\.79/);
    const plain = lines
      .getByRole("listitem")
      .filter({ hasText: `${TURMERIC} (1kg)` });
    await expect(plain).toContainText("€11.99");
    await expect(plain).not.toContainText("Regular price");
    await expect(page.getByRole("main")).toContainText("€19.84");

    await page.goto("/en/checkout");
    await expect(order(page)).toContainText("€1.43");
    await expect(order(page)).toContainText("€19.84");
    await page.getByRole("checkbox", { name: /Terms and Conditions/ }).check();
    await page.getByRole("button", { name: "Buy now" }).click();
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1085$/);
    await expect(page.getByText("19.84 EUR")).toBeVisible();
  });
});

test.describe("a discount code for one category", () => {
  test("is refused for a cart with none of its products, and says what it is for once it applies", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await seedCustomer(page);
    // Two bags of atta: 25.98 of goods, no rice.
    await put(page, await variantId(page, "chakki-atta-5kg"), 2);
    await page.goto("/en/checkout");
    const field = await discountCode(page);
    const apply = order(page).getByRole("button", { name: "Apply" });

    await field.fill("rice10");
    await apply.click();
    await expect(
      page.getByText("This code is not valid for the products in your cart."),
    ).toBeVisible();
    await expect(field).toHaveAttribute("aria-invalid", "true");

    // A kilo of basmati rice (5.99) joins the cart: 10 % off the rice only.
    await put(page, await variantId(page, "basmati-rice-1kg"), 1);
    await page.reload();
    await (await discountCode(page)).fill("rice10");
    await apply.click();
    const summary = order(page);
    await expect(summary).toContainText("Code RICE10 applied");
    await expect(summary).toContainText("You save €0.60.");
    await expect(summary).toContainText("Valid for: Rice");
    // 25.98 + 5.99 − 0.60 + 4.99.
    await expect(summary).toContainText("€36.36");

    // A code for a brand within a category: both must match.
    await summary
      .getByRole("button", { name: "Remove the code RICE10" })
      .click();
    await (await discountCode(page)).fill("gaterice5");
    await apply.click();
    await expect(summary).toContainText("Valid for India Gate in Rice");
    await expect(summary).toContainText("You save €5.00.");

    // In German, with the names of the request's language.
    await page.goto("/de/kasse");
    await expect(page.getByRole("main")).toContainText(
      "Gilt für India Gate in Reis",
    );
  });

  test("says so when its products left the cart", async ({ page }) => {
    test.setTimeout(180_000);
    await seedCustomer(page);
    const rice = await variantId(page, "basmati-rice-1kg");
    await put(page, await variantId(page, "chakki-atta-5kg"), 2);
    await put(page, rice, 1);
    await page.request.put(`${MOCK}/v1/store/checkout/discount`, {
      data: { code: "RICE10" },
    });
    await page.request.delete(`${MOCK}/v1/store/cart/items/${rice}`);

    await page.goto("/en/checkout");
    const summary = order(page);
    await expect(summary).toContainText("Code RICE10 no longer applies");
    await expect(summary).toContainText(
      "This code is not valid for the products in your cart.",
    );
    await expect(summary).toContainText("Valid for: Rice");
    await expect(summary).toContainText("€30.97");
  });
});

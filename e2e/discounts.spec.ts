import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  MOCK,
  applyCode,
  cartSummary,
  checkoutPageReady,
  createAccount,
  discountCode,
  discountEmailCode,
  missingTexts,
  openCheckoutPage,
  openPaidOrder,
  orderButton,
  orderSummary,
  payOnCheckoutPage,
  paymentFields,
  settled,
  stripeStandIn,
  toCheckoutPage,
  wayOn,
} from "./helpers";

// The discounts of 2026-12-14 (docs/reference/backend/automatic-discounts.md
// and discount-codes.md 2.1): a price the admin reduced for a brand or a
// category arrives like a sale price and shows wherever a price stands;
// the product page names the lowest price of the 30 days before where the
// API says it was lower than the regular price; a code for some categories
// or brands says what it is for; and a cart with none of its products is
// told so. The code is entered in the summary of the checkout page
// (store-api.md 38), under the products and above the subtotal, and
// nowhere else (owner, 2027-01-02): the cart prices a code that is kept
// and shows its row, but has no field for one. The tests of a code typed
// it in the cart until then; what a code does is as it was.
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
 * the hint by which the shop knows to ask for it.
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

  test("is what the cart charges, and the payment page asks for the total of the bill", async ({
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
    // A row holds the product, its number and the bin (owner, 2026-12-25):
    // not what the two packs come to, and no heart of the wishlist.
    await expect(reduced).not.toContainText("€2.86");
    await expect(
      reduced.getByRole("button", { name: /wishlist/i }),
    ).toHaveCount(0);
    await expect(
      reduced.getByRole("button", { name: /^Remove .* from the cart$/ }),
    ).toHaveCount(1);
    const plain = lines
      .getByRole("listitem")
      .filter({ hasText: `${TURMERIC} (1kg)` });
    await expect(plain).toContainText("€11.99");
    await expect(plain).not.toContainText("Regular price");
    await expect(page.getByRole("main")).toContainText("€19.84");

    await expect(cartSummary(page)).toContainText("€19.84");
    await toCheckoutPage(page);
    await expect(orderSummary(page)).toContainText("€19.84");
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
    await openCheckoutPage(page);
    const summary = orderSummary(page);
    const field = await discountCode(page);
    const apply = summary.getByRole("button", { name: "Apply" });

    await field.fill("rice10");
    await apply.click();
    await expect(
      page.getByText("This code is not valid for the products in your cart."),
    ).toBeVisible();
    await expect(field).toHaveAttribute("aria-invalid", "true");

    // A kilo of basmati rice (5.99) joins the cart: 10 % off the rice only.
    await put(page, await variantId(page, "basmati-rice-1kg"), 1);
    await page.reload();
    await checkoutPageReady(page);
    await (await discountCode(page)).fill("rice10");
    await apply.click();
    await expect(summary).toContainText("Code RICE10 applied");
    await expect(summary).toContainText("You save €0.60.");
    await expect(summary).toContainText("Valid for: Rice");
    // 25.98 + 5.99 − 0.60 + 4.99.
    await expect(summary).toContainText("€36.36");
    // No line of the order names the code (owner, 2026-12-27): it stands
    // once, with its amount, in the rows of the bill.
    await expect(page.locator("[data-discount-tag]")).toHaveCount(0);
    await expect(summary).toContainText(/Discount\s*RICE10\s*−€0\.60/);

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
    await expect(summary).toContainText("Gilt für India Gate in Reis");
    // The cart has the row of the code and no more.
    await page.goto("/en/cart");
    await expect(cartSummary(page)).toContainText("Discount GATERICE5");
    await expect(cartSummary(page)).not.toContainText("Valid for");
    await expect(page.getByLabel("Discount code")).toHaveCount(0);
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

    // The cart charges the plain total and says nothing of the code: it
    // has no place for one (owner, 2027-01-02).
    await page.goto("/en/cart");
    await expect(cartSummary(page)).toContainText("€30.97");
    await expect(cartSummary(page)).not.toContainText("RICE10");

    // The checkout page says it: the API takes the code off at the start
    // of the checkout, with the reason.
    await stripeStandIn(page);
    await wayOn(page).click();
    const alert = page
      .getByRole("alert")
      .filter({ hasText: "Your discount code RICE10 was removed" });
    await expect(alert).toContainText(
      "This code is not valid for the products in your cart.",
    );
    await expect(orderSummary(page)).toContainText("€30.97");
    await expect(orderSummary(page)).not.toContainText("RICE10");
    // The total is the one of before, so the page does not start the
    // checkout again by itself (as before 2027-01-02): "Try again" does.
    await page.getByRole("button", { name: "Try again" }).click();
    await checkoutPageReady(page);
  });
});

// Who a code is for (docs/reference/backend/discount-codes.md 2.2 and 5.1,
// 2026-12-24). MEMBERS10 is for customers with an account; VIP10 for
// gita@example.com and priya@example.com; FRIENDS5 for anna@example.com.
// The API decides and says why in the language of the page; the shop shows
// that, leads a guest to the sign-in, or lets a guest give an address for
// the code and confirm it with the six digits the API emails. The field
// for that address shows under such a code, and only there.
test.describe("who a discount code is for", () => {
  /**
   * Two bags of atta in a visitor's cart (25.98 of goods), on the checkout
   * page, where the code is typed.
   */
  async function asGuest(page: Page, language: "en" | "de" = "en") {
    const id = await variantId(page, "chakki-atta-5kg");
    await page.addInitScript(
      (cart) => {
        if (!window.localStorage.getItem("rf.cart.v2")) {
          window.localStorage.setItem("rf.cart.v2", JSON.stringify(cart));
        }
      },
      [{ variantId: id, quantity: 2 }],
    );
    await openCheckoutPage(page, language);
  }

  const apply = (page: Page) =>
    orderSummary(page).getByRole("button", { name: "Apply" });
  /** The field under a code that waits for the guest's address. */
  const codeEmail = (page: Page) =>
    orderSummary(page).getByLabel("Email address for this code");
  /** Gives the address the code is priced with. */
  async function giveEmail(page: Page, email: string) {
    await codeEmail(page).fill(email);
    await orderSummary(page)
      .getByRole("button", { name: "Continue", exact: true })
      .click();
  }
  /** The small step under a code that waits for the address's confirmation. */
  const step = (page: Page) =>
    orderSummary(page).getByRole("region", {
      name: "Confirm your email address",
    });

  /** Asks for the six digits, and types in the ones the mock "emailed". */
  async function confirm(page: Page, email: string) {
    await step(page).getByRole("button", { name: "Send code" }).click();
    await expect(step(page)).toContainText(
      `If this code is for your address, we have sent a confirmation code to ${email}.`,
    );
    const digits = await discountEmailCode(page.request, email);
    if (!digits) throw new Error(`No code was sent to ${email}.`);
    await step(page).getByLabel("Confirmation code").fill(digits);
    await step(page).getByRole("button", { name: "Confirm" }).click();
  }

  test("a code for customers with an account leads a guest to the sign-in, in English and in German", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const missing = missingTexts(page);
    await asGuest(page);
    await (await discountCode(page)).fill("members10");
    await apply(page).click();
    const refusal = orderSummary(page)
      .getByRole("alert")
      .filter({ hasText: "This code is for customers with an account." });
    await expect(refusal).toContainText("Please sign in to use it.");
    await expect(page.getByLabel("Discount code")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    // Nothing is kept, and nothing is taken off.
    await expect(orderSummary(page)).toContainText("€30.97");
    // The sign-in comes back to the cart.
    const signIn = refusal.getByRole("link", { name: "Sign in" });
    await expect(signIn).toHaveAttribute(
      "href",
      "/en/sign-in?returnTo=%2Fcart",
    );

    await asGuest(page, "de");
    const summary = orderSummary(page);
    await summary
      .getByRole("button", { name: "Rabattcode hinzufügen" })
      .click();
    await summary.getByLabel("Rabattcode").fill("members10");
    await summary.getByRole("button", { name: "Einlösen" }).click();
    const abgelehnt = summary.getByRole("alert").filter({
      hasText: "Dieser Code gilt für Kundinnen und Kunden mit Konto.",
    });
    await expect(abgelehnt).toContainText(
      "Bitte melden Sie sich an, um ihn einzulösen.",
    );
    await expect(
      abgelehnt.getByRole("link", { name: "Anmelden" }),
    ).toBeVisible();
    expect(missing).toEqual([]);
  });

  test("a customer has nothing to confirm: the address of the account counts", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    // Priya's address is on VIP10.
    await seedCustomer(page);
    await put(page, await variantId(page, "chakki-atta-5kg"), 2);
    await openCheckoutPage(page);
    const summary = orderSummary(page);
    await (await discountCode(page)).fill("vip10");
    await apply(page).click();
    await expect(summary).toContainText("Code VIP10 applied");
    await expect(summary).toContainText("€28.37");
    await expect(step(page)).toHaveCount(0);
    await expect(codeEmail(page)).toHaveCount(0);
    // A code for customers with an account replaces it.
    await summary
      .getByRole("button", { name: "Remove the code VIP10" })
      .click();
    await (await discountCode(page)).fill("members10");
    await apply(page).click();
    await expect(summary).toContainText("Code MEMBERS10 applied");
  });

  test("an account whose address is not on the code is told so", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await seedCustomer(page, "lakshmi@example.com");
    await put(page, await variantId(page, "chakki-atta-5kg"), 2);
    await openCheckoutPage(page);
    const field = await discountCode(page);
    await field.fill("vip10");
    await apply(page).click();
    await expect(
      orderSummary(page)
        .getByRole("alert")
        .filter({ hasText: "This code is not valid for your email address." }),
    ).toBeVisible();
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(step(page)).toHaveCount(0);
    await expect(orderSummary(page)).toContainText("€30.97");
  });

  test("a guest gives the address for the code, confirms it with the six digits, and orders with the discount", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const missing = missingTexts(page);
    await asGuest(page);
    const summary = orderSummary(page);
    await (await discountCode(page)).fill("vip10");
    await apply(page).click();

    // No address yet: the code waits, nothing is taken off, and the field
    // for the address shows under the code.
    await expect(summary).toContainText("Code VIP10 is not applied yet");
    await expect(summary).toContainText(
      "This code is for certain email addresses. Please enter your email address first.",
    );
    await expect(step(page)).toHaveCount(0);
    await expect(summary).toContainText("€30.97");
    await expect(codeEmail(page)).toBeVisible();

    // An address that is none says so at the field.
    await giveEmail(page, "not-an-email");
    await expect(
      summary.getByText("Please enter a valid email address."),
    ).toBeVisible();
    await expect(codeEmail(page)).toHaveAttribute("aria-invalid", "true");

    // The address prices the code again: now it wants the confirmation.
    await giveEmail(page, "Gita@Example.com");
    await expect(step(page)).toBeVisible();
    await expect(summary).toContainText(
      "Please confirm your email address to use it.",
    );
    await expect(step(page)).toContainText(
      "We send a six-digit code to gita@example.com.",
    );
    await expect(codeEmail(page)).toHaveCount(0);

    await step(page).getByRole("button", { name: "Send code" }).click();
    await expect(step(page)).toContainText(
      "If this code is for your address, we have sent a confirmation code to gita@example.com.",
    );
    const digits = step(page).getByLabel("Confirmation code");
    await expect(digits).toBeFocused();
    // Another code can be asked for once the API's wait is over.
    await expect(
      step(page).getByRole("button", { name: /^Send again \(\d+ s\)$/ }),
    ).toBeDisabled();
    const confirmButton = step(page).getByRole("button", { name: "Confirm" });
    await expect(confirmButton).toBeDisabled();

    // A wrong code says so, in the API's words.
    const code = (await discountEmailCode(page.request, "gita@example.com"))!;
    await digits.fill(code === "000000" ? "000001" : "000000");
    await confirmButton.click();
    await expect(step(page).getByRole("alert")).toHaveText(
      "The confirmation code is not right or no longer valid. Please request a new one.",
    );
    await expect(digits).toHaveValue("");

    // The step with its field, its refusal and its waiting button has no
    // barrier axe can find (WCAG 2.2 A and AA, and the best practices).
    await settled(page);
    const { violations } = await new AxeBuilder({ page })
      .include("aside[aria-labelledby='checkout-summary']")
      .withTags([
        "wcag2a",
        "wcag2aa",
        "wcag21a",
        "wcag21aa",
        "wcag22aa",
        "best-practice",
      ])
      .analyze();
    expect(
      violations.map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([]);

    // The right one: the bill carries the discount, and the page starts
    // the checkout of that bill.
    const sent = page.waitForRequest(
      (request) =>
        request.method() === "POST" &&
        new URL(request.url()).pathname ===
          "/v1/store/guest/checkout/sessions" &&
        request.postDataJSON()?.discountCode === "VIP10",
    );
    await digits.fill(code);
    await confirmButton.click();
    await expect(summary).toContainText("Code VIP10 applied");
    await expect(summary).toContainText("You save €2.60.");
    await expect(summary).toContainText("€28.37");
    await expect(step(page)).toHaveCount(0);

    // The start of the checkout carries the code, the address it was
    // confirmed for and the proof; no address of a delivery, and no consent.
    const body = (await sent).postDataJSON() as Record<string, unknown>;
    await checkoutPageReady(page);
    expect(body).toMatchObject({
      email: "gita@example.com",
      discountCode: "VIP10",
      expectedTotal: 2837,
      language: "en",
    });
    expect(body.discountEmailToken).toMatch(
      /^[a-z0-9]{6,12}\.[A-Za-z0-9_-]{43}$/,
    );
    expect(body).not.toHaveProperty("address");
    expect(body).not.toHaveProperty("consent");
    await expect(orderSummary(page)).toContainText("€28.37");

    // The order is made with the discount after the payment.
    await payOnCheckoutPage(page);
    await openPaidOrder(page);
    await expect(page.getByText("Discount VIP10")).toBeVisible();
    expect(missing).toEqual([]);
  });

  test("another address has no proof, and a proof that ran out is asked for again at the start of the checkout", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await asGuest(page);
    const summary = orderSummary(page);
    await (await discountCode(page)).fill("vip10");
    await apply(page).click();
    await expect(summary).toContainText("Code VIP10 is not applied yet");

    // An address the code is not for: the page says the same as for any
    // other, and the API sends that address nothing.
    await giveEmail(page, "stranger@example.com");
    await expect(step(page)).toContainText(
      "We send a six-digit code to stranger@example.com.",
    );
    await step(page).getByRole("button", { name: "Send code" }).click();
    await expect(step(page)).toContainText(
      "If this code is for your address, we have sent a confirmation code to stranger@example.com.",
    );
    expect(
      await discountEmailCode(page.request, "stranger@example.com"),
    ).toBeNull();

    // "Use another address" leads back to the field, and the step starts
    // again for the new address.
    await step(page)
      .getByRole("button", { name: "Use another address" })
      .click();
    await expect(step(page)).toHaveCount(0);
    await expect(codeEmail(page)).toHaveValue("");
    await expect(summary).toContainText("€30.97");
    await giveEmail(page, "gita@example.com");
    await expect(step(page)).toContainText(
      "We send a six-digit code to gita@example.com.",
    );
    await confirm(page, "gita@example.com");
    await expect(summary).toContainText("Code VIP10 applied");
    await expect(summary).toContainText("€28.37");

    // Two hours later the proof has run out, and the visitor comes back
    // from the cart with one bag more (another bill, so another checkout
    // is to start: 38.97 of goods): the checkout page starts no payment
    // for this cart, the code stays, and the page asks to confirm again,
    // at the code in its summary.
    await checkoutPageReady(page);
    await page.request.post(`${MOCK}/__mock/discount-email-proofs/expire`);
    await page.goto("/en/cart");
    await page
      .getByRole("main")
      .getByRole("button", { name: "One more" })
      .first()
      .click();
    await expect(cartSummary(page)).toContainText("€38.97");
    await wayOn(page, "guest").click();
    await expect(page).toHaveURL(/\/en\/checkout$/);
    const alert = page
      .getByRole("alert")
      .filter({ hasText: "Your discount code VIP10 is not applied yet" });
    await expect(alert).toContainText(
      "Please confirm your email address to use it.",
    );
    await expect(alert).toContainText(
      "You can do that at the discount code, or remove the code to order without it.",
    );
    const order = orderSummary(page);
    await expect(order).toContainText("Code VIP10 is not applied yet");
    await expect(order).toContainText("€43.96");
    await expect(
      order
        .getByRole("region", { name: "Confirm your email address" })
        .getByRole("button", { name: "Send code" }),
    ).toBeVisible();
    // Nothing can be paid meanwhile: no payment fields, and the button waits.
    await expect(
      page.getByText(
        "The payment methods show here once your discount code is confirmed or removed.",
      ),
    ).toBeVisible();
    await expect(paymentFields(page)).toHaveCount(0);
    await expect(orderButton(page)).toBeDisabled();

    // Without the code the order goes on at the plain total.
    await order.getByRole("button", { name: "Remove the code VIP10" }).click();
    await expect(alert).toHaveCount(0);
    await checkoutPageReady(page);
    await expect(order).toContainText("€43.96");
    await expect(page.getByText("Total: €43.96")).toBeVisible();
    await expect(orderButton(page)).toBeEnabled();
  });

  test("a confirmed address that is not on the code is told so", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await asGuest(page);
    const summary = orderSummary(page);
    await (await discountCode(page)).fill("vip10");
    await apply(page).click();
    await giveEmail(page, "anna@example.com");
    // Not confirmed: the page cannot tell whether the code is for Anna.
    await expect(summary).toContainText("Code VIP10 is not applied yet");
    await step(page).getByRole("button", { name: "Send code" }).click();
    await expect(step(page)).toContainText(
      "If this code is for your address, we have sent a confirmation code to anna@example.com.",
    );
    expect(
      await discountEmailCode(page.request, "anna@example.com"),
    ).toBeNull();

    // Anna confirms her address with a code of her own (FRIENDS5 is for
    // her): the proof is of the address, and VIP10 is still not for it.
    await page.request.post(
      `${MOCK}/v1/store/checkout/discount/email-verification`,
      { data: { discountCode: "FRIENDS5", email: "anna@example.com" } },
    );
    const digits = (await discountEmailCode(page.request, "anna@example.com"))!;
    await step(page).getByLabel("Confirmation code").fill(digits);
    await step(page).getByRole("button", { name: "Confirm" }).click();
    // On the checkout page the confirmed address starts the checkout of
    // the bill: the API refuses the code there, and the page takes it off
    // and says why. (In the cart, where this test ran until 2027-01-02,
    // the code stayed as one that cannot be used, to be removed by hand.)
    const alert = page
      .getByRole("alert")
      .filter({ hasText: "Your discount code VIP10 was removed" });
    await expect(alert).toContainText(
      "This code is not valid for your email address.",
    );
    await expect(step(page)).toHaveCount(0);
    await expect(summary).toContainText("€30.97");
    await expect(summary).not.toContainText("VIP10");
    // Nothing more to give or to confirm for this code.
    await expect(codeEmail(page)).toHaveCount(0);

    // Her own code asks for her address anew: an address and its proof
    // belong to the code they were given for.
    await (await discountCode(page)).fill("friends5");
    await apply(page).click();
    await expect(summary).toContainText("Code FRIENDS5 is not applied yet");
    await expect(codeEmail(page)).toHaveValue("");
    await expect(step(page)).toHaveCount(0);
  });
});

// A code whose minimum the cart does not reach (store-api.md 9.6, since
// 2026-12-29). WELCOME5 takes 5 € off from 20 € of goods; a bag of atta is
// 12.99. The API says the amount to add. Since 2027-01-02 (owner) the code
// is typed on the checkout page, where the cart does not change: a
// customer's code stays in the field with the sentence and is typed again
// once the cart is large enough; a visitor's is taken off at the start of
// the checkout, with the same sentence. (Until then the field stood in the
// cart, the sentence followed the plus and minus of its lines, and these
// tests pressed them. That a waiting code is sent again when the cart
// changes is the unit tests' now: `waiting-code.test.ts` and
// `cart-checkout.test.tsx`.)
test.describe("a discount code under its minimum", () => {
  const ADD_701 = "Add €7.01 more to your cart to use this discount code.";
  const refusal = (page: Page) =>
    orderSummary(page).locator("#checkout-discount-error");
  /** The plus of the one line of the cart. */
  const oneMore = (page: Page) =>
    page.getByRole("main").getByRole("button", { name: "One more" }).first();

  test("a customer's code stays in the field and says the amount, in English and in German, and applies once the cart reaches the minimum", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await seedCustomer(page);
    await put(page, await variantId(page, "chakki-atta-5kg"), 1);
    await openCheckoutPage(page);
    const summary = orderSummary(page);
    const field = await discountCode(page);
    await field.fill("welcome5");
    await summary.getByRole("button", { name: "Apply" }).click();

    await expect(refusal(page)).toHaveText(ADD_701);
    await expect(refusal(page)).toHaveAttribute("role", "alert");
    await expect(field).toHaveValue("welcome5");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    // Nothing is kept with the cart, and the order can be placed without.
    await expect(summary).not.toContainText("Discount WELCOME5");
    await expect(summary).toContainText("€17.98");
    await expect(orderButton(page)).toBeEnabled();

    // In German the amount is the API's.
    await openCheckoutPage(page, "de");
    await summary
      .getByRole("button", { name: "Rabattcode hinzufügen" })
      .click();
    await summary.getByLabel("Rabattcode").fill("welcome5");
    // "Einlösen" is the button of the coins as well: Enter sends the code.
    await summary.getByLabel("Rabattcode").press("Enter");
    await expect(refusal(page)).toHaveText(
      "Legen Sie noch Artikel im Wert von 7,01\u00a0€ in den Warenkorb, um diesen Rabattcode zu nutzen.",
    );

    // A second bag, in the cart: 25.98 of goods. The cart has no field
    // and no word of the code; on the checkout page it applies.
    await page.goto("/en/cart");
    await expect(cartSummary(page)).not.toContainText("WELCOME5");
    await expect(page.getByLabel("Discount code")).toHaveCount(0);
    await oneMore(page).click();
    await expect(cartSummary(page)).toContainText("€30.97");
    await toCheckoutPage(page);
    await applyCode(page, "welcome5");
    await expect(summary).toContainText("Code WELCOME5 applied");
    await expect(summary).toContainText("You save €5.00.");
    await expect(refusal(page)).toHaveCount(0);
    // 25.98 − 5.00 + 4.99.
    await expect(summary).toContainText("€25.97");
  });

  test("typing in the field ends the waiting", async ({ page }) => {
    test.setTimeout(180_000);
    await seedCustomer(page);
    await put(page, await variantId(page, "chakki-atta-5kg"), 1);
    await openCheckoutPage(page);
    const field = await discountCode(page);
    await field.fill("WELCOME5");
    await orderSummary(page).getByRole("button", { name: "Apply" }).click();
    await expect(refusal(page)).toHaveText(ADD_701);

    await field.fill("");
    await expect(refusal(page)).toHaveCount(0);
    await expect(field).not.toHaveAttribute("aria-invalid", "true");
    await expect(orderSummary(page)).toContainText("€17.98");
  });

  test("a visitor's code is taken off at the start of the checkout with the amount, and applies once the cart reaches the minimum", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const id = await variantId(page, "chakki-atta-5kg");
    await page.addInitScript(
      (cart) => {
        if (!window.localStorage.getItem("rf.cart.v2")) {
          window.localStorage.setItem("rf.cart.v2", JSON.stringify(cart));
        }
      },
      [{ variantId: id, quantity: 1 }],
    );
    await openCheckoutPage(page);
    const summary = orderSummary(page);
    await applyCode(page, "welcome5");
    // The API starts no checkout for a cart with a code that does not
    // apply: the page takes the code off, says why, and goes on without.
    const alert = page
      .getByRole("alert")
      .filter({ hasText: "Your discount code WELCOME5 was removed" });
    await expect(alert).toContainText(ADD_701);
    await checkoutPageReady(page);
    await expect(summary).not.toContainText("Discount WELCOME5");
    await expect(summary).toContainText("€17.98");

    // A second bag, in the cart; the code applies on the checkout page.
    await page.goto("/en/cart");
    await expect(cartSummary(page)).not.toContainText("WELCOME5");
    await oneMore(page).click();
    await expect(cartSummary(page)).toContainText("€30.97");
    await toCheckoutPage(page, "guest");
    await applyCode(page, "welcome5");
    await expect(summary).toContainText("Code WELCOME5 applied");
    await expect(refusal(page)).toHaveCount(0);
    await expect(summary).toContainText("€25.97");
  });
});

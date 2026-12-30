import { expect, test, type Page, type Route } from "@playwright/test";
import {
  MOCK,
  PASSWORD,
  PAYMENT_PAGE,
  cartControl,
  cartLines,
  cartSummary,
  checkoutStarts,
  completePage,
  createAccount,
  discountCode,
  missingTexts,
  openPaidOrder,
  payOnPaymentPage,
  refuseCheckoutStart,
  setCheckout,
  signedInMark,
  signupCode,
  toPaymentPage,
  wayOn,
} from "./helpers";

// From the cart to the paid order (store-api.md 37, 2026-12-28). The shop
// has no checkout page: the summary of the cart holds the discount code,
// the coins, a note, the box for news and the button that leads to the
// payment page of Stripe, where the customer gives the address, accepts
// the terms, places the order and pays. The order is made after the
// payment, and the browser comes back to `/checkout/complete`, which asks
// how the checkout stands. The mock API plays the payment page.

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
});

/** The id of the pack size a product page stands for: the cart's key. */
async function variantId(page: Page, slug: string): Promise<string> {
  const response = await page.request.get(`${MOCK}/v1/store/products/${slug}`);
  return (await response.json()).product.variantId;
}

/**
 * A signed-in customer with an address and two bags of atta in the stored
 * cart (30.97 in total), set up through the API so that a test can start at
 * the cart. The browser gets the session cookies of these calls and the
 * mark that it signed in before.
 */
async function seedCustomer(page: Page, email = "priya@example.com") {
  const api = page.request;
  await createAccount(api, { email });
  await signedInMark(page);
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
  const atta = await variantId(page, "chakki-atta-5kg");
  await api.put(`${MOCK}/v1/store/cart/items/${atta}`, {
    data: { quantity: 2 },
  });
  return { atta };
}

/**
 * Puts pack sizes into the visitor's cart before every page loads. A page
 * that is loaded anew after the order is paid gets them again.
 */
async function seedGuestCart(
  page: Page,
  items: { variantId: string; quantity: number }[],
) {
  await page.addInitScript((cart) => {
    window.localStorage.setItem("rf.cart.v2", JSON.stringify(cart));
  }, items);
}

/** The box for marketing emails, with the words of the settings. */
const newsBox = (page: Page) =>
  cartSummary(page).getByRole("checkbox", {
    name: "I agree to receive exclusive deals and special promotions. I can unsubscribe at any time.",
  });

/** The page the browser comes back to, opened by hand for a checkout. */
const completeAddress = (
  checkout: { checkoutId: string; token: string },
  language = "en",
) =>
  `/${language}/checkout/complete?checkout=${checkout.checkoutId}&token=${checkout.token}`;

const STRIPE_SENTENCE =
  "You enter your delivery address and pay on the secure page of our payment provider Stripe. Your order is placed there.";
/** What only the button that places an order may say; that button is Stripe's. */
const ORDER_BUTTON =
  /Buy now|obligation to pay|Jetzt kaufen|zahlungspflichtig/i;

test.describe("from the cart to the paid order", () => {
  test("a visitor orders: cart, sign-up, back to the cart, payment page, the thanks, the order", async ({
    page,
  }) => {
    await page.goto("/en/products");
    const atta = page
      .getByRole("article")
      .filter({ hasText: "Chakki Atta (5kg)" });
    await atta
      .getByRole("button", { name: /Add to cart: Chakki Atta/ })
      .click();
    await atta.getByRole("button", { name: "One more" }).click();

    // The cart shows the bill of the API, and how long a delivery takes.
    await page.goto("/en/cart");
    const summary = cartSummary(page);
    await expect(summary).toContainText("€25.98");
    await expect(summary).toContainText("€4.99");
    await expect(summary).toContainText("€30.97");
    await expect(summary).toContainText("Tax included.");
    await expect(summary).not.toContainText("VAT");
    await expect(summary).toContainText("Add €24.02 more for free delivery");
    await expect(summary).toContainText("2 to 4 working days");
    await expect(summary).toContainText("You pay in the next step");

    // A visitor chooses in the cart: to sign in, or to go on as a guest.
    await expect(wayOn(page, "guest")).toBeEnabled();
    await expect(summary).toContainText(
      "You enter your address on the next page.",
    );
    await expect(summary).toContainText(STRIPE_SENTENCE);
    // A new customer creates an account from the sign-in page and comes
    // back to the cart.
    await summary.getByRole("link", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/sign-in\?returnTo=%2Fcart$/);
    await expect(
      page.getByText("Sign in to pay for your order."),
    ).toBeVisible();
    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page).toHaveURL(/\/en\/sign-up\?returnTo=%2Fcart$/);
    await expect(
      page.getByText("Create your account to pay for your order."),
    ).toBeVisible();
    // The form of the page: the footer has a field for an email address too.
    const form = page.getByRole("main");
    await form.getByLabel("First name").fill("Priya");
    await form.getByLabel("Last name").fill("Shah");
    await form.getByLabel("Email address").fill("priya@example.com");
    await form.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await form.getByRole("button", { name: "Create account" }).click();
    // The code from the email makes the account (doc 1).
    await expect(page.getByText(/We sent a 6-digit code/)).toBeVisible();
    await form
      .getByLabel("Code")
      .fill(await signupCode(page.request, "priya@example.com"));
    await form.getByRole("button", { name: "Confirm" }).click();
    // The welcome coins (REWARDS 8), then back to the cart.
    await expect(
      page.getByText("You received 100 coins. Redeem them in your cart."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/en\/cart$/);

    // The visitor's cart came along; a customer has the one button.
    await expect(cartLines(page)).toContainText("Chakki Atta");
    await expect(summary).toContainText("€30.97");
    await expect(wayOn(page)).toBeEnabled();
    await expect(wayOn(page, "guest")).toHaveCount(0);
    await expect(
      summary.getByRole("link", { name: "Sign in", exact: true }),
    ).toHaveCount(0);
    await expect(summary).not.toContainText(
      "You enter your address on the next page.",
    );

    // The browser goes to the payment page, which asks for the total.
    await toPaymentPage(page);
    await expect(page.getByText("30.97 EUR")).toBeVisible();
    await payOnPaymentPage(page);

    // Back in the shop: the thanks, with the number of the order.
    await expect(
      page.getByText("Order RF-1085", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("We sent the confirmation and your invoice by email."),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Back to the shop" }),
    ).toBeVisible();
    // The payment emptied the cart.
    await expect(cartControl(page, "Cart, empty")).toBeVisible();
    // A reload asks again and shows the same.
    await page.reload();
    await expect(
      page.getByRole("heading", { level: 1, name: "Thank you for your order" }),
    ).toBeVisible();
    await expect(
      page.getByText("Order RF-1085", { exact: true }),
    ).toBeVisible();

    // The order, paid and confirmed, in the account.
    await openPaidOrder(page);
    await expect(page).toHaveURL(/\/en\/account\/orders\/RF-1085$/);
    const payment = page.getByRole("region", { name: "Payment" });
    await expect(payment).toContainText("Paid on");
    await expect(payment).toContainText("Card");
    await expect(payment).toContainText("Invoice INV-");

    await page.goto("/en/cart");
    await expect(
      page.getByRole("heading", { name: "Your cart is empty" }),
    ).toBeVisible();
  });

  test("in German the button leads to the payment, and the way back speaks German", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    await seedCustomer(page);
    await page.goto("/de/warenkorb");
    const summary = page.getByRole("complementary", { name: "Übersicht" });
    await expect(summary).toContainText("30,97 €");
    await expect(summary).toContainText("Inkl. MwSt.");
    await expect(summary).toContainText(
      "Lieferadresse und Zahlung geben Sie auf der sicheren Seite unseres Zahlungsdienstleisters Stripe ein. Dort schließen Sie Ihre Bestellung ab.",
    );
    // The button that places the order is Stripe's: none of the shop
    // says so (§ 312j BGB).
    await expect(page.getByRole("button", { name: ORDER_BUTTON })).toHaveCount(
      0,
    );
    await summary.getByRole("button", { name: "Sicher zur Kasse" }).click();
    await expect(page).toHaveURL(PAYMENT_PAGE);
    await page.getByRole("link", { name: "Pay by card", exact: true }).click();

    await expect(page).toHaveURL(completePage("de"));
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Vielen Dank für Ihre Bestellung",
      }),
    ).toBeVisible();
    await expect(
      page.getByText("Bestellung RF-1085", { exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Zur Bestellung" }).click();
    await expect(page).toHaveURL(/\/de\/konto\/bestellungen\/RF-1085$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "RF-1085",
    );
    expect(missing).toEqual([]);
  });

  test("the order of a customer goes to the default address of the account, and its billing address is the same", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/cart");
    await toPaymentPage(page);
    await payOnPaymentPage(page);
    await openPaidOrder(page);
    const shipping = page.getByRole("region", { name: "Shipping address" });
    await expect(shipping).toContainText("Priya Shah");
    await expect(shipping).toContainText("Hauptstraße 12");
    await expect(
      page.getByRole("region", { name: "Billing address" }),
    ).toHaveText(/Same as shipping address$/);
  });

  test("a payment whose order takes a moment is waited for", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/cart");
    await toPaymentPage(page);
    await page
      .getByRole("link", { name: "Pay by card, the order takes a moment" })
      .click();
    // Paid, and the order is being made: the page asks until it is there.
    await expect(page).toHaveURL(completePage());
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "One moment, we are confirming your payment",
      }),
    ).toBeVisible();
    await expect(
      page.getByText("This usually takes a few seconds."),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 1, name: "Thank you for your order" }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(
      page.getByText("Order RF-1085", { exact: true }),
    ).toBeVisible();
  });
});

test.describe("what the cart asks and sends", () => {
  test("a customer: the total and the language, no address and no consent, and no button that places an order", async ({
    page,
  }) => {
    await seedCustomer(page);
    const starts = await checkoutStarts(page);
    await page.goto("/en/cart");
    const summary = cartSummary(page);
    await expect(summary).toContainText(STRIPE_SENTENCE);
    // Nothing of the old checkout page: no address, no consent box, and
    // no button that says it places the order.
    await expect(page.getByRole("button", { name: ORDER_BUTTON })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("checkbox", { name: /Terms and Conditions/ }),
    ).toHaveCount(0);
    await expect(page.getByLabel("Postcode")).toHaveCount(0);
    await expect(page.getByRole("radio")).toHaveCount(0);
    // The news box is offered, and never ticked for the customer.
    await expect(newsBox(page)).not.toBeChecked();

    await toPaymentPage(page);
    expect(starts).toHaveLength(1);
    expect(starts[0].path).toBe("/v1/store/checkout/sessions");
    expect(starts[0].status).toBe(201);
    expect(starts[0].key).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(starts[0].body).toEqual({ expectedTotal: 3097, language: "en" });
  });

  test("a visitor: the cart of the browser with it, and the sign-in comes back to the cart", async ({
    page,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await seedGuestCart(page, [{ variantId: atta, quantity: 2 }]);
    const starts = await checkoutStarts(page);
    await page.goto("/en/cart");
    const summary = cartSummary(page);
    await expect(
      summary.getByRole("link", { name: "Sign in", exact: true }),
    ).toHaveAttribute("href", "/en/sign-in?returnTo=%2Fcart");
    await expect(summary).toContainText(
      "You enter your address on the next page.",
    );
    await expect(summary).toContainText(STRIPE_SENTENCE);
    // No coins for a visitor, and no field at all until one is asked for
    // (the code, the note): the email address is Stripe's page's to ask.
    await expect(summary.getByRole("spinbutton")).toHaveCount(0);
    await expect(summary.getByRole("textbox")).toHaveCount(0);
    await expect(newsBox(page)).not.toBeChecked();

    await toPaymentPage(page, "guest");
    await expect(page.getByText("30.97 EUR")).toBeVisible();
    expect(starts).toHaveLength(1);
    expect(starts[0].path).toBe("/v1/store/guest/checkout/sessions");
    // Analytics are declined in these tests: no key of a recorded cart.
    expect(starts[0].body).toEqual({
      expectedTotal: 3097,
      language: "en",
      items: [{ variantId: atta, quantity: 2 }],
    });
  });

  test("a note and the box for news travel with the start, are kept for the way back, and are forgotten once the order is paid", async ({
    page,
  }) => {
    const { atta } = await seedCustomer(page);
    const starts = await checkoutStarts(page);
    await page.goto("/en/cart");
    const summary = cartSummary(page);
    await summary
      .getByRole("button", { name: "Add a note to your order" })
      .click();
    const note = summary.getByLabel("Note for Radhe (optional)");
    await expect(summary).toContainText("Up to 500 characters.");
    await expect(note).toHaveAttribute("maxlength", "500");
    await note.fill("  Please ring twice.  ");
    await newsBox(page).check();

    await toPaymentPage(page);
    expect(starts[0].body).toEqual({
      expectedTotal: 3097,
      language: "en",
      note: "Please ring twice.",
      marketingOptIn: true,
    });
    // The yes of a signed-in customer counts from the start.
    const me = await (await page.request.get(`${MOCK}/v1/store/me`)).json();
    expect(me.customer.communication.marketingOptIn).toBe(true);

    // Back without paying: the note is where it was left, and the box is
    // not asked again of a customer whose news are on.
    await page.getByRole("link", { name: "Back", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/cart$/);
    await expect(summary.getByLabel("Note for Radhe (optional)")).toHaveValue(
      "  Please ring twice.  ",
    );
    await expect(wayOn(page)).toBeEnabled();
    await expect(newsBox(page)).toHaveCount(0);

    await toPaymentPage(page);
    expect(starts[1].body).toEqual({
      expectedTotal: 3097,
      language: "en",
      note: "Please ring twice.",
    });
    await payOnPaymentPage(page);
    // The order carries the note.
    const orders = await (
      await page.request.get(`${MOCK}/v1/store/orders/RF-1085`)
    ).json();
    expect(orders.order.note).toBe("Please ring twice.");

    // A new cart starts without it.
    await page.request.put(`${MOCK}/v1/store/cart/items/${atta}`, {
      data: { quantity: 1 },
    });
    await page.goto("/en/cart");
    await expect(
      summary.getByRole("button", { name: "Add a note to your order" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() =>
        window.sessionStorage.getItem("rf.cart-extras.v1"),
      ),
    ).toBeNull();
  });

  test("the same click again sends the same key, a changed cart a new one", async ({
    page,
  }) => {
    await seedCustomer(page);
    const starts = await checkoutStarts(page);
    await page.goto("/en/cart");
    await toPaymentPage(page);
    const first = page.url();
    await page.getByRole("link", { name: "Back", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/cart$/);

    // The same cart with the same wishes: the same attempt, and the API
    // answers with the page that is still open.
    await toPaymentPage(page);
    expect(starts).toHaveLength(2);
    expect(starts[1].key).toBe(starts[0].key);
    expect(starts[1].status).toBe(200);
    expect(page.url()).toBe(first);
    await page.getByRole("link", { name: "Back", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/cart$/);

    // One bag more: another order, another key, another page.
    await cartLines(page).getByRole("button", { name: "One more" }).click();
    await expect(cartSummary(page)).toContainText("€43.96");
    await toPaymentPage(page);
    await expect(page.getByText("43.96 EUR")).toBeVisible();
    expect(starts).toHaveLength(3);
    expect(starts[2].key).not.toBe(starts[0].key);
    expect(starts[2].status).toBe(201);
    expect(page.url()).not.toBe(first);

    // The page of before the change is closed: nobody pays the old cart.
    await page.goto(first);
    await expect(
      page.getByText("This payment page is no longer open."),
    ).toBeVisible();
  });
});

test.describe("when the payment page cannot be opened", () => {
  test("a changed total is said, the cart shows the new one, and the next click goes on", async ({
    page,
    request,
  }) => {
    const { atta } = await seedCustomer(page);
    await page.goto("/en/cart");
    await expect(wayOn(page)).toBeEnabled();

    await request.post(`${MOCK}/__mock/price`, {
      data: { variantId: atta, price: 1399 },
    });
    await wayOn(page).click();
    const changed = page.getByRole("alert").filter({
      hasText: "Prices have changed, please check your cart",
    });
    await expect(changed).toContainText(
      "The total was €30.97 and is now €32.97.",
    );
    await expect(page).toHaveURL(/\/en\/cart$/);
    // The cart was read again.
    await expect(cartSummary(page)).toContainText("€32.97");

    await toPaymentPage(page);
    await expect(page.getByText("32.97 EUR")).toBeVisible();
  });

  test("a product that sold out meanwhile is marked in the cart, and the button waits", async ({
    page,
    request,
  }) => {
    const { atta } = await seedCustomer(page);
    await page.goto("/en/cart");
    await expect(wayOn(page)).toBeEnabled();
    await request.post(`${MOCK}/__mock/stock`, {
      data: { variantId: atta, quantity: 1 },
    });
    await wayOn(page).click();
    // The cart was read again: the line says what is wrong, with its fix.
    await expect(
      page.getByText("Only 1 can be ordered right now."),
    ).toBeVisible();
    await expect(
      cartSummary(page).getByText("Please sort out the marked products first."),
    ).toBeVisible();
    await expect(wayOn(page)).toBeDisabled();
    await expect(page).toHaveURL(/\/en\/cart$/);

    await page.getByRole("button", { name: "Set to 1" }).click();
    await expect(wayOn(page)).toBeEnabled();
    await toPaymentPage(page);
    await expect(page.getByText("17.98 EUR")).toBeVisible();
  });

  test("when online payment is not set up, the cart says that the page cannot be opened now", async ({
    page,
    request,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/cart");
    await expect(wayOn(page)).toBeEnabled();
    await request.post(`${MOCK}/__mock/stripe`, { data: { enabled: false } });
    await wayOn(page).click();
    const alert = page.getByText(
      "The payment page cannot be opened right now. Please try again in a moment.",
    );
    await expect(alert).toBeVisible();
    await expect(page).toHaveURL(/\/en\/cart$/);
    // Nothing changed in the cart: the button can be pressed again.
    await expect(wayOn(page)).toBeEnabled();
    await request.post(`${MOCK}/__mock/stripe`, { data: { enabled: true } });
    await toPaymentPage(page);
  });

  test("the network, a total too low for a card, the rate limit and a blocked account each get their sentence", async ({
    page,
    request,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/cart");
    await expect(wayOn(page)).toBeEnabled();
    const summary = cartSummary(page);

    // The API cannot be reached.
    const offline = (route: Route) =>
      route.request().method() === "POST" ? route.abort() : route.fallback();
    await page.route("**/v1/store/checkout/sessions", offline);
    await wayOn(page).click();
    await expect(
      summary.getByText(
        "The payment page cannot be opened right now. Please try again in a moment.",
      ),
    ).toBeVisible();
    await page.unroute("**/v1/store/checkout/sessions", offline);

    // Stripe charges nothing under 50 cents.
    await refuseCheckoutStart(page, 409, "ORDER_TOTAL_TOO_LOW");
    await wayOn(page).click();
    await expect(
      summary.getByText("The total is too low to be paid online."),
    ).toBeVisible();
    await expect(
      summary.getByText("The payment page cannot be opened right now."),
    ).toHaveCount(0);

    await refuseCheckoutStart(page, 429, "RATE_LIMITED");
    await wayOn(page).click();
    await expect(
      summary.getByText("That was a lot of requests in a short time."),
    ).toBeVisible();
    await expect(wayOn(page)).toBeEnabled();

    // Radhe blocks the account: the API refuses the start.
    await request.post(`${MOCK}/__mock/customer`, {
      data: { email: "priya@example.com", blocked: true },
    });
    await wayOn(page).click();
    await expect(
      summary.getByText("This account is blocked. Please contact Radhe."),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/en\/cart$/);
  });
});

test.describe("the page the customer comes back to", () => {
  /** A checkout of a signed-in customer whose payment page is open. */
  async function openCheckout(page: Page) {
    await seedCustomer(page);
    const starts = await checkoutStarts(page);
    await page.goto("/en/cart");
    await toPaymentPage(page);
    const { checkout } = starts[0];
    if (!checkout) throw new Error("The checkout was not started.");
    return checkout;
  }

  test("is not for search engines, and sends its address to nobody", async ({
    page,
  }) => {
    await page.goto("/en/checkout/complete");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute(
      "content",
      "no-referrer",
    );
  });

  test("without its two values, or with a wrong token, says that the checkout cannot be found", async ({
    page,
  }) => {
    await page.goto("/en/checkout/complete");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "We cannot find this checkout",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("main").getByRole("link", { name: "To the cart" }),
    ).toHaveAttribute("href", "/en/cart");
    await expect(
      page.getByRole("main").getByRole("link", { name: "To my orders" }),
    ).toHaveAttribute("href", "/en/account/orders");

    const checkout = await openCheckout(page);
    await page.goto(
      completeAddress({ ...checkout, token: "not-the-token-0000" }),
    );
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "We cannot find this checkout",
      }),
    ).toBeVisible();
    await page.goto("/de/checkout/complete?checkout=abc");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Wir können diesen Bestellvorgang nicht finden",
      }),
    ).toBeVisible();
  });

  test("an order the shop could not accept: nothing was charged, with the reason, and the cart is kept", async ({
    page,
    request,
  }) => {
    const checkout = await openCheckout(page);
    await setCheckout(request, {
      checkoutId: checkout.checkoutId,
      status: "failed",
      reason: "sold_out",
    });
    await page.goto(completeAddress(checkout));
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "We could not accept your order",
      }),
    ).toBeVisible();
    await expect(page.getByText("You have not been charged.")).toBeVisible();
    await expect(
      page.getByText("A product sold out before your payment was completed."),
    ).toBeVisible();

    // A reason the shop has no sentence of its own for.
    await setCheckout(request, {
      checkoutId: checkout.checkoutId,
      status: "failed",
      reason: "amount_mismatch",
    });
    await page.reload();
    await expect(
      page.getByText("The payment could not be completed."),
    ).toBeVisible();

    await page
      .getByRole("main")
      .getByRole("link", { name: "To the cart" })
      .click();
    await expect(page).toHaveURL(/\/en\/cart$/);
    await expect(cartLines(page)).toContainText("Chakki Atta");
    await expect(cartSummary(page)).toContainText("€30.97");
  });

  test("a page that closed unpaid leads to the cart", async ({
    page,
    request,
  }) => {
    const checkout = await openCheckout(page);
    for (const status of ["expired", "replaced"] as const) {
      await setCheckout(request, { checkoutId: checkout.checkoutId, status });
      await page.goto(completeAddress(checkout));
      await expect(page).toHaveURL(/\/en\/cart$/);
      await expect(cartLines(page)).toContainText("Chakki Atta");
    }
  });

  test("a page that is still open says after ten seconds that nothing was paid, with the way back to it", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const checkout = await openCheckout(page);
    await page.goto(completeAddress(checkout));
    // The payment may be on its way: the first ten seconds wait.
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "One moment, we are confirming your payment",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Your order has not been paid yet",
      }),
    ).toBeVisible({ timeout: 25_000 });
    await expect(
      page.getByRole("main").getByRole("link", { name: "To the cart" }),
    ).toBeVisible();
    const back = page.getByRole("link", { name: "Back to the payment page" });
    await expect(back).toHaveAttribute("href", checkout.url!);

    // Paid there after all: the browser comes back to the thanks.
    await back.click();
    await expect(page).toHaveURL(PAYMENT_PAGE);
    await payOnPaymentPage(page);
  });

  test("asks every second, then every three seconds, and stops after a minute with the word that an email follows", async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000);
    const checkout = await openCheckout(page);
    // Paid, and the order never arrives.
    await setCheckout(request, {
      checkoutId: checkout.checkoutId,
      status: "processing",
    });
    const asked: number[] = [];
    page.on("request", (sent) => {
      if (
        sent.method() === "GET" &&
        new URL(sent.url()).pathname ===
          `/v1/store/checkout/sessions/${checkout.checkoutId}`
      ) {
        asked.push(Date.now());
      }
    });
    await page.goto(completeAddress(checkout));
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "One moment, we are confirming your payment",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "We are still confirming your payment",
      }),
    ).toBeVisible({ timeout: 90_000 });
    await expect(
      page.getByText("You get an email as soon as it is done."),
    ).toBeVisible();
    await expect(
      page.getByRole("main").getByRole("link", { name: "Back to the shop" }),
    ).toBeVisible();

    // Ten seconds of a call a second, fifty of one every three seconds:
    // some 27 calls, give or take what a slow page loses.
    expect(asked.length).toBeGreaterThanOrEqual(15);
    expect(asked.length).toBeLessThanOrEqual(34);
    const early = asked.filter((at) => at - asked[0] < 9_000).length;
    const late = asked.filter(
      (at) => at - asked[0] >= 12_000 && at - asked[0] < 30_000,
    ).length;
    expect(early).toBeGreaterThanOrEqual(5);
    expect(late).toBeLessThanOrEqual(8);
    // The minute is over: nothing is asked any more.
    const count = asked.length;
    await page.waitForTimeout(7_000);
    expect(asked.length).toBe(count);
    // The cart stays: nothing says that the order was made.
    await page.goto("/en/cart");
    await expect(cartLines(page)).toContainText("Chakki Atta");
  });
});

test.describe("back from the payment page without paying", () => {
  test("the cart says once that nothing was charged, and is as it was left", async ({
    page,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await seedGuestCart(page, [{ variantId: atta, quantity: 2 }]);
    await page.goto("/en/cart");
    const summary = cartSummary(page);
    await (await discountCode(page)).fill("diwali10");
    await summary.getByRole("button", { name: "Apply" }).click();
    await expect(summary).toContainText("Code DIWALI10 applied");
    await summary
      .getByRole("button", { name: "Add a note to your order" })
      .click();
    await summary.getByLabel("Note for Radhe (optional)").fill("No onions");

    await toPaymentPage(page, "guest");
    await expect(page.getByText("28.37 EUR")).toBeVisible();
    await page.getByRole("link", { name: "Back", exact: true }).click();

    // The parameter leaves the address; the notice is there.
    await expect(page).toHaveURL(/\/en\/cart$/);
    const notice = page.getByText(
      "You have not been charged. Your cart is as you left it.",
    );
    await expect(notice).toBeVisible();
    await expect(cartLines(page)).toContainText("Chakki Atta");
    await expect(summary).toContainText("Code DIWALI10 applied");
    await expect(summary).toContainText("€28.37");
    await expect(summary.getByLabel("Note for Radhe (optional)")).toHaveValue(
      "No onions",
    );
    await expect(wayOn(page, "guest")).toBeEnabled();

    // Said once: a reload does not say it again.
    await page.reload();
    await expect(summary).toContainText("€28.37");
    await expect(notice).toHaveCount(0);
  });

  test("in German, at the German address of the cart", async ({ page }) => {
    await seedCustomer(page);
    await page.goto("/de/warenkorb");
    await page
      .getByRole("complementary", { name: "Übersicht" })
      .getByRole("button", { name: "Sicher zur Kasse" })
      .click();
    await expect(page).toHaveURL(PAYMENT_PAGE);
    await page.getByRole("link", { name: "Back", exact: true }).click();
    await expect(page).toHaveURL(/\/de\/warenkorb$/);
    await expect(
      page.getByText(
        "Ihnen wurde nichts berechnet. Ihr Warenkorb ist so, wie Sie ihn verlassen haben.",
      ),
    ).toBeVisible();
  });

  test("the parameter alone does it, and any other value does not", async ({
    page,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await seedGuestCart(page, [{ variantId: atta, quantity: 1 }]);
    const notice = page.getByText("You have not been charged.");
    await page.goto("/en/cart?checkout=cancelled");
    await expect(notice).toBeVisible();
    await expect(page).toHaveURL(/\/en\/cart$/);
    await page.goto("/en/cart?checkout=paid");
    await expect(cartSummary(page)).toContainText("€17.98");
    await expect(notice).toHaveCount(0);
  });
});

test.describe("the addresses of the checkout page that is gone", () => {
  test("lead to the cart, in both languages", async ({ page }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await seedGuestCart(page, [{ variantId: atta, quantity: 1 }]);
    await page.goto("/en/checkout");
    await expect(page).toHaveURL(/\/en\/cart$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Your cart" }),
    ).toBeVisible();
    await expect(wayOn(page, "guest")).toBeVisible();

    await page.goto("/de/kasse");
    await expect(page).toHaveURL(/\/de\/warenkorb$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Ihr Warenkorb" }),
    ).toBeVisible();
    await page.goto("/de/checkout");
    await expect(page).toHaveURL(/\/de\/warenkorb$/);
  });
});

test.describe("discount codes in the cart", () => {
  test("a code is refused with its reason, applied with the new total, and carried to the order", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/cart");
    const summary = cartSummary(page);
    // No sentence about a code on the payment page (owner, 2026-12-28).
    await expect(summary).not.toContainText("on the payment page");
    const field = await discountCode(page);
    const apply = summary.getByRole("button", { name: "Apply" });
    await expect(apply).toBeDisabled();

    await field.fill("nope");
    await apply.click();
    await expect(page.getByText("This code does not exist.")).toBeVisible();
    await expect(field).toHaveAttribute("aria-invalid", "true");

    // Typed in any case; the bill answers with the discount taken off.
    await field.fill("diwali10");
    await apply.click();
    await expect(summary).toContainText("Code DIWALI10 applied");
    await expect(summary).toContainText("You save €2.60.");
    await expect(summary).toContainText("Discount DIWALI10");
    await expect(summary).toContainText("−€2.60");
    await expect(summary).toContainText("€28.37");
    await expect(field).toBeHidden();
    // No line of the cart names the code (owner, 2026-12-27).
    await expect(page.locator("[data-discount-tag]")).toHaveCount(0);

    // The payment page asks for that total, and the order keeps the code.
    await toPaymentPage(page);
    await expect(page.getByText("28.37 EUR")).toBeVisible();
    await payOnPaymentPage(page);
    await openPaidOrder(page);
    const bill = page.locator("section[aria-labelledby='order-bill']");
    await expect(bill).toContainText("Discount DIWALI10");
    await expect(bill).toContainText("−€2.60");
    await expect(bill).toContainText("€28.37");
    // No row of the order names the code (discount-codes.md 10, 2026-12-30).
    await expect(
      page.locator("section[aria-labelledby='order-items']"),
    ).not.toContainText("DIWALI10");
  });

  test("removing the code brings the plain bill back", async ({ page }) => {
    await seedCustomer(page);
    await page.goto("/en/cart");
    const summary = cartSummary(page);
    await (await discountCode(page)).fill("DIWALI10");
    await summary.getByRole("button", { name: "Apply" }).click();
    await expect(summary).toContainText("€28.37");
    await summary
      .getByRole("button", { name: "Remove the code DIWALI10" })
      .click();
    await expect(page.getByLabel("Discount code")).toBeVisible();
    await expect(summary).not.toContainText("Discount DIWALI10");
    await expect(summary).toContainText("€30.97");
  });

  test("a code that stopped applying is removed at the start of the checkout and the customer is told", async ({
    page,
  }) => {
    const { atta } = await seedCustomer(page);
    await page.goto("/en/cart");
    const summary = cartSummary(page);
    await (await discountCode(page)).fill("welcome5");
    await summary.getByRole("button", { name: "Apply" }).click();
    await expect(summary).toContainText("Code WELCOME5 applied");

    // The cart shrinks below the code's minimum behind the page's back.
    await page.request.put(`${MOCK}/v1/store/cart/items/${atta}`, {
      data: { quantity: 1 },
    });
    await wayOn(page).click();
    const alert = page
      .getByRole("alert")
      .filter({ hasText: "Your discount code WELCOME5 was removed" });
    await expect(alert).toBeVisible();
    // The API's own sentence for the reason (since 2026-12-24).
    await expect(alert).toContainText(
      "The goods in the cart are worth less than this code requires.",
    );
    await expect(alert).toContainText(
      "You can place the order without it or try another code.",
    );
    await expect(summary).toContainText("€17.98");
    await expect(page.getByLabel("Discount code")).toBeVisible();
    await expect(page).toHaveURL(/\/en\/cart$/);

    // Without the code the cart goes on.
    await toPaymentPage(page);
    await expect(page.getByText("17.98 EUR")).toBeVisible();
  });
});

test.describe("the summary of the bill", () => {
  test("names the regular prices, what reduced prices take off, the delivery and the total", async ({
    page,
  }) => {
    // Basmati 5 kg is reduced from €24.99 to €19.99; the dal is not.
    const basmati = await variantId(page, "basmati-rice-5kg");
    const dal = await variantId(page, "toor-dal-1kg");
    await seedGuestCart(page, [
      { variantId: basmati, quantity: 2 },
      { variantId: dal, quantity: 1 },
    ]);
    await page.goto("/en/cart");
    const rows = page
      .getByRole("complementary", { name: "Summary" })
      .locator("dl");
    await expect(rows).toContainText("Subtotal€54.47");
    await expect(rows).toContainText("Product discount−€10.00");
    await expect(rows).toContainText("Delivery€4.99");
    await expect(rows).toContainText("€49.46");
    await expect(rows).toContainText("Tax included.");
    await expect(rows).not.toContainText("VAT");

    // The total is as large as the amounts above it, and bold (owner,
    // 2026-12-25): no figure of a summary is set larger than another, and
    // the word "Total" is as large as "Subtotal".
    const type = (cells: Element[]) =>
      cells.map((cell) => {
        const style = getComputedStyle(cell);
        return { size: style.fontSize, weight: Number(style.fontWeight) };
      });
    const amounts = await rows
      .locator("div > dd:first-of-type")
      .evaluateAll(type);
    expect(amounts.length).toBe(4);
    expect(new Set(amounts.map((amount) => amount.size)).size).toBe(1);
    expect(amounts.at(-1)!.weight).toBe(700);
    // The word of a row: the term itself, or the first of its two lines
    // ("Total" over "Tax included.").
    const words = await rows
      .locator("div > dt > :first-child, div > dt:not(:has(*))")
      .evaluateAll(type);
    expect(words.length).toBe(4);
    expect(new Set(words.map((word) => word.size)).size).toBe(1);
    expect(words.at(-1)!.weight).toBe(700);
  });
});

test.describe("the cart", () => {
  test("a line below its minimum is fixed with one tap", async ({ page }) => {
    const khakhra = await variantId(page, "methi-khakhra-200g");
    await seedGuestCart(page, [{ variantId: khakhra, quantity: 1 }]);
    await page.goto("/en/cart");
    await expect(
      page.getByText("The minimum order for this product is 2."),
    ).toBeVisible();
    const summary = cartSummary(page);
    // The way on waits until the cart can be ordered; the sign-in does not.
    await expect(wayOn(page, "guest")).toBeDisabled();
    await expect(
      summary.getByText("Please sort out the marked products first."),
    ).toBeVisible();

    await page.getByRole("button", { name: "Set to 2" }).click();
    await expect(
      page.getByText("The minimum order for this product is 2."),
    ).toHaveCount(0);
    await expect(wayOn(page, "guest")).toBeEnabled();
    await expect(summary).toContainText("€5.98");
  });

  test("a sold-out product blocks the order until it is removed", async ({
    page,
  }) => {
    const mango = await variantId(page, "kesar-mango-box-3kg");
    const dal = await variantId(page, "toor-dal-1kg");
    await seedGuestCart(page, [
      { variantId: mango, quantity: 1 },
      { variantId: dal, quantity: 1 },
    ]);
    await page.goto("/en/cart");
    await expect(page.getByText(/Sold out\. Please remove it/)).toBeVisible();
    const summary = cartSummary(page);
    // Only what can be ordered is in the total.
    await expect(summary).toContainText("€4.49");
    await expect(wayOn(page, "guest")).toBeDisabled();

    await page
      .getByRole("button", {
        name: "Remove Kesar Mango, Box (3kg) from the cart",
      })
      .click();
    await expect(wayOn(page, "guest")).toBeEnabled();
  });

  test("more than the stock is capped with one tap", async ({
    page,
    request,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await request.post(`${MOCK}/__mock/stock`, {
      data: { variantId: atta, quantity: 3 },
    });
    await seedGuestCart(page, [{ variantId: atta, quantity: 5 }]);
    await page.goto("/en/cart");
    await expect(
      page.getByText("Only 3 can be ordered right now."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Set to 3" }).click();
    await expect(
      page.getByText("Only 3 can be ordered right now."),
    ).toHaveCount(0);
  });

  test("free delivery is reached and said so", async ({ page }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await seedGuestCart(page, [{ variantId: atta, quantity: 4 }]);
    await page.goto("/en/cart");
    const summary = page.getByRole("complementary", { name: "Summary" });
    await expect(summary).toContainText("Delivery is free for this order");
    await expect(summary).toContainText("€51.96");
  });

  test("on a phone the cart follows along above the tab bar", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the bar exists on phones only");
    await page.goto("/en/products");
    await page
      .getByRole("article")
      .filter({ hasText: "Toor Dal (1kg)" })
      .getByRole("button", { name: /Add to cart: Toor Dal/ })
      .click();
    const bar = page.getByRole("link", { name: /1 item.*View cart/ });
    await expect(bar).toContainText("€9.48");
    await bar.click();
    await expect(page).toHaveURL(/\/en\/cart$/);
  });

  test("on a phone the total stays in reach, with the way down to the button", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the bar exists on phones only");
    const atta = await variantId(page, "chakki-atta-5kg");
    await seedGuestCart(page, [{ variantId: atta, quantity: 2 }]);
    await page.goto("/en/cart");
    const bar = page.locator("[data-foot-bar]");
    await expect(bar).toContainText("Total");
    await expect(bar).toContainText("€30.97");
    // The code, the note and the choices of a visitor stand in the
    // summary: the bar leads down to them and starts nothing itself.
    await bar.getByRole("link", { name: "Continue", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/cart#cart-way-on$/);
    await expect(wayOn(page, "guest")).toBeInViewport();
  });
});

test.describe("signing in and the password", () => {
  const anna = {
    firstName: "Anna",
    lastName: "Schmidt",
    email: "anna@example.com",
    password: PASSWORD,
  };
  const password = (page: Page) => page.getByLabel("Password", { exact: true });

  test("a wrong password gets one message that names neither part; the right one signs in", async ({
    page,
    request,
  }) => {
    await createAccount(request, anna);
    await page.goto("/en/sign-in");
    await page.getByLabel("Email address").fill("not-an-email");
    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(
      page.getByText("Please enter a valid email address."),
    ).toBeVisible();

    await page.getByLabel("Email address").fill("Anna@Example.com");
    await password(page).fill("not-the-one");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(
      page.getByText("The email address or the password is incorrect."),
    ).toBeVisible();
    // The address stays, the password is typed again.
    await expect(page.getByLabel("Email address")).toHaveValue(
      "Anna@Example.com",
    );
    await expect(password(page)).toHaveValue("");

    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/en\/account$/);
  });

  test("an unknown address gets the same message as a wrong password", async ({
    page,
  }) => {
    await page.goto("/en/sign-in");
    await page.getByLabel("Email address").fill("nobody@example.com");
    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(
      page.getByText("The email address or the password is incorrect."),
    ).toBeVisible();
  });

  test("a new customer creates an account and lands where they wanted to go; an address is taken once", async ({
    page,
  }) => {
    await page.goto("/en/sign-up?returnTo=%2Fcart");
    await page.getByLabel("First name").fill("Anna");
    await page.getByLabel("Last name").fill("Schmidt");
    await page.getByLabel("Email address").fill("anna@example.com");
    await password(page).fill("short");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(
      page.getByText("Please use at least 8 characters."),
    ).toBeVisible();
    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    // The code step: a wrong code says how many tries are left, the right
    // one signs in.
    await expect(page.getByText(/We sent a 6-digit code/)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Resend code \(\d+ s\)/ }),
    ).toBeDisabled();
    const code = await signupCode(page.request, "anna@example.com");
    await page.getByLabel("Code").fill(code === "000000" ? "111111" : "000000");
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText("Wrong code. 4 attempts left.")).toBeVisible();
    await page.getByLabel("Code").fill(code);
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText("You received 100 coins.")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/en\/cart$/);
    await page.goto("/en/account");
    await expect(
      page.getByRole("heading", { level: 1, name: "Hello Anna" }),
    ).toBeVisible();

    // Signed out again, the same address cannot get a second account.
    await page.request.post(`${MOCK}/v1/store/auth/logout`);
    await page.goto("/en/sign-up");
    await page.getByLabel("First name").fill("Anna");
    await page.getByLabel("Last name").fill("Schmidt");
    await page.getByLabel("Email address").fill("anna@example.com");
    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(
      page.getByText("An account with this email address already exists."),
    ).toBeVisible();
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await expect(page).toHaveURL(/\/en\/forgot-password$/);
  });

  test("a forgotten password is replaced by the link of the email", async ({
    page,
    request,
  }) => {
    await createAccount(request, anna);
    await page.goto("/en/sign-in");
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await expect(page).toHaveURL(/\/en\/forgot-password$/);
    await page.getByLabel("Email address").fill("anna@example.com");
    await page.getByRole("button", { name: "Send link" }).click();
    await expect(
      page.getByText(
        "If an account exists for this address, we have sent an email with a link.",
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "Send again" }).click();
    await expect(page.getByText("We have sent the email again.")).toBeVisible();

    // The link of the email carries no language and keeps its token.
    const tokens = (await (
      await request.get(`${MOCK}/__mock/tokens?email=anna%40example.com`)
    ).json()) as { passwordReset: string };
    await page.goto(`/reset-password?token=${tokens.passwordReset}`);
    await expect(page).toHaveURL(
      new RegExp(`/en/reset-password\\?token=${tokens.passwordReset}$`),
    );
    const fresh = page.getByLabel("New password", { exact: true });
    const repeat = page.getByLabel("Repeat the new password", { exact: true });
    await fresh.fill("Coriander-and-Cumin-7");
    await repeat.fill("Coriander-and-Cumin-8");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByText("The passwords do not match.")).toBeVisible();
    await repeat.fill("Coriander-and-Cumin-7");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(
      page.getByText("Your password has been changed"),
    ).toBeVisible();

    await page.getByRole("main").getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/en\/sign-in$/);
    await page.getByLabel("Email address").fill("anna@example.com");
    await password(page).fill("Coriander-and-Cumin-7");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/en\/account$/);

    // The link worked once.
    await page.goto(`/en/reset-password?token=${tokens.passwordReset}`);
    await fresh.fill("Coriander-and-Cumin-9");
    await repeat.fill("Coriander-and-Cumin-9");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByText("This link is no longer valid")).toBeVisible();
    await page.getByRole("link", { name: "Request a new link" }).click();
    await expect(page).toHaveURL(/\/en\/forgot-password$/);
  });

  test("a link without a token is not valid, in German too", async ({
    page,
  }) => {
    await page.goto("/de/reset-password");
    await expect(
      page.getByRole("heading", { level: 1, name: "Neues Passwort wählen" }),
    ).toBeVisible();
    await expect(
      page.getByText("Dieser Link ist nicht mehr gültig"),
    ).toBeVisible();
    await page.getByRole("link", { name: "Neuen Link anfordern" }).click();
    await expect(page).toHaveURL(/\/de\/passwort-vergessen$/);
  });

  test("the way back after sign-in never leaves the shop", async ({
    page,
    request,
  }) => {
    await createAccount(request, anna);
    await page.goto("/en/sign-in?returnTo=https://evil.example/");
    await page.getByLabel("Email address").fill("anna@example.com");
    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/localhost:3001\/en\/account$/);
  });

  test("the cart without a session offers to sign in or to go on as a guest, and the sign-in comes back to the cart", async ({
    page,
    request,
  }) => {
    await createAccount(request, anna);
    const atta = await variantId(page, "chakki-atta-5kg");
    await page.goto("/en");
    // Once, not before every page: the cart moves into the account.
    await page.evaluate(
      (cart) => {
        window.localStorage.setItem("rf.cart.v2", JSON.stringify(cart));
      },
      [{ variantId: atta, quantity: 2 }],
    );
    await page.goto("/en/cart");
    await expect(wayOn(page, "guest")).toBeEnabled();
    await cartSummary(page)
      .getByRole("link", { name: "Sign in", exact: true })
      .click();
    await expect(page).toHaveURL(/\/en\/sign-in\?returnTo=%2Fcart$/);
    await expect(
      page.getByText("Sign in to pay for your order."),
    ).toBeVisible();
    // The form of the page: the footer has a field for an email address too.
    const form = page.getByRole("main");
    await form.getByLabel("Email address").fill("anna@example.com");
    await form.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await form.getByRole("button", { name: "Sign in", exact: true }).click();

    // Back in the cart, which came along, with the button of a customer.
    await expect(page).toHaveURL(/\/en\/cart$/);
    await expect(cartLines(page)).toContainText("Chakki Atta");
    await expect(wayOn(page)).toBeEnabled();
    await expect(wayOn(page, "guest")).toHaveCount(0);
  });
});

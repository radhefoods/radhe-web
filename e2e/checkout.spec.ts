import { expect, test, type Page, type Route } from "@playwright/test";
import {
  MOCK,
  PASSWORD,
  applyCode,
  cartControl,
  cartLines,
  cartSummary,
  checkoutForms,
  checkoutPageReady,
  checkoutStarts,
  completePage,
  createAccount,
  discountCode,
  missingTexts,
  openCheckoutPage,
  openPaidOrder,
  orderButton,
  orderSummary,
  paymentFields,
  payOnCheckoutPage,
  refuseCheckoutStart,
  savedAddresses,
  setCheckout,
  signedInMark,
  signupCode,
  stripeStandIn,
  toCheckoutPage,
  wayOn,
  wayOnWaits,
} from "./helpers";

// From the cart to the paid order (store-api.md 38, 2026-12-30). The
// summary of the cart holds the discount code, the coins and the link to
// the checkout page of the shop. There the customer gives the email
// address and the addresses, can add a note and tick the box for marketing
// emails, pays in the fields Stripe.js draws, and places the order with
// the one button. Nobody is sent to a page at Stripe. The order is made
// after the payment, and the browser goes to `/checkout/complete`, which
// asks how the checkout stands. Stripe.js is a stand-in here
// (`stripe-stub.ts`); the mock API makes the order.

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

/** The box for marketing emails of the checkout page, with the words of the settings. */
const newsBox = (page: Page) =>
  page.getByRole("checkbox", {
    name: "I agree to receive exclusive deals and special promotions. I can unsubscribe at any time.",
  });

/** The page the browser comes back to, opened by hand for a checkout. */
const completeAddress = (
  checkout: { checkoutId: string; token: string },
  language = "en",
) =>
  `/${language}/checkout/complete?checkout=${checkout.checkoutId}&token=${checkout.token}`;

/** The two sentences that stood under the buttons until 2026-12-30 (owner). */
const UNDER_THE_BUTTONS =
  /You enter your (delivery )?address|Your order is placed there|nächsten Seite ein|Zahlungsdienstleisters Stripe/;
/** What only the button that places an order may say: the one of the checkout page. */
const ORDER_BUTTON =
  /Buy now|obligation to pay|Jetzt kaufen|zahlungspflichtig/i;

test.describe("from the cart to the paid order", () => {
  test("a visitor orders: cart, sign-up, back to the cart, checkout page, the thanks, the order", async ({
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
    // No sentence stands under the two (owner, 2026-12-30).
    await expect(wayOn(page, "guest")).toBeEnabled();
    await expect(summary).not.toContainText(UNDER_THE_BUTTONS);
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
    await expect(summary).not.toContainText(UNDER_THE_BUTTONS);

    // On to the checkout page, which shows the same bill. The email
    // address is the account's and cannot be changed there.
    await toCheckoutPage(page);
    await expect(
      page.getByRole("heading", { level: 1, name: "Checkout" }),
    ).toBeVisible();
    await expect(orderSummary(page)).toContainText("Chakki Atta");
    await expect(orderSummary(page)).toContainText("€30.97");
    await expect(page.getByText("priya@example.com")).toBeVisible();
    await expect(page.locator("#checkout-email")).toHaveCount(0);
    await expect(page.getByText("Standard delivery")).toBeVisible();
    await expect(page.getByText("Total: €30.97")).toBeVisible();
    // The new account has no address yet: the customer types one.
    await expect(page.getByLabel("Street")).toHaveValue("");
    await payOnCheckoutPage(page);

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

  test("in German the cart leads to the Kasse, whose button says what it does, and the thanks speak German", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    await seedCustomer(page);
    await page.goto("/de/warenkorb");
    const summary = page.getByRole("complementary", { name: "Übersicht" });
    await expect(summary).toContainText("30,97 €");
    await expect(summary).toContainText("Inkl. MwSt.");
    await expect(summary).not.toContainText(UNDER_THE_BUTTONS);
    // Only the button that places the order says so (§ 312j BGB): the
    // cart has none.
    await expect(page.getByRole("button", { name: ORDER_BUTTON })).toHaveCount(
      0,
    );
    await stripeStandIn(page);
    await summary.getByRole("link", { name: "Sicher zur Kasse" }).click();
    await checkoutPageReady(page);
    await expect(page).toHaveURL(/\/de\/kasse$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Kasse" }),
    ).toBeVisible();
    await expect(
      page.getByRole("complementary", { name: "Bestellübersicht" }),
    ).toContainText("30,97 €");
    await expect(page.getByText("Standardversand")).toBeVisible();
    await expect(
      page.getByRole("checkbox", {
        name: "Rechnungsadresse entspricht der Lieferadresse",
      }),
    ).toBeChecked();
    await expect(
      page.getByText(
        "Mit Ihrer Bestellung stimmen Sie unseren Allgemeinen Geschäftsbedingungen zu und nehmen unsere Datenschutzerklärung sowie unsere Widerrufsbelehrung zur Kenntnis.",
      ),
    ).toBeVisible();
    await expect(page.getByText("Gesamtsumme: 30,97 €")).toBeVisible();
    await expect(page.getByText("Alle Preise inkl. MwSt.")).toBeVisible();
    // Stripe's fields are opened in the language of the page.
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { __stripeStub: { locales: string[] } })
            .__stripeStub.locales,
      ),
    ).toEqual(["de"]);
    // The address of the account is chosen already, and none is asked for
    // (the design of 2027-01-01: cards; the fields held it before).
    await expect(
      savedAddresses(page).getByRole("radio", { name: /Hauptstraße 12/ }),
    ).toBeChecked();
    await expect(page.getByLabel("Straße", { exact: true })).toHaveCount(0);
    await paymentFields(page).check();
    await page.getByRole("button", { name: "Jetzt kaufen" }).click();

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
    const forms = checkoutForms(page);
    await page.goto("/en/cart");
    await toCheckoutPage(page);
    // The default address is the chosen card (the design of 2027-01-01;
    // it filled the fields of the form before), and no field asks for an
    // address.
    await expect(
      savedAddresses(page).getByRole("radio", {
        name: "Priya Shah Hauptstraße 12 60311 Frankfurt am Main Standard",
      }),
    ).toBeChecked();
    await expect(page.getByLabel("First name")).toHaveCount(0);
    await expect(page.getByLabel("Postcode")).toHaveCount(0);
    await payOnCheckoutPage(page);
    // The form went to the API with the token of the checkout: no email
    // address of a signed-in customer, and no billing address of its own.
    const sent = forms.at(-1)!;
    expect(sent.hasToken).toBe(true);
    expect(sent.body).not.toHaveProperty("email");
    expect(sent.body.billingAddress).toBeNull();
    expect(sent.body.address).toMatchObject({
      firstName: "Priya",
      lastName: "Shah",
      street: "Hauptstraße",
      houseNumber: "12",
      postalCode: "60311",
      city: "Frankfurt am Main",
      countryCode: "DE",
    });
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
    await toCheckoutPage(page, "customer", { slow: true });
    await paymentFields(page).check();
    await orderButton(page).click();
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

test.describe("what the cart and the checkout page ask and send", () => {
  test("a customer: the cart asks nothing, the start names the page of the shop, the total and the language", async ({
    page,
  }) => {
    await seedCustomer(page);
    const starts = await checkoutStarts(page);
    await page.goto("/en/cart");
    const summary = cartSummary(page);
    await expect(summary).not.toContainText(UNDER_THE_BUTTONS);
    // Nothing of the checkout page in the cart: no address, no box of
    // any kind, no note, and no button that says it places the order.
    await expect(page.getByRole("button", { name: ORDER_BUTTON })).toHaveCount(
      0,
    );
    await expect(summary.getByRole("checkbox")).toHaveCount(0);
    await expect(page.getByLabel("Postcode")).toHaveCount(0);
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(
      summary.getByRole("button", { name: "Add a note to your order" }),
    ).toHaveCount(0);
    // The cart starts nothing: the checkout page does.
    expect(starts).toHaveLength(0);

    await toCheckoutPage(page);
    expect(starts).toHaveLength(1);
    expect(starts[0].path).toBe("/v1/store/checkout/sessions");
    expect(starts[0].status).toBe(201);
    expect(starts[0].key).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(starts[0].body).toEqual({
      ui: "elements",
      expectedTotal: 3097,
      language: "en",
    });
    // No page at Stripe: the answer has what Stripe.js is opened with.
    const checkout = starts[0].checkout!;
    expect(checkout.url).toBeNull();
    expect(checkout.ui).toBe("elements");
    expect(checkout.clientSecret).toMatch(/^cs_test_/);
    const stripe = await page.evaluate(
      () =>
        (
          window as unknown as {
            __stripeStub: {
              keys: string[];
              sessions: string[];
              payment: {
                fields?: { billingDetails?: string };
                paymentMethodOrder?: string[];
                layout?: { type?: string; radios?: string };
                wallets?: Record<string, string>;
              };
              express: {
                paymentMethodOrder?: string[];
                paymentMethods?: Record<string, string>;
                layout?: Record<string, unknown>;
                buttonType?: Record<string, string>;
              };
            };
          }
        ).__stripeStub,
    );
    expect(stripe.keys).toEqual([checkout.publishableKey]);
    expect(stripe.sessions).toEqual([checkout.clientSecret]);
    // The shop's form asks for the name and the address: Stripe's fields
    // do not ask again.
    expect(stripe.payment.fields?.billingDetails).toBe("never");
    // The list of the ways of paying: a radio button each, in the order
    // of the owner (2027-01-01). Which of them are in it is Stripe's.
    expect(stripe.payment.layout).toMatchObject({
      type: "accordion",
      radios: "always",
    });
    expect(stripe.payment.paymentMethodOrder).toEqual([
      "card",
      "apple_pay",
      "klarna",
      "google_pay",
      "paypal",
    ]);
    // Link is a button and no part of the list: Stripe.js then does not
    // look the email address up at Link, and the row of the card has the
    // card fields and not Link's screen for a code.
    expect(stripe.payment.wallets).toEqual({
      applePay: "auto",
      googlePay: "auto",
      link: "never",
    });
    // The express buttons, in the order of the owner (2027-01-02):
    // Apple Pay, Google Pay, Klarna, Link, and no others. The two
    // wallets are always asked for, in every browser; PayPal is a row of
    // the list.
    expect(stripe.express.paymentMethodOrder).toEqual([
      "apple_pay",
      "google_pay",
      "klarna",
      "link",
    ]);
    expect(stripe.express.paymentMethods).toEqual({
      applePay: "always",
      googlePay: "always",
      klarna: "auto",
      link: "auto",
      paypal: "never",
      amazonPay: "never",
    });
    // Stripe.js takes `overflow: "never"` only with `maxRows: 0`; with
    // another number it refuses the element and draws no button.
    //
    // From the width of a tablet every button stands in one row (owner,
    // 2027-01-02): as many columns as there are buttons, and Google Pay
    // as its mark alone, because Stripe sets as many buttons side by side
    // as the widest of them allows and Google's button with words asks
    // for up to 240 px. A phone keeps what it had.
    const oneRow = (page.viewportSize()?.width ?? 0) >= 640;
    expect(stripe.express.layout).toEqual({
      maxColumns: oneRow ? 4 : 3,
      maxRows: 0,
      overflow: "never",
    });
    expect(stripe.express.buttonType).toEqual(
      oneRow ? { googlePay: "plain" } : undefined,
    );
    // The signed-in customer is shown as a card (owner, 2027-01-02): the
    // initials, the name, the address and "Signed in"; no field for an
    // email address.
    const contact = page.locator("[aria-labelledby=checkout-contact]");
    await expect(contact).toContainText("Signed in");
    await expect(contact).toContainText("priya@example.com");
    await expect(contact).not.toContainText("You are signed in");
    await expect(page.locator("#checkout-email")).toHaveCount(0);
    // The discount code stands under the products and above the subtotal
    // (owner, 2027-01-02), and the sentence about the payment names
    // Stripe alone.
    const words = (await orderSummary(page).innerText()).replace(/\s+/g, " ");
    expect(words.indexOf("Add a discount code")).toBeGreaterThan(
      words.indexOf("Chakki Atta"),
    );
    expect(words.indexOf("Add a discount code")).toBeLessThan(
      words.indexOf("Subtotal"),
    );
    await expect(
      page.getByText("Your payment is encrypted and processed by Stripe."),
    ).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText("never sees");
    // The secret stays in memory: in no address and in no storage.
    expect(page.url()).not.toContain("secret");
    expect(
      await page.evaluate(() =>
        JSON.stringify([
          { ...window.sessionStorage },
          { ...window.localStorage },
        ]),
      ),
    ).not.toContain("_secret_");
    // The news box is offered here, and never ticked for the customer.
    await expect(newsBox(page)).not.toBeChecked();
    // One button places the order, and says so.
    await expect(orderButton(page)).toBeVisible();
    // No field of the shop's own for a card.
    await expect(page.getByLabel(/card number/i)).toHaveCount(0);
  });

  test("a visitor: the cart of the browser with the start, and the sign-in comes back to the cart", async ({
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
    await expect(summary).not.toContainText(UNDER_THE_BUTTONS);
    // No coins for a visitor, and no field at all until the code is
    // asked for: the email address is the checkout page's to ask.
    await expect(summary.getByRole("spinbutton")).toHaveCount(0);
    await expect(summary.getByRole("textbox")).toHaveCount(0);
    await expect(summary.getByRole("checkbox")).toHaveCount(0);

    await toCheckoutPage(page, "guest");
    await expect(orderSummary(page)).toContainText("€30.97");
    expect(starts).toHaveLength(1);
    expect(starts[0].path).toBe("/v1/store/guest/checkout/sessions");
    // Analytics are declined in these tests: no key of a recorded cart.
    expect(starts[0].body).toEqual({
      ui: "elements",
      expectedTotal: 3097,
      language: "en",
      items: [{ variantId: atta, quantity: 2 }],
    });
    await expect(newsBox(page)).not.toBeChecked();
    // The way to sign in is on the page, and comes back to the cart.
    await expect(
      page.getByRole("main").getByRole("link", { name: "Sign in" }),
    ).toHaveAttribute("href", "/en/sign-in?returnTo=%2Fcart");
  });

  test("a visitor's form: sent when it is valid, with the phone number as the API takes it, and handed to Stripe.js as the API answered", async ({
    page,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await seedGuestCart(page, [{ variantId: atta, quantity: 1 }]);
    const forms = checkoutForms(page);
    await page.goto("/en/cart");
    await toCheckoutPage(page, "guest");

    // The button says what is missing, at the fields, and sends nothing.
    await orderButton(page).click();
    await expect(
      page.getByText("Please check the marked fields."),
    ).toBeVisible();
    await expect(page.getByLabel("Email address")).toBeFocused();
    expect(forms).toHaveLength(0);

    await page.getByLabel("Email address").fill("Gita@Example.com");
    await page.getByLabel("First name").fill("Gita");
    await page.getByLabel("Last name").fill("Patel");
    await page.getByLabel("Street").fill("Musterstraße");
    await page.getByLabel("House number").fill("12a");
    await page.getByLabel("Postcode").fill("1011");
    await page.getByLabel("City").fill("Berlin");
    await page.getByLabel("Phone number (optional)").fill("0151 12345678");
    await page.getByLabel("Phone number (optional)").blur();
    await page.getByLabel("Postcode").blur();
    await expect(page.getByText("Enter a 5-digit postcode.")).toBeVisible();
    await page.waitForTimeout(1200);
    expect(forms, "a form that is not valid is not sent").toHaveLength(0);

    // Valid now: the whole form goes to the API a moment later.
    await page.getByLabel("Postcode").fill("10115");
    await expect.poll(() => forms.length).toBe(1);
    expect(forms[0].hasToken).toBe(true);
    expect(forms[0].body).toEqual({
      email: "gita@example.com",
      address: {
        firstName: "Gita",
        lastName: "Patel",
        company: null,
        street: "Musterstraße",
        houseNumber: "12a",
        additionalLine: null,
        postalCode: "10115",
        city: "Berlin",
        countryCode: "DE",
        phone: "+4915112345678",
      },
      billingAddress: null,
      marketingOptIn: false,
      note: null,
    });
    // What the API answered for Stripe went on to Stripe.js as it came.
    const calls = () =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              __stripeStub: { calls: [string, unknown][] };
            }
          ).__stripeStub.calls,
      );
    await expect
      .poll(async () => (await calls()).map(([name]) => name))
      .toEqual([
        "updateEmail",
        "updateShippingAddress",
        "updateBillingAddress",
      ]);
    const handed = await calls();
    expect(handed[0][1]).toBe("gita@example.com");
    expect(handed[1][1]).toMatchObject({
      name: "Gita Patel",
      address: { country: "DE", postal_code: "10115", city: "Berlin" },
    });
    expect(handed[2][1]).toMatchObject({
      name: "Gita Patel",
      address: { country: "DE", postal_code: "10115" },
    });

    // A billing address of its own, without a phone number.
    await page
      .getByRole("checkbox", {
        name: "Billing address is the same as shipping address",
      })
      .uncheck();
    const billing = page.getByRole("group", { name: "Billing address" });
    await expect(billing.getByLabel(/Phone number/)).toHaveCount(0);
    await billing.getByLabel("First name").fill("Radha");
    await billing.getByLabel("Last name").fill("Patel");
    await billing.getByLabel("Street").fill("Hauptstraße");
    await billing.getByLabel("House number").fill("3");
    await billing.getByLabel("Postcode").fill("60311");
    await billing.getByLabel("City").fill("Frankfurt am Main");
    await expect
      .poll(() => forms.at(-1)?.body.billingAddress)
      .toEqual({
        firstName: "Radha",
        lastName: "Patel",
        street: "Hauptstraße",
        houseNumber: "3",
        postalCode: "60311",
        city: "Frankfurt am Main",
        countryCode: "DE",
      });

    // The API and Stripe.js hold this form already: the click confirms
    // the payment at once and sends nothing first (since 2027-01-01; a
    // wallet of the list opens only as the direct answer to a click).
    await expect
      .poll(async () => (await calls()).at(-1))
      .toMatchObject(["updateBillingAddress", { name: "Radha Patel" }]);
    const before = forms.length;
    await paymentFields(page).check();
    await orderButton(page).click();
    await expect(page).toHaveURL(completePage());
    expect(forms.length).toBe(before);
    // The answer of the last form call went to Stripe.js before the
    // payment was confirmed, without a redirect of Stripe's own.
    expect((await calls()).slice(-4)).toMatchObject([
      ["updateEmail", "gita@example.com"],
      ["updateShippingAddress", { name: "Gita Patel" }],
      ["updateBillingAddress", { name: "Radha Patel" }],
      ["confirm", { wallet: null }],
    ]);
    await expect(
      page.getByRole("heading", { level: 1, name: "Thank you for your order" }),
    ).toBeVisible();
    await openPaidOrder(page);
    await expect(
      page.getByRole("region", { name: "Shipping address" }),
    ).toContainText("Musterstraße 12a");
    await expect(
      page.getByRole("region", { name: "Billing address" }),
    ).toContainText("Hauptstraße 3");
  });

  test("a note and the box for news travel with the form, are kept for the way back, and are forgotten once the order is paid", async ({
    page,
  }) => {
    const { atta } = await seedCustomer(page);
    const starts = await checkoutStarts(page);
    const forms = checkoutForms(page);
    await page.goto("/en/cart");
    await toCheckoutPage(page);
    const order = orderSummary(page);
    await order
      .getByRole("button", { name: "Add a note to your order" })
      .click();
    const note = order.getByLabel("Note for Radhe (optional)");
    await expect(order).toContainText("Up to 500 characters.");
    await expect(note).toHaveAttribute("maxlength", "500");
    await note.fill("  Please ring twice.  ");
    await newsBox(page).check();

    // Neither is part of the start: they go with the form.
    expect(starts[0].body).toEqual({
      ui: "elements",
      expectedTotal: 3097,
      language: "en",
    });
    await expect
      .poll(() => forms.at(-1)?.body)
      .toMatchObject({ note: "Please ring twice.", marketingOptIn: true });

    // Back to the cart and on again: the note and the tick are where
    // they were left, and the same checkout is still open.
    await page.getByRole("link", { name: "Back to cart" }).click();
    await expect(page).toHaveURL(/\/en\/cart$/);
    await toCheckoutPage(page);
    await expect(order.getByLabel("Note for Radhe (optional)")).toHaveValue(
      "  Please ring twice.  ",
    );
    await expect(newsBox(page)).toBeChecked();
    expect(starts[1].key).toBe(starts[0].key);
    expect(starts[1].checkout!.checkoutId).toBe(starts[0].checkout!.checkoutId);

    await payOnCheckoutPage(page);
    // The order carries the note, and the yes counts.
    const orders = await (
      await page.request.get(`${MOCK}/v1/store/orders/RF-1085`)
    ).json();
    expect(orders.order.note).toBe("Please ring twice.");
    const me = await (await page.request.get(`${MOCK}/v1/store/me`)).json();
    expect(me.customer.communication.marketingOptIn).toBe(true);

    // A new cart starts without the note, and the form is forgotten.
    expect(
      await page.evaluate(() => [
        window.sessionStorage.getItem("rf.cart-extras.v1"),
        window.sessionStorage.getItem("rf.checkout-form.v1"),
      ]),
    ).toEqual([null, null]);
    await page.request.put(`${MOCK}/v1/store/cart/items/${atta}`, {
      data: { quantity: 1 },
    });
    await page.goto("/en/cart");
    await toCheckoutPage(page);
    await expect(
      order.getByRole("button", { name: "Add a note to your order" }),
    ).toBeVisible();
    // The box is not asked again of a customer whose news are on.
    await expect(newsBox(page)).toHaveCount(0);
  });

  test("a page loaded again gets the same checkout, a changed bill a new one, and the form stays", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.request.post(`${MOCK}/v1/store/me/addresses`, {
      data: {
        firstName: "Priya",
        lastName: "Shah",
        street: "Kaiserstraße",
        houseNumber: "3",
        postalCode: "63065",
        city: "Offenbach",
      },
    });
    const starts = await checkoutStarts(page);
    await page.goto("/en/cart");
    await toCheckoutPage(page);
    const first = starts[0].checkout!;
    // A customer with saved addresses types none (the design of
    // 2027-01-01): what is kept is the card that was chosen.
    const offenbach = savedAddresses(page).getByRole("radio", {
      name: /Kaiserstraße 3/,
    });
    await offenbach.check();

    // The same cart with the same wishes: the same attempt, and the API
    // answers with the checkout that is still open.
    await page.reload();
    await checkoutPageReady(page);
    expect(starts).toHaveLength(2);
    expect(starts[1].key).toBe(starts[0].key);
    expect(starts[1].status).toBe(200);
    expect(starts[1].checkout!.checkoutId).toBe(first.checkoutId);
    // What was chosen is kept for the tab.
    await expect(offenbach).toBeChecked();

    // A code on the checkout page: another bill, another key, another
    // checkout, and Stripe's fields are opened anew. The form stays.
    await paymentFields(page).check();
    const order = orderSummary(page);
    await applyCode(page, "diwali10");
    await expect(order).toContainText("€28.37");
    await expect.poll(() => starts.length).toBe(3);
    expect(starts[2].key).not.toBe(starts[0].key);
    expect(starts[2].status).toBe(201);
    expect(starts[2].body).toMatchObject({ expectedTotal: 2837 });
    expect(starts[2].checkout!.checkoutId).not.toBe(first.checkoutId);
    await expect(
      page.getByText(
        "Your total changed. Please enter your payment details again.",
      ),
    ).toBeVisible();
    await expect(paymentFields(page)).not.toBeChecked();
    await expect(offenbach).toBeChecked();
    await expect(page.getByText("Total: €28.37")).toBeVisible();

    // The checkout of before the change is closed: nobody pays the old bill.
    const old = await (
      await page.request.get(
        `${MOCK}/v1/store/checkout/sessions/${first.checkoutId}?token=${first.token}`,
      )
    ).json();
    expect(old.checkout.status).toBe("replaced");

    await payOnCheckoutPage(page);
    await openPaidOrder(page);
    await expect(
      page.locator("section[aria-labelledby='order-bill']"),
    ).toContainText("€28.37");
    await expect(
      page.getByRole("region", { name: "Shipping address" }),
    ).toContainText("Offenbach");
  });

  test("a payment Stripe refuses is said at the payment fields in Stripe's words, and nothing is ordered", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/cart");
    await toCheckoutPage(page, "customer", {
      decline: "Your card was declined.",
    });
    await paymentFields(page).check();
    await orderButton(page).click();
    await expect(
      page
        .getByRole("region", { name: "Payment" })
        .getByText("Your card was declined."),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/en\/checkout$/);
    // The button can be pressed again.
    await expect(orderButton(page)).toBeEnabled();
    const orders = await (
      await page.request.get(`${MOCK}/v1/store/orders`)
    ).json();
    expect(orders.items).toHaveLength(0);
  });

  test("a total at Stripe that is not the bill's stops the order: the checkout is started again", async ({
    page,
  }) => {
    await seedCustomer(page);
    const starts = await checkoutStarts(page);
    await page.goto("/en/cart");
    await toCheckoutPage(page, "customer", { total: 2000 });
    await paymentFields(page).check();
    await orderButton(page).click();
    await expect(
      page.getByText(
        "Your total changed while you were here. Please check it and place the order again.",
      ),
    ).toBeVisible();
    await expect.poll(() => starts.length).toBe(2);
    expect(starts[1].key).not.toBe(starts[0].key);
    await expect(page).toHaveURL(/\/en\/checkout$/);
    const orders = await (
      await page.request.get(`${MOCK}/v1/store/orders`)
    ).json();
    expect(orders.items).toHaveLength(0);
  });

  test("an express button, above the contact, pays without the form", async ({
    page,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await seedGuestCart(page, [{ variantId: atta, quantity: 1 }]);
    const forms = checkoutForms(page);
    await page.goto("/en/cart");
    await toCheckoutPage(page, "guest", { wallets: ["link"] });
    // The buttons stand at the top of the page, above the contact (the
    // owner's third brief of 2027-01-02; since 2027-01-01 they stood in
    // the payment step), and no longer in the payment step.
    const express = page.getByRole("region", { name: "Express checkout" });
    await expect(express).toBeVisible();
    await expect(express.getByText("or enter your details")).toBeVisible();
    expect(
      await express.evaluate(
        (row) =>
          (row.compareDocumentPosition(
            document.querySelector("[aria-labelledby=checkout-contact]")!,
          ) &
            Node.DOCUMENT_POSITION_FOLLOWING) !==
          0,
      ),
    ).toBe(true);
    await expect(
      page
        .getByRole("region", { name: "Payment" })
        .getByRole("region", { name: "Express checkout" }),
    ).toHaveCount(0);
    await express.locator("[data-stripe-stub=link]").click();
    await expect(page).toHaveURL(completePage());
    await expect(
      page.getByRole("heading", { level: 1, name: "Thank you for your order" }),
    ).toBeVisible();
    expect(forms).toHaveLength(0);
  });

  test("without a wallet at Stripe the row of the buttons is not shown", async ({
    page,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await seedGuestCart(page, [{ variantId: atta, quantity: 1 }]);
    await page.goto("/en/cart");
    await toCheckoutPage(page, "guest");
    await expect(
      page.getByRole("region", { name: "Express checkout" }),
    ).toBeHidden();
    await expect(page.getByText("or enter your details")).toBeHidden();
  });
});

test.describe("the saved addresses of a customer on the checkout page", () => {
  /** A second address of the account, which is not the standard one. */
  const addOffice = (page: Page) =>
    page.request.post(`${MOCK}/v1/store/me/addresses`, {
      data: {
        label: "Office",
        firstName: "Priya",
        lastName: "Shah",
        company: "Shah GmbH",
        street: "Zeil",
        houseNumber: "5",
        additionalLine: "2nd floor",
        postalCode: "60313",
        city: "Frankfurt am Main",
      },
    });

  test("are cards: the standard one is chosen, another one can be, and the order goes there", async ({
    page,
    isMobile,
  }) => {
    const missing = missingTexts(page);
    await seedCustomer(page);
    await addOffice(page);
    const forms = checkoutForms(page);
    await page.goto("/en/cart");
    await toCheckoutPage(page);

    const step = page.getByRole("region", { name: /^Delivery address/ });
    const cards = savedAddresses(page);
    const home = cards.getByRole("radio", { name: /Hauptstraße 12/ });
    const office = cards.getByRole("radio", { name: /Zeil 5/ });
    await expect(cards.getByRole("radio")).toHaveCount(2);
    // The name and the whole address, and the word of the standard one.
    await expect(home).toHaveAccessibleName(
      "Priya Shah Hauptstraße 12 60311 Frankfurt am Main Standard",
    );
    await expect(office).toHaveAccessibleName(
      "Office Priya Shah Shah GmbH Zeil 5 2nd floor 60313 Frankfurt am Main",
    );
    await expect(home).toBeChecked();
    await expect(office).not.toBeChecked();
    await expect(step).toContainText("Germany");
    // No field of an address, with the box for the billing address under
    // the cards.
    for (const label of ["First name", "Street", "Postcode", "City"]) {
      await expect(step.getByLabel(label)).toHaveCount(0);
    }
    await expect(
      step.getByRole("checkbox", {
        name: "Billing address is the same as shipping address",
      }),
    ).toBeChecked();
    // Side by side where there is room, one under the other on a phone.
    const [first, second] = await Promise.all([
      home.locator("xpath=ancestor::label").boundingBox(),
      office.locator("xpath=ancestor::label").boundingBox(),
    ]);
    if (isMobile) {
      expect(second!.y).toBeGreaterThan(first!.y + first!.height);
      expect(second!.x).toBe(first!.x);
    } else {
      expect(second!.y).toBe(first!.y);
      expect(second!.x).toBeGreaterThan(first!.x + first!.width);
      // Both cards are as tall as the taller one.
      expect(second!.height).toBe(first!.height);
    }
    // The chosen card wears the leaf line, the other one a clear one.
    const card = (radio: typeof home) => radio.locator("xpath=ancestor::label");
    const leaf = "rgb(21, 122, 75)";
    const clear = "rgba(0, 0, 0, 0)";
    await expect(card(home)).toHaveCSS("border-top-color", leaf);
    await expect(card(office)).toHaveCSS("border-top-color", clear);

    await office.check();
    await expect(home).not.toBeChecked();
    await expect(card(office)).toHaveCSS("border-top-color", leaf);
    await expect(card(home)).toHaveCSS("border-top-color", clear);
    await expect
      .poll(() => forms.at(-1)?.body.address)
      .toMatchObject({
        firstName: "Priya",
        lastName: "Shah",
        company: "Shah GmbH",
        street: "Zeil",
        houseNumber: "5",
        additionalLine: "2nd floor",
        postalCode: "60313",
        city: "Frankfurt am Main",
        countryCode: "DE",
      });
    await payOnCheckoutPage(page);
    await openPaidOrder(page);
    await expect(
      page.getByRole("region", { name: "Shipping address" }),
    ).toContainText("Zeil 5");
    expect(missing).toEqual([]);
  });

  test("the form of an address shows only to add one or to change one, and what is saved is the account's", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    await seedCustomer(page);
    const forms = checkoutForms(page);
    await page.goto("/en/cart");
    await toCheckoutPage(page);
    const step = page.getByRole("region", { name: /^Delivery address/ });
    const cards = savedAddresses(page);
    await expect(step.getByLabel("Street")).toHaveCount(0);

    // "Add an address" opens the form in place of the cards; "Cancel"
    // brings them back. The focus goes along: to the first field of the
    // form, and back to the chosen card.
    await step.getByRole("button", { name: "Add an address" }).click();
    await expect(step.getByText("New address")).toBeVisible();
    await expect(cards).toHaveCount(0);
    await expect(step.getByLabel("Street")).toHaveValue("");
    await expect(step.getByLabel("Label (optional)")).toBeFocused();
    await step.getByRole("button", { name: "Cancel" }).click();
    await expect(cards.getByRole("radio")).toHaveCount(1);
    await expect(cards.getByRole("radio")).toBeFocused();
    await expect(step.getByLabel("Street")).toHaveCount(0);

    // An order waits for a form that is open.
    await step.getByRole("button", { name: "Add an address" }).click();
    await paymentFields(page).check();
    await orderButton(page).click();
    await expect(
      step.getByText(
        "Please save this address or cancel before you place your order.",
      ),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/en\/checkout$/);

    // Saved, the address is a card of its own and the chosen one.
    await step.getByLabel("Label (optional)").fill("Office");
    await step.getByLabel("First name").fill("Priya");
    await step.getByLabel("Last name").fill("Shah");
    await step.getByLabel("Street").fill("Zeil");
    await step.getByLabel("House number").fill("5");
    await step.getByLabel("Postcode").fill("1");
    await step.getByRole("button", { name: "Save address" }).click();
    // The rules of an address are the address book's.
    await expect(step.getByText("Enter a 5-digit postcode.")).toBeVisible();
    await step.getByLabel("Postcode").fill("60313");
    await step.getByLabel("City").fill("Frankfurt am Main");
    await step.getByRole("button", { name: "Save address" }).click();
    const office = cards.getByRole("radio", { name: /Zeil 5/ });
    await expect(office).toBeChecked();
    await expect(cards.getByRole("radio")).toHaveCount(2);
    await expect(step.getByLabel("Street")).toHaveCount(0);
    await expect
      .poll(() => forms.at(-1)?.body.address)
      .toMatchObject({ street: "Zeil", houseNumber: "5", postalCode: "60313" });

    // "Edit" opens the form of that card with what it holds.
    await step
      .getByRole("button", { name: "Edit the address of Priya Shah" })
      .last()
      .click();
    await expect(step.getByText("Edit address")).toBeVisible();
    await expect(step.getByLabel("Street")).toHaveValue("Zeil");
    await step.getByLabel("House number").fill("7");
    await step.getByRole("button", { name: "Save address" }).click();
    await expect(cards.getByRole("radio", { name: /Zeil 7/ })).toBeChecked();
    await expect
      .poll(() => forms.at(-1)?.body.address)
      .toMatchObject({ street: "Zeil", houseNumber: "7" });

    // Both are in the address book of the account.
    const saved = await (
      await page.request.get(`${MOCK}/v1/store/me/addresses`)
    ).json();
    expect(
      saved.items.map(
        (address: { street: string; houseNumber: string; label: string }) =>
          `${address.label ?? ""} ${address.street} ${address.houseNumber}`,
      ),
    ).toEqual([" Hauptstraße 12", "Office Zeil 7"]);

    await payOnCheckoutPage(page);
    await openPaidOrder(page);
    await expect(
      page.getByRole("region", { name: "Shipping address" }),
    ).toContainText("Zeil 7");
    expect(missing).toEqual([]);
  });

  test("a customer without a saved address types it, as a visitor does", async ({
    page,
  }) => {
    await createAccount(page.request, { email: "new@example.com" });
    await signedInMark(page);
    const atta = await variantId(page, "chakki-atta-5kg");
    await page.request.put(`${MOCK}/v1/store/cart/items/${atta}`, {
      data: { quantity: 2 },
    });
    await page.goto("/en/cart");
    await toCheckoutPage(page);
    await expect(savedAddresses(page)).toHaveCount(0);
    await expect(page.getByLabel("Street")).toHaveValue("");
    await expect(
      page.getByRole("button", { name: "Add an address" }),
    ).toHaveCount(0);
  });
});

test.describe("when the checkout cannot be started", () => {
  test("a total that changed is said, the page shows the new one, and its checkout is started", async ({
    page,
    request,
  }) => {
    const { atta } = await seedCustomer(page);
    await page.goto("/en/cart");
    await expect(wayOn(page)).toBeVisible();
    // The price rises between the bill of the page and its start call.
    let raised = false;
    await page.route(
      (url) => url.pathname === "/v1/store/checkout/sessions",
      async (route) => {
        if (!raised && route.request().method() === "POST") {
          raised = true;
          await request.post(`${MOCK}/__mock/price`, {
            data: { variantId: atta, price: 1399 },
          });
        }
        await route.fallback();
      },
    );
    await toCheckoutPage(page);
    const changed = page.getByRole("alert").filter({
      hasText: "Prices have changed, please check your cart",
    });
    await expect(changed).toContainText(
      "The total was €30.97 and is now €32.97.",
    );
    // The bill was read again, and its checkout is open.
    await expect(orderSummary(page)).toContainText("€32.97");
    await expect(page.getByText("Total: €32.97")).toBeVisible();
    await payOnCheckoutPage(page);
  });

  test("a product that sold out meanwhile leads back to the cart, which marks it, and the way on waits", async ({
    page,
    request,
  }) => {
    const { atta } = await seedCustomer(page);
    await page.goto("/en/cart");
    await expect(wayOn(page)).toBeVisible();
    await request.post(`${MOCK}/__mock/stock`, {
      data: { variantId: atta, quantity: 1 },
    });
    await stripeStandIn(page);
    await wayOn(page).click();
    // The checkout page cannot order this cart: the cart says why.
    await expect(
      page.getByText("Only 1 can be ordered right now."),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/en\/cart$/);
    await expect(
      cartSummary(page).getByText("Please sort out the marked products first."),
    ).toBeVisible();
    await expect(wayOnWaits(page)).toBeDisabled();

    await page.getByRole("button", { name: "Set to 1" }).click();
    await toCheckoutPage(page);
    await expect(orderSummary(page)).toContainText("€17.98");
  });

  test("an empty cart leads to the cart", async ({ page }) => {
    await stripeStandIn(page);
    await page.goto("/en/checkout");
    await expect(page).toHaveURL(/\/en\/cart$/);
    await expect(
      page.getByRole("heading", { name: "Your cart is empty" }),
    ).toBeVisible();
  });

  test("when online payment is not set up, the page says that the payment cannot be loaded, and tries again", async ({
    page,
    request,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/cart");
    await expect(wayOn(page)).toBeVisible();
    await request.post(`${MOCK}/__mock/stripe`, { data: { enabled: false } });
    await stripeStandIn(page);
    await wayOn(page).click();
    await expect(page).toHaveURL(/\/en\/checkout$/);
    const payment = page.getByRole("region", { name: "Payment" });
    await expect(
      payment.getByText(
        "The payment methods cannot be loaded right now. Please try again in a moment.",
      ),
    ).toBeVisible();
    // The form can be filled in meanwhile; the order cannot be placed.
    await expect(orderButton(page)).toBeDisabled();
    await request.post(`${MOCK}/__mock/stripe`, { data: { enabled: true } });
    await payment.getByRole("button", { name: "Try again" }).click();
    await expect(paymentFields(page)).toBeVisible();
    await expect(orderButton(page)).toBeEnabled();
  });

  test("the network, a total too low for a card, the rate limit and a blocked account each get their sentence", async ({
    page,
    request,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/cart");
    await expect(wayOn(page)).toBeVisible();

    // The API cannot be reached.
    const offline = (route: Route) =>
      route.request().method() === "POST" ? route.abort() : route.fallback();
    const starts = (url: URL) => url.pathname === "/v1/store/checkout/sessions";
    await page.route(starts, offline);
    await stripeStandIn(page);
    await wayOn(page).click();
    await expect(page).toHaveURL(/\/en\/checkout$/);
    const payment = page.getByRole("region", { name: "Payment" });
    const again = payment.getByRole("button", { name: "Try again" });
    await expect(
      payment.getByText(
        "The payment methods cannot be loaded right now. Please try again in a moment.",
      ),
    ).toBeVisible();
    await page.unroute(starts, offline);

    // Stripe charges nothing under 50 cents.
    await refuseCheckoutStart(page, 409, "ORDER_TOTAL_TOO_LOW");
    await again.click();
    await expect(
      payment.getByText("The total is too low to be paid online."),
    ).toBeVisible();
    await expect(
      payment.getByText("The payment methods cannot be loaded right now."),
    ).toHaveCount(0);

    await refuseCheckoutStart(page, 429, "RATE_LIMITED");
    await again.click();
    await expect(
      payment.getByText("That was a lot of requests in a short time."),
    ).toBeVisible();

    // Radhe blocks the account: the API refuses the start.
    await request.post(`${MOCK}/__mock/customer`, {
      data: { email: "priya@example.com", blocked: true },
    });
    await again.click();
    await expect(
      payment.getByText("This account is blocked. Please contact Radhe."),
    ).toBeVisible();
    await expect(orderButton(page)).toBeDisabled();
  });

  test("a form the API refuses is said at its field, and a checkout that is closed is started again", async ({
    page,
    request,
  }) => {
    await seedCustomer(page);
    const starts = await checkoutStarts(page);
    await page.goto("/en/cart");
    await toCheckoutPage(page);

    // The API names the field it refuses, in its own words.
    let refused = false;
    await page.route(
      (url) => /\/checkout\/sessions\/[0-9a-f]{24}\/form$/.test(url.pathname),
      async (route) => {
        if (refused || route.request().method() !== "PUT") {
          return route.fallback();
        }
        refused = true;
        await route.fulfill({
          status: 400,
          contentType: "application/json",
          headers: {
            "access-control-allow-origin": "http://localhost:3001",
            "access-control-allow-credentials": "true",
          },
          body: JSON.stringify({
            error: {
              code: "VALIDATION_FAILED",
              message: "Validation failed",
              details: [
                {
                  field: "address.postalCode",
                  problems: ["We do not deliver to this postcode."],
                },
              ],
            },
            requestId: "e2e-refused",
          }),
        });
      },
    );
    await paymentFields(page).check();
    await orderButton(page).click();
    await expect(
      page.getByText("We do not deliver to this postcode."),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/en\/checkout$/);

    // The checkout expires behind the page's back: the click starts a
    // new one, and the form stays.
    await setCheckout(request, {
      checkoutId: starts[0].checkout!.checkoutId,
      status: "expired",
    });
    // The customer changes the saved address (the design of 2027-01-01:
    // the page has no field of its own for it any more).
    await page
      .getByRole("button", { name: "Edit the address of Priya Shah" })
      .click();
    await page.getByLabel("Postcode").fill("60313");
    await page.getByRole("button", { name: "Save address" }).click();
    await expect.poll(() => starts.length).toBe(2);
    expect(starts[1].checkout!.checkoutId).not.toBe(
      starts[0].checkout!.checkoutId,
    );
    await expect(paymentFields(page)).toBeVisible();
    await expect(
      savedAddresses(page).getByRole("radio", { name: /60313 Frankfurt/ }),
    ).toBeChecked();
    await expect(
      page.getByText("We do not deliver to this postcode."),
    ).toHaveCount(0);
    await payOnCheckoutPage(page);
  });
});

test.describe("the page the customer comes back to", () => {
  /** A checkout of a signed-in customer that is open on the checkout page. */
  async function openCheckout(page: Page) {
    await seedCustomer(page);
    const starts = await checkoutStarts(page);
    await page.goto("/en/cart");
    await toCheckoutPage(page);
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

  test("a checkout that is still open says after ten seconds that nothing was paid, with the way to the cart", async ({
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
    // A checkout on the page of the shop has no page at Stripe to go
    // back to (`url` is null): the cart is the way on.
    await expect(
      page.getByRole("link", { name: "Back to the payment page" }),
    ).toHaveCount(0);
    await page
      .getByRole("main")
      .getByRole("link", { name: "To the cart" })
      .click();
    await expect(page).toHaveURL(/\/en\/cart$/);

    // Paid after all: the checkout page opens the same checkout again.
    await toCheckoutPage(page);
    await payOnCheckoutPage(page);
    await expect(page).toHaveURL(
      new RegExp(`checkout=${checkout.checkoutId}&token=`),
    );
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

test.describe("the notice of the cart that nothing was charged", () => {
  // The checkout page of the shop sends nobody to the cart with this
  // parameter: its way back is a plain link. The address stays for a
  // payment page of Stripe that is still open somewhere (a checkout of
  // before 2026-12-30) and for "Pay now" on a waiting order.
  test("is said once, and the cart is as it was left", async ({ page }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await seedGuestCart(page, [{ variantId: atta, quantity: 2 }]);
    // The code is typed on the checkout page: the cart has no field for
    // one since 2027-01-02 (this step was in the cart until then).
    await openCheckoutPage(page);
    await applyCode(page, "diwali10");
    await expect(orderSummary(page)).toContainText("Code DIWALI10 applied");
    const summary = cartSummary(page);

    await page.goto("/en/cart?checkout=cancelled");
    // The parameter leaves the address; the notice is there.
    await expect(page).toHaveURL(/\/en\/cart$/);
    const notice = page.getByText(
      "You have not been charged. Your cart is as you left it.",
    );
    await expect(notice).toBeVisible();
    await expect(cartLines(page)).toContainText("Chakki Atta");
    // The cart's bill has the row of the code, and nothing to change it.
    await expect(summary).toContainText(/Discount\s*DIWALI10\s*−€2\.60/);
    await expect(summary).toContainText("€28.37");
    await expect(summary.getByRole("button", { name: /code/i })).toHaveCount(0);
    await expect(wayOn(page, "guest")).toBeVisible();

    // Said once: a reload does not say it again.
    await page.reload();
    await expect(summary).toContainText("€28.37");
    await expect(notice).toHaveCount(0);
  });

  test("in German, at the German address of the cart", async ({ page }) => {
    await seedCustomer(page);
    await page.goto("/de/cart?checkout=cancelled");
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

test.describe("the addresses of the checkout page", () => {
  test("are /en/checkout and /de/kasse, a page of its own frame that is not for search engines", async ({
    page,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await seedGuestCart(page, [{ variantId: atta, quantity: 1 }]);
    const missing = missingTexts(page);
    await openCheckoutPage(page, "en");
    await expect(page).toHaveURL(/\/en\/checkout$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Checkout" }),
    ).toBeVisible();
    await expect(page.getByText("Secure checkout")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute(
      "content",
      "no-referrer",
    );
    // The header of the shop, and nothing below the page that leads away.
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toHaveCount(0);

    await openCheckoutPage(page, "de");
    await expect(page).toHaveURL(/\/de\/kasse$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Kasse" }),
    ).toBeVisible();
    // The English path under the German language finds the German one.
    await page.goto("/de/checkout");
    await expect(page).toHaveURL(/\/de\/kasse$/);
    expect(missing).toEqual([]);
  });

  test("on a phone the total is at the top, with the way down to the summary", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the line exists on phones only");
    const atta = await variantId(page, "chakki-atta-5kg");
    await seedGuestCart(page, [{ variantId: atta, quantity: 2 }]);
    await openCheckoutPage(page);
    const jump = page.getByRole("link", { name: /Order summary.*€30\.97/ });
    await expect(jump).toBeVisible();
    await jump.click();
    await expect(orderSummary(page)).toBeInViewport();
    // The button stands under the summary, the last thing of the page.
    await expect(orderButton(page)).toBeVisible();
  });
});

// The field of the code stands on the checkout page alone since
// 2027-01-02 (owner): under the products and above the subtotal. These
// tests typed the code in the cart until then; what a code does is as it
// was.
test.describe("discount codes on the checkout page", () => {
  test("a code is refused with its reason, applied with the new total, and carried to the order", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/cart");
    const cart = cartSummary(page);
    await expect(cart).toContainText("€30.97");
    // No sentence about a code on the payment page (owner, 2026-12-28),
    // and no field for one in the cart (owner, 2027-01-02).
    await expect(cart).not.toContainText("on the payment page");
    await expect(
      cart.getByRole("button", { name: "Add a discount code" }),
    ).toHaveCount(0);
    await expect(page.getByLabel("Discount code")).toHaveCount(0);

    await toCheckoutPage(page);
    const summary = orderSummary(page);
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
    // No line names the code (owner, 2026-12-27).
    await expect(page.locator("[data-discount-tag]")).toHaveCount(0);

    // The cart shows that bill, with the row of the code and nothing to
    // change it with.
    await page.goto("/en/cart");
    await expect(cart).toContainText(/Discount\s*DIWALI10\s*−€2\.60/);
    await expect(cart).toContainText("€28.37");
    await expect(cart).not.toContainText("Code DIWALI10 applied");
    await expect(cart.getByRole("button", { name: /code/i })).toHaveCount(0);
    await expect(page.locator("[data-discount-tag]")).toHaveCount(0);

    // The checkout page still has it, and the order keeps the code.
    await wayOn(page).click();
    await checkoutPageReady(page);
    await expect(orderSummary(page)).toContainText("Code DIWALI10 applied");
    await expect(orderSummary(page)).toContainText("€28.37");
    await payOnCheckoutPage(page);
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
    await openCheckoutPage(page);
    const summary = orderSummary(page);
    await applyCode(page, "DIWALI10");
    await expect(summary).toContainText("€28.37");
    await summary
      .getByRole("button", { name: "Remove the code DIWALI10" })
      .click();
    await expect(page.getByLabel("Discount code")).toBeVisible();
    await expect(summary).not.toContainText("Discount DIWALI10");
    await expect(summary).toContainText("€30.97");
  });

  test("a code that stopped applying is removed at the start of the checkout, and the checkout page says so", async ({
    page,
  }) => {
    const { atta } = await seedCustomer(page);
    // The code is with the account's cart from a visit of before (no
    // checkout of this bill is open yet); the cart shows its row.
    await page.request.put(`${MOCK}/v1/store/checkout/discount`, {
      data: { code: "WELCOME5" },
    });
    await page.goto("/en/cart");
    await expect(cartSummary(page)).toContainText("Discount WELCOME5");
    await stripeStandIn(page);

    // The cart shrinks below the code's minimum behind the page's back.
    await page.request.put(`${MOCK}/v1/store/cart/items/${atta}`, {
      data: { quantity: 1 },
    });
    await wayOn(page).click();
    await expect(page).toHaveURL(/\/en\/checkout$/);
    const alert = page
      .getByRole("alert")
      .filter({ hasText: "Your discount code WELCOME5 was removed" });
    await expect(alert).toBeVisible();
    // With the reason: what the cart misses for the code.
    await expect(alert).toContainText(
      "Add €7.01 more to your cart to use this discount code.",
    );
    await expect(alert).toContainText(
      "You can place the order without it or try another code.",
    );
    // Without the code the order goes on: its checkout is open.
    await checkoutPageReady(page);
    await expect(orderSummary(page)).toContainText("€17.98");
    await expect(orderSummary(page)).not.toContainText("WELCOME5");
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

  test("says on the checkout page how much tax the total holds, and follows the bill (owner, 2027-01-02)", async ({
    page,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    const items = [{ variantId: atta, quantity: 2 }];
    await seedGuestCart(page, items);
    /** `totals` of the bill the API answers for this cart. */
    const totalsOf = async (discountCode?: string) =>
      (
        await (
          await page.request.post(`${MOCK}/v1/store/cart/preview`, {
            data: { items, ...(discountCode && { discountCode }) },
          })
        ).json()
      ).totals as { total: number; vatTotal: number };
    const euro = (cents: number) => (cents / 100).toFixed(2);

    // The amount is the field of the API: 7 % in €30.97, the delivery
    // among it.
    const plain = await totalsOf();
    expect(plain).toMatchObject({ total: 3097, vatTotal: 203 });
    await openCheckoutPage(page);
    const bill = orderSummary(page).locator("dl");
    await expect(bill).toContainText(
      `TotalIncluding €${euro(plain.vatTotal)} in taxes€30.97`,
    );
    await expect(bill).not.toContainText("Tax included.");

    // A code changes the bill, and the tax with it.
    const reduced = await totalsOf("DIWALI10");
    expect(reduced.total).toBe(2837);
    expect(reduced.vatTotal).toBeLessThan(plain.vatTotal);
    await applyCode(page, "diwali10");
    await expect(bill).toContainText(
      `TotalIncluding €${euro(reduced.vatTotal)} in taxes€28.37`,
    );

    // In German, with the amount written the German way.
    await page.goto("/de/kasse");
    await checkoutPageReady(page);
    await expect(orderSummary(page).locator("dl")).toContainText(
      `Inkl. ${euro(reduced.vatTotal).replace(".", ",")} € MwSt.`,
    );

    // The cart keeps its line: the amount is the checkout page's.
    await page.goto("/en/cart");
    const cart = cartSummary(page);
    await expect(cart).toContainText("Tax included.");
    await expect(cart).not.toContainText("in taxes");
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
    await expect(wayOnWaits(page, "guest")).toBeDisabled();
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
    await expect(wayOnWaits(page, "guest")).toBeDisabled();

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

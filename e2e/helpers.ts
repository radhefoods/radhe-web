import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";
import { stubStripe, type StripeStubOptions } from "./stripe-stub";

// What the specs share: the mock API, the password of every test account,
// and the way an account is made through the API since the sign-up asks
// for an emailed code (doc 1, 2026-11-01).

export const MOCK = "http://localhost:3000";
export const PASSWORD = "Mangoes-in-May-2026";

/**
 * Creates an account through the API, with the code the mock "emailed",
 * or signs in when it exists. Through `page.request` the browser gets the
 * session cookies; through the `request` fixture it stays signed out.
 */
export async function createAccount(
  request: APIRequestContext,
  {
    email,
    firstName = "Priya",
    lastName = "Shah",
    password = PASSWORD,
  }: {
    email: string;
    firstName?: string;
    lastName?: string;
    password?: string;
  },
): Promise<"created" | "existing"> {
  const started = await request.post(`${MOCK}/v1/store/auth/signup`, {
    data: { firstName, lastName, email, password },
  });
  if (started.status() === 409) {
    await request.post(`${MOCK}/v1/store/auth/login`, {
      data: { email, password },
    });
    return "existing";
  }
  // A mock older than the code step signed the account in at once.
  if (started.status() === 201) return "created";
  const code = await signupCode(request, email);
  await request.post(`${MOCK}/v1/store/auth/signup/verify`, {
    data: { email, code },
  });
  return "created";
}

/**
 * What the browser's console says about a text that has no translation,
 * collected from now on: a value of the API the messages do not know.
 */
export function missingTexts(page: Page): string[] {
  const found: string[] = [];
  page.on("console", (message) => {
    if (/MISSING_MESSAGE|Could not resolve/.test(message.text())) {
      found.push(message.text());
    }
  });
  return found;
}

/** The code of a sign-up that waits for it (`GET /__mock/tokens`). */
export async function signupCode(
  request: APIRequestContext,
  email: string,
): Promise<string> {
  const response = await request.get(
    `${MOCK}/__mock/tokens?email=${encodeURIComponent(email)}`,
  );
  const tokens = (await response.json()) as { signupCode: string | null };
  if (!tokens.signupCode) throw new Error(`No sign-up waits for ${email}.`);
  return tokens.signupCode;
}

/**
 * The six digits that confirm an email address for a discount code
 * (`GET /__mock/tokens`), or `null` when the mock "emailed" none: it sends
 * one only to an address the discount code is for.
 */
export async function discountEmailCode(
  request: APIRequestContext,
  email: string,
): Promise<string | null> {
  const response = await request.get(
    `${MOCK}/__mock/tokens?email=${encodeURIComponent(email)}`,
  );
  if (!response.ok()) return null;
  const tokens = (await response.json()) as {
    discountEmailCode: string | null;
  };
  return tokens.discountEmailCode;
}

/**
 * The field of the discount code, in the summary of the checkout page
 * and nowhere else (owner, 2027-01-02; the cart had it as well from
 * 2026-12-28 until then). It starts as the one line "Add a discount
 * code" (2026-11-24); this opens it when it still is.
 */
export async function discountCode(page: Page): Promise<Locator> {
  const field = page.getByLabel("Discount code");
  const open = page.getByRole("button", { name: "Add a discount code" });
  await expect(field.or(open)).toBeVisible({ timeout: 60_000 });
  if (await open.isVisible()) await open.click();
  return field;
}

/**
 * Types a code on the checkout page and sends it. What the page answers
 * is for the spec to look at, in `orderSummary`.
 */
export async function applyCode(page: Page, code: string) {
  await (await discountCode(page)).fill(code);
  await page
    .getByRole("complementary", { name: "Order summary" })
    .getByRole("button", { name: "Apply" })
    .click();
}

/**
 * The cart of the page's frame by its spoken name ("Cart, 2 items"): a
 * button with a panel in the header of wide screens (2026-11-30), a link
 * in the tab bar of phones.
 */
export const cartControl = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name }).or(page.getByRole("link", { name }));

/** The products of the cart page: the list itself, not the suggestions under it. */
export const cartLines = (page: Page) =>
  page.getByRole("list", { name: "Your cart" });

// --- The checkout page of the shop (store-api.md 38, 2026-12-30) -------------
//
// The summary of the cart holds the code, the coins and the link that
// leads to the checkout page (`/en/checkout`, `/de/kasse`). That page asks
// for the email address and the addresses, shows the bill with the note
// and the box for marketing emails, and lets Stripe.js draw the payment
// fields; its button places the order. Nobody is sent to a page at
// Stripe. The mock API has no session at Stripe, so the specs answer the
// request for Stripe.js with a stand-in (`stripe-stub.ts`): its payment
// "fields" are one box to tick, and its `confirm` tells the mock that the
// session was paid.

/** The summary of the cart page: the code, the coins, the bill and the way on. */
export const cartSummary = (page: Page) =>
  page.getByRole("complementary", { name: "Summary" });

/**
 * The link of the cart that leads to the checkout page: "Secure Checkout"
 * for a signed-in customer, "Continue as guest" for a visitor. While the
 * cart cannot be ordered it is a disabled button of the same name, which
 * `wayOnWaits` finds.
 */
export const wayOn = (page: Page, who: "customer" | "guest" = "customer") =>
  cartSummary(page).getByRole("link", {
    name: who === "customer" ? "Secure Checkout" : "Continue as guest",
  });

/** The same way on while it waits: a button that cannot be pressed. */
export const wayOnWaits = (
  page: Page,
  who: "customer" | "guest" = "customer",
) =>
  cartSummary(page).getByRole("button", {
    name: who === "customer" ? "Secure Checkout" : "Continue as guest",
  });

/** The address of the checkout page. */
export const CHECKOUT_PAGE = /\/(en\/checkout|de\/kasse)$/;

/** The payment "fields" the stand-in of Stripe.js draws: one box to tick. */
export const paymentFields = (page: Page) =>
  page.locator("[data-stripe-stub=payment]");

/** The cards of a customer's saved addresses in the delivery step of the checkout page. */
export const savedAddresses = (page: Page) =>
  page.getByRole("radiogroup", { name: /^(Delivery address|Lieferadresse)/ });

/** The fields of the delivery address of the checkout page: a visitor's, and a customer's without a saved address. */
export const addressFields = (page: Page) =>
  page.locator("#checkout-address-fields");

/** The button of the checkout page that places the order. */
export const orderButton = (page: Page) =>
  page.getByRole("button", {
    name: /^(Buy now|Jetzt kaufen)$/,
  });

/** The summary of the checkout page: the lines, the bill, the code, the coins, the note. */
export const orderSummary = (page: Page) =>
  page.getByRole("complementary", {
    name: /^(Order summary|Bestellübersicht)$/,
  });

/** Who the specs order as when they type the form themselves. */
export const GUEST = {
  email: "stripe-guest@example.com",
  firstName: "Stripe",
  lastName: "Guest",
  street: "Musterstraße",
  houseNumber: "1",
  postalCode: "10115",
  city: "Berlin",
};

/** The address of the page the customer comes back to after paying. */
export const completePage = (language: "en" | "de" = "en") =>
  new RegExp(
    `/${language}/checkout/complete\\?checkout=[0-9a-f]{24}&token=[\\w-]+$`,
  );

/**
 * Marks the browser as one that signed in before, on every page it loads.
 * A session made through the API (`createAccount` with `page.request`)
 * leaves the cookies but not this mark, and without it the shop does not
 * ask who is here: the cart would be a visitor's.
 */
export async function signedInMark(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem("rf.session.v1", "1");
  });
}

/**
 * Waits until the checkout page can take an order: the checkout of the
 * bill is started and Stripe.js (its stand-in) has drawn the payment
 * fields, and the addresses of a signed-in customer have arrived: the
 * delivery step shows the cards of the saved addresses, or the fields of
 * an address where there is none.
 */
export async function checkoutPageReady(page: Page) {
  await expect(page).toHaveURL(CHECKOUT_PAGE);
  await expect(paymentFields(page)).toBeVisible();
  await expect(savedAddresses(page).or(addressFields(page))).toBeVisible();
}

/**
 * From the cart to the checkout page, with the stand-in of Stripe.js.
 *
 * @param stripe how the stand-in behaves: wallet buttons, a declined
 *               payment, another total
 */
export async function toCheckoutPage(
  page: Page,
  who: "customer" | "guest" = "customer",
  stripe: StripeStubOptions = {},
) {
  await stubStripe(page, MOCK, stripe);
  await wayOn(page, who).click();
  await checkoutPageReady(page);
}

/**
 * Opens the checkout page by its address, with the stand-in of Stripe.js.
 */
export async function openCheckoutPage(
  page: Page,
  language: "en" | "de" = "en",
  stripe: StripeStubOptions = {},
) {
  await stubStripe(page, MOCK, stripe);
  await page.goto(language === "en" ? "/en/checkout" : "/de/kasse");
  await checkoutPageReady(page);
}

/**
 * Types what the form of the checkout page still misses: the email
 * address of a visitor, and the delivery address where the page asks for
 * one. A customer with saved addresses is asked for none: the standard
 * address is chosen.
 */
export async function fillCheckoutForm(
  page: Page,
  values: Partial<typeof GUEST> = {},
) {
  const all = { ...GUEST, ...values };
  const email = page.locator("#checkout-email");
  if ((await email.count()) > 0 && (await email.inputValue()) === "") {
    await email.fill(all.email);
  }
  if ((await addressFields(page).count()) === 0) return;
  if ((await page.locator("#checkout-address-street").inputValue()) !== "") {
    return;
  }
  for (const field of [
    "firstName",
    "lastName",
    "street",
    "houseNumber",
    "postalCode",
    "city",
  ] as const) {
    await page.locator(`#checkout-address-${field}`).fill(all[field]);
  }
}

/**
 * Fills in the checkout page, places the order and waits for the thanks
 * of the page after the payment. A visitor's order is made for the
 * address `stripe-guest@example.com` and "Stripe Guest", Musterstraße 1,
 * 10115 Berlin; a customer's for the default address of the account, or
 * the same made-up one when it has none.
 */
export async function payOnCheckoutPage(page: Page) {
  await fillCheckoutForm(page);
  await paymentFields(page).check();
  await orderButton(page).click();
  await expect(page).toHaveURL(completePage());
  await expect(
    page.getByRole("heading", { level: 1, name: "Thank you for your order" }),
  ).toBeVisible();
}

/** From the thanks to the page of the order. */
export async function openPaidOrder(page: Page) {
  await page.getByRole("link", { name: "View your order" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: /^Order RF-\d+$/ }),
  ).toBeVisible();
}

/** One call that starts a checkout, and what the API answered. */
export interface CheckoutStart {
  /** `/v1/store/checkout/sessions` or `/v1/store/guest/checkout/sessions`. */
  path: string;
  /** The `Idempotency-Key` of the call. */
  key: string | undefined;
  body: Record<string, unknown>;
  status: number;
  /** `checkout` of the answer; `null` when the call was refused. */
  checkout: {
    checkoutId: string;
    token: string;
    status: string;
    url: string | null;
    ui?: string;
    clientSecret?: string | null;
    publishableKey?: string | null;
  } | null;
}

/**
 * Every call that starts a checkout from now on, with its answer.
 */
export async function checkoutStarts(page: Page): Promise<CheckoutStart[]> {
  const starts: CheckoutStart[] = [];
  await page.route(
    (url) => /\/v1\/store\/(guest\/)?checkout\/sessions$/.test(url.pathname),
    async (route) => {
      const sent = route.request();
      if (sent.method() !== "POST") return route.fallback();
      const response = await route.fetch();
      const answer = (await response.json().catch(() => null)) as {
        checkout?: CheckoutStart["checkout"];
      } | null;
      starts.push({
        path: new URL(sent.url()).pathname,
        key: sent.headers()["idempotency-key"],
        body: sent.postDataJSON() as Record<string, unknown>,
        status: response.status(),
        checkout: answer?.checkout ?? null,
      });
      await route.fulfill({ response });
    },
  );
  return starts;
}

/** One call that sends the form of the checkout page. */
export interface CheckoutFormCall {
  /** `/v1/store/checkout/sessions/<checkoutId>/form`. */
  path: string;
  /** Whether the call carried the token of the checkout. */
  hasToken: boolean;
  body: Record<string, unknown>;
}

/** Every call that sends the form of the checkout page from now on. */
export function checkoutForms(page: Page): CheckoutFormCall[] {
  const calls: CheckoutFormCall[] = [];
  page.on("request", (sent) => {
    const url = new URL(sent.url());
    if (
      sent.method() === "PUT" &&
      /\/v1\/store\/checkout\/sessions\/[0-9a-f]{24}\/form$/.test(url.pathname)
    ) {
      calls.push({
        path: url.pathname,
        hasToken: (url.searchParams.get("token") ?? "") !== "",
        body: sent.postDataJSON() as Record<string, unknown>,
      });
    }
  });
  return calls;
}

/** Answers the request for Stripe.js with the stand-in, for a page a spec opens itself. */
export const stripeStandIn = (page: Page, stripe: StripeStubOptions = {}) =>
  stubStripe(page, MOCK, stripe);

/**
 * Makes the next call that starts a checkout fail with an answer of the
 * API (`{ error: { code, message } }`), without asking the mock: for the
 * answers the mock has no switch for.
 */
export async function refuseCheckoutStart(
  page: Page,
  status: number,
  code: string,
) {
  // Once, and only the call itself: a preflight is not the call.
  let refused = false;
  await page.route(
    (url) => /\/v1\/store\/(guest\/)?checkout\/sessions$/.test(url.pathname),
    async (route) => {
      if (refused || route.request().method() !== "POST") {
        return route.fallback();
      }
      refused = true;
      await route.fulfill({
        status,
        contentType: "application/json",
        headers: {
          "access-control-allow-origin": "http://localhost:3001",
          "access-control-allow-credentials": "true",
        },
        body: JSON.stringify({
          error: { code, message: code },
          requestId: "e2e-refused",
        }),
      });
    },
  );
}

/** The state `POST /__mock/checkout` puts a checkout into, as it is. */
export const setCheckout = (
  request: APIRequestContext,
  data: {
    checkoutId: string;
    status?: "open" | "processing" | "failed" | "expired" | "replaced";
    reason?: string;
    pay?: true;
    email?: string;
  },
) => request.post(`${MOCK}/__mock/checkout`, { data });

/**
 * Waits until what rises or fades in on the page has settled (the panels
 * of the cart arrive with a short animation): a check of
 * colours in the middle of a fade measures the fade, not the page.
 * Animations that never end (a placeholder that shimmers) are left alone.
 */
export async function settled(page: Page) {
  await page.evaluate(async () => {
    const ending = document
      .getAnimations()
      .filter(
        (animation) =>
          animation.effect?.getComputedTiming().iterations !== Infinity,
      )
      .map((animation) => animation.finished.catch(() => undefined));
    await Promise.race([
      Promise.all(ending),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
  });
}

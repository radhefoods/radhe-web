import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";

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
 * The field of the discount code in the summary of the cart (on the
 * checkout page until 2026-12-28). It starts as the one line "Add a
 * discount code" (2026-11-24); this opens it when it still is.
 */
export async function discountCode(page: Page): Promise<Locator> {
  const field = page.getByLabel("Discount code");
  const open = page.getByRole("button", { name: "Add a discount code" });
  await expect(field.or(open)).toBeVisible({ timeout: 60_000 });
  if (await open.isVisible()) await open.click();
  return field;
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

// --- The checkout on Stripe's page (store-api.md 37, 2026-12-28) -------------
//
// The shop has no checkout page: the summary of the cart holds the code,
// the coins, a note, the box for news and the button that leads to the
// payment page, where the order is placed and paid. The mock API plays
// that page at `/__mock/checkout/<id>`: it asks nothing, "Pay by card"
// makes the order and sends the browser to `/checkout/complete`, "Back"
// sends it to the cart with `?checkout=cancelled`.

/** The summary of the cart page: the code, the coins, the bill and the way on. */
export const cartSummary = (page: Page) =>
  page.getByRole("complementary", { name: "Summary" });

/**
 * The button of the cart that leads to the payment page: "Continue to
 * payment" for a signed-in customer, "Continue as guest" for a visitor.
 */
export const wayOn = (page: Page, who: "customer" | "guest" = "customer") =>
  cartSummary(page).getByRole("button", {
    name: who === "customer" ? "Continue to payment" : "Continue as guest",
  });

/** The address of the mock's payment page of a checkout. */
export const PAYMENT_PAGE = /\/__mock\/checkout\/[0-9a-f]{24}$/;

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

/** From the cart to the mock's payment page. */
export async function toPaymentPage(
  page: Page,
  who: "customer" | "guest" = "customer",
) {
  await wayOn(page, who).click();
  await expect(page).toHaveURL(PAYMENT_PAGE);
}

/**
 * Pays on the mock's payment page and waits for the thanks of the page the
 * browser comes back to. A visitor's order is made for the address
 * `stripe-guest@example.com` and "Stripe Guest", Musterstraße 1, 10115
 * Berlin; a customer's for the default address of the account, or the
 * same made-up one when it has none.
 */
export async function payOnPaymentPage(page: Page) {
  // "Pay by card, the order takes a moment" is another link.
  await page.getByRole("link", { name: "Pay by card", exact: true }).click();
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
  } | null;
}

/**
 * Every call that starts a checkout from now on, with its answer. The
 * answer is read before the page gets it: the page leaves for the payment
 * page at once, and the body of an answer cannot be read after that.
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

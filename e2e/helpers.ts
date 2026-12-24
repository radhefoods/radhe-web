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
 * The field of the discount code at the checkout. It starts as the one
 * line "Add a discount code" (2026-11-24); this opens it when it still is.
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

/**
 * Waits until what rises or fades in on the page has settled (the panels
 * of the cart and the checkout arrive with a short animation): a check of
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

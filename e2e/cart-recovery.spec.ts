import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { MOCK, PASSWORD, cartLines, createAccount } from "./helpers";

// The reminder emails of abandoned carts, as far as the shop goes
// (store-api.md 35): the page behind the button "Back to my cart"
// (`/cart/recover?token=…`), and the yes of before that a customer renews
// in the account with the words of today.

// The first visit of a page compiles it in `next dev`.
test.describe.configure({ timeout: 180_000 });

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
});

/** The id of the pack size a product page stands for: the cart's key. */
async function variantId(page: Page, slug: string): Promise<string> {
  const response = await page.request.get(`${MOCK}/v1/store/products/${slug}`);
  return (await response.json()).product.variantId;
}

/** A reminder email went out: the token its button carries. */
async function reminder(
  request: APIRequestContext,
  body: unknown = {},
): Promise<string> {
  const response = await request.post(`${MOCK}/__mock/cart-recovery`, {
    data: body,
  });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { token: string }).token;
}

/** The cart of the browser, as it is stored. */
const storedCart = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(window.localStorage.getItem("rf.cart.v2") ?? "[]") as {
        variantId: string;
        quantity: number;
      }[],
  );

/** Every call the page makes with a token of a reminder. */
function recoveryCalls(page: Page): string[] {
  const calls: string[] = [];
  page.on("request", (sent) => {
    if (sent.url().includes("/v1/store/cart-recovery/")) calls.push(sent.url());
  });
  return calls;
}

test.describe("the link of a reminder email", () => {
  test("puts a guest's cart into an empty browser cart and opens the cart", async ({
    page,
    request,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    const token = await reminder(request, {
      items: [{ variantId: atta, quantity: 2 }],
    });
    const calls = recoveryCalls(page);
    // The link of the email carries no language.
    await page.goto(`/cart/recover?token=${encodeURIComponent(token)}`);
    await expect(page).toHaveURL(/\/en\/cart$/);
    await expect(cartLines(page).getByRole("listitem")).toHaveCount(1);
    expect(await storedCart(page)).toEqual([{ variantId: atta, quantity: 2 }]);
    // Asked once, and the token is in no address the browser keeps.
    expect(calls).toHaveLength(1);
    await page.goBack();
    expect(page.url()).not.toContain("token");
  });

  test("adds only what the browser cart does not hold, and lowers nothing", async ({
    page,
    request,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    const rice = await variantId(page, "basmati-rice-1kg");
    await page.addInitScript(
      (cart) => {
        // Only before the first page: the cart is the page's own later.
        if (!window.localStorage.getItem("rf.cart.v2")) {
          window.localStorage.setItem("rf.cart.v2", JSON.stringify(cart));
        }
      },
      [{ variantId: atta, quantity: 5 }],
    );
    const token = await reminder(request, {
      items: [
        { variantId: atta, quantity: 1 },
        { variantId: rice, quantity: 3 },
      ],
    });
    await page.goto(`/en/cart/recover?token=${encodeURIComponent(token)}`);
    await expect(page).toHaveURL(/\/en\/cart$/);
    await expect(cartLines(page).getByRole("listitem")).toHaveCount(2);
    expect(await storedCart(page)).toEqual([
      { variantId: atta, quantity: 5 },
      { variantId: rice, quantity: 3 },
    ]);
  });

  test("sends the cart of an account to the sign-in, and from there to the cart", async ({
    page,
    request,
  }) => {
    const email = `recover-${Date.now()}@example.com`;
    // The account exists; this browser is not signed in to it.
    await createAccount(request, { email });
    const token = await reminder(request, { customerType: "registered" });
    await page.goto(`/en/cart/recover?token=${encodeURIComponent(token)}`);
    await expect(page).toHaveURL(/\/en\/sign-in\?returnTo=%2Fcart$/);
    const form = page.getByRole("main");
    await form.getByLabel("Email address").fill(email);
    await form.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await form.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/en\/cart$/);
  });

  test("opens the cart of an account at once for the customer who is signed in", async ({
    page,
    request,
  }) => {
    await createAccount(page.request, {
      email: `recover-${Date.now()}@example.com`,
    });
    await page.goto("/en");
    await page.evaluate(() =>
      window.localStorage.setItem("rf.session.v1", "1"),
    );
    const token = await reminder(request, { customerType: "registered" });
    await page.goto(`/en/cart/recover?token=${encodeURIComponent(token)}`);
    await expect(page).toHaveURL(/\/en\/cart$/);
  });

  test("says that the cart was ordered already", async ({ page, request }) => {
    const token = await reminder(request, { status: "ordered" });
    await page.goto(`/en/cart/recover?token=${encodeURIComponent(token)}`);
    await expect(
      page.getByText("You have already ordered this cart"),
    ).toBeVisible();
    // The address is replaced after the call.
    await expect(page).toHaveURL(/\/en\/cart\/recover$/);
    await page.getByRole("link", { name: "To the shop" }).click();
    await expect(page).toHaveURL(/\/en$/);
  });

  test("opens the empty cart for a cart with nothing left", async ({
    page,
    request,
  }) => {
    const token = await reminder(request, { status: "empty" });
    await page.goto(`/en/cart/recover?token=${encodeURIComponent(token)}`);
    await expect(page).toHaveURL(/\/en\/cart$/);
    await expect(page.getByText("Your cart is empty")).toBeVisible();
  });

  test("says that a link is not valid any more, in both languages", async ({
    page,
  }) => {
    await page.goto("/en/cart/recover?token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    await expect(
      page.getByText("This link is not valid any more"),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/en\/cart\/recover$/);
    await expect(page.getByRole("link", { name: "To the shop" })).toBeVisible();

    await page.goto("/de/cart/recover?token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    await expect(
      page.getByText("Dieser Link ist nicht mehr gültig"),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Zum Shop" })).toBeVisible();
  });

  test("says the same without a token, and asks the API nothing", async ({
    page,
  }) => {
    const calls = recoveryCalls(page);
    await page.goto("/en/cart/recover");
    await expect(
      page.getByText("This link is not valid any more"),
    ).toBeVisible();
    expect(calls).toEqual([]);
  });

  test("is not for search engines and sends its address to no other site", async ({
    page,
  }) => {
    await page.goto("/en/cart/recover");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute(
      "content",
      "no-referrer",
    );
  });
});

test.describe("a yes of before, in the account", () => {
  const WORDS =
    "Send me news, offers and reminders of products left in my cart from Radhe Foods by email. I can unsubscribe at any time.";

  /** A signed-in customer whose news are on by the words of before. */
  async function customerOfBefore(page: Page, request: APIRequestContext) {
    const email = `before-${Date.now()}@example.com`;
    await createAccount(page.request, { email });
    await request.post(`${MOCK}/__mock/customer`, {
      data: { email, marketingOfBefore: true },
    });
    return email;
  }

  /** The bodies of the calls that write the preferences. */
  function communicationCalls(page: Page): unknown[] {
    const bodies: unknown[] = [];
    page.on("request", (sent) => {
      if (
        sent.method() === "PATCH" &&
        sent.url().endsWith("/v1/store/me/communication")
      ) {
        bodies.push(sent.postDataJSON());
      }
    });
    return bodies;
  }

  test("shows the words of today unticked, and renews the yes with the tick", async ({
    page,
    request,
  }) => {
    await customerOfBefore(page, request);
    const calls = communicationCalls(page);
    await page.goto("/en/account/profile");
    const section = page.getByRole("region", {
      name: "Subscribe to Radhe emails",
    });
    const box = section.getByRole("checkbox", { name: WORDS });
    await expect(box).not.toBeChecked();
    await expect(
      section.getByText(/Our emails can now also remind you of products/),
    ).toBeVisible();

    // Saving the profile is no new yes: nothing about the news is sent.
    await page.getByRole("button", { name: "Save" }).click();
    await expect(
      page.getByText("Your profile has been saved successfully."),
    ).toBeVisible();
    expect(calls).toEqual([]);
    await expect(box).not.toBeChecked();

    await box.check();
    await expect(box).toBeChecked();
    await expect(
      section.getByText(/Our emails can now also remind you of products/),
    ).toHaveCount(0);
    expect(calls).toEqual([
      { marketingOptIn: true, marketingWordingVersion: 2 },
    ]);

    // From now on the box is the switch of the account, without a version.
    await box.uncheck();
    await expect(box).not.toBeChecked();
    await box.check();
    await expect(box).toBeChecked();
    expect(calls.slice(1)).toEqual([
      { marketingOptIn: false },
      { marketingOptIn: true },
    ]);
  });

  test("lets the customer stop the emails without agreeing to anything", async ({
    page,
    request,
  }) => {
    await customerOfBefore(page, request);
    const calls = communicationCalls(page);
    await page.goto("/en/account/profile");
    const section = page.getByRole("region", {
      name: "Subscribe to Radhe emails",
    });
    await section
      .getByRole("button", { name: "Unsubscribe from our emails" })
      .click();
    await expect(
      section.getByRole("checkbox", { name: WORDS }),
    ).not.toBeChecked();
    await expect(
      section.getByRole("button", { name: "Unsubscribe from our emails" }),
    ).toHaveCount(0);
    expect(calls).toEqual([{ marketingOptIn: false }]);
  });
});

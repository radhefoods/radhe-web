import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { MOCK, createAccount } from "./helpers";

// The cookie banner and the cookie settings (doc 33) and the record of a
// visitor's cart (doc 34): what is asked, what each button records, what
// is kept in the browser, and that the cart is sent only with a yes to
// analytics.
//
// The shop reads the banner's settings on its server and keeps them for
// five minutes, and reads them again in the browser at every page load:
// the browser's answer is what counts, so the tests wait for it.

// The first visit of a page compiles it in `next dev`.
test.describe.configure({ timeout: 180_000 });

// The other specs start with the choice already made.
test.use({ storageState: { cookies: [], origins: [] } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

interface Recorded {
  version: number;
  decisions: {
    consentId: string;
    action: string;
    source: string;
    locale: string;
    choices: Record<string, boolean>;
  }[];
  carts: {
    cartKey: string;
    consentId: string;
    items: { variantId: string; quantity: number }[];
    sends: number;
    customerId: string | null;
    orderNumber: string | null;
  }[];
}

async function recorded(request: APIRequestContext): Promise<Recorded> {
  return (await (
    await request.get(`${MOCK}/__mock/consent`)
  ).json()) as Recorded;
}

const control = (request: APIRequestContext, data: object) =>
  request.post(`${MOCK}/__mock/cookie-consent`, { data });

const banner = (page: Page) =>
  page.getByRole("complementary", { name: "Cookie consent" });
const settings = (page: Page) =>
  page.getByRole("dialog", { name: "Cookie settings" });

const kept = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("rf.cookie-consent.v1") ?? "null") as {
        consentId: string | null;
        version: number;
        choices: Record<string, boolean>;
        expiresAt: string;
        unsent?: unknown;
      } | null,
  );
const cartKey = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("rf.cart-key.v1") ?? "null") as {
        key: string;
        sent: string | null;
      } | null,
  );

async function addAtta(page: Page) {
  await page.goto("/en/products?q=chakki");
  await page
    .getByRole("button", { name: "Add to cart: Chakki Atta (5kg)" })
    .click();
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("rf.cart.v2") ?? "[]").length,
      ),
    )
    .toBe(1);
}

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
});

test.afterAll(async ({ request }) => {
  // The banner as the other specs expect it, on the shop's server too.
  await request.post(`${MOCK}/__mock/reset`);
  await request.get("/en", { headers: { "cache-control": "no-cache" } });
});

test("a first visit is asked; refusing is as easy as accepting", async ({
  page,
  request,
}) => {
  await page.goto("/en");
  await expect(banner(page).getByRole("button")).toHaveText([
    "Accept all",
    "Decline all",
    "Manage preferences",
  ]);
  // The two answers look alike and are as large.
  const [accept, decline] = await banner(page)
    .getByRole("button")
    .evaluateAll((buttons) =>
      buttons.slice(0, 2).map((button) => {
        const box = button.getBoundingClientRect();
        return {
          width: Math.round(box.width),
          height: Math.round(box.height),
          background: getComputedStyle(button).backgroundImage,
          color: getComputedStyle(button).color,
        };
      }),
    );
  expect(decline).toEqual(accept);
  expect(await kept(page)).toBeNull();

  await banner(page).getByRole("button", { name: "Decline all" }).click();
  await expect(banner(page)).toHaveCount(0);
  await expect
    .poll(async () => (await recorded(request)).decisions)
    .toMatchObject([{ action: "decline_all", source: "banner", locale: "en" }]);
  await expect.poll(async () => (await kept(page))?.consentId).toMatch(UUID);
  expect(await kept(page)).toMatchObject({
    version: 1,
    choices: { personalization: false, marketing: false, analytics: false },
  });

  // Not asked again on the next page.
  await page.goto("/en/faq");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
});

test("the cart of a visitor is recorded only with a yes to analytics", async ({
  page,
  request,
}) => {
  await addAtta(page);
  // Not decided: nothing leaves the browser, and no key is made.
  await page.waitForTimeout(1500);
  expect((await recorded(request)).carts).toEqual([]);
  expect(await cartKey(page)).toBeNull();

  await banner(page)
    .getByRole("button", { name: "Manage preferences" })
    .click();
  const dialog = settings(page);
  // The kinds of the API in its order; nothing ticked beforehand, and the
  // required kind has no switch.
  await expect(dialog.getByRole("listitem").locator("label")).toHaveText([
    "Required",
    "Personalization",
    "Marketing",
    "Analytics",
  ]);
  await expect(dialog.getByRole("switch")).toHaveCount(3);
  for (const name of ["Personalization", "Marketing", "Analytics"]) {
    await expect(dialog.getByRole("switch", { name })).not.toBeChecked();
  }
  await expect(dialog.locator("[data-cookie-actions] button")).toHaveText([
    "Accept all",
    "Decline all",
    "Save my choice",
  ]);
  await dialog.getByRole("switch", { name: "Analytics" }).click();
  await dialog.getByRole("button", { name: "Save my choice" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(banner(page)).toHaveCount(0);

  await expect
    .poll(async () => (await recorded(request)).decisions)
    .toMatchObject([
      {
        action: "custom",
        source: "preferences",
        choices: { personalization: false, marketing: false, analytics: true },
      },
    ]);
  // The cart that was filled before is sent now, under a key of its own.
  await expect.poll(async () => (await recorded(request)).carts.length).toBe(1);
  const [cart] = (await recorded(request)).carts;
  expect(cart.cartKey).toMatch(UUID);
  expect(cart.items).toHaveLength(1);
  expect(cart.items[0].quantity).toBe(1);
  expect((await cartKey(page))?.key).toBe(cart.cartKey);
  expect(cart.consentId).toBe((await kept(page))?.consentId);

  // "Cookie settings" in the footer shows the choice and the consent ID.
  await page.getByRole("button", { name: "Cookie settings" }).click();
  await expect(dialog.getByRole("switch", { name: "Analytics" })).toBeChecked();
  await expect(dialog.locator("[data-consent-id]")).toHaveText(cart.consentId);
  // Taken back: the key goes, the cart stays, and nothing more is sent.
  await dialog.getByRole("button", { name: "Decline all" }).click();
  await expect.poll(() => cartKey(page)).toBeNull();
  await expect
    .poll(async () => (await recorded(request)).decisions.at(-1))
    .toMatchObject({ action: "decline_all", consentId: cart.consentId });
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("rf.cart.v2") ?? "[]").length,
    ),
  ).toBe(1);
});

test("a sign-in hands the recorded cart to the customer", async ({
  page,
  request,
}) => {
  await page.goto("/en");
  await banner(page).getByRole("button", { name: "Accept all" }).click();
  await addAtta(page);
  await expect.poll(async () => (await recorded(request)).carts.length).toBe(1);
  const key = (await cartKey(page))?.key;
  expect(key).toMatch(UUID);

  await createAccount(page.request, {
    email: `carts-${Date.now()}@example.com`,
  });
  // The mark of a browser that signed in: the shop asks for the session.
  await page.evaluate(() => window.localStorage.setItem("rf.session.v1", "1"));
  await page.goto("/en/cart");
  // The merge names the key; afterwards the browser drops it.
  await expect
    .poll(async () => (await recorded(request)).carts[0]?.customerId)
    .toBeTruthy();
  await expect.poll(() => cartKey(page)).toBeNull();
  // Nothing is sent for a customer: the server keeps the cart itself.
  const sends = (await recorded(request)).carts[0].sends;
  await page.waitForTimeout(1500);
  expect((await recorded(request)).carts[0].sends).toBe(sends);
});

test("a guest order takes the recorded cart with it", async ({
  page,
  request,
}) => {
  await page.goto("/en");
  await banner(page).getByRole("button", { name: "Accept all" }).click();
  await addAtta(page);
  await expect.poll(async () => (await recorded(request)).carts.length).toBe(1);
  const key = (await cartKey(page))?.key;
  expect(key).toMatch(UUID);

  await page.goto("/en/checkout");
  await page.getByRole("button", { name: "Continue as guest" }).click();
  await page.getByLabel("First name").fill("Gita");
  await page.getByLabel("Last name").fill("Guest");
  await page.getByLabel("Street").fill("Hauptstraße");
  await page.getByLabel("House number").fill("12a");
  await page.getByLabel("Postcode").fill("60311");
  await page.getByLabel("City").fill("Frankfurt am Main");
  await page
    .getByRole("textbox", { name: "Email address" })
    .fill("gita@example.com");
  await page.getByRole("checkbox", { name: /Terms and Conditions/ }).check();
  await page.getByRole("button", { name: "Buy now" }).click();
  await expect(page).toHaveURL(/__mock\/stripe\/RF-\d+$/);
  // The order names the key: the record follows it.
  await expect
    .poll(async () => (await recorded(request)).carts[0]?.orderNumber)
    .toMatch(/^RF-\d+$/);
  expect((await recorded(request)).carts[0].cartKey).toBe(key);

  await page.getByRole("link", { name: "Pay by card" }).click();
  await expect(page.getByText("Thank you, your order is paid")).toBeVisible();
  // The cart did its work, and its key went with it.
  await expect.poll(() => cartKey(page)).toBeNull();
});

test("a new version of the settings asks again", async ({ page, request }) => {
  await page.goto("/en");
  await banner(page).getByRole("button", { name: "Accept all" }).click();
  await expect.poll(async () => (await kept(page))?.consentId).toMatch(UUID);
  const id = (await kept(page))!.consentId;

  await control(request, { askAgain: true });
  await page.goto("/en/faq");
  await expect(banner(page)).toBeVisible();
  await banner(page).getByRole("button", { name: "Accept all" }).click();
  await expect.poll(async () => (await kept(page))?.version).toBe(2);
  // The same browser keeps its consent ID.
  expect((await kept(page))?.consentId).toBe(id);
});

test("a choice the API could not record is behaved by and sent again", async ({
  page,
  request,
}) => {
  await control(request, { recording: false });
  await page.goto("/en");
  await banner(page).getByRole("button", { name: "Decline all" }).click();
  await expect(banner(page)).toHaveCount(0);
  await expect.poll(async () => (await kept(page))?.unsent).toBeTruthy();
  expect((await recorded(request)).decisions).toEqual([]);

  await control(request, { recording: true });
  await page.goto("/en/faq");
  await expect
    .poll(async () => (await recorded(request)).decisions)
    .toMatchObject([{ action: "decline_all", source: "banner" }]);
  await expect.poll(async () => (await kept(page))?.unsent).toBeFalsy();
  await expect(banner(page)).toHaveCount(0);
});

test("in German, with the kinds as the API names them", async ({ page }) => {
  await page.goto("/de");
  const asked = page.getByRole("complementary", {
    name: "Cookie-Einwilligung",
  });
  await expect(asked.getByRole("button")).toHaveText([
    "Alle akzeptieren",
    "Alle ablehnen",
    "Einstellungen verwalten",
  ]);
  await asked.getByRole("button", { name: "Einstellungen verwalten" }).click();
  const dialog = page.getByRole("dialog", { name: "Cookie-Einstellungen" });
  await expect(dialog.getByRole("listitem").locator("label")).toHaveText([
    "Erforderlich",
    "Personalisierung",
    "Marketing",
    "Statistik",
  ]);
  await expect(dialog.locator("[data-cookie-actions] button")).toHaveText([
    "Alle akzeptieren",
    "Alle ablehnen",
    "Auswahl speichern",
  ]);
});

test("while the banner is switched off, nothing is asked and nothing optional runs", async ({
  page,
  request,
}) => {
  await control(request, { enabled: false });
  await addAtta(page);
  await expect(banner(page)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Cookie settings" }),
  ).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect((await recorded(request)).carts).toEqual([]);
});

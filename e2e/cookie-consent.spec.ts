import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import {
  MOCK,
  checkoutStarts,
  createAccount,
  payOnCheckoutPage,
  toCheckoutPage,
  wayOn,
} from "./helpers";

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
    source: Record<string, string> | null;
    checkoutViewed: boolean;
    previews: number;
  }[];
  visits: {
    customerId: string;
    source: Record<string, string> | null;
    checkoutViewed: boolean;
    calls: number;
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

/** The entry of where the visit came from (session storage), or `null`. */
const visitEntry = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(sessionStorage.getItem("rf.visit.v1") ?? "null") as Record<
        string,
        unknown
      > | null,
  );

/** A first page as a newsletter link opens it, coming from a search page. */
const TAGGED =
  "/en?utm_source=newsletter&utm_medium=email&utm_campaign=diwali-2026&gclid=abc123";
const CAME_FROM = "https://www.google.de/search?q=chakki+atta";
const SOURCE = {
  referrer: "https://www.google.de",
  utmSource: "newsletter",
  utmMedium: "email",
  utmCampaign: "diwali-2026",
};

/** Every body the browser sends to the cart calls of the API, from now on. */
function cartBodies(page: Page): string[] {
  const bodies: string[] = [];
  page.on("request", (sent) => {
    if (sent.method() === "POST" && sent.url().includes("/v1/store/cart/")) {
      bodies.push(sent.postData() ?? "");
    }
  });
  return bodies;
}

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
  // The title and the text of the owner (2027-01-01), a cookie before
  // the title.
  await expect(banner(page).locator("p").first()).toHaveText(
    "Your privacy matters to us",
  );
  await expect(banner(page).locator("p").first().locator("svg")).toHaveCount(1);
  await expect(banner(page)).toContainText(
    "We use cookies and similar technologies to keep our website running smoothly, improve your shopping experience, analyse website usage and personalise content and offers with your consent. You can manage your preferences at any time.",
  );
  await expect(banner(page).getByRole("button")).toHaveText([
    "Accept",
    "Decline",
    "Customise",
  ]);
  // The two answers stand on one line and are as large. "Accept" is the
  // filled button and "Decline" an outlined one since 2027-01-01 (they
  // looked alike until then); "Customise" reads as a link.
  const [accept, decline, customise] = await banner(page)
    .getByRole("button")
    .evaluateAll((buttons) =>
      buttons.map((button) => {
        const box = button.getBoundingClientRect();
        const style = getComputedStyle(button);
        return {
          top: Math.round(box.top),
          width: Math.round(box.width),
          height: Math.round(box.height),
          filled: style.backgroundImage !== "none",
          underlined: style.textDecorationLine === "underline",
        };
      }),
    );
  expect({ ...decline, filled: true }).toEqual(accept);
  expect(decline.filled).toBe(false);
  expect(customise).toMatchObject({ filled: false, underlined: true });
  // As easy to press as the two buttons.
  expect(customise.height).toBeGreaterThanOrEqual(44);
  expect(await kept(page)).toBeNull();

  await banner(page).getByRole("button", { name: "Decline" }).click();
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

  await banner(page).getByRole("button", { name: "Customise" }).click();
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
  await banner(page).getByRole("button", { name: "Accept" }).click();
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
  await banner(page).getByRole("button", { name: "Accept" }).click();
  await addAtta(page);
  await expect.poll(async () => (await recorded(request)).carts.length).toBe(1);
  const key = (await cartKey(page))?.key;
  expect(key).toMatch(UUID);

  // The start of the checkout names the key (store-api.md 37): the order
  // is made after the payment, and the record follows it then.
  const starts = await checkoutStarts(page);
  await page.goto("/en/cart");
  await toCheckoutPage(page, "guest");
  expect(starts[0].body).toMatchObject({ cartKey: key });
  expect((await recorded(request)).carts[0].orderNumber).toBeNull();

  await payOnCheckoutPage(page);
  await expect
    .poll(async () => (await recorded(request)).carts[0]?.orderNumber)
    .toMatch(/^RF-\d+$/);
  expect((await recorded(request)).carts[0].cartKey).toBe(key);
  // The cart did its work, and its key went with it.
  await expect.poll(() => cartKey(page)).toBeNull();
});

test("where a visit came from is kept with a yes to analytics, goes with the cart, and is deleted when the yes is taken back", async ({
  page,
  request,
}) => {
  const bodies = cartBodies(page);
  await page.goto(TAGGED, { referer: CAME_FROM });
  // Not decided: nothing is kept.
  await expect(banner(page)).toBeVisible();
  expect(await visitEntry(page)).toBeNull();
  await banner(page).getByRole("button", { name: "Accept" }).click();
  // The origin and the three tags: no path, no search term, no click id.
  await expect.poll(() => visitEntry(page)).toEqual(SOURCE);

  // A later page never overwrites the first values.
  await addAtta(page);
  expect(await visitEntry(page)).toEqual(SOURCE);
  await expect.poll(async () => (await recorded(request)).carts.length).toBe(1);
  expect((await recorded(request)).carts[0]).toMatchObject({
    source: SOURCE,
    checkoutViewed: false,
  });

  // The cart page prices the cart with the key of its record.
  await page.goto("/en/cart");
  await expect
    .poll(async () => (await recorded(request)).carts[0].previews)
    .toBeGreaterThan(0);

  // The checkout page says no step of its own (store-api.md 37 and 38):
  // the start of a checkout is the API's to count. The way to the
  // checkout page and back leaves the cart as it was.
  await toCheckoutPage(page, "guest");
  await page.getByRole("link", { name: "Back to cart" }).click();
  await expect(page).toHaveURL(/\/en\/cart$/);
  expect((await recorded(request)).carts[0].items).toHaveLength(1);
  expect(bodies.filter((body) => body.includes('"step"'))).toEqual([]);
  // Nothing but the origin and the tags ever left the browser.
  for (const body of bodies) {
    expect(body).not.toContain("gclid");
    expect(body).not.toContain("abc123");
    expect(body).not.toContain("chakki+atta");
    expect(body).not.toContain("/search");
  }

  // Taken back: the entry is deleted at once.
  await page.goto("/en/faq");
  await page.getByRole("button", { name: "Cookie settings" }).click();
  await settings(page).getByRole("button", { name: "Decline all" }).click();
  await expect.poll(() => visitEntry(page)).toBeNull();
});

test("without a yes to analytics nothing of the visit is kept or sent", async ({
  page,
  request,
}) => {
  const bodies = cartBodies(page);
  const starts = await checkoutStarts(page);
  await page.goto(TAGGED, { referer: CAME_FROM });
  await banner(page).getByRole("button", { name: "Decline" }).click();
  await expect(banner(page)).toHaveCount(0);
  await addAtta(page);
  await page.goto("/en/cart");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // To the checkout page and back: the start of the checkout names no
  // key of a cart either.
  await expect(wayOn(page, "guest")).toBeEnabled();
  await toCheckoutPage(page, "guest");
  expect(starts[0].body).not.toHaveProperty("cartKey");
  await page.getByRole("link", { name: "Back to cart" }).click();
  await expect(page).toHaveURL(/\/en\/cart$/);
  await page.waitForTimeout(1500);

  expect(await visitEntry(page)).toBeNull();
  expect(
    await page.evaluate(() => Object.keys(window.sessionStorage)),
  ).not.toContain("rf.visit.v1");
  expect(await cartKey(page)).toBeNull();
  // The cart was priced, and that is all the API heard of it.
  expect(bodies.length).toBeGreaterThan(0);
  for (const body of bodies) {
    expect(body).not.toContain("referrer");
    expect(body).not.toContain("utm");
    expect(body).not.toContain("visit");
    expect(body).not.toContain("cartKey");
    expect(body).not.toContain("step");
  }
  expect((await recorded(request)).carts).toEqual([]);
});

test("a yes that is given later in the visit begins with the page that is open", async ({
  page,
}) => {
  await page.goto(TAGGED, { referer: CAME_FROM });
  await banner(page).getByRole("button", { name: "Decline" }).click();
  // Another page of the shop, loaded anew: it came from the shop itself.
  await page.goto("/en/faq", { referer: "http://localhost:3001/en" });
  expect(await visitEntry(page)).toBeNull();
  await page.getByRole("button", { name: "Cookie settings" }).click();
  await settings(page).getByRole("button", { name: "Accept all" }).click();
  await expect.poll(() => visitEntry(page)).toEqual({ referrer: "" });
});

test("a signed-in customer's visit: the source once after the first product, and no step of the shop's own", async ({
  page,
  request,
}) => {
  const bodies = cartBodies(page);
  await createAccount(page.request, {
    email: `visit-${Date.now()}@example.com`,
  });
  await page.goto(TAGGED, { referer: CAME_FROM });
  await page.evaluate(() => window.localStorage.setItem("rf.session.v1", "1"));
  await banner(page).getByRole("button", { name: "Accept" }).click();
  await expect.poll(() => visitEntry(page)).toEqual(SOURCE);

  // The first product: the source is said once, with the consent ID.
  await page.goto("/en/products?q=chakki");
  await page
    .getByRole("button", { name: "Add to cart: Chakki Atta (5kg)" })
    .click();
  await expect
    .poll(async () => (await recorded(request)).visits[0]?.source)
    .toEqual(SOURCE);
  await expect.poll(() => visitEntry(page)).toMatchObject({ told: true });
  // A second change of the cart says nothing again.
  await page
    .getByRole("group", { name: "Quantity of Chakki Atta (5kg)" })
    .getByRole("button", { name: "One more" })
    .click();
  await page.waitForTimeout(1500);
  expect((await recorded(request)).visits[0].calls).toBe(1);
  // Nothing is sent to the record of visitors' carts for a customer.
  expect((await recorded(request)).carts).toEqual([]);

  // Analytics taken back: the entry goes. The shop says no step of its
  // own any more (store-api.md 37): the start of a checkout is the API's
  // to count, with or without a yes, and nothing about the visit is sent
  // on the way to the payment page.
  await page.getByRole("button", { name: "Cookie settings" }).click();
  await settings(page).getByRole("button", { name: "Decline all" }).click();
  await expect.poll(() => visitEntry(page)).toBeNull();
  await page.goto("/en/cart");
  await toCheckoutPage(page);
  expect(bodies.filter((body) => body.includes('"step"'))).toEqual([]);
  expect((await recorded(request)).visits[0].calls).toBe(1);
});

test("a new version of the settings asks again", async ({ page, request }) => {
  await page.goto("/en");
  await banner(page).getByRole("button", { name: "Accept" }).click();
  await expect.poll(async () => (await kept(page))?.consentId).toMatch(UUID);
  const id = (await kept(page))!.consentId;

  await control(request, { askAgain: true });
  await page.goto("/en/faq");
  await expect(banner(page)).toBeVisible();
  await banner(page).getByRole("button", { name: "Accept" }).click();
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
  await banner(page).getByRole("button", { name: "Decline" }).click();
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
  await expect(asked.locator("p").first()).toHaveText(
    "Ihre Privatsphäre ist uns wichtig",
  );
  await expect(asked.getByRole("button")).toHaveText([
    "Akzeptieren",
    "Ablehnen",
    "Anpassen",
  ]);
  await asked.getByRole("button", { name: "Anpassen" }).click();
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

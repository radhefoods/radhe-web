import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { MOCK, missingTexts } from "./helpers";

// The ways of paying are the API's (doc 10.6): which of cards, Apple Pay,
// PayPal, Klarna and Google Pay the payment page offers now is decided in
// the Stripe account, and the shop shows and names exactly those. It holds
// no list of its own: without an answer there is no mark and no list.
//
// The shop keeps the answer on its server for five minutes. `next dev`
// reads it afresh for a page that is asked for the way a hard reload asks
// (`Cache-Control: no-cache`), so every page of this spec is opened that
// way. Run this spec against `next dev`.

// The first visit of a page compiles it in `next dev`.
test.describe.configure({ timeout: 240_000 });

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

// The mock and the shop's server are shared with the specs that follow:
// the mock goes back to its start, and a page is asked for once more in
// each language, so that the list the server keeps is the one of the start.
test.afterAll(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
  for (const home of ["/en", "/de"]) {
    await request.get(home, { headers: { "cache-control": "no-cache" } });
  }
});

/** What is switched on "at Stripe", or whether the call answers at all. */
const stripe = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${MOCK}/__mock/payment-methods`, { data });

const OTHERS = /Apple Pay|Google Pay|Klarna/;

/** The names of the marks of a row, in their order. */
const marksOf = (page: Page, list: string, within = "body") =>
  page
    .locator(within)
    .getByRole("list", { name: list })
    .getByRole("img")
    .evaluateAll((marks) => marks.map((mark) => mark.getAttribute("alt")));

const PAGES = {
  en: [
    "/en/products/basmati-rice-1kg",
    "/en/delivery-and-payment",
    "/en/how-it-works",
    "/en/about-us",
    "/en/cart",
    "/en",
  ],
  de: [
    "/de/produkte/basmati-reis-1kg",
    "/de/lieferung-und-zahlung",
    "/de/so-funktionierts",
    "/de/ueber-uns",
    "/de/warenkorb",
    "/de",
  ],
};

test.describe("the ways of paying follow the API", () => {
  for (const [locale, pages] of Object.entries(PAGES)) {
    test(`with cards and PayPal alone, no page shows another way of paying (${locale})`, async ({
      page,
      request,
    }) => {
      const missing = missingTexts(page);
      await stripe(request, { methods: ["card", "paypal"] });
      const list =
        locale === "en"
          ? "Accepted payment methods"
          : "Akzeptierte Zahlungsarten";
      for (const path of pages) {
        await page.goto(path);
        // What a visitor reads and what a screen reader names.
        expect(await page.locator("body").innerText(), path).not.toMatch(
          OTHERS,
        );
        await expect(page.getByRole("img", { name: OTHERS })).toHaveCount(0);
        expect(await marksOf(page, list, "footer"), path).toEqual([
          "Visa",
          "Mastercard",
          "American Express",
          "PayPal",
        ]);
      }
      // The sentence is shorter by itself.
      await page.goto(pages[0]);
      await expect(page.locator("#main")).toContainText(
        locale === "en"
          ? "Pay by credit or debit card or PayPal on the secure page of Stripe."
          : "Zahlen Sie mit Kredit- oder Debitkarte oder PayPal auf der sicheren Seite von Stripe.",
      );
      expect(missing).toEqual([]);
    });
  }

  test("with every way switched on, the footer names all six in the order of the answer, the product page all but Klarna and Link", async ({
    page,
  }) => {
    await page.goto("/en/products/basmati-rice-1kg");
    const all = [
      "Visa",
      "Mastercard",
      "American Express",
      "Apple Pay",
      "Klarna",
      "Google Pay",
      "PayPal",
      "Link",
    ];
    // "Secure payment at checkout" of the product page shows neither
    // Klarna nor Link (owner, 2026-12-29); the footer under it does.
    expect(await marksOf(page, "Accepted payment methods", "#main")).toEqual(
      all.filter((name) => name !== "Klarna" && name !== "Link"),
    );
    const info = page.getByRole("region", { name: "Delivery and payment" });
    expect(await info.innerText()).not.toMatch(/Klarna|Link/);
    expect(await marksOf(page, "Accepted payment methods", "footer")).toEqual(
      all,
    );
    // Every mark is a picture of an SVG file the shop serves (the marks
    // below the window load only when they come into view).
    const files = await page
      .locator("[data-payment-marks] img")
      .evaluateAll((marks) => [
        ...new Set(marks.map((mark) => mark.getAttribute("src") ?? "")),
      ]);
    expect(files).toHaveLength(8);
    for (const file of files) {
      const answer = await page.request.get(file);
      expect(answer.status(), file).toBe(200);
      expect(answer.headers()["content-type"], file).toContain("image/svg+xml");
    }
    await expect(page.locator("#main")).toContainText(
      "Pay by credit or debit card, Apple Pay, Google Pay or PayPal on the secure page of Stripe.",
    );

    await page.goto("/de/lieferung-und-zahlung");
    const section = page.getByRole("region", { name: "Zahlung an der Kasse" });
    await expect(section.getByRole("listitem")).toHaveText([
      "Kredit- oder Debitkarte",
      "Apple Pay",
      "Klarna",
      "Google Pay",
      "PayPal",
      "Link",
    ]);
  });

  test("the cart names the ways of paying of the answer, and no other", async ({
    page,
    request,
  }) => {
    await stripe(request, { methods: ["card", "klarna"] });
    // A visitor's cart with one bag of atta. The checkout page that showed
    // the marks under its button is gone (store-api.md 37): the payment
    // page of Stripe shows its own.
    const found = await page.request.get(
      `${MOCK}/v1/store/products/chakki-atta-5kg`,
    );
    const { product } = (await found.json()) as {
      product: { variantId: string };
    };
    await page.addInitScript(
      (cart) => {
        window.localStorage.setItem("rf.cart.v2", JSON.stringify(cart));
      },
      [{ variantId: product.variantId, quantity: 1 }],
    );

    await page.goto("/en/cart");
    await expect(page.locator("#main")).toContainText(
      "You pay in the next step, by credit or debit card or Klarna.",
    );

    // No other sentence of the cart names a way of paying (the one that
    // named Stripe under the buttons went on 2026-12-30).
    await expect(page.locator("#main")).not.toContainText(
      "You enter your delivery address",
    );
    expect(await page.locator("#main").innerText()).not.toMatch(
      /PayPal|Apple Pay|Google Pay/,
    );
  });

  test("when the API does not answer, the shop shows no mark and names no way of paying", async ({
    page,
    request,
  }) => {
    await stripe(request, { answering: false });
    const named =
      /PayPal|Klarna|Apple Pay|Google Pay|Visa|Mastercard|American Express|credit or debit card/i;

    await page.goto("/en/products/basmati-rice-1kg");
    await expect(page.locator("[data-payment-marks]")).toHaveCount(0);
    const info = page.getByRole("region", { name: "Delivery and payment" });
    await expect(info).toContainText("Secure payment at checkout");
    await expect(info).toContainText("On the secure page of Stripe");
    expect(await page.locator("body").innerText()).not.toMatch(named);

    await page.goto("/en/delivery-and-payment");
    const section = page.getByRole("region", { name: "Payment at checkout" });
    await expect(section).toContainText(
      "You pay when you order, on the secure payment page of Stripe.",
    );
    await expect(section.getByRole("listitem")).toHaveCount(0);
    expect(await page.locator("body").innerText()).not.toMatch(named);
  });
});

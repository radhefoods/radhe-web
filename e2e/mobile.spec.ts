import { expect, test, type Page } from "@playwright/test";
import { MOCK, createAccount, signedInMark } from "./helpers";

// What the audit of the shop on phones of 2027-01-02 found and fixed, kept
// from coming back: no page scrolls sideways on the narrowest phone, no
// field makes an iPhone zoom in, a web address in a legal text breaks
// inside its column, a text link that stands by itself is high enough for
// a finger, the chat button does not lie on the results of the search,
// the button of the buying bar keeps to one line in German. The pill of
// the cart is in `checkout.spec.ts`, beside the test it extends.
//
// Every test runs in the `phone` project only. Two of them switch
// something on that the shop's server keeps for five minutes (the chat
// button, "Notify me"); `next dev` reads the settings afresh for a page
// asked for with `Cache-Control: no-cache`, so run this spec against
// `next dev`.

// The first visit of a page compiles it in `next dev`.
test.describe.configure({ timeout: 300_000 });

test.beforeEach(async ({ page, request, isMobile }) => {
  test.skip(!isMobile, "the checks of the phone layout");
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

// The settings the shop's server keeps are the ones of the start again
// for the specs that follow.
test.afterAll(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
  for (const home of ["/en", "/de"]) {
    await request.get(`http://localhost:3001${home}`, {
      headers: { "cache-control": "no-cache" },
    });
  }
});

async function variantId(page: Page, slug: string): Promise<string> {
  const response = await page.request.get(`${MOCK}/v1/store/products/${slug}`);
  return (await response.json()).product.variantId;
}

/** How far the page can be moved sideways; `0` when it cannot. */
const sideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

/** The visible fields whose text is smaller than 16 px: iOS zooms into them. */
const zoomingFields = (page: Page) =>
  page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        "input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]), select, textarea",
      ),
    ]
      .filter((field) => {
        const box = field.getBoundingClientRect();
        return box.width > 0 && box.height > 0;
      })
      .filter((field) => parseFloat(getComputedStyle(field).fontSize) < 16)
      .map(
        (field) =>
          `${field.tagName.toLowerCase()}#${field.id} ${getComputedStyle(field).fontSize}`,
      ),
  );

test.describe("on the narrowest phone (320 px)", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("no page scrolls sideways and no field makes an iPhone zoom", async ({
    page,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    const ghee = await variantId(page, "pure-ghee-500ml");
    // A visitor's cart lives in the browser.
    await page.addInitScript(
      (items) => {
        if (!localStorage.getItem("rf.cart.v2")) {
          localStorage.setItem("rf.cart.v2", JSON.stringify(items));
        }
      },
      [
        { variantId: atta, quantity: 2 },
        { variantId: ghee, quantity: 3 },
      ],
    );
    const pages = [
      "/en",
      "/de",
      "/de/categories",
      "/en/category/rice",
      "/de/category/spices",
      "/en/products",
      "/en/products?q=dal",
      "/de/products/chana-dal-1kg",
      "/en/products/paneer-500g",
      "/de/cart",
      "/en/wishlist",
      "/en/blog",
      "/en/blog/the-perfect-dal",
      "/en/faq",
      "/de/about-us",
      "/en/how-it-works",
      "/de/delivery-and-payment",
      "/en/reviews",
      "/de/legal/privacy",
      "/en/legal/terms",
      "/en/withdraw-from-contract",
      "/en/sign-in",
      "/de/sign-up",
      "/en/forgot-password",
      "/de/checkout",
      "/en/this-page-does-not-exist",
    ];
    for (const path of pages) {
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      // What loads late (the bill, the rows of the home page) is there.
      await page.waitForLoadState("networkidle");
      // Asked again until it holds: `next dev` may draw a page it has
      // just compiled a moment before its styles are there.
      await expect
        .poll(() => sideways(page), { message: `${path} scrolls sideways` })
        .toBe(0);
      await expect
        .poll(() => zoomingFields(page), { message: `fields of ${path}` })
        .toEqual([]);
    }
  });

  test("a web address and a long word in a legal text break inside the column", async ({
    page,
  }) => {
    await page.goto("/de/legal/privacy");
    const measured = await page.evaluate(() => {
      const text = document.querySelector<HTMLElement>(
        "main [class*='wrap-break-word']",
      );
      if (!text) return null;
      // The texts of the website hold addresses like this one; the text
      // of the mock does not, so one is set into it.
      const paragraph = document.createElement("p");
      const link = document.createElement("a");
      link.href = "#";
      link.textContent = "https://www.radhefoods.de/de/withdraw-from-contract";
      paragraph.append(
        "Online: ",
        link,
        " und Datenschutzaufsichtsbehördenzuständigkeitsverordnung.",
      );
      const heading = document.createElement("h2");
      heading.textContent = "13. Änderungen dieser Datenschutzerklärung";
      text.append(paragraph, heading);
      const right = (element: Element) =>
        Math.max(...[...element.getClientRects()].map((box) => box.right));
      return {
        column: text.getBoundingClientRect().right,
        link: right(link),
        lines: link.getClientRects().length,
        paragraph: paragraph.scrollWidth - paragraph.clientWidth,
        heading: heading.scrollWidth - heading.clientWidth,
      };
    });
    expect(measured).not.toBeNull();
    expect(measured!.lines).toBeGreaterThan(1);
    expect(measured!.link).toBeLessThanOrEqual(measured!.column + 1);
    expect(measured!.paragraph).toBeLessThanOrEqual(0);
    expect(measured!.heading).toBeLessThanOrEqual(0);
    // The headline of the page ("Datenschutzerklärung") stays in too.
    const headline = page.getByRole("heading", { level: 1 });
    expect(
      await headline.evaluate(
        (element) => element.scrollWidth - element.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    expect(await sideways(page)).toBe(0);
  });

  test("the line of the cart above the tab bar keeps to one line in German", async ({
    page,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await page.addInitScript((id) => {
      if (!localStorage.getItem("rf.cart.v2")) {
        localStorage.setItem(
          "rf.cart.v2",
          JSON.stringify([{ variantId: id, quantity: 6 }]),
        );
      }
    }, atta);
    await page.goto("/de");
    const bar = page.getByRole("link", { name: /6 Artikel.*Zum Warenkorb/ });
    await expect(bar).toContainText("€");
    // One line of 13 px type in a pill of 44 px.
    expect((await bar.boundingBox())!.height).toBeLessThanOrEqual(46);
  });
});

test.describe("on a phone", () => {
  test("a text link that stands by itself is at least 24 px high", async ({
    page,
  }) => {
    const height = async (path: string, name: string | RegExp) => {
      await page.goto(path);
      const link = page
        .getByRole("link", { name })
        .or(page.getByRole("button", { name }))
        .first();
      await expect(link).toBeVisible();
      return (await link.boundingBox())!.height;
    };
    // A breadcrumb, the link under the sign-in form, "Keep shopping" in
    // the cart's empty state is a button already; the footer's lines.
    expect(await height("/en/category/rice", "Home")).toBeGreaterThanOrEqual(
      24,
    );
    expect(
      await height("/en/sign-in", "Forgot password?"),
    ).toBeGreaterThanOrEqual(24);
    expect(await height("/en/faq", "Cookie settings")).toBeGreaterThanOrEqual(
      24,
    );
    const phone = page.locator("#footer-phone");
    await phone.scrollIntoViewIfNeeded();
    expect((await phone.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    // Nothing moved for it: the row of the breadcrumbs is as high as its type.
    await page.goto("/en/category/rice");
    const trail = page.getByRole("navigation", { name: "You are here" });
    expect((await trail.boundingBox())!.height).toBeLessThanOrEqual(24);
  });

  test("the placeholder of the search is not cut short while the field is empty", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/en");
    const field = page.getByRole("combobox", { name: "Search" }).first();
    await expect(field).toHaveAttribute("placeholder", "Search 2500+ products");
    const room = await field.evaluate((input: HTMLInputElement) => {
      const style = getComputedStyle(input);
      const canvas = document.createElement("canvas").getContext("2d")!;
      canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      return {
        words: canvas.measureText(input.placeholder).width,
        // The box less its padding (Chrome's `clientWidth` of a text
        // field is the room of the text already).
        inner:
          input.getBoundingClientRect().width -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight),
      };
    });
    expect(room.words).toBeLessThanOrEqual(room.inner);
    // Once something is typed the cross takes its place beside the arrow.
    await field.fill("dal");
    await expect(
      page.getByRole("button", { name: "Clear the search" }),
    ).toBeVisible();
    const padded = await field.evaluate((input) =>
      parseFloat(getComputedStyle(input).paddingRight),
    );
    expect(padded).toBeGreaterThanOrEqual(100);
  });

  test("the chat button does not lie on the results of the search", async ({
    page,
    request,
  }) => {
    await request.post(`${MOCK}/__mock/chatbot`, { data: { enabled: true } });
    // A short screen: the panel of the results reaches down to the button.
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto("/en");
    const button = page.locator("[data-chat-button]");
    await expect(button).toBeVisible();
    const field = page.getByRole("combobox", { name: "Search" }).first();
    await field.click();
    await field.fill("dal");
    const all = page.getByRole("option", { name: /View all results/ });
    await expect(all).toBeVisible();
    // Where the button's place and the panel of the results meet, a
    // finger meets the panel: nine points of the button are asked, once
    // the panel has opened to its height.
    const met = () =>
      page.evaluate(() => {
        const chat = document.querySelector("[data-chat-button]")!;
        const panel = document
          .querySelector("[role=listbox]")!
          .closest("[data-state]")!
          .getBoundingClientRect();
        const box = chat.getBoundingClientRect();
        const points: [number, number][] = [];
        for (const fx of [0.15, 0.5, 0.85]) {
          for (const fy of [0.15, 0.5, 0.85]) {
            points.push([box.left + box.width * fx, box.top + box.height * fy]);
          }
        }
        const shared = points.filter(
          ([x, y]) =>
            x >= panel.left &&
            x <= panel.right &&
            y >= panel.top &&
            y <= panel.bottom,
        );
        return {
          reached: shared.length > 0,
          onTheButton: shared.filter(([x, y]) =>
            chat.contains(document.elementFromPoint(x, y)),
          ).length,
        };
      });
    await expect.poll(met).toEqual({ reached: true, onTheButton: 0 });
    // Closed, the button is in reach again.
    await page.keyboard.press("Escape");
    await expect(all).toBeHidden();
    const reached = await button.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return element.contains(
        document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        ),
      );
    });
    expect(reached).toBe(true);
  });

  test("“Benachrichtigen Sie mich” keeps to one line in the buying bar", async ({
    page,
    request,
  }) => {
    await request.post(`${MOCK}/__mock/stock-alerts`, {
      data: { enabled: true },
    });
    await page.goto("/de/products/kesar-mango-box-3kg");
    const bar = page.locator("[data-foot-bar]");
    const notify = bar.getByRole("button", { name: /Benachrichtigen/ });
    await expect(notify).toBeVisible();
    const button = (await notify.boundingBox())!;
    // One line of the small button (40 px), inside the bar, and the name
    // of the product beside it gives way.
    expect(button.height).toBeLessThanOrEqual(44);
    const whole = (await bar.boundingBox())!;
    expect(button.x + button.width).toBeLessThanOrEqual(
      whole.x + whole.width - 8,
    );
    expect(await sideways(page)).toBe(0);
  });

  test("an order with three products shows two pictures, so the date has room", async ({
    page,
  }) => {
    // The demo customer of the mock has orders of three products and more.
    await createAccount(page.request, { email: "demo@radhefoods.de" });
    await signedInMark(page);
    await page.goto("/en/account/orders");
    const rows = page.getByRole("article").filter({
      has: page.locator("span[aria-hidden='true'] > :nth-child(3)"),
    });
    await expect(rows.first()).toBeVisible();
    const pictures = rows.first().locator("span[aria-hidden='true']").first();
    await expect(pictures.locator("> :nth-child(2)")).toBeVisible();
    await expect(pictures.locator("> :nth-child(3)")).toBeHidden();
    expect(await sideways(page)).toBe(0);
  });
});

import { expect, test, type APIRequestContext } from "@playwright/test";
import { createAccount, missingTexts, MOCK } from "./helpers";

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
});

/**
 * Creates the account through the API, outside the browser: the browser of
 * the test stays without a session, like someone who opens a link in an
 * email. Answers the token the marketing emails would carry.
 */
async function tokensOf(request: APIRequestContext, email: string) {
  await createAccount(request, {
    email,
    firstName: "Anna",
    lastName: "Schmidt",
  });
  const response = await request.get(
    `${MOCK}/__mock/tokens?email=${encodeURIComponent(email)}`,
  );
  return (await response.json()) as { unsubscribe: string };
}

test.describe("the unsubscribe link of an email", () => {
  test("switches the news off with one tap, without a sign-in", async ({
    page,
    request,
  }) => {
    const { unsubscribe } = await tokensOf(request, "anna@example.com");
    // The token contains a dot, which must survive the way to the page.
    expect(unsubscribe).toContain(".");
    await page.goto(`/unsubscribe/${unsubscribe}`);
    await expect(page).toHaveURL(/\/en\/unsubscribe\/.+\..+$/);
    await page.getByRole("button", { name: "Unsubscribe" }).click();
    await expect(page.getByText("You are unsubscribed")).toBeVisible();
    await expect(
      page.getByText(/anna@example\.com gets no more news/),
    ).toBeVisible();
  });

  test("says so when the link is not valid", async ({ page }) => {
    await page.goto("/en/unsubscribe/66f1000000000000000000ff.wrong");
    await page.getByRole("button", { name: "Unsubscribe" }).click();
    await expect(page.getByText("This link is not valid")).toBeVisible();
  });
});

test.describe("help and legal pages", () => {
  test("every link of the footer leads to a page", async ({ page }) => {
    await page.goto("/en");
    const hrefs = await page
      .getByRole("contentinfo")
      .getByRole("link")
      .evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).href));
    // The pages of the shop. The email address and the phone number are
    // links of another kind, and a profile on another site is not the
    // shop's to answer for.
    const origin = new URL(page.url()).origin;
    const pages = hrefs.filter((href) => href.startsWith(origin));
    expect(pages.length).toBeGreaterThan(13);
    expect(hrefs.filter((href) => /^(mailto|tel):/.test(href))).toEqual([
      "mailto:info@radhefoods.de",
      "tel:+4915512345678",
    ]);
    for (const href of new Set(pages)) {
      const response = await page.request.get(href);
      expect(response.status(), href).toBe(200);
    }
    // The legal pages the admin has published, and those with a file of
    // the shop. The shipping information and the refund policy are no
    // pages since 2027-01-01 and have no link.
    await expect(
      page
        .getByRole("contentinfo")
        .getByRole("navigation", { name: "Legal" })
        .getByRole("link"),
    ).toHaveText([
      "Terms and Conditions",
      "Right of withdrawal",
      "Withdraw from contract",
      "Legal Guarantee",
      "Privacy",
      "Cookies",
      "Accessibility",
      "Imprint",
    ]);
    // "About us & FAQ" holds the owner's five links in the owner's order
    // (2026-12-24, evening); the range is the products and the categories.
    // Each page has one link in the footer: the blog, the FAQ and the
    // account moved here and stand nowhere else.
    const footer = page.getByRole("contentinfo");
    const about = footer.getByRole("navigation", { name: "About Us & FAQ" });
    await expect(about.getByRole("link")).toHaveText([
      "About Radhe",
      "FAQ",
      "Reviews",
      "Blog",
      "Your account",
    ]);
    await expect(
      about.getByRole("link", { name: "About Radhe" }),
    ).toHaveAttribute("href", "/en/about-us");
    await expect(
      footer.getByRole("navigation", { name: "Shop" }).getByRole("link"),
    ).toHaveText(["All products", "All categories"]);
    for (const once of ["FAQ", "Reviews", "Blog", "Your account"]) {
      await expect(
        footer.getByRole("link", { name: once, exact: true }),
      ).toHaveCount(1);
    }
    await expect(
      footer.getByRole("link", { name: "Withdraw from contract" }),
    ).toHaveAttribute("href", "/en/withdraw-from-contract");
    for (const gone of ["How it works", "Delivery and payment"]) {
      await expect(footer.getByRole("link", { name: gone })).toHaveCount(0);
    }
    await expect(
      footer.getByText(
        "Shop authentic Indian groceries online at Radhe, with delivery across Germany.",
      ),
    ).toBeVisible();

    await page.goto("/de");
    await expect(
      page
        .getByRole("contentinfo")
        .getByRole("navigation", { name: "Über uns & FAQ" })
        .getByRole("link"),
    ).toHaveText(["Über Radhe", "FAQ", "Bewertungen", "Blog", "Mein Konto"]);
  });

  test("the footer says how to reach Radhe, and copies it", async ({
    page,
    context,
  }) => {
    const missing = missingTexts(page);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/en");
    const footer = page.getByRole("contentinfo");
    await expect(
      footer.getByRole("heading", { name: "Support" }),
    ).toBeVisible();
    await expect(
      footer.getByRole("link", { name: "info@radhefoods.de" }),
    ).toHaveAttribute("href", "mailto:info@radhefoods.de");
    await expect(
      footer.getByText("The fastest way to reach us."),
    ).toBeVisible();
    // The details are the admin's, read with the settings: the mock holds
    // invented ones, and none is written into the shop.
    await expect(
      footer.getByRole("link", { name: "+49 155 12345678" }),
    ).toHaveAttribute("href", "tel:+4915512345678");
    // Under the number: what it is, and when it is answered.
    await expect(footer.getByText("Customer service hotline")).toBeVisible();
    await expect(
      footer.getByText("Monday to Friday, 9:00 to 17:00"),
    ).toBeVisible();
    // The opening hours have no row of their own and the address is not
    // in the footer (owner, 2026-12-24).
    await expect(footer.getByText("Opening hours")).toHaveCount(0);
    await expect(footer).not.toContainText("Hauptstraße");
    await expect(
      footer.getByRole("button", { name: "Copy the address" }),
    ).toHaveCount(0);
    // The sample of the design said so under its invented details.
    await expect(footer.getByText("Example details")).toHaveCount(0);

    await footer.getByRole("button", { name: "Copy the phone number" }).click();
    await expect(
      footer.getByRole("status").filter({ hasText: "Copied" }),
    ).toHaveCount(1);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "+49 155 12345678",
    );
    await footer
      .getByRole("button", { name: "Copy the email address" })
      .click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "info@radhefoods.de",
    );

    await page.goto("/de");
    await expect(
      footer.getByRole("heading", { name: "Support" }),
    ).toBeVisible();
    await expect(
      footer.getByText("Der schnellste Weg, uns zu erreichen."),
    ).toBeVisible();
    await expect(footer.getByText("Kundenservice-Hotline")).toBeVisible();
    await expect(
      footer.getByText("Montag bis Freitag, 9:00 bis 17:00 Uhr"),
    ).toBeVisible();
    await expect(
      footer.getByRole("button", { name: "Telefonnummer kopieren" }),
    ).toBeVisible();
    expect(missing).toEqual([]);
  });

  test("the footer leads to the profiles of the shop on other sites", async ({
    page,
    isMobile,
  }) => {
    const missing = missingTexts(page);
    await page.goto("/en");
    const footer = page.getByRole("contentinfo");
    const profiles = footer
      .getByRole("list", { name: "Radhe on social media" })
      .getByRole("link");
    // The four profiles the settings answer, in their order, each by the
    // official mark of its network and each in a new tab.
    await expect(profiles).toHaveCount(4);
    expect(
      await profiles.evaluateAll((links) =>
        links.map((a) => [
          a.getAttribute("aria-label"),
          (a as HTMLAnchorElement).href,
        ]),
      ),
    ).toEqual([
      [
        "Radhe on Instagram, opens in a new tab",
        "https://www.instagram.com/radhefoods.de/",
      ],
      [
        "Radhe on Facebook, opens in a new tab",
        "https://www.facebook.com/profile.php?id=61594678580069",
      ],
      [
        "Radhe on X (Twitter), opens in a new tab",
        "https://x.com/radhefoods_de",
      ],
      [
        "Radhe on Reddit, opens in a new tab",
        "https://www.reddit.com/user/radhefoods/",
      ],
    ]);
    for (const profile of await profiles.all()) {
      await expect(profile).toHaveAttribute("target", "_blank");
      await expect(profile).toHaveAttribute("rel", "noopener noreferrer");
      await expect(profile.locator("svg")).toHaveAttribute(
        "aria-hidden",
        "true",
      );
      // A round button a finger meets: 42 px each way.
      const box = await profile.boundingBox();
      expect(box?.width).toBeCloseTo(42, 0);
      expect(box?.height).toBeCloseTo(42, 0);
    }

    // The buttons take no line of their own where the logo's block spans
    // the pane: they stand in the line of the logo, at its right end. On a
    // phone five would not fit there, so they stand under the text, as
    // they do in the column of a wide screen.
    const logo = await footer.getByRole("img", { name: "Radhe" }).boundingBox();
    const first = await profiles.first().boundingBox();
    const width = page.viewportSize()?.width ?? 0;
    const under = width >= 1280 || width < 640;
    if (logo && first) {
      if (under) expect(first.y).toBeGreaterThan(logo.y + logo.height);
      else expect(first.y).toBeLessThan(logo.y + logo.height);
    }

    // Under the pointer and on keyboard focus a tip names the network; a
    // touch opens none.
    if (!isMobile) {
      const tip = (name: string) => page.getByRole("tooltip", { name });
      await profiles.first().scrollIntoViewIfNeeded();
      await profiles.first().hover();
      await expect(tip("Instagram")).toBeVisible();
      // In steps, as a hand moves: the tip goes with the first movement
      // outside the button and its tip, not with the leaving alone.
      await page.mouse.move(0, 0, { steps: 8 });
      await expect(tip("Instagram")).toHaveCount(0);
      // The tip follows the focus of the keyboard.
      await profiles.nth(1).focus();
      await page.keyboard.press("Tab");
      await expect(profiles.nth(2)).toBeFocused();
      await expect(tip("X (Twitter)")).toBeVisible();
    }

    await page.goto("/de");
    await expect(
      footer
        .getByRole("list", { name: "Radhe in den sozialen Medien" })
        .getByRole("link", {
          name: "Radhe auf Reddit, öffnet in einem neuen Tab",
        }),
    ).toHaveAttribute("href", "https://www.reddit.com/user/radhefoods/");
    expect(missing).toEqual([]);
  });

  test("the old address of the pre-order terms leads to the terms", async ({
    request,
  }) => {
    const moved = await request.get("/en/legal/preorder-terms", {
      maxRedirects: 0,
    });
    expect(moved.status()).toBe(308);
    expect(moved.headers()["location"]).toBe("/en/legal/terms");
  });

  test("delivery and payment shows the real fee steps and the delivery time", async ({
    page,
  }) => {
    await page.goto("/en/delivery-and-payment");
    await expect(
      page.getByRole("heading", { level: 1, name: "Delivery and payment" }),
    ).toBeVisible();
    const fees = page.getByRole("table");
    await expect(fees).toContainText("under €50.00");
    await expect(fees).toContainText("€4.99");
    await expect(fees).toContainText("from €50.00");
    await expect(fees).toContainText("Free");
    await expect(
      page.getByText("Delivery time: 2 to 4 working days."),
    ).toBeVisible();
    await expect(page.getByText(/Within 14 days after delivery/)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Payment at checkout" }),
    ).toBeVisible();
  });

  test("the shop is explained, in German too", async ({ page }) => {
    await page.goto("/de/so-funktionierts");
    await expect(
      page.getByRole("heading", { level: 1, name: "So funktioniert’s" }),
    ).toBeVisible();
    await expect(page.getByText("Wie bezahle ich?")).toBeVisible();
    await expect(page.getByText("Bezahlen", { exact: true })).toBeVisible();
  });

  // Until 2027-01-01 this page was a file of the shop with marked gaps
  // while the admin had published no imprint.
  test("the imprint is the text of the panel, and no template of the shop", async ({
    page,
  }) => {
    await page.goto("/de/rechtliches/impressum");
    await expect(
      page.getByRole("heading", { level: 1, name: "Impressum" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Anbieter" }),
    ).toBeVisible();
    await expect(page.getByText(/^Veröffentlicht am \d/)).toBeVisible();
    await expect(
      page.getByText("Diese Seite ist noch nicht vollständig"),
    ).toHaveCount(0);
    await expect(page.locator("mark")).toHaveCount(0);
    await expect(page.getByRole("main")).not.toContainText("[[");
    // A published text is for search engines too.
    await expect(page.locator('head meta[name="robots"]')).toHaveCount(0);
  });

  test("a legal page shows the text the admin published, with what search engines need", async ({
    page,
  }) => {
    await page.goto("/de/rechtliches/widerruf");
    await expect(
      page.getByRole("heading", { level: 1, name: "Widerrufsbelehrung" }),
    ).toBeVisible();
    await expect(page.getByText(/^Veröffentlicht am \d/)).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Widerrufsrecht" }),
    ).toBeVisible();
    // HTML in the text is not rendered and cannot run.
    expect(await page.evaluate(() => "pasted" in (window as object))).toBe(
      false,
    );
    await expect(page.locator("main script:not([type])")).toHaveCount(0);

    // The title the admin wrote for search engines names the business
    // already. A legal page keeps that name (owner, 2026-12-25: the shop
    // is "Radhe" to its customers everywhere else).
    await expect(page).toHaveTitle("Widerruf | Radhe Foods");
    const head = page.locator("head");
    await expect(head.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "So widerrufen Sie einen Kauf bei Radhe Foods.",
    );
    await expect(head.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "http://localhost:3001/de/rechtliches/widerruf",
    );
    await expect(
      head.locator('link[rel="alternate"][hreflang="en"]'),
    ).toHaveAttribute("href", "http://localhost:3001/en/legal/withdrawal");
    await expect(head.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Widerruf | Radhe Foods",
    );
    await expect(head.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      "http://localhost:3001/de/rechtliches/widerruf",
    );
    await expect(head.locator('meta[name="robots"]')).toHaveCount(0);
    const data = JSON.parse(
      (await page
        .locator('main script[type="application/ld+json"]')
        .textContent()) ?? "{}",
    );
    expect(data).toMatchObject({
      "@type": "WebPage",
      url: "http://localhost:3001/de/rechtliches/widerruf",
      inLanguage: "de",
      dateModified: "2026-11-11T08:30:00.000Z",
    });
    // The text is in the language of the page: nothing to mark.
    await expect(page.locator("main [lang]")).toHaveCount(0);
  });

  test("a text written in one language is shown in the other too, marked as what it is", async ({
    page,
  }) => {
    await page.goto("/en/legal/withdrawal");
    await expect(
      page.getByRole("heading", { level: 1, name: "Right of withdrawal" }),
    ).toBeVisible();
    // The day alone: no number of a version is shown (owner, 2026-12-28).
    await expect(page.getByText(/^Published on \d/)).toBeVisible();
    await expect(page.getByText(/Version \d/)).toHaveCount(0);
    await expect(page.locator('main [lang="de"]')).toContainText(
      "Sie haben das Recht, binnen vierzehn Tagen",
    );
    await expect(page).toHaveTitle("Withdrawal | Radhe Foods");
  });

  test("a legal page without texts for search engines gets the shop's", async ({
    page,
  }) => {
    await page.goto("/en/legal/terms");
    await expect(page).toHaveTitle("Terms and Conditions | Radhe Foods");
    await expect(page.locator('head meta[name="description"]')).toHaveAttribute(
      "content",
      "Terms and Conditions of the Radhe Foods online shop for Indian groceries in Germany.",
    );
    await expect(
      page.locator('head link[rel="alternate"][hreflang="de"]'),
    ).toHaveAttribute("href", "http://localhost:3001/de/rechtliches/agb");
  });

  test("the right of withdrawal is the text of the panel once it is published", async ({
    page,
  }) => {
    await page.goto("/de/rechtliches/widerruf");
    await expect(
      page.getByRole("heading", { level: 1, name: "Widerrufsbelehrung" }),
    ).toBeVisible();
    await expect(page.getByText(/^Version 1, veröffentlicht am/)).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Widerrufsrecht" }),
    ).toBeVisible();
    // Not the template of the shop any more.
    await expect(
      page.getByText("Diese Seite ist noch nicht vollständig"),
    ).toHaveCount(0);
    await expect(page.locator("mark")).toHaveCount(0);
  });

  // The shipping information and the refund policy were legal pages until
  // 2027-01-01 (store-api.md 40): the owner removed both.
  test("the old addresses of the shipping information and the refund policy lead on, each in its language", async ({
    page,
    request,
  }) => {
    for (const [from, to] of [
      ["/en/legal/shipping", "/en/delivery-and-payment"],
      ["/de/rechtliches/versand", "/de/lieferung-und-zahlung"],
      ["/en/legal/refund-policy", "/en/legal/withdrawal"],
      ["/de/rechtliches/rueckerstattung", "/de/rechtliches/widerruf"],
    ]) {
      const moved = await request.get(from, { maxRedirects: 0 });
      expect(moved.status(), from).toBe(308);
      expect(moved.headers()["location"], from).toBe(to);
      // And the page it leads to is there.
      expect((await request.get(to)).status(), to).toBe(200);
    }
    // No page of the shop links either of them.
    await page.goto("/de");
    await expect(
      page
        .getByRole("contentinfo")
        .getByRole("link", { name: /Rückerstattung|Versandinformationen/ }),
    ).toHaveCount(0);
    await expect(
      page.locator(
        'a[href*="/rechtliches/versand"], a[href*="/rechtliches/rueckerstattung"], a[href*="/legal/shipping"], a[href*="/legal/refund-policy"]',
      ),
    ).toHaveCount(0);
  });

  // A file of the shop until 2027-01-01; since then the cookie policy of
  // the panel, like the other six legal pages.
  test("the cookie page is the text of the panel, in both languages", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    await page.goto("/en/legal/cookies");
    await expect(
      page.getByRole("heading", { level: 1, name: "Cookie Policy" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByText(/^Published on \d/)).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "What the shop stores" }),
    ).toBeVisible();
    const table = page.getByRole("table");
    await expect(table).toContainText("rf_customer_access");
    await expect(table).toContainText("rf.cookie-consent.v1");
    await expect(page).toHaveTitle("Cookie Policy | Radhe Foods");
    await expect(page.locator('head meta[name="description"]')).toHaveAttribute(
      "content",
      "Cookie policy of the Radhe Foods online shop: what the shop stores in your browser, and what for.",
    );
    await expect(
      page.locator('head link[rel="alternate"][hreflang="de"]'),
    ).toHaveAttribute("href", "http://localhost:3001/de/rechtliches/cookies");
    await expect(page.locator('head meta[name="robots"]')).toHaveCount(0);
    // Nothing of the file the page was: no title of it, no marked gap.
    await expect(
      page.getByRole("heading", { name: "Cookies and storage" }),
    ).toHaveCount(0);
    await expect(page.locator("mark")).toHaveCount(0);

    await page.goto("/de/rechtliches/cookies");
    await expect(
      page.getByRole("heading", { level: 1, name: "Cookie-Richtlinie" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Was der Shop speichert" }),
    ).toBeVisible();
    await expect(page).toHaveTitle("Cookie-Richtlinie | Radhe Foods");
    expect(missing).toEqual([]);
  });

  test("an earlier version of the cookie page says that it is not the current one", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    // The cookie policy of the mock stands at version 2.
    await page.goto("/en/legal/cookies?version=1");
    const main = page.getByRole("main");
    await expect(
      page.getByRole("heading", { level: 1, name: "Cookie Policy" }),
    ).toBeVisible();
    await expect(
      main.getByText("This is not the current version."),
    ).toBeVisible();
    await expect(
      main.getByRole("link", { name: "Read the current version" }),
    ).toHaveAttribute("href", "/en/legal/cookies");
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    await page.goto("/de/rechtliches/cookies?version=1");
    await expect(
      page.getByRole("main").getByText("Dies ist nicht die aktuelle Fassung."),
    ).toBeVisible();
    // The current text, with or without its number, says nothing of it.
    for (const path of ["/en/legal/cookies", "/en/legal/cookies?version=2"]) {
      await page.goto(path);
      await expect(
        page.getByRole("main").getByText("This is not the current version."),
      ).toHaveCount(0);
    }
    // A number that was never published does not exist.
    const response = await page.goto("/de/rechtliches/cookies?version=9");
    expect(response?.status()).toBe(404);
    expect(missing).toEqual([]);
  });
});

test.describe("all categories", () => {
  test("shows every parent category as a card of one size, without its sub-categories, in both languages", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/en/categories");
    await expect(page).toHaveTitle(/All categories/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "All categories",
    );
    const main = page.getByRole("main");
    // A card is one link: its name and its tagline, and no count of its
    // products (owner, 2026-12-25; a leaf pill at its foot until then).
    const rice = main.getByRole("link", { name: /^Rice/ });
    await expect(main).not.toContainText(/\d+ products?/);
    await expect(rice).toHaveAttribute("href", "/en/category/rice");
    // The rice category of the mock has a picture of its own; a category
    // without one shows its icon, never the picture of a product (owner,
    // 2026-12-13: every tile of one kind).
    await expect(rice.locator("img")).toHaveAttribute(
      "src",
      /\/media\/categories\//,
    );
    const spices = main.getByRole("link", { name: /^Spices/ });
    await expect(spices.locator("img")).toHaveCount(0);
    await expect(spices.locator("svg").first()).toBeVisible();

    // One card per parent category; the pill beside the title counts them.
    const cards = main.locator("li > a[href*='/category/']");
    const count = await cards.count();
    expect(count).toBeGreaterThan(4);
    await expect(
      main.getByText(`${count} categories`, { exact: true }),
    ).toBeVisible();

    // No sub-category on this page (owner, 2026-12-20): they stay in the
    // header's menus and on the page of their category.
    await expect(main.getByRole("link", { name: "Basmati Rice" })).toHaveCount(
      0,
    );
    await expect(
      main.getByRole("list", { name: /^Subcategories of/ }),
    ).toHaveCount(0);

    // The pictures of the page are of one size, and the cards of a line
    // of one height, whatever the length of a name or a tagline.
    const boxes = await cards.evaluateAll((links) =>
      links.map((link) => {
        const card = link.getBoundingClientRect();
        const tile = link.firstElementChild!.getBoundingClientRect();
        const texts = link.lastElementChild!.getBoundingClientRect();
        return {
          top: Math.round(card.top),
          bottom: card.bottom,
          height: card.height,
          tileWidth: tile.width,
          tileHeight: tile.height,
          tileBottom: tile.bottom,
          textsTop: texts.top,
          textsBottom: texts.bottom,
        };
      }),
    );
    const spread = (values: number[]) =>
      Math.max(...values) - Math.min(...values);
    expect(spread(boxes.map((box) => box.tileWidth))).toBeLessThanOrEqual(1);
    expect(spread(boxes.map((box) => box.tileHeight))).toBeLessThanOrEqual(1);
    const line = boxes.filter((box) => box.top === boxes[0].top);
    // Five cards to a line on a desktop (owner, 2026-12-25), two on a
    // phone; the page never scrolls sideways.
    expect(line.length).toBe(isMobile ? 2 : 5);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    expect(spread(line.map((box) => box.height))).toBeLessThanOrEqual(1);
    // The name and the tagline stand under the picture, never on it (the
    // admin's pictures carry the category's name along their upper edge),
    // and fill the card to its foot: the pill that is gone left no gap.
    for (const box of boxes) {
      expect(box.textsTop).toBeGreaterThanOrEqual(box.tileBottom);
      expect(box.bottom - box.textsBottom).toBeLessThanOrEqual(9);
    }

    await expect(page.locator('link[hreflang="de"]')).toHaveAttribute(
      "href",
      "http://localhost:3001/de/kategorien",
    );

    await page.goto("/de/kategorien");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Alle Kategorien",
    );
    await expect(
      page.getByRole("main").getByRole("link", { name: /^Reis/ }),
    ).toHaveAttribute("href", "/de/kategorie/reis");
    await expect(page.getByRole("main")).not.toContainText(/\d+ Produkte?\b/);
    await expect(
      page.getByRole("main").getByText(`${count} Kategorien`, { exact: true }),
    ).toBeVisible();
  });
});

test.describe("questions and answers", () => {
  test("lists every topic with its questions under a row of topics, with the answers folded", async ({
    page,
  }) => {
    await page.goto("/en/faq");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Questions and answers",
    );
    // The visible groups in the admin's order as a row of links over the
    // questions, each with a picture, the questions without a group last;
    // the hidden "Wholesale" group and the draft stay out. The first
    // topic is marked while the page stands at its top (owner,
    // 2026-12-26).
    const main = page.getByRole("main");
    const row = main.getByRole("navigation", { name: "Topics" });
    const topics = row.getByRole("link");
    await expect(topics).toHaveText([
      "Orders",
      "Delivery",
      "Returns",
      "Other questions",
    ]);
    await expect(row.locator("a svg")).toHaveCount(4);
    await expect(topics.nth(0)).toHaveAttribute("aria-current", "location");
    await expect(row.locator("a[aria-current]")).toHaveCount(1);
    // Every topic stands on the page under its name, with its questions
    // folded: a question is a heading under the name of its topic.
    await expect(main.getByRole("heading", { level: 2 })).toHaveText([
      "Orders",
      "Delivery",
      "Returns",
      "Other questions",
    ]);
    await expect(main.locator("details")).toHaveCount(7);
    await expect(main.locator("details[open]")).toHaveCount(0);
    const orders = main.getByRole("region", { name: "Orders" });
    await expect(orders.getByRole("heading", { level: 3 })).toHaveText([
      "Can I cancel my order?",
      "Can I track my order?",
    ]);
    const delivery = main.getByRole("region", { name: "Delivery" });
    await expect(delivery.getByRole("heading", { level: 3 })).toHaveText([
      "How long does delivery take?",
      "Do you deliver outside Germany?",
    ]);
    await expect(page.getByText("Do you sell to restaurants?")).toHaveCount(0);
    await expect(page.getByText("Do you offer a subscription?")).toHaveCount(0);
    // The answer is Markdown, folded under its question with an anchor.
    const question = page.locator("#faq-66f500000000000000000a01");
    await expect(question).toHaveAttribute("id", /^faq-/);
    await question.locator("summary").click();
    await expect(
      question.getByRole("link", { name: "right of withdrawal" }),
    ).toHaveAttribute("href", "/legal/withdrawal");
    await expect(question.getByRole("emphasis")).toHaveText("Cancel order");

    // A press on a topic: the page moves to its questions, the topic is
    // the one marked, and the keyboard goes on from its name. Nothing
    // scrolls the page sideways.
    await topics.nth(2).click();
    await expect(topics.nth(2)).toHaveAttribute("aria-current", "location");
    await expect(row.locator("a[aria-current]")).toHaveCount(1);
    const returns = main.getByRole("region", { name: "Returns" });
    await expect(returns.getByRole("heading", { level: 2 })).toBeFocused();
    await expect(returns.getByRole("heading", { level: 2 })).toBeInViewport();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);
    await page.keyboard.press("Tab");
    await expect(returns.locator("summary").first()).toBeFocused();
    // The answer that was opened is still open; no other one is.
    await expect(question).toHaveAttribute("open", "");
    await expect(main.locator("details[open]")).toHaveCount(1);
    // The row stays in view while the page moves, and the mark follows
    // the reading: back at the top it is the first topic again.
    await expect(row).toBeInViewport();
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(topics.nth(0)).toHaveAttribute("aria-current", "location");

    // An address that points at a question brings it into view.
    await page.goto("/en/faq#faq-66f500000000000000000a07");
    await expect(page.getByText("Can I return food?")).toBeInViewport();

    // The structured data carries the answers of every topic as plain
    // words.
    const jsonLd = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    const faq = jsonLd
      .map((text) => JSON.parse(text))
      .find((data) => data["@type"] === "FAQPage");
    expect(faq.mainEntity).toHaveLength(7);
    expect(faq.mainEntity[0].acceptedAnswer.text).toContain(
      "choose Cancel order. Once it is on its way, use the right of withdrawal instead.",
    );
    // German, with English where the German is missing.
    await page.goto("/de/faq");
    const themen = main
      .getByRole("navigation", { name: "Themen" })
      .getByRole("link");
    await expect(themen).toHaveText([
      "Bestellungen",
      "Lieferung",
      "Rücksendungen",
      "Weitere Fragen",
    ]);
    await themen.nth(3).click();
    await expect(themen.nth(3)).toHaveAttribute("aria-current", "location");
    await expect(
      page.getByText("Do you have a shop in Frankfurt?"),
    ).toBeInViewport();
  });
});

test.describe("the blog", () => {
  test("lists the published posts newest first, in pages, with categories and topics", async ({
    page,
  }) => {
    await page.goto("/en/blog");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Blog");
    // Thirteen published posts, twelve on the first page; the draft and the
    // scheduled post stay out.
    const cards = page.getByRole("main").getByRole("article");
    await expect(cards).toHaveCount(12);
    await expect(cards.first()).toContainText("The perfect dal");
    await expect(cards.first()).toContainText("Recipes");
    await expect(cards.first()).toContainText("20 October 2026");
    await expect(cards.first()).toContainText("1 min read");
    await expect(page.getByText("Draft: our story")).toHaveCount(0);
    await expect(page.getByText("Scheduled: Holi colours")).toHaveCount(0);
    const categories = page.getByRole("navigation", {
      name: "Categories of the blog",
    });
    await expect(categories.getByRole("link")).toHaveText([
      "All articles",
      /Recipes\s*5/,
      /Kitchen tips\s*4/,
      /News\s*4/,
    ]);
    await expect(
      page
        .getByRole("navigation", { name: "Topics of the blog" })
        .getByRole("link")
        .first(),
    ).toHaveText("#recipes");
    await page.getByRole("link", { name: "Page 2 of 2" }).click();
    await expect(page).toHaveURL(/\/en\/blog\?page=2$/);
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("We now deliver with Hermes too");
  });

  test("narrows the list by category, topic and search", async ({ page }) => {
    await page.goto("/en/blog/category/kitchen-tips");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Kitchen tips",
    );
    await expect(page.getByRole("main").getByRole("article")).toHaveCount(4);
    await expect(
      page
        .getByRole("navigation", { name: "Categories of the blog" })
        .getByRole("link", {
          name: /Kitchen tips/,
        }),
    ).toHaveAttribute("aria-current", "page");
    await page.getByRole("link", { name: "#spices" }).click();
    await expect(page).toHaveURL(/\/en\/blog\/tag\/spices$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Articles on “spices”",
    );
    await expect(page.getByRole("main").getByRole("article")).toHaveCount(3);
    await page.goto("/en/blog");
    await page.getByRole("searchbox", { name: "Search the blog" }).fill("dal");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/en\/blog\?q=dal$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Articles for “dal”",
    );
    await expect(page.getByRole("main").getByRole("article")).toHaveCount(1);
    // A search is not for the index.
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    await page.goto("/en/blog?q=zzzz");
    await expect(
      page.getByText("We found no article for “zzzz”"),
    ).toBeVisible();
    // A German category address leads to the German page.
    await page.goto("/de/blog/kategorie/rezepte");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rezepte");
    await expect(page.getByRole("main").getByRole("article")).toHaveCount(5);
    await expect(
      page.getByRole("main").getByRole("article").first(),
    ).toContainText("20. Oktober 2026");
  });

  test("an article shows its text, picture, topics and related posts; drafts are not found", async ({
    page,
  }) => {
    await page.goto("/en/blog/the-perfect-dal");
    // The title for search engines names the shop already: it stands as
    // it was written, and the layout does not append the name again.
    await expect(page).toHaveTitle(
      "The perfect dal – a recipe from Radhe Foods",
    );
    const article = page.getByRole("main").getByRole("article").first();
    await expect(article.getByRole("heading", { level: 1 })).toHaveText(
      "The perfect dal",
    );
    await expect(article).toContainText(
      "By Vrushabh · 20 October 2026 · 1 min read",
    );
    // The `#` of the text is the second level of the page, never a second h1.
    await expect(
      article.getByRole("heading", { level: 2, name: "Dal" }),
    ).toBeVisible();
    await expect(
      article.getByRole("heading", { level: 3, name: "The tempering" }),
    ).toBeVisible();
    await expect(
      article.getByRole("img", { name: "A bowl of dal" }).first(),
    ).toBeVisible();
    await expect(
      article.getByRole("link", { name: "#lentils" }),
    ).toHaveAttribute("href", "/en/blog/tag/lentils");
    const related = page.getByRole("region", { name: "More to read" });
    await expect(related.getByRole("article")).toHaveCount(3);
    await expect(related.getByRole("article").first()).toContainText(
      "Basmati, three ways",
    );
    // Canonical, both languages, the social preview and the structured data.
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "http://localhost:3001/en/blog/the-perfect-dal",
    );
    await expect(page.locator('link[hreflang="de"]')).toHaveAttribute(
      "href",
      "http://localhost:3001/de/blog/das-perfekte-dal",
    );
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
      "content",
      "article",
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      /\/media\/blog\/.*\/medium\.svg$/,
    );
    const jsonLd = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    const data = jsonLd
      .map((text) => JSON.parse(text))
      .find((entry) => entry["@type"] === "Article");
    expect(data.headline).toBe("The perfect dal");
    expect(data.author.name).toBe("Vrushabh");
    expect(data.datePublished).toBe("2026-10-20T08:00:00.000Z");
    // The language switch goes to the German slug.
    await page
      .getByRole("banner")
      .getByRole("link", { name: "Deutsch" })
      .click();
    await expect(page).toHaveURL(/\/de\/blog\/das-perfekte-dal$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Das perfekte Dal",
    );
    // The English slug under /de leads to the German address.
    await page.goto("/de/blog/the-perfect-dal");
    await expect(page).toHaveURL(/\/de\/blog\/das-perfekte-dal$/);
    // A post without a German text shows the English one and says so.
    await page.goto("/de/blog/so-lagern-sie-gewuerze");
    await expect(
      page.getByText("Dieser Artikel ist nur auf Englisch verfügbar."),
    ).toBeVisible();
    await expect(page.getByText("Three rules")).toBeVisible();
    // Drafts, scheduled posts and unknown slugs are not found.
    for (const slug of ["our-story", "holi-colours", "no-such-post"]) {
      const response = await page.goto(`/en/blog/${slug}`);
      expect(response?.status(), slug).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Page not found",
      );
    }
  });
});

test.describe("the cookie banner", () => {
  // The other tests start with the choice already made. The banner, the
  // settings and the record of carts have their own spec
  // (`cookie-consent.spec.ts`).
  test.use({ storageState: { cookies: [], origins: [] } });

  test("asks once, and leads to the cookie page", async ({ page }) => {
    await page.goto("/en");
    const banner = page.getByRole("complementary", { name: "Cookie consent" });
    await expect(banner.getByRole("button")).toHaveText([
      "Accept all",
      "Decline all",
      "Manage preferences",
    ]);
    await expect(banner.getByRole("link", { name: "Details" })).toHaveAttribute(
      "href",
      "/en/legal/cookies",
    );
    await banner.getByRole("button", { name: "Decline all" }).click();
    await expect(banner).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(banner).toHaveCount(0);
  });
});

test.describe("for search engines", () => {
  test("robots.txt opens the shop and names the sitemap", async ({
    request,
  }) => {
    const text = await (await request.get("/robots.txt")).text();
    expect(text).toContain("Allow: /");
    expect(text).toContain("Disallow: /unsubscribe/");
    expect(text).not.toContain("/pay/");
    expect(text).toContain("Sitemap: http://localhost:3001/sitemap.xml");
  });

  // Until 2027-01-01 the address was a variable of the host, which said
  // another one than the imprint.
  test("the home page names the organisation with the email address of the settings", async ({
    page,
  }) => {
    for (const path of ["/en", "/de"]) {
      await page.goto(path);
      const data = await page
        .locator('script[type="application/ld+json"]')
        .evaluateAll((scripts) =>
          scripts.flatMap((script) => {
            const parsed = JSON.parse(script.textContent ?? "null");
            return Array.isArray(parsed) ? parsed : [parsed];
          }),
        );
      const organisation = data.find(
        (entry) => entry["@type"] === "Organization",
      );
      expect(organisation, path).toMatchObject({
        name: "Radhe",
        email: "info@radhefoods.de",
      });
      expect(JSON.stringify(data), path).not.toContain("hello@radhefoods.de");
    }
  });

  test("the sitemap lists pages, categories and products in both languages", async ({
    request,
  }) => {
    const response = await request.get("/sitemap.xml");
    expect(response.status()).toBe(200);
    const xml = await response.text();
    for (const url of [
      "http://localhost:3001/en",
      "http://localhost:3001/de/produkte",
      "http://localhost:3001/de/kategorien",
      "http://localhost:3001/de/kategorie/reis",
      "http://localhost:3001/en/products/basmati-rice-5kg",
      "http://localhost:3001/de/produkte/basmati-reis-5kg",
      "http://localhost:3001/de/rechtliches/agb",
      "http://localhost:3001/en/legal/withdrawal",
      "http://localhost:3001/de/rechtliches/widerruf",
      // Every legal page the admin has published: the mock has all seven.
      "http://localhost:3001/de/rechtliches/impressum",
      "http://localhost:3001/en/legal/cookies",
      "http://localhost:3001/de/rechtliches/cookies",
      "http://localhost:3001/de/rechtliches/gewaehrleistung",
      "http://localhost:3001/en/legal/accessibility",
      "http://localhost:3001/en/faq",
      "http://localhost:3001/de/blog",
      "http://localhost:3001/en/blog/the-perfect-dal",
      "http://localhost:3001/de/blog/das-perfekte-dal",
      "http://localhost:3001/de/blog/kategorie/rezepte",
    ]) {
      expect(xml, url).toContain(`<loc>${url}</loc>`);
    }
    expect(xml).toContain('hreflang="x-default"');
    expect(xml).not.toContain("/warenkorb");
    expect(xml).not.toContain("/account");
    expect(xml).not.toContain("preorder-terms");
    // A legal page carries the day its version was published, the cookie
    // page too since 2027-01-01 (a file of the shop without a date until
    // then). That a page without a published text is not listed is a unit
    // test (`src/lib/seo/sitemap.test.ts`).
    expect(xml).toContain("<lastmod>2026-11-11T08:30:00.000Z</lastmod>");
    expect(xml).toContain("<lastmod>2026-12-31T18:22:29.000Z</lastmod>");
    // The two legal pages that were removed on 2027-01-01 have no address.
    for (const removed of [
      "/legal/shipping",
      "/rechtliches/versand",
      "refund-policy",
      "rueckerstattung",
    ]) {
      expect(xml, removed).not.toContain(removed);
    }
  });

  test("a product page carries canonical, languages, a picture and an offer per size", async ({
    page,
  }) => {
    await page.goto("/de/produkte/basmati-reis-5kg");
    const head = page.locator("head");
    await expect(head.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "http://localhost:3001/de/produkte/basmati-reis-5kg",
    );
    await expect(
      head.locator('link[rel="alternate"][hreflang="en"]'),
    ).toHaveAttribute(
      "href",
      "http://localhost:3001/en/products/basmati-rice-5kg",
    );
    await expect(
      head.locator('link[rel="alternate"][hreflang="x-default"]'),
    ).toHaveAttribute(
      "href",
      "http://localhost:3001/en/products/basmati-rice-5kg",
    );
    await expect(head.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      /large\.svg$/,
    );

    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    // One group for the product, one product per pack size (doc 7).
    const group = blocks
      .flatMap((block) => [JSON.parse(block)].flat())
      .find((entry) => entry["@type"] === "ProductGroup");
    expect(group.name).toBe("Basmati-Reis");
    expect(group.hasVariant).toHaveLength(2);
    const size = group.hasVariant.find((entry: { url: string }) =>
      entry.url.endsWith("/basmati-reis-5kg"),
    );
    expect(size).toMatchObject({
      "@type": "Product",
      name: "Basmati-Reis (5kg)",
      sku: "RF-00042",
      weight: { value: 5, unitCode: "KGM" },
    });
    expect(size.offers).toMatchObject({
      priceCurrency: "EUR",
      price: "19.99",
      availability: "https://schema.org/InStock",
    });
  });

  test("pages of one visitor are not for the index; the home page is", async ({
    page,
  }) => {
    await page.goto("/en/cart");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    await page.goto("/en");
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(
      page.locator('head meta[property="og:image"]'),
    ).toHaveAttribute("content", /radhe-social-1200x630\.jpg$/);
    const manifest = await page.request.get("/manifest.webmanifest");
    // The shop's name to its customers (owner, 2026-12-25).
    expect((await manifest.json()).name).toBe("Radhe");
  });
});

test.describe("the pages the footer got on 2026-12-24", () => {
  test("About us presents the shop, with the figures and details of the settings", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    await page.goto("/en/about-us");
    await expect(page).toHaveTitle("About us | Radhe");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Authentic Indian groceries, delivered across Germany",
      }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    for (const name of [
      "Who we are",
      "Our mission",
      "What we stand for",
      "Our commitment to you",
      "How to reach us",
      "Questions about Radhe",
    ]) {
      await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
    }
    const main = page.getByRole("main");
    // The delivery time, the amount that frees delivery and the days for
    // a return are the settings', not the page's.
    await expect(
      main.getByText(
        "We deliver to every address in Germany. Orders usually arrive within 2 to 4 working days. Free delivery from €50.00.",
      ),
    ).toBeVisible();
    await expect(main.getByText(/within 14 days of delivery/)).toBeVisible();
    const reach = page.getByRole("region", { name: "How to reach us" });
    await expect(
      reach.getByRole("link", { name: "info@radhefoods.de" }),
    ).toHaveAttribute("href", "mailto:info@radhefoods.de");
    await expect(
      reach.getByRole("link", { name: "+49 155 12345678" }),
    ).toHaveAttribute("href", "tel:+4915512345678");
    await expect(reach.locator("address")).toContainText("Hauptstraße 1");
    await expect(
      main.getByRole("link", { name: "Browse the range" }),
    ).toHaveAttribute("href", "/en/products");
    await expect(
      main.getByRole("link", { name: "Legal Guarantee" }),
    ).toHaveAttribute("href", "/en/legal/guarantee");

    // For the search and answer engines: the page, the company with its
    // profiles, and the questions as they stand on the page.
    const data = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((scripts) =>
        scripts.flatMap((script) => {
          const parsed = JSON.parse(script.textContent ?? "null");
          return Array.isArray(parsed) ? parsed : [parsed];
        }),
      );
    const about = data.find((entry) => entry["@type"] === "AboutPage");
    expect(about.url).toMatch(/\/en\/about-us$/);
    expect(about.mainEntity).toMatchObject({
      "@type": "Organization",
      name: "Radhe",
      alternateName: ["Radhe Foods", "RadheFoods"],
      email: "info@radhefoods.de",
      telephone: "+4915512345678",
    });
    expect(about.mainEntity.sameAs).toEqual([
      "https://www.instagram.com/radhefoods.de/",
      "https://www.facebook.com/profile.php?id=61594678580069",
      "https://x.com/radhefoods_de",
      "https://www.reddit.com/user/radhefoods/",
    ]);
    const faq = data.find((entry) => entry["@type"] === "FAQPage");
    expect(faq.mainEntity).toHaveLength(4);
    for (const { name, acceptedAnswer } of faq.mainEntity) {
      await expect(main.getByText(name, { exact: true })).toBeVisible();
      await expect(
        main.getByText(acceptedAnswer.text, { exact: true }),
      ).toBeVisible();
    }
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/en\/about-us$/,
    );

    await page.goto("/de/ueber-uns");
    await expect(page).toHaveTitle("Über uns | Radhe");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Authentische indische Lebensmittel, deutschlandweit geliefert",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("main").getByText("Kostenlose Lieferung ab 50,00 €.", {
        exact: false,
      }),
    ).toBeVisible();
    expect(missing).toEqual([]);
  });

  test("Withdraw from a contract sends the declaration to the shop and says when it arrived", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    await page.goto("/en/withdraw-from-contract");
    await expect(
      page.getByRole("heading", { level: 1, name: "Withdraw from a contract" }),
    ).toBeVisible();
    const main = page.getByRole("main");
    // The page of its own, apart from the text of the right of withdrawal,
    // which it links.
    await expect(
      main.getByRole("link", { name: "right of withdrawal", exact: true }),
    ).toHaveAttribute("href", "/en/legal/withdrawal");
    // One column with the form (owner, 2026-12-24, evening): the cards of
    // the other ways and the button that copied the text are gone. The
    // letter keeps its line, with the way to the postal address.
    await expect(
      main.getByRole("heading", { name: "Other ways to withdraw" }),
    ).toHaveCount(0);
    await expect(
      main.getByRole("link", { name: "To your orders" }),
    ).toHaveCount(0);
    await expect(
      main.getByRole("button", { name: "Copy the text instead" }),
    ).toHaveCount(0);
    await expect(main.getByRole("button")).toHaveText(["Confirm withdrawal"]);
    await expect(
      main.getByText("A letter is a valid withdrawal too."),
    ).toBeVisible();
    await expect(
      main.getByRole("link", { name: "imprint", exact: true }),
    ).toHaveAttribute("href", "/en/legal/imprint");
    // The form stands in the middle of the page.
    const card = await main
      .getByRole("region", { name: "Your withdrawal" })
      .boundingBox();
    const width = page.viewportSize()?.width ?? 0;
    if (!card) throw new Error("the form has no box");
    expect(Math.abs(card.x + card.width / 2 - width / 2)).toBeLessThan(8);
    expect(card.width).toBeLessThanOrEqual(640);
    // Said before the button is pressed: the button is the declaration.
    await expect(
      main.getByText(
        "With this button you declare your withdrawal. We confirm by email at once that it has arrived.",
      ),
    ).toBeVisible();
    // No field for a reason, and no link that opens an email program.
    await expect(main.getByRole("textbox")).toHaveCount(4);
    await expect(main.locator('a[href^="mailto:"]')).toHaveCount(0);

    const confirm = main.getByRole("button", { name: "Confirm withdrawal" });
    const name = main.getByRole("textbox", { name: "Full name" });
    const order = main.getByRole("textbox", { name: "Order number" });
    const email = main.getByRole("textbox", {
      name: "Email address of the order",
    });
    const goods = main.getByRole("textbox", {
      name: "Goods you withdraw from (optional)",
    });
    const declarations = async () =>
      (
        (await (
          await page.request.get(
            `${MOCK}/__mock/withdrawals?email=gita@example.com`,
          )
        ).json()) as { items: { name: string; items: string | null }[] }
      ).items;

    // Nothing is sent of an empty form: each field says what it misses,
    // and the first of them has the focus.
    await confirm.click();
    await expect(main.getByText("Please enter your name.")).toBeVisible();
    await expect(
      main.getByText("Please enter the number of your order."),
    ).toBeVisible();
    await expect(
      main.getByText("Please enter a valid email address."),
    ).toBeVisible();
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute("aria-invalid", "true");
    expect(await declarations()).toEqual([]);

    // A failure says plainly that nothing was received, and keeps every
    // word that was typed.
    await name.fill("Gita Patel");
    await order.fill("RF-1085");
    await email.fill("gita@example.com");
    await goods.fill("1 x Basmati Rice (5kg)");
    await page.route("**/v1/store/withdrawals", (route) => route.abort());
    await confirm.click();
    // Said in a live region that was in the page before the failure.
    const failed = main.locator('[role="alert"] [data-withdrawal-failed]');
    await expect(failed).toContainText("Your withdrawal was not received.");
    await expect(name).toHaveValue("Gita Patel");
    await expect(order).toHaveValue("RF-1085");
    await expect(email).toHaveValue("gita@example.com");
    await expect(goods).toHaveValue("1 x Basmati Rice (5kg)");
    expect(await declarations()).toEqual([]);

    // Sent again, it arrives: the page names the moment the API received
    // it, the message has the focus, and the form is gone.
    await page.unroute("**/v1/store/withdrawals");
    await confirm.click();
    const received = main.locator("[data-withdrawal-received]");
    await expect(received).toContainText(/^We received your withdrawal on /);
    await expect(received).toContainText(
      "A confirmation with a link to its status is on its way to your email address.",
    );
    await expect(main.locator(":focus")).toContainText(
      "We received your withdrawal on ",
    );
    await expect(main.getByRole("status")).toBeVisible();
    await expect(confirm).toHaveCount(0);
    expect(await declarations()).toMatchObject([
      { name: "Gita Patel", items: "1 x Basmati Rice (5kg)" },
    ]);

    await page.goto("/de/vertrag-widerrufen");
    await expect(
      page.getByRole("heading", { level: 1, name: "Vertrag widerrufen" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Widerruf bestätigen" }),
    ).toBeVisible();
    expect(missing).toEqual([]);
  });

  test("the withdrawal form notices a slip in the order number or the address, and a hint never stops the declaration", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    // What the form asks the API while it is filled in (2026-12-28).
    const checks: unknown[] = [];
    page.on("request", (sent) => {
      if (sent.url().endsWith("/v1/store/withdrawals/check")) {
        checks.push(sent.postDataJSON());
      }
    });
    await page.goto("/en/withdraw-from-contract");
    const main = page.getByRole("main");
    const confirm = main.getByRole("button", { name: "Confirm withdrawal" });
    const name = main.getByRole("textbox", { name: "Full name" });
    const order = main.getByRole("textbox", { name: "Order number" });
    const email = main.getByRole("textbox", {
      name: "Email address of the order",
    });
    const orderHint = main.locator('[data-withdrawal-hint="orderNumber"]');
    const emailHint = main.locator('[data-withdrawal-hint="email"]');
    const standing = main.getByText(
      "It is in your order confirmation, for example RF-1085.",
    );

    // Not on a key: the API is asked when the field is left.
    await order.pressSequentially("my order");
    expect(checks).toEqual([]);
    await order.blur();
    await expect(orderHint).toHaveText(
      "This does not look like an order number (for example RF-1084). You can still send your withdrawal.",
    );
    expect(checks).toEqual([{ orderNumber: "my order" }]);
    // A hint is no error, and the button stays as it is.
    await expect(order).not.toHaveAttribute("aria-invalid", "true");
    await expect(confirm).toBeEnabled();

    // Typed in again, what was said holds no more.
    await order.fill("RF-9999");
    await expect(orderHint).toHaveCount(0);
    await expect(standing).toBeVisible();
    await order.blur();
    await expect(orderHint).toHaveText(
      "We could not find an order with this number. Please check it. You can still send your withdrawal.",
    );

    // An order of the shop, as a customer writes its number: nothing.
    await order.fill("rf 1085");
    await order.blur();
    await expect.poll(() => checks.length).toBe(3);
    await expect(orderHint).toHaveCount(0);
    await expect(standing).toBeVisible();

    // Leaving the email field asks about both.
    await email.fill("gita@example.com");
    await email.blur();
    await expect(emailHint).toHaveText(
      "This email address does not belong to this order. Please use the address you ordered with. You can still send your withdrawal.",
    );
    expect(checks.at(-1)).toEqual({
      orderNumber: "rf 1085",
      email: "gita@example.com",
    });
    await expect(email).not.toHaveAttribute("aria-invalid", "true");
    await expect(confirm).toBeEnabled();
    // The answer names nothing of the order: no address, no goods.
    await expect(main.getByText("demo@radhefoods.de")).toHaveCount(0);

    // The address the order was placed with: nothing.
    await email.fill("demo@radhefoods.de");
    await email.blur();
    await expect.poll(() => checks.length).toBe(5);
    await expect(emailHint).toHaveCount(0);

    // A check that fails shows nothing, and the form goes on.
    await page.route("**/v1/store/withdrawals/check", (route) => route.abort());
    await order.fill("RF-9999");
    await order.blur();
    await expect.poll(() => checks.length).toBe(6);
    await expect(orderHint).toHaveCount(0);
    await expect(main.locator("[data-withdrawal-failed]")).toHaveCount(0);
    await page.unroute("**/v1/store/withdrawals/check");

    // With both hints on the page the declaration is sent as it stands,
    // and received like any other.
    await email.fill("gita@example.com");
    await email.blur();
    await expect(orderHint).toBeVisible();
    await name.fill("Gita Patel");
    await confirm.click();
    await expect(main.locator("[data-withdrawal-received]")).toContainText(
      /^We received your withdrawal on /,
    );
    const { items } = (await (
      await page.request.get(
        `${MOCK}/__mock/withdrawals?email=gita@example.com`,
      )
    ).json()) as { items: { name: string; orderNumber: string }[] };
    expect(items).toMatchObject([
      { name: "Gita Patel", orderNumber: "RF-9999" },
    ]);

    // The hints in German.
    await page.goto("/de/vertrag-widerrufen");
    const german = page.getByRole("main");
    await german
      .getByRole("textbox", { name: "Bestellnummer" })
      .fill("RF-9999");
    await german.getByRole("textbox", { name: "Bestellnummer" }).blur();
    await expect(
      german.locator('[data-withdrawal-hint="orderNumber"]'),
    ).toHaveText(
      "Wir konnten keine Bestellung mit dieser Nummer finden. Bitte prüfen Sie die Nummer. Sie können Ihren Widerruf trotzdem absenden.",
    );
    expect(missing).toEqual([]);
  });

  test("the link of the confirmation email shows the status of a withdrawal, and what follows a decision", async ({
    page,
    request,
  }) => {
    const missing = missingTexts(page);
    await request.post(`${MOCK}/v1/store/withdrawals`, {
      data: {
        name: "Gita Patel",
        orderNumber: "RF-1085",
        email: "gita@example.com",
        locale: "en",
      },
    });
    const [declared] = (
      (await (
        await request.get(`${MOCK}/__mock/withdrawals?email=gita@example.com`)
      ).json()) as { items: { id: string; token: string }[] }
    ).items;

    // The link of the email has no language; the token arrives unchanged.
    await page.goto(
      `/withdrawal/status?token=${encodeURIComponent(declared.token)}`,
    );
    await expect(page).toHaveURL(/\/en\/withdrawal\/status\?token=/);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Status of your withdrawal",
      }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const main = page.getByRole("main");
    await expect(main).toContainText("We are checking your withdrawal");
    await expect(main).toContainText("Gita Patel");
    await expect(main).toContainText("RF-1085");
    await expect(main).toContainText("The whole order");
    await expect(main.getByText(/^Received on /)).toBeVisible();
    // Not for search engines, and the token goes to no other site.
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute(
      "content",
      "no-referrer",
    );

    // The shop rejects it: the reason and its message stand on the page.
    await request.post(`${MOCK}/__mock/withdrawal`, {
      data: {
        id: declared.id,
        action: "reject",
        reason: "period_expired",
        note: "The goods arrived on 1 December.",
      },
    });
    await page.reload();
    await expect(main).toContainText("Your withdrawal was rejected");
    await expect(main).toContainText("The withdrawal period had ended.");
    await expect(main).toContainText("The goods arrived on 1 December.");
    expect(missing).toEqual([]);

    // A link that is not genuine, in German, and one without a token.
    await page.goto(
      "/de/withdrawal/status?token=w.not-a-token-of-the-shop-at-all",
    );
    await expect(page.getByText("Dieser Link ist nicht gültig.")).toBeVisible();
    await page.goto("/en/withdrawal/status");
    await expect(page.getByText("This link is not valid.")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "To the homepage" }),
    ).toBeVisible();
  });

  test("an earlier version of a legal page says that it is not the current one", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    // The terms of the mock stand at version 3.
    await page.goto("/en/legal/terms?version=2");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const main = page.getByRole("main");
    await expect(
      main.getByText(
        /^Valid from .+ to .+\. This is not the current version\.$/,
      ),
    ).toBeVisible();
    await expect(
      main.getByRole("link", { name: "Read the current version" }),
    ).toHaveAttribute("href", "/en/legal/terms");
    // An earlier version is not for search engines.
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );

    // The current page says nothing of the kind, with or without its number.
    for (const path of ["/en/legal/terms", "/en/legal/terms?version=3"]) {
      await page.goto(path);
      await expect(
        main.getByText("This is not the current version."),
      ).toHaveCount(0);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    }
    // A number that was never published does not exist.
    const response = await page.goto("/de/rechtliches/agb?version=9");
    expect(response?.status()).toBe(404);
    expect(missing).toEqual([]);
  });

  // Files of the shop with the details of the settings until 2027-01-01;
  // since then the texts of the panel alone.
  test("the legal guarantee and the accessibility statement are the texts of the panel", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    await page.goto("/en/legal/guarantee");
    await expect(
      page.getByRole("heading", { level: 1, name: "Legal Guarantee" }),
    ).toBeVisible();
    const main = page.getByRole("main");
    await expect(
      main.getByRole("heading", { level: 2, name: "Your rights" }),
    ).toBeVisible();
    await expect(
      main.getByText("The statutory rights for defects apply."),
    ).toBeVisible();
    await expect(main.getByText(/^Published on \d/)).toBeVisible();
    // Nothing of the file the page was.
    await expect(
      main.getByText(
        "Your claims become time-barred two years after the goods were delivered to you.",
      ),
    ).toHaveCount(0);
    await expect(main).not.toContainText("{{");
    await expect(main).not.toContainText("[[");
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);

    await page.goto("/de/rechtliches/barrierefreiheit");
    // The text brings its own first-level heading: it is the title.
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Erklärung zur Barrierefreiheit",
      }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(
      page.getByRole("heading", { level: 2, name: "Offene Punkte" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Barriere melden" }),
    ).toHaveCount(0);
    await expect(page.getByRole("main")).not.toContainText("{{");
    expect(missing).toEqual([]);
  });
});

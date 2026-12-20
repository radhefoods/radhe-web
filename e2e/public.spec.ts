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
    // the shop. The refund policy is a draft: it would answer 404 and has
    // no link.
    await expect(
      page
        .getByRole("contentinfo")
        .getByRole("navigation", { name: "Legal" })
        .getByRole("link"),
    ).toHaveText([
      "Terms and Conditions",
      "Right of withdrawal",
      "Shipping information",
      "Privacy",
      "Cookies",
      "Legal notice",
    ]);
  });

  test("the footer says how to reach Radhe Foods, and copies it", async ({
    page,
    context,
  }) => {
    const missing = missingTexts(page);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/en");
    const footer = page.getByRole("contentinfo");
    await expect(
      footer.getByRole("heading", { name: "Help and contact" }),
    ).toBeVisible();
    await expect(
      footer.getByRole("link", { name: "info@radhefoods.de" }),
    ).toHaveAttribute("href", "mailto:info@radhefoods.de");
    // The details are the admin's, read with the settings: the mock holds
    // invented ones, and none is written into the shop.
    await expect(
      footer.getByRole("link", { name: "+49 155 12345678" }),
    ).toHaveAttribute("href", "tel:+4915512345678");
    await expect(
      footer.getByText("Monday to Friday, 9:00 to 17:00"),
    ).toBeVisible();
    const address = "Radhe Foods, Hauptstraße 1, 67655 Kaiserslautern, Germany";
    await expect(footer.locator("#footer-address")).toHaveText(address);
    // The sample of the design said so under its invented details.
    await expect(footer.getByText("Example details")).toHaveCount(0);

    await footer.getByRole("button", { name: "Copy the address" }).click();
    await expect(
      footer.getByRole("status").filter({ hasText: "Copied" }),
    ).toHaveCount(1);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      address,
    );
    await footer
      .getByRole("button", { name: "Copy the email address" })
      .click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "info@radhefoods.de",
    );

    await page.goto("/de");
    await expect(
      footer.getByRole("heading", { name: "Hilfe und Kontakt" }),
    ).toBeVisible();
    await expect(
      footer.getByText("Montag bis Freitag, 9:00 bis 17:00 Uhr"),
    ).toBeVisible();
    await expect(footer.locator("#footer-address")).toHaveText(
      "Radhe Foods, Hauptstraße 1, 67655 Kaiserslautern, Deutschland",
    );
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
      .getByRole("list", { name: "Radhe Foods on social media" })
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
        "Radhe Foods on Instagram, opens in a new tab",
        "https://www.instagram.com/radhefoods.de/",
      ],
      [
        "Radhe Foods on Facebook, opens in a new tab",
        "https://www.facebook.com/profile.php?id=61594678580069",
      ],
      [
        "Radhe Foods on X (Twitter), opens in a new tab",
        "https://x.com/radhefoods_de",
      ],
      [
        "Radhe Foods on Reddit, opens in a new tab",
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
    // the pane: they stand in the line of the logo, at its right end.
    const logo = await footer
      .getByRole("img", { name: "Radhe Foods" })
      .boundingBox();
    const first = await profiles.first().boundingBox();
    const wide = (page.viewportSize()?.width ?? 0) >= 1280;
    if (logo && first) {
      if (wide) expect(first.y).toBeGreaterThan(logo.y + logo.height);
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
        .getByRole("list", { name: "Radhe Foods in den sozialen Medien" })
        .getByRole("link", {
          name: "Radhe Foods auf Reddit, öffnet in einem neuen Tab",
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

  test("the legal notice is a template with marked gaps until it is filled in", async ({
    page,
  }) => {
    await page.goto("/de/rechtliches/impressum");
    await expect(
      page.getByRole("heading", { level: 1, name: "Impressum" }),
    ).toBeVisible();
    await expect(
      page.getByText("Diese Seite ist noch nicht vollständig"),
    ).toBeVisible();
    await expect(page.locator("mark").first()).toContainText("[[");
    // The admin has published no legal notice yet: the page shows the
    // file of the shop, which search engines leave out while it has gaps.
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
  });

  test("a legal page shows the text the admin published, with what search engines need", async ({
    page,
  }) => {
    await page.goto("/de/rechtliches/versand");
    await expect(
      page.getByRole("heading", { level: 1, name: "Versandinformationen" }),
    ).toBeVisible();
    await expect(page.getByText(/^Version 2, veröffentlicht am/)).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Liefergebiet" }),
    ).toBeVisible();
    // HTML in the text is not rendered and cannot run.
    expect(await page.evaluate(() => "pasted" in (window as object))).toBe(
      false,
    );
    await expect(page.locator("main script:not([type])")).toHaveCount(0);

    // The title the admin wrote for search engines names the shop already.
    await expect(page).toHaveTitle("Versand | Radhe Foods");
    const head = page.locator("head");
    await expect(head.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "So liefert Radhe Foods Ihre Bestellung.",
    );
    await expect(head.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "http://localhost:3001/de/rechtliches/versand",
    );
    await expect(
      head.locator('link[rel="alternate"][hreflang="en"]'),
    ).toHaveAttribute("href", "http://localhost:3001/en/legal/shipping");
    await expect(head.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Versand | Radhe Foods",
    );
    await expect(head.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      "http://localhost:3001/de/rechtliches/versand",
    );
    await expect(head.locator('meta[name="robots"]')).toHaveCount(0);
    const data = JSON.parse(
      (await page
        .locator('main script[type="application/ld+json"]')
        .textContent()) ?? "{}",
    );
    expect(data).toMatchObject({
      "@type": "WebPage",
      url: "http://localhost:3001/de/rechtliches/versand",
      inLanguage: "de",
      dateModified: "2026-11-11T09:00:00.000Z",
    });
    // The text is in the language of the page: nothing to mark.
    await expect(page.locator("main [lang]")).toHaveCount(0);
  });

  test("a text written in one language is shown in the other too, marked as what it is", async ({
    page,
  }) => {
    await page.goto("/en/legal/shipping");
    await expect(
      page.getByRole("heading", { level: 1, name: "Shipping information" }),
    ).toBeVisible();
    await expect(page.getByText(/^Version 2, published on/)).toBeVisible();
    await expect(page.locator('main [lang="de"]')).toContainText(
      "Wir liefern innerhalb Deutschlands.",
    );
    await expect(page).toHaveTitle("Shipping | Radhe Foods");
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

  test("a legal page without a published text does not exist", async ({
    page,
  }) => {
    for (const path of [
      "/en/legal/refund-policy",
      "/de/rechtliches/rueckerstattung",
    ]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
    }
    await expect(
      page
        .getByRole("contentinfo")
        .getByRole("link", { name: /Rückerstattung/ }),
    ).toHaveCount(0);
  });

  test("the cookie page lists what the shop really stores", async ({
    page,
  }) => {
    await page.goto("/en/legal/cookies");
    const table = page.getByRole("table");
    await expect(table).toContainText("rf_customer_refresh");
    await expect(table).toContainText("rf.cart.v2");
    // No gaps here: this text describes facts of the shop.
    await expect(page.locator("mark")).toHaveCount(0);
  });
});

test.describe("all categories", () => {
  test("shows every parent category as a card of one size, without its sub-categories, in both languages", async ({
    page,
  }) => {
    await page.goto("/en/categories");
    await expect(page).toHaveTitle(/All categories/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "All categories",
    );
    const main = page.getByRole("main");
    // A card is one link: its name, its tagline, its count.
    const rice = main.getByRole("link", { name: /^Rice.*products$/ });
    await expect(rice).toHaveAttribute("href", "/en/category/rice");
    // The rice category of the mock has a picture of its own; a category
    // without one shows its icon, never the picture of a product (owner,
    // 2026-12-13: every tile of one kind).
    await expect(rice.locator("img")).toHaveAttribute(
      "src",
      /\/media\/categories\//,
    );
    const spices = main.getByRole("link", { name: /^Spices.*products$/ });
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
        const pill = [...link.querySelectorAll("span")]
          .filter((span) => /^\d+ products?$/.test(span.textContent ?? ""))
          .at(-1)!
          .getBoundingClientRect();
        return {
          top: Math.round(card.top),
          height: card.height,
          tileWidth: tile.width,
          tileHeight: tile.height,
          tileBottom: tile.bottom,
          pillTop: pill.top,
        };
      }),
    );
    const spread = (values: number[]) =>
      Math.max(...values) - Math.min(...values);
    expect(spread(boxes.map((box) => box.tileWidth))).toBeLessThanOrEqual(1);
    expect(spread(boxes.map((box) => box.tileHeight))).toBeLessThanOrEqual(1);
    const line = boxes.filter((box) => box.top === boxes[0].top);
    expect(line.length).toBeGreaterThan(1);
    expect(spread(line.map((box) => box.height))).toBeLessThanOrEqual(1);
    // The count stands under the picture, never on it (the admin's
    // pictures carry the category's name along their upper edge), and the
    // counts of a line stand on one line.
    for (const box of boxes) {
      expect(box.pillTop).toBeGreaterThanOrEqual(box.tileBottom);
    }
    expect(spread(line.map((box) => box.pillTop))).toBeLessThanOrEqual(1);

    await expect(page.locator('link[hreflang="de"]')).toHaveAttribute(
      "href",
      "http://localhost:3001/de/kategorien",
    );

    await page.goto("/de/kategorien");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Alle Kategorien",
    );
    await expect(
      page.getByRole("main").getByRole("link", { name: /^Reis.*Produkte$/ }),
    ).toHaveAttribute("href", "/de/kategorie/reis");
    await expect(
      page.getByRole("main").getByText(`${count} Kategorien`, { exact: true }),
    ).toBeVisible();
  });
});

test.describe("questions and answers", () => {
  test("lists the published questions under their headings, with the answers folded", async ({
    page,
  }) => {
    await page.goto("/en/faq");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Questions and answers",
    );
    // The visible groups in the admin's order, the questions without a
    // group last; the hidden "Wholesale" group and the draft stay out.
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 2 })).toHaveText([
      "Orders",
      "Delivery",
      "Returns",
      "Other questions",
    ]);
    await expect(main.getByRole("heading", { level: 3 })).toHaveCount(7);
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
    // The structured data carries the answers as plain words.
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
    await expect(main.getByRole("heading", { level: 2 })).toHaveText([
      "Bestellungen",
      "Lieferung",
      "Rücksendungen",
      "Weitere Fragen",
    ]);
    await expect(
      page.getByText("Do you have a shop in Frankfurt?"),
    ).toBeVisible();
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

test.describe("the cookie notice", () => {
  // The other tests start with the notice already read.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("says once that only necessary storage is used", async ({ page }) => {
    await page.goto("/en");
    const notice = page.getByRole("complementary", { name: "Cookie notice" });
    await expect(notice).toContainText("No tracking, no advertising.");
    await expect(notice.getByRole("link", { name: "Details" })).toHaveAttribute(
      "href",
      "/en/legal/cookies",
    );
    await notice.getByRole("button", { name: "OK" }).click();
    await expect(notice).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(notice).toHaveCount(0);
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
      "http://localhost:3001/en/legal/shipping",
      "http://localhost:3001/de/rechtliches/widerruf",
      "http://localhost:3001/de/rechtliches/cookies",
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
    // A legal page carries the day its version was published; one without
    // a published text is not listed (the refund policy, the legal notice).
    expect(xml).toContain("<lastmod>2026-11-11T09:00:00.000Z</lastmod>");
    expect(xml).not.toContain("refund-policy");
    expect(xml).not.toContain("/rechtliches/impressum");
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
    expect((await manifest.json()).name).toBe("Radhe Foods");
  });
});

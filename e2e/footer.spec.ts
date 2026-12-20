import { expect, test, type APIRequestContext } from "@playwright/test";
import { MOCK, missingTexts } from "./helpers";

// The contact details and the profiles of the footer are the admin's
// (footer.md): the shop reads them with the settings and holds no value of
// its own. A change in the panel shows by itself, a detail the company
// does not state has no row, and settings without a footer show neither
// the column nor the buttons.
//
// The shop keeps the settings on its server for five minutes. `next dev`
// reads them afresh for a page that is asked for the way a hard reload
// asks (`Cache-Control: no-cache`), so every page of this spec is opened
// that way and shows the footer as the mock has it. Run this spec against
// `next dev`.

// The first visit of a page compiles it in `next dev`.
test.describe.configure({ timeout: 180_000 });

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
// each language the same way, so that the settings the server keeps for
// the next five minutes are the ones of the start.
test.afterAll(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
  for (const home of ["/en", "/de"]) {
    await request.get(home, { headers: { "cache-control": "no-cache" } });
  }
});

/** The footer as the admin would set it in the panel. */
const keep = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${MOCK}/__mock/footer`, { data });

test.describe("the footer shows what the admin keeps in the panel", () => {
  test("a change of the details and the profiles shows by itself", async ({
    page,
    request,
  }) => {
    const missing = missingTexts(page);
    await keep(request, {
      company: {
        name: "Radhe Foods GmbH",
        email: "hello@radhefoods.de",
        phone: "(0631) 123-45",
        addressLines: ["Marktplatz 5", "55116 Mainz"],
      },
      openingDays: { en: "Every day", de: "Täglich" },
      openingHours: { en: "8:00 to 20:00", de: "8:00 bis 20:00 Uhr" },
      // Another order, and one profile switched off.
      socialLinks: [
        { network: "reddit", url: "https://www.reddit.com/r/radhe/" },
        {
          network: "x",
          url: "https://x.com/radhefoods_de",
          isActive: false,
        },
        { network: "instagram", url: "https://www.instagram.com/radhe/" },
      ],
    });
    await page.goto("/en");
    const footer = page.getByRole("contentinfo");
    await expect(
      footer.getByRole("link", { name: "hello@radhefoods.de" }),
    ).toHaveAttribute("href", "mailto:hello@radhefoods.de");
    // The number as it is printed; the link dials its digits.
    await expect(
      footer.getByRole("link", { name: "(0631) 123-45" }),
    ).toHaveAttribute("href", "tel:063112345");
    await expect(footer.locator("#footer-hours")).toHaveText(
      "Every day, 8:00 to 20:00",
    );
    await expect(footer.locator("#footer-address")).toHaveText(
      "Radhe Foods GmbH, Marktplatz 5, 55116 Mainz, Germany",
    );
    // Nothing of the details before the change is left.
    await expect(footer).not.toContainText("Hauptstraße");
    await expect(footer).not.toContainText("info@radhefoods.de");

    const profiles = footer
      .getByRole("list", { name: "Radhe Foods on social media" })
      .getByRole("link");
    expect(
      await profiles.evaluateAll((links) =>
        links.map((a) => [
          a.getAttribute("aria-label"),
          (a as HTMLAnchorElement).href,
        ]),
      ),
    ).toEqual([
      [
        "Radhe Foods on Reddit, opens in a new tab",
        "https://www.reddit.com/r/radhe/",
      ],
      [
        "Radhe Foods on Instagram, opens in a new tab",
        "https://www.instagram.com/radhe/",
      ],
    ]);

    await page.goto("/de");
    await expect(footer.locator("#footer-hours")).toHaveText(
      "Täglich, 8:00 bis 20:00 Uhr",
    );
    await expect(footer.locator("#footer-address")).toHaveText(
      "Radhe Foods GmbH, Marktplatz 5, 55116 Mainz, Deutschland",
    );
    expect(missing).toEqual([]);
  });

  test("a detail the company does not state has no row", async ({
    page,
    request,
  }) => {
    await keep(request, {
      company: { phone: null },
      openingDays: null,
      openingHours: null,
    });
    await page.goto("/en");
    const footer = page.getByRole("contentinfo");
    await expect(
      footer.getByRole("heading", { name: "Help and contact" }),
    ).toBeVisible();
    await expect(footer.locator("#footer-email")).toBeVisible();
    await expect(footer.locator("#footer-address")).toBeVisible();
    await expect(footer.locator("#footer-phone")).toHaveCount(0);
    await expect(footer.getByText("Phone", { exact: true })).toHaveCount(0);
    await expect(footer.locator("#footer-hours")).toHaveCount(0);
    await expect(footer.getByText("Opening hours")).toHaveCount(0);

    // The days alone, without hours: one row with the days.
    await keep(request, { openingDays: { en: "Monday to Friday" } });
    await page.goto("/en");
    await expect(footer.locator("#footer-hours")).toHaveText(
      "Monday to Friday",
    );
  });

  test("a profile of a site the shop has no mark for is left out", async ({
    page,
    request,
  }) => {
    await keep(request, {
      socialLinks: [
        { network: "tiktok", url: "https://www.tiktok.com/@radhe" },
        { network: "facebook", url: "https://www.facebook.com/radhe" },
      ],
    });
    await page.goto("/en");
    const profiles = page
      .getByRole("contentinfo")
      .getByRole("list", { name: "Radhe Foods on social media" })
      .getByRole("link");
    await expect(profiles).toHaveCount(1);
    await expect(profiles).toHaveAttribute(
      "href",
      "https://www.facebook.com/radhe",
    );
  });

  const nothing: [string, Record<string, unknown>][] = [
    [
      "nothing stated in the panel",
      {
        company: { email: null, phone: null, addressLines: [] },
        openingDays: null,
        openingHours: null,
        socialLinks: [],
      },
    ],
    ["settings that carry no footer", { answered: false }],
  ];
  for (const [name, state] of nothing) {
    test(`with ${name}, neither the column nor the buttons show`, async ({
      page,
      request,
    }) => {
      const missing = missingTexts(page);
      await keep(request, state);
      await page.goto("/en");
      const footer = page.getByRole("contentinfo");
      // The rest of the footer stands.
      await expect(footer.getByRole("link", { name: "FAQ" })).toBeVisible();
      await expect(
        footer.getByRole("heading", { name: "Help and contact" }),
      ).toHaveCount(0);
      await expect(footer.locator("#footer-email")).toHaveCount(0);
      await expect(footer.locator("#footer-address")).toHaveCount(0);
      await expect(
        footer.getByRole("list", { name: "Radhe Foods on social media" }),
      ).toHaveCount(0);
      // No value of an earlier day stands in.
      await expect(footer).not.toContainText("Kaiserslautern");
      await expect(footer).not.toContainText("@radhefoods.de");
      expect(missing).toEqual([]);
    });
  }
});

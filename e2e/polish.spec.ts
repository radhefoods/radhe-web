import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  cartControl,
  createAccount,
  discountCode,
  MOCK,
  openCheckoutPage,
} from "./helpers";

const DEMO = "demo@radhefoods.de";

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
});

/** Signs the browser in through the API; the account is created when new. */
async function signIn(page: Page, email = DEMO) {
  await createAccount(page.request, { email });
}

test.describe("a change of the cart that fails", () => {
  test("is explained where the product was added, not only in the cart", async ({
    page,
  }) => {
    // A visitor's cart holds at most 100 different pack sizes.
    const full = Array.from({ length: 100 }, (_, index) => ({
      variantId: index.toString(16).padStart(24, "a"),
      quantity: 1,
    }));
    await page.addInitScript((cart) => {
      window.localStorage.setItem("rf.cart.v2", JSON.stringify(cart));
    }, full);
    await page.goto("/en/products");
    // The count of the cart shows once the page is alive: only then a tap counts.
    await expect(cartControl(page, /100 items/).first()).toBeVisible();
    await page
      .getByRole("button", { name: "Add to cart: Chakki Atta (5kg)" })
      .click();
    const message = page.getByRole("alert").filter({ hasText: "cart is full" });
    await expect(message).toBeVisible();
    await message.getByRole("button", { name: "Close" }).click();
    await expect(message).toHaveCount(0);
  });
});

test.describe("while the next page is on its way", () => {
  test("a line at the top shows that the tap was understood", async ({
    page,
  }) => {
    await page.goto("/en");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // A slow connection: the next page takes a second.
    await page.route(/\/en\/about-us/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      await route.continue();
    });
    await page
      .getByRole("contentinfo")
      .getByRole("link", { name: "About Radhe", exact: true })
      .click();
    await expect(page.locator(".nav-progress")).toBeVisible();
    await expect(page).toHaveURL(/\/en\/about-us$/);
    await expect(page.locator(".nav-progress")).toHaveCount(0);
  });
});

test.describe("the cookie banner", () => {
  test("is part of the page the server sends, not added by scripts", async ({
    request,
  }) => {
    const html = await (await request.get("/en")).text();
    const markup = html.replace(/<script[\s\S]*?<\/script>/g, "");
    expect(markup).toContain("data-cookie-banner");
    expect(markup).toContain("Your privacy matters to us");
    expect(markup).toContain(">Accept<");
    expect(markup).toContain(">Decline<");
    expect(markup).toContain(">Customise<");
  });

  test("is never drawn for a visitor whose choice is kept", async ({
    page,
  }) => {
    // The default state of these tests: the choice was made before.
    const seen: boolean[] = [];
    await page.exposeFunction("noticeSeen", (visible: boolean) => {
      seen.push(visible);
    });
    await page.addInitScript(() => {
      // Looks at every frame until the page has settled.
      const look = () => {
        const notice = document.querySelector(".cookie-consent");
        if (notice && getComputedStyle(notice).display !== "none") {
          void (
            window as unknown as { noticeSeen: (v: boolean) => void }
          ).noticeSeen(true);
        }
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.goto("/en");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(500);
    expect(seen).toEqual([]);
  });
});

test.describe("on a phone", () => {
  test("the menu opens, lists the categories, and gives focus back", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "The menu button exists on small screens only.");
    await page.goto("/en");
    const button = page.getByRole("button", { name: "Menu" });
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await button.click();
    const menu = page.getByRole("dialog", { name: "Categories" });
    // The groups of the bar of wide screens, each naming its categories;
    // a category that is the only one of its group is a row of its own.
    const staples = menu.getByRole("button", { name: /^Rice, Flour & Dal/ });
    await expect(staples).toHaveAttribute("aria-expanded", "false");
    await expect(staples).toContainText(
      "Rice \u00b7 Flour \u00b7 Pulses & Lentils \u00b7 Ghee & Dairy",
    );
    await expect(
      menu.getByRole("link", { name: "Spices", exact: true }),
    ).toBeVisible();
    // While the panel is open, the page behind it is hidden from assistive
    // technology, the button included: look at the element itself.
    await expect(page.locator('button[aria-label="Menu"]')).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await menu.getByRole("button", { name: "Close" }).click();
    await expect(menu).toHaveCount(0);
    await expect(button).toBeFocused();

    await button.click();
    // Nothing but categories: no "all products", offers or "how it works".
    await expect(
      menu.getByRole("link", { name: /all products|offers|how it works/i }),
    ).toHaveCount(0);
    // A group folds out its categories, each with its sub-categories.
    const rice = menu.getByRole("link", { name: "Rice", exact: true });
    await expect(rice).toBeHidden();
    await staples.click();
    await expect(staples).toHaveAttribute("aria-expanded", "true");
    await expect(rice).toHaveAttribute("href", "/en/category/rice");
    await expect(rice).toBeVisible();
    await expect(
      menu
        .getByRole("list", { name: "Subcategories of Rice" })
        .getByRole("link", { name: "Basmati Rice" }),
    ).toBeVisible();
    await expect(
      menu.getByRole("link", { name: "Pulses & Lentils" }),
    ).toBeVisible();
    // A parent folds out its sub-categories; its own name leads to its page.
    const fold = menu.getByRole("button", { name: "Subcategories of Spices" });
    await expect(fold).toHaveAttribute("aria-expanded", "false");
    await expect(
      menu.getByRole("link", { name: "Masala Blends" }),
    ).toBeHidden();
    await fold.click();
    await expect(fold).toHaveAttribute("aria-expanded", "true");
    await menu.getByRole("link", { name: "Masala Blends" }).click();
    await expect(page).toHaveURL(/\/en\/category\/masala-blends$/);
    await expect(menu).toHaveCount(0);

    await page.getByRole("button", { name: "Menu" }).click();
    await menu.getByRole("link", { name: "Spices", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/category\/spices$/);
    await expect(menu).toHaveCount(0);

    // On the page of a category, its group is the open one.
    await page.goto("/en/category/basmati-rice");
    await page.getByRole("button", { name: "Menu" }).click();
    await expect(staples).toHaveAttribute("aria-expanded", "true");
    await expect(
      menu.getByRole("link", { name: "Basmati Rice" }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("the tab bar shows that a customer is signed in", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "The tab bar exists on small screens only.");
    const bar = page.getByRole("navigation", { name: "Quick navigation" });
    const dot = bar.locator("[data-account-dot]");

    await page.goto("/en");
    await expect(bar).toBeVisible();
    await expect(dot).toHaveCount(0);

    await signIn(page);
    await page.goto("/en/account");
    await expect(
      page.getByRole("heading", { level: 1, name: "Hello Priya" }),
    ).toBeVisible();
    await expect(dot).toHaveCount(1);
  });

  test("the header carries the heart of the wishlist for everyone and leads to it", async ({
    page,
  }) => {
    await page.goto("/en");
    const wishlist = page
      .getByRole("banner")
      .getByRole("link", { name: "Wishlist, empty" });
    await expect(wishlist).toBeVisible();
    await wishlist.click();
    await expect(page).toHaveURL(/\/en\/wishlist$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Your wishlist" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Nothing saved yet" }),
    ).toBeVisible();
  });
});

test.describe("a field the browser fills in", () => {
  test("keeps the colours of the shop: the change to the browser's own is made to wait", async ({
    page,
  }) => {
    // The browser of this suite (the headless shell) has no autofill, so a
    // field cannot be filled in here. The rule itself is looked at: it must
    // reach the page, and hold background and text colour back by a delay
    // (reduced motion shortens every duration, not a delay).
    await page.goto("/en");
    const rules = await page.evaluate(() => {
      const found: { selector: string; property: string; delay: string }[] = [];
      const walk = (list: CSSRuleList) => {
        for (const rule of list) {
          if (rule instanceof CSSStyleRule) {
            if (rule.selectorText.includes("autofill"))
              found.push({
                selector: rule.selectorText,
                property: rule.style.transitionProperty,
                delay: rule.style.transitionDelay,
              });
          } else if ("cssRules" in rule) {
            walk((rule as CSSGroupingRule).cssRules);
          }
        }
      };
      for (const sheet of document.styleSheets) walk(sheet.cssRules);
      return found;
    });
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) {
      expect(rule.selector).toMatch(/input/);
      expect(rule.property.split(", ")).toEqual(["background-color", "color"]);
      for (const delay of rule.delay.split(", "))
        expect(parseFloat(delay)).toBeGreaterThan(1_000_000);
    }
  });

  test("a refused field is red by a shadow, so the red follows the field while the browser's value stands in it", async ({
    page,
  }) => {
    await page.goto("/en/sign-in");
    const email = page.getByRole("main").getByLabel("Email address");
    const atRest = await email.evaluate(
      (input) => getComputedStyle(input).backgroundColor,
    );
    await page
      .getByRole("main")
      .getByRole("button", { name: "Sign in", exact: true })
      .click();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    // Away from the field: with the focus it is a little whiter.
    await page.mouse.click(5, 5);
    await expect
      .poll(() => email.evaluate((input) => getComputedStyle(input).boxShadow))
      .toMatch(
        /rgb\(253, 236, 231\)[^,]* inset|inset[^,]*rgb\(253, 236, 231\)/,
      );
    expect(
      await email.evaluate((input) => getComputedStyle(input).backgroundColor),
    ).toBe(atRest);
  });
});

// The owner, 2026-12-24: every field shows the focus as the search field
// of the header does, with one leaf line along its edge and nothing
// around it. The line is the outline, drawn inside the edge over the
// border (`globals.css`).
test.describe("a field with the focus", () => {
  const LEAF = "rgb(21, 122, 75)";
  const RED = "rgb(191, 60, 29)";

  const look = (field: Locator) =>
    field.evaluate((element) => {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      return {
        line: `${style.outlineWidth} ${style.outlineStyle} ${style.outlineColor}`,
        offset: style.outlineOffset,
        // To a tenth of a pixel: a field that eases open ends a hair short.
        size: `${box.width.toFixed(1)} x ${box.height.toFixed(1)}`,
        shadow: style.boxShadow,
      };
    });

  /** Clicks into the field, as a customer does, and reads the line. */
  async function expectOneLine(field: Locator, colour = LEAF) {
    await field.blur();
    const atRest = await look(field);
    await field.click();
    await expect(field).toBeFocused();
    // The colour fades in.
    await expect
      .poll(async () => (await look(field)).line)
      .toBe(`2px solid ${colour}`);
    const focused = await look(field);
    // Inside the edge: over the border, not around it.
    expect(focused.offset).toBe("-2px");
    // Nothing moves.
    expect(focused.size).toBe(atRest.size);
    // No ring and no glow: no shadow that spreads around the field.
    expect(focused.shadow).not.toMatch(/0px 0px 0px [1-9][\d.]*px(?! inset)/);
  }

  test("is marked by one leaf line along its edge, red when it was refused, and nothing around it", async ({
    page,
  }) => {
    // The shared field, with an icon and with the eye of a password.
    await page.goto("/en/sign-in");
    const main = page.getByRole("main");
    await expectOneLine(main.getByLabel("Email address"));
    await expectOneLine(main.getByLabel("Password", { exact: true }));
    // Refused: the line is red while the field has the focus.
    await main.getByRole("button", { name: "Sign in", exact: true }).click();
    const refused = main.getByLabel("Email address");
    await expect(refused).toHaveAttribute("aria-invalid", "true");
    await expectOneLine(refused, RED);

    // A textarea, and the search field of the blog, which has no border.
    await page.goto("/en/withdraw-from-contract");
    await expectOneLine(
      page.getByRole("textbox", { name: "Goods you withdraw from (optional)" }),
    );
    await page.goto("/en/blog");
    await expectOneLine(page.getByRole("main").getByRole("searchbox"));
  });

  test("of the checkout page and of the account is marked the same way", async ({
    page,
  }) => {
    const response = await page.request.get(
      `${MOCK}/v1/store/products/chakki-atta-5kg`,
    );
    const { variantId } = (await response.json()).product;
    await page.addInitScript(
      (cart) => {
        window.localStorage.setItem("rf.cart.v2", JSON.stringify(cart));
      },
      [{ variantId, quantity: 1 }],
    );
    // The fields of the checkout page's summary: the code (which left
    // the cart on 2027-01-02, owner) and the note (on the checkout page
    // since 2026-12-30). The small field of the code is read as it stands
    // after the tap that opened it: with the focus.
    await openCheckoutPage(page);
    const code = await discountCode(page);
    await code.focus();
    await expect
      .poll(async () => (await look(code)).line)
      .toBe(`2px solid ${LEAF}`);
    expect((await look(code)).offset).toBe("-2px");
    // The note, a textarea.
    await page
      .getByRole("button", { name: "Add a note to your order" })
      .click();
    await expectOneLine(page.getByLabel("Note for Radhe (optional)"));

    // A select.
    await signIn(page);
    await page.goto("/en/account/profile");
    const language = page.locator("#profile-language");
    await expect(language).toBeVisible();
    await language.focus();
    await expect
      .poll(async () => (await look(language)).line)
      .toBe(`2px solid ${LEAF}`);
    expect((await look(language)).offset).toBe("-2px");
  });

  test("of the newsletter is marked on its pill, by the same line and no ring", async ({
    page,
  }) => {
    await page.goto("/en");
    // By its id: the copy button of "Support" is named after the email
    // address too.
    const field = page.locator("#newsletter-email");
    const pill = field.locator("xpath=..");
    await field.click();
    await expect
      .poll(async () => (await look(pill)).shadow)
      .toContain(`${LEAF} 0px 0px 0px 2px inset`);
    expect((await look(pill)).shadow).not.toMatch(
      /0px 0px 0px [1-9][\d.]*px(?! inset)/,
    );
    // The input itself draws nothing: the pill is its edge.
    expect((await look(field)).line).toContain("none");
  });
});

test.describe("the delivery fee", () => {
  test("is listed in steps that do not overlap, in German too", async ({
    page,
  }) => {
    await page.goto("/de/lieferung-und-zahlung");
    const fees = page.getByRole("table");
    await expect(fees).toContainText("unter 50,00 €");
    await expect(fees).toContainText("ab 50,00 €");
    await expect(fees).not.toContainText("ab 0,00 €");
  });
});

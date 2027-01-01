import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  MOCK,
  createAccount,
  discountCode,
  orderButton,
  payOnCheckoutPage,
  settled,
  signedInMark,
  toCheckoutPage,
  wayOn,
} from "./helpers";

const DEMO = "demo@radhefoods.de";

// Every kind of page is checked by axe against WCAG 2.2 A and AA and its
// best-practice rules, on a wide screen and on a phone. An automatic check
// finds roughly the mechanical half of all barriers (names, roles,
// contrast, structure); the keyboard tests below cover a part of the rest.

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
});

/**
 * Signs the browser in through the API; the account is created when new.
 * The browser gets the mark that it signed in before: without it the shop
 * asks for the session on the pages of the account only.
 */
async function signIn(page: Page, email = DEMO) {
  await createAccount(page.request, { email });
  await signedInMark(page);
}

async function expectNoBarriers(page: Page) {
  // From the top of the page: further down, the header that stays at the
  // top of the window lies over whatever has scrolled under it, and axe
  // counts a button under one of its controls as a target that is too
  // small.
  await page.evaluate(() => window.scrollTo(0, 0));
  await settled(page);
  const { violations } = await new AxeBuilder({ page })
    .withTags([
      "wcag2a",
      "wcag2aa",
      "wcag21a",
      "wcag21aa",
      "wcag22aa",
      "best-practice",
    ])
    .analyze();
  const found = violations.map(
    (violation) =>
      `${violation.id} (${violation.impact}): ${violation.help}\n` +
      violation.nodes
        .slice(0, 4)
        .map(
          (node) =>
            `    ${node.target.join(" ")}\n      ${(node.failureSummary ?? "").replace(/\s+/g, " ")}`,
        )
        .join("\n"),
  );
  expect(found, `${page.url()}\n${found.join("\n")}`).toEqual([]);
}

/** Opens a page and waits until its headline is there. */
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

test.describe("public pages have no barriers axe can find", () => {
  for (const path of [
    "/en",
    "/de",
    "/en/products",
    "/de/produkte?q=reis&sort=price_asc",
    "/en/products?q=nothing-like-this",
    "/en/category/rice",
    "/en/products?brand=MDH&brand=Amul&sort=price_asc",
    "/de/produkte?brand=MDH&storageType=chilled",
    "/en/products/basmati-rice-5kg",
    "/de/produkte/basmati-reis-5kg",
    "/en/cart",
    "/en/wishlist",
    "/en/sign-in",
    "/de/anmelden",
    "/en/sign-up",
    "/de/registrieren",
    "/en/forgot-password",
    "/en/reset-password?token=0123456789abcdefghijklmnopqrstuvwxyzABCDEFG",
    "/de/reset-password",
    "/de/so-funktionierts",
    "/en/categories",
    "/en/faq",
    "/de/blog",
    "/en/blog/the-perfect-dal",
    "/en/blog/category/recipes",
    "/en/blog/tag/spices",
    "/en/delivery-and-payment",
    "/en/legal/terms",
    // A German text on the English page: its language is named.
    "/en/legal/withdrawal",
    "/de/rechtliches/impressum",
    "/en/legal/cookies",
    "/en/about-us",
    "/de/ueber-uns",
    "/en/withdraw-from-contract",
    "/de/vertrag-widerrufen",
    "/en/legal/guarantee",
    "/de/rechtliches/barrierefreiheit",
    // An earlier version of a legal text, with its note.
    "/en/legal/terms?version=2",
    // The pages behind the links of two emails: the button of the
    // newsletter confirmation, and a status link that is not genuine.
    "/en/newsletter/confirm?token=c.0123456789abcdefghijklmnopqrstuvwxyz",
    "/de/withdrawal/status",
    "/en/this-page-does-not-exist",
    "/en/styleguide",
  ]) {
    test(path, async ({ page }) => {
      await open(page, path);
      await expectNoBarriers(page);
    });
  }

  test.describe("on a first visit", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("with the cookie banner, and with the cookie settings open", async ({
      page,
    }) => {
      await open(page, "/en");
      const banner = page.getByRole("complementary", {
        name: "Cookie consent",
      });
      await expect(banner).toBeVisible();
      await expectNoBarriers(page);
      await banner.getByRole("button", { name: "Manage preferences" }).click();
      await expect(
        page.getByRole("dialog", { name: "Cookie settings" }),
      ).toBeVisible();
      await expectNoBarriers(page);
    });
  });
});

test.describe("the cart, the way to the payment and the account have no barriers axe can find", () => {
  test("the cart with products, the checkout page with all it asks, and the page after the payment", async ({
    page,
  }) => {
    // Six scans of three pages: more than the usual time on a phone.
    test.slow();
    await signIn(page);
    await open(page, "/en/products");
    await page
      .getByRole("button", { name: "Add to cart: Chakki Atta (5kg)" })
      .click();
    await expect(
      page.getByRole("group", { name: "Quantity of Chakki Atta (5kg)" }),
    ).toBeVisible();
    await expectNoBarriers(page);

    // The wishlist with a saved product, as a customer.
    await page
      .getByRole("button", { name: "Save to wishlist: Chakki Atta (5kg)" })
      .click();
    await open(page, "/en/wishlist");
    await expect(
      page.getByRole("button", {
        name: "Remove from wishlist: Chakki Atta (5kg)",
      }),
    ).toBeVisible();
    await expectNoBarriers(page);

    await open(page, "/en/cart");
    await expect(
      page.getByRole("group", { name: "Quantity of Chakki Atta (5kg)" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Summary" })).toBeVisible();
    await expect(wayOn(page)).toBeEnabled();
    await expectNoBarriers(page);

    // The summary with the field of the code open, and a refusal.
    const code = await discountCode(page);
    await code.fill("nope");
    await page
      .getByRole("complementary", { name: "Summary" })
      .getByRole("button", { name: "Apply" })
      .click();
    await expect(page.getByText("This code does not exist.")).toBeVisible();
    await expectNoBarriers(page);

    // The cart with its notice that nothing was charged.
    await open(page, "/en/cart?checkout=cancelled");
    await expect(
      page.getByText("You have not been charged. Your cart is as you left it."),
    ).toBeVisible();
    await expectNoBarriers(page);

    // The checkout page as it opens (the payment fields are a stand-in
    // for Stripe's, which Stripe draws in frames of its own).
    await toCheckoutPage(page);
    await settled(page);
    await expectNoBarriers(page);

    // With everything open: the fields marked after a click on the
    // button, a billing address of its own, and the note.
    await page
      .getByRole("checkbox", {
        name: "Billing address is the same as shipping address",
      })
      .uncheck();
    await page
      .getByRole("button", { name: "Add a note to your order" })
      .click();
    await expect(page.getByLabel("Note for Radhe (optional)")).toBeVisible();
    await orderButton(page).click();
    await expect(
      page.getByText("Please check the marked fields."),
    ).toBeVisible();
    await settled(page);
    await expectNoBarriers(page);
    await page
      .getByRole("checkbox", {
        name: "Billing address is the same as shipping address",
      })
      .check();

    // The page after the payment: the thanks.
    await payOnCheckoutPage(page);
    await expectNoBarriers(page);
  });

  test("a visitor's cart, with the sign-in and the way on as a guest", async ({
    page,
  }) => {
    await open(page, "/en/products");
    await page
      .getByRole("button", { name: "Add to cart: Chakki Atta (5kg)" })
      .click();
    await open(page, "/en/cart");
    await expect(wayOn(page, "guest")).toBeEnabled();
    await expectNoBarriers(page);
  });

  for (const path of [
    // The page the customer comes back to, without a checkout to show.
    "/en/checkout/complete",
    "/de/checkout/complete?checkout=abc&token=def",
  ]) {
    test(path, async ({ page }) => {
      await open(page, path);
      await expect(
        page.getByRole("main").getByRole("link").first(),
      ).toBeVisible();
      await expectNoBarriers(page);
    });
  }

  for (const path of [
    "/en/account",
    "/en/account/orders",
    "/en/account/orders/RF-1086",
    "/en/account/orders/RF-1086?payment=cancelled",
    "/en/account/orders/RF-1090",
    "/de/konto/bestellungen/RF-1087",
    "/en/account/orders/RF-1085/return",
    "/en/account/invoices",
    "/en/account/addresses",
    "/en/account/profile",
  ]) {
    test(path, async ({ page }) => {
      await signIn(page);
      await open(page, path);
      // The account is read in the browser: wait for what the API answers.
      await expect(page.locator("[aria-busy='true']")).toHaveCount(0);
      await expectNoBarriers(page);
    });
  }
});

test.describe("with the keyboard", () => {
  test("the first stop is the link that skips to the content", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "A phone has no Tab key.");
    await open(page, "/en/products");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main$/);
  });

  test("a product gets into the cart and its quantity changes", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "A phone has no Tab key.");
    await open(page, "/en/products/basmati-rice-5kg");
    const add = page
      .getByRole("main")
      .getByRole("button", { name: "Add to cart: Basmati Rice (5kg)" })
      .first();
    await add.focus();
    await page.keyboard.press("Enter");
    const quantity = page
      .getByRole("group", { name: "Quantity of Basmati Rice (5kg)" })
      .first();
    await expect(quantity).toContainText("1");
    // The control that replaced the button can be reached and used.
    await quantity.getByRole("button", { name: "One more" }).focus();
    await page.keyboard.press("Enter");
    await expect(quantity).toContainText("2");
  });

  test("every focused control shows a visible outline", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "A phone has no Tab key.");
    await open(page, "/en");
    for (let stop = 0; stop < 12; stop += 1) {
      await page.keyboard.press("Tab");
      const outline = await page.evaluate(() => {
        const element = document.activeElement;
        if (!element || element === document.body) return null;
        const style = getComputedStyle(element);
        return {
          name: `${element.tagName} ${element.textContent?.trim().slice(0, 30)}`,
          visible:
            style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0,
        };
      });
      expect(outline, `tab stop ${stop + 1}`).not.toBeNull();
      expect(outline?.visible, outline?.name).toBe(true);
    }
  });
});

test.describe("for people who asked for less motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("nothing on the page keeps moving", async ({ page }) => {
    await open(page, "/en/account/orders");
    const moving = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((animation) => {
          const timing = animation.effect?.getComputedTiming();
          return (
            timing !== undefined &&
            (timing.iterations === Infinity || Number(timing.duration) > 50)
          );
        })
        .map((animation) => String((animation as CSSAnimation).animationName)),
    );
    expect(moving).toEqual([]);
  });
});

test.describe("the filter panel", () => {
  test("the open brand list on a wide screen has no barriers", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the panel of wide screens");
    await open(page, "/en/products?brand=MDH");
    await page.getByText("Brand", { exact: true }).click();
    await expect(page.getByRole("checkbox", { name: "MDH" })).toBeVisible();
    await expectNoBarriers(page);
  });

  test("the open sheet on a phone has no barriers", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "phones only");
    await open(page, "/en/products?brand=MDH");
    await page.getByRole("button", { name: "Filters" }).click();
    await expect(page.getByRole("dialog", { name: "Filters" })).toBeVisible();
    await expectNoBarriers(page);
  });
});

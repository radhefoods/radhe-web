import { expect, test, type Page } from "@playwright/test";
import {
  MOCK,
  PASSWORD,
  cartSummary,
  applyCode,
  createAccount,
  openCheckoutPage,
  openPaidOrder,
  orderSummary,
  payOnCheckoutPage,
  signedInMark,
  signupCode,
  toCheckoutPage,
} from "./helpers";

// The loyalty coins (reference/backend/rewards.md 8, the rules of
// 2026-12-30): redeemed in the summary of the cart or of the checkout
// page (store-api.md 38), shown on the bill and the order,
// collected on the account's coins page, given with the sign-up,
// explained on "How it works". A coin is one cent; an order earns with its
// payment, and those coins are pending for 15 days.

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
});

async function variantId(page: Page, slug: string): Promise<string> {
  const response = await page.request.get(`${MOCK}/v1/store/products/${slug}`);
  return (await response.json()).product.variantId;
}

/**
 * A new customer (100 welcome coins, worth 1.00) with an address and two
 * bags of atta in the stored cart: 25.98 of goods, 4.99 delivery, 30.97
 * in all. The bill allows all 100 coins.
 * The browser gets the session and the mark that it signed in before.
 */
async function seedCustomer(page: Page, email = "priya@example.com") {
  const api = page.request;
  await createAccount(api, { email });
  await signedInMark(page);
  await api.post(`${MOCK}/v1/store/me/addresses`, {
    data: {
      firstName: "Priya",
      lastName: "Shah",
      street: "Hauptstraße",
      houseNumber: "12",
      postalCode: "60311",
      city: "Frankfurt am Main",
    },
  });
  await api.put(
    `${MOCK}/v1/store/cart/items/${await variantId(page, "chakki-atta-5kg")}`,
    { data: { quantity: 2 } },
  );
}

const summary = cartSummary;

test.describe("coins in the cart", () => {
  test("are offered with the balance, redeemed by number or all, shown on the bill and removed again", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/cart");
    const box = summary(page);
    await expect(box).toContainText("You have 100 coins (€1.00).");
    await expect(box).toContainText("Redeem up to 100 coins for €1.00.");
    // On the total, delivery included: 30.97 earn 31 coins.
    await expect(box).toContainText("You will earn 31 coins with this order.");
    // When they can be redeemed is not said here (owner, 2026-12-30).
    await expect(box).not.toContainText("They can be redeemed");
    const field = box.getByRole("spinbutton", { name: "Coins to redeem" });
    await expect(field).toHaveValue("100");

    // 59 coins take 59 cents off.
    await field.fill("59");
    await page.getByRole("button", { name: "Redeem", exact: true }).click();
    await expect(box).toContainText("59 coins redeemed");
    await expect(box).toContainText("You save €0.59.");
    await expect(box).toContainText("Coins redeemed (59)");
    await expect(box).toContainText("−€0.59");
    await expect(box).toContainText("€30.38");
    await expect(box).toContainText("You will earn 30 coins with this order.");
    await expect(field).toHaveCount(0);

    await page.getByRole("button", { name: "Remove the coins" }).click();
    await expect(box).not.toContainText("Coins redeemed");
    await expect(box).toContainText("€30.97");
    await page.getByRole("button", { name: "Redeem all" }).click();
    await expect(box).toContainText("100 coins redeemed");
    await expect(box).toContainText("You save €1.00.");
    await expect(box).toContainText("€29.97");

    // A number that is not one is refused in the form.
    await page.getByRole("button", { name: "Remove the coins" }).click();
    await field.fill("0");
    await page.getByRole("button", { name: "Redeem", exact: true }).click();
    await expect(
      page.getByText("Enter a whole number of coins, 1 or more."),
    ).toBeVisible();
    // More than the customer has: the API's reason.
    await field.fill("500");
    await page.getByRole("button", { name: "Redeem", exact: true }).click();
    await expect(
      page.getByText("You do not have that many coins."),
    ).toBeVisible();
  });

  test("are taken off the total the payment page asks for, and stand on the order", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/cart");
    const box = summary(page);
    await box.getByRole("button", { name: "Redeem all" }).click();
    await expect(box).toContainText("100 coins redeemed");
    await expect(box).toContainText("€29.97");
    await toCheckoutPage(page);
    await expect(orderSummary(page)).toContainText("€29.97");
    await payOnCheckoutPage(page);
    await openPaidOrder(page);
    await expect(page.getByText("Coins redeemed (100)")).toBeVisible();
    await expect(page.getByText("−€1.00")).toBeVisible();
  });

  test("give way to the reason while coins cannot be used, and are dropped at the start of the checkout when they stopped applying", async ({
    page,
    request,
  }) => {
    await seedCustomer(page);
    await request.post(`${MOCK}/__mock/rewards`, {
      data: {
        settings: { redemption: { combinableWithDiscountCodes: false } },
      },
    });
    // The code is typed on the checkout page (in the cart until
    // 2027-01-02, owner), whose summary has the coins as well.
    await openCheckoutPage(page);
    const withCode = orderSummary(page);
    await applyCode(page, "DIWALI10");
    await expect(withCode).toContainText("Code DIWALI10 applied");
    await expect(withCode).toContainText(
      "Coins cannot be combined with a discount code.",
    );
    // The only number to type in the summary is the one of the coins.
    await expect(withCode.getByRole("spinbutton")).toHaveCount(0);
    // The cart says the same, with the row of the code.
    await page.goto("/en/cart");
    const box = summary(page);
    await expect(box).toContainText("Discount DIWALI10");
    await expect(box).toContainText(
      "Coins cannot be combined with a discount code.",
    );
    // The steppers of the cart's lines are no fields.
    await expect(box.getByRole("spinbutton")).toHaveCount(0);
    await page.request.delete(`${MOCK}/v1/store/checkout/discount`);
    await page.reload();
    await expect(box.getByRole("spinbutton")).toBeVisible();

    // Redeemed, then the balance is gone before the checkout is started:
    // the API refuses the start on the checkout page, which says so, reads
    // the bill again without the coins and starts the checkout of that one.
    await box.getByRole("button", { name: "Redeem all" }).click();
    await expect(box).toContainText("100 coins redeemed");
    await request.post(`${MOCK}/__mock/rewards`, {
      data: {
        adjust: { email: "priya@example.com", coins: -100, reason: "misuse" },
      },
    });
    await toCheckoutPage(page);
    const alert = page
      .getByRole("alert")
      .filter({ hasText: "Your coins were not redeemed" });
    await expect(alert).toContainText("You have no coins to redeem.");
    await expect(alert).toContainText("You can place the order without them.");
    const order = orderSummary(page);
    await expect(order).not.toContainText("coins redeemed");
    await expect(order).toContainText("€30.97");
    // Without coins there is no box and no reason line.
    await expect(order.getByRole("spinbutton")).toHaveCount(0);

    // The order is placed without them.
    await payOnCheckoutPage(page);
    await openPaidOrder(page);
    await expect(page.getByText("Coins redeemed")).toHaveCount(0);
  });
});

test.describe("the coins in the account", () => {
  test("show on the overview, the coins page with the pending coins, the rules, the credits and the history, and the order", async ({
    page,
    request,
  }) => {
    await seedCustomer(page);
    const api = page.request;
    // An order with 56 coins (0.56), paid and delivered, through the API:
    // 30.41 are paid and earn 30 coins, which are pending for 15 days.
    const bill = await (
      await api.put(`${MOCK}/v1/store/checkout/rewards`, {
        data: { coins: 56 },
      })
    ).json();
    const legal = await (await api.get(`${MOCK}/v1/store/legal`)).json();
    const address = (
      await (await api.get(`${MOCK}/v1/store/me/addresses`)).json()
    ).items[0];
    const placed = await (
      await api.post(`${MOCK}/v1/store/checkout`, {
        headers: { "Idempotency-Key": "e2e-coins-0001" },
        data: {
          addressId: address.id,
          expectedTotal: bill.totals.total,
          consent: {
            accepted: true,
            // Only the texts an order accepts (doc 6).
            versions: Object.fromEntries(
              legal.items
                .filter((d: { requiresConsent: boolean }) => d.requiresConsent)
                .map((d: { type: string; version: number }) => [
                  d.type,
                  d.version,
                ]),
            ),
          },
        },
      })
    ).json();
    const orderNumber = placed.order.orderNumber as string;
    await request.post(`${MOCK}/__mock/payment`, {
      data: { orderNumber, action: "settle" },
    });
    await request.post(`${MOCK}/__mock/order`, {
      data: { orderNumber, actions: ["deliver"] },
    });

    await page.goto("/en/account");
    const tile = page.getByRole("link", {
      name: /Coins Redeem in the cart/,
    });
    await expect(tile).toContainText("44");
    await page
      .getByRole("navigation", { name: "Account" })
      .getByRole("link", { name: "Coins" })
      .click();
    await expect(page).toHaveURL(/\/en\/account\/coins$/);
    await expect(
      page.getByRole("heading", { name: "Your coins" }),
    ).toBeVisible();
    const balance = page.locator("section[aria-labelledby='rewards-balance']");
    await expect(balance).toContainText("Available coins");
    await expect(balance.getByText("44coins")).toBeVisible();
    await expect(balance).toContainText("worth €0.44");
    await expect(balance).toContainText("Pending coins");
    await expect(balance).toContainText("30 (€0.30)");
    await expect(balance).toContainText("The next can be redeemed from");
    await expect(balance).toContainText("Earned in all");
    await expect(balance.getByText("130", { exact: true })).toBeVisible();
    await expect(balance).toContainText("Redeemed in all");
    await expect(balance.getByText("56", { exact: true })).toBeVisible();
    // The welcome coins are the ones that expire first.
    await expect(balance).toContainText(/44 coins expire on \d+ \w+ \d{4}\./);
    await expect(
      page.getByText(
        "100 coins for every €100.00 you pay for an order, delivery included.",
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        "The coins of an order are credited with its payment and can be redeemed 15 days later.",
      ),
    ).toBeVisible();
    await expect(page.getByText("100 coins = €1.00.")).toBeVisible();
    await expect(page.getByText("At most €5.00 per order.")).toBeVisible();
    await expect(
      page.getByText(
        "Coins are valid for 365 days from the day they are credited.",
      ),
    ).toBeVisible();
    await expect(page.getByText("off the goods of an order")).toHaveCount(0);

    // The coins by credit: the pending ones first, each with its dates.
    const credits = page
      .locator("section[aria-labelledby='rewards-credits']")
      .getByRole("listitem");
    await expect(credits).toHaveCount(2);
    await expect(credits.nth(0)).toContainText(`Order ${orderNumber}`);
    await expect(credits.nth(0)).toContainText("Pending");
    await expect(credits.nth(0)).toContainText(/redeemable from \d+ \w+ \d{4}/);
    await expect(credits.nth(0)).toContainText(/valid until \d+ \w+ \d{4}/);
    await expect(credits.nth(0)).toContainText("30 coins (€0.30)");
    await expect(credits.nth(1)).toContainText("Welcome coins");
    await expect(credits.nth(1)).not.toContainText("Pending");
    await expect(credits.nth(1)).toContainText(/valid until \d+ \w+ \d{4}/);
    await expect(credits.nth(1)).toContainText("44 coins (€0.44)");

    const rows = page
      .locator("section[aria-labelledby='rewards-history']")
      .getByRole("listitem");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText(`Order ${orderNumber}`);
    await expect(rows.nth(0)).toContainText("+30");
    await expect(rows.nth(0)).toContainText("Pending");
    await expect(rows.nth(0)).toContainText(/redeemable from \d+ \w+ \d{4}/);
    await expect(rows.nth(1)).toContainText(`Redeemed on ${orderNumber}`);
    await expect(rows.nth(1)).toContainText("−56");
    await expect(rows.nth(1)).not.toContainText("valid until");
    await expect(rows.nth(2)).toContainText("Welcome coins");
    await expect(rows.nth(2)).toContainText("+100");
    await expect(rows.nth(2)).toContainText(/valid until \d+ \w+ \d{4}/);

    await rows.nth(1).getByRole("link").click();
    await expect(page).toHaveURL(
      new RegExp(`/en/account/orders/${orderNumber}$`),
    );
    await expect(page.getByText("Coins redeemed (56)")).toBeVisible();
    await expect(page.getByText("−€0.56")).toBeVisible();

    // 15 days after the payment the coins of the order can be redeemed.
    await request.post(`${MOCK}/__mock/rewards`, {
      data: { age: { email: "priya@example.com", days: 15 } },
    });
    await page.goto("/en/account/coins");
    await expect(balance.getByText("74coins")).toBeVisible();
    await expect(balance).toContainText("worth €0.74");
    await expect(balance).not.toContainText("Pending coins");
    await expect(credits).toHaveCount(2);
    await expect(credits.nth(0)).not.toContainText("Pending");
    await expect(rows.nth(0)).not.toContainText("Pending");
    // And the cart offers them.
    await api.put(
      `${MOCK}/v1/store/cart/items/${await variantId(page, "chakki-atta-5kg")}`,
      { data: { quantity: 2 } },
    );
    await page.goto("/en/cart");
    await expect(summary(page)).toContainText("You have 74 coins (€0.74).");
  });

  test("say so while the program is paused, and the page stays reachable with a balance", async ({
    page,
    request,
  }) => {
    await seedCustomer(page);
    await request.post(`${MOCK}/__mock/rewards`, {
      data: { settings: { enabled: false } },
    });
    await page.goto("/en/account");
    await expect(
      page.getByRole("link", { name: /Redeem in the cart/ }),
    ).toHaveCount(0);
    await page
      .getByRole("navigation", { name: "Account" })
      .getByRole("link", { name: "Coins" })
      .click();
    await expect(
      page.getByText(
        "The coins program is paused at the moment. Your balance stays.",
      ),
    ).toBeVisible();
    await expect(page.getByText("100coins")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "How it works" }),
    ).toHaveCount(0);
  });
});

test.describe("the welcome coins", () => {
  test("are announced after the emailed code, in German too", async ({
    page,
  }) => {
    await page.goto("/de/registrieren");
    await page.getByLabel("Vorname").fill("Anna");
    await page.getByLabel("Nachname").fill("Schmidt");
    await page.getByLabel("E-Mail-Adresse").fill("anna@example.com");
    await page.getByLabel("Passwort", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Konto anlegen" }).click();
    await page
      .getByLabel("Code")
      .fill(await signupCode(page.request, "anna@example.com"));
    await page.getByRole("button", { name: "Bestätigen" }).click();
    await expect(page.getByText("Ihr Konto ist bereit.")).toBeVisible();
    await expect(
      page.getByText(
        "Sie haben 100 Coins erhalten. Lösen Sie sie im Warenkorb ein.",
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "Weiter" }).click();
    await expect(page).toHaveURL(/\/de\/konto$/);
    await expect(
      page.getByRole("link", { name: /Im Warenkorb einlösen/ }),
    ).toContainText("100");
  });
});

test.describe("the public page", () => {
  test("explains the coins while the program is on", async ({ page }) => {
    await page.goto("/en/how-it-works");
    await expect(
      page.getByRole("heading", { name: "Collect coins" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "With every paid order you collect coins, and you redeem them in the cart for money off the goods.",
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        "100 coins for every €100.00 you pay for an order, delivery included.",
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        "The coins of an order are credited with its payment and can be redeemed 15 days later.",
      ),
    ).toBeVisible();
    await expect(
      page.getByText("100 coins for creating your account."),
    ).toBeVisible();
    await expect(
      page.getByText("25 coins for a published review."),
    ).toBeVisible();
    await expect(page.getByText("100 coins = €1.00.")).toBeVisible();
    await expect(
      page.getByText(
        "Coins are valid for 365 days from the day they are credited.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Your coins" }),
    ).toHaveAttribute("href", "/en/account/coins");
  });
});

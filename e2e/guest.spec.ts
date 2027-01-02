import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import {
  MOCK,
  applyCode,
  cartControl,
  cartLines,
  cartSummary,
  checkoutStarts,
  createAccount,
  missingTexts,
  openCheckoutPage,
  openPaidOrder,
  orderSummary,
  payOnCheckoutPage,
  toCheckoutPage,
} from "./helpers";

// Ordering without an account (doc 20, and store-api.md 38 since
// 2026-12-30): a visitor goes from the cart to the checkout page of the
// shop, which asks for the email address and the address, pays there, and
// comes to the thanks and to the guest order page, which the emails lead
// to as well. The specs order as "Stripe Guest",
// stripe-guest@example.com, Musterstraße 1, 10115 Berlin (`GUEST`).

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
});

/** The id of the pack size a product page stands for: the cart's key. */
async function variantId(page: Page, slug: string): Promise<string> {
  const response = await page.request.get(`${MOCK}/v1/store/products/${slug}`);
  return (await response.json()).product.variantId;
}

/**
 * Puts pack sizes into the visitor's cart before every page loads. A page
 * that is loaded anew after the order is paid gets them again.
 */
async function seedGuestCart(page: Page, slug: string, quantity: number) {
  const id = await variantId(page, slug);
  await page.addInitScript(
    (cart) => {
      window.localStorage.setItem("rf.cart.v2", JSON.stringify(cart));
    },
    [{ variantId: id, quantity }],
  );
  return id;
}

/** From the cart of a visitor over the checkout page to the thanks. */
async function orderAsGuest(page: Page) {
  await page.goto("/en/cart");
  await toCheckoutPage(page, "guest");
  await payOnCheckoutPage(page);
}

/**
 * A guest order that waits for its payment, placed through the API the
 * way the shop did until 2026-12-28 (`POST /v1/store/guest/checkout`):
 * the shop makes no such order any more, and the guest order page still
 * shows one (an order of before, or one Radhe Foods made by hand).
 *
 * @returns the number of the order and the token that opens it
 */
async function waitingGuestOrder(
  request: APIRequestContext,
  item: string,
): Promise<{ orderNumber: string; token: string }> {
  const legal = await (await request.get(`${MOCK}/v1/store/legal`)).json();
  const placed = await request.post(`${MOCK}/v1/store/guest/checkout`, {
    headers: { "Idempotency-Key": "e2e-guest-waiting-0001" },
    data: {
      email: "gita@example.com",
      items: [{ variantId: item, quantity: 1 }],
      address: {
        firstName: "Gita",
        lastName: "Guest",
        street: "Hauptstraße",
        houseNumber: "12a",
        postalCode: "60311",
        city: "Frankfurt am Main",
      },
      // One bag of atta and the delivery.
      expectedTotal: 1798,
      consent: {
        accepted: true,
        versions: Object.fromEntries(
          legal.items
            .filter((d: { requiresConsent: boolean }) => d.requiresConsent)
            .map((d: { type: string; version: number }) => [d.type, d.version]),
        ),
      },
    },
  });
  expect(placed.ok(), "the mock places the guest order").toBe(true);
  const answer = await placed.json();
  return { orderNumber: answer.order.orderNumber, token: answer.token };
}

test.describe("a guest orders", () => {
  test("from the cart, pays on the checkout page, and sees the order by its token", async ({
    page,
  }) => {
    await seedGuestCart(page, "chakki-atta-5kg", 2);
    await page.goto("/en/cart");
    const summary = cartSummary(page);
    await expect(cartLines(page)).toContainText("Chakki Atta");
    await expect(summary).toContainText("€30.97");
    // A guest has nothing to type in the cart: no address, no email
    // address, nothing to accept. The checkout page asks for all of it,
    // and the cart has no sentence about it (owner, 2026-12-30).
    await expect(summary).not.toContainText("You enter your address");
    await expect(page.getByLabel("First name")).toHaveCount(0);
    await expect(page.getByLabel("Postcode")).toHaveCount(0);
    await expect(
      page.getByRole("checkbox", { name: /Terms and Conditions/ }),
    ).toHaveCount(0);

    // Nor a discount code (owner, 2027-01-02): its field stands on the
    // checkout page alone. (This test typed the code in the cart until
    // then.)
    await expect(
      summary.getByRole("button", { name: "Add a discount code" }),
    ).toHaveCount(0);
    await expect(page.getByLabel("Discount code")).toHaveCount(0);

    await toCheckoutPage(page, "guest");
    // The checkout page shows the same bill and says what the button
    // does. A discount code is typed here, and priced with the preview.
    const order = orderSummary(page);
    await expect(order).toContainText("Chakki Atta");
    await expect(order).toContainText("€30.97");
    await applyCode(page, "diwali10");
    await expect(order).toContainText("Code DIWALI10 applied");
    await expect(order).toContainText("€28.37");
    await expect(page.getByText("Total: €28.37")).toBeVisible();
    await expect(page.getByText("All prices include VAT.")).toBeVisible();
    await expect(page.getByLabel("Email address")).toBeEditable();
    await expect(page.getByLabel("Country")).toHaveValue("Germany");
    await expect(
      page.getByRole("checkbox", {
        name: "Billing address is the same as shipping address",
      }),
    ).toBeChecked();
    // No box to accept the terms: the notice above the button links them.
    await expect(
      page.getByRole("checkbox", { name: /Terms and Conditions/ }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Terms and Conditions" }),
    ).toHaveAttribute("href", "/en/legal/terms");
    await payOnCheckoutPage(page);
    await expect(
      page.getByText("Order RF-1085", { exact: true }),
    ).toBeVisible();
    // The browser's cart did its work.
    await expect(cartControl(page, "Cart, empty")).toBeVisible();

    // On to the guest order page, with the token in the address.
    await openPaidOrder(page);
    await expect(page).toHaveURL(
      /\/en\/guest\/orders\/RF-1085\?token=[A-Za-z0-9_-]+$/,
    );
    await expect(
      page.getByRole("region", { name: "Shipping address" }),
    ).toContainText("Stripe Guest");
    await expect(page.getByText("Discount DIWALI10")).toBeVisible();
    await expect(page.getByRole("region", { name: "Payment" })).toContainText(
      "Paid on",
    );
    await expect(
      page.getByRole("link", { name: "Create an account" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Request a return" }),
    ).toHaveCount(0);

    // The token is kept for the tab: the page opens without it too.
    await page.goto("/en/guest/orders/RF-1085");
    await expect(
      page.getByRole("heading", { level: 1, name: "Order RF-1085" }),
    ).toBeVisible();
    // A wrong token is refused.
    await page.goto("/en/guest/orders/RF-1085?token=not-the-token-0000");
    await expect(page.getByText("This link is not valid.")).toBeVisible();
  });

  test("with a code kept for the tab: gone from the cart once the order is paid", async ({
    page,
  }) => {
    await seedGuestCart(page, "chakki-atta-5kg", 2);
    // The code is typed on the checkout page (in the cart until
    // 2027-01-02, owner).
    await openCheckoutPage(page);
    const order = orderSummary(page);
    await applyCode(page, "diwali10");
    await expect(order).toContainText("Code DIWALI10 applied");
    // The cart prices it too: it is kept with the cart for the tab.
    await page.goto("/en/cart");
    const summary = cartSummary(page);
    await expect(summary).toContainText(/Discount\s*DIWALI10\s*−€2\.60/);
    await expect(summary).toContainText("€28.37");

    // The checkout page still has it after a load.
    await toCheckoutPage(page, "guest");
    await expect(order).toContainText("Code DIWALI10 applied");
    await expect(order).toContainText("€28.37");
    await payOnCheckoutPage(page);
    // The cart of the next order (the same products again) has no code.
    await page.goto("/en/cart");
    await expect(summary).toContainText("€30.97");
    await expect(summary).not.toContainText("DIWALI10");
    await toCheckoutPage(page, "guest");
    await expect(
      order.getByRole("button", { name: "Add a discount code" }),
    ).toBeVisible();
  });

  test("with an email address that has an account: the order is still a guest's, opened by its token, and the cart is not asked to sign in", async ({
    page,
    request,
  }) => {
    await createAccount(request, { email: "priya@example.com" });
    await seedGuestCart(page, "chakki-atta-5kg", 1);
    const starts = await checkoutStarts(page);
    await page.goto("/en/cart");
    await toCheckoutPage(page, "guest");
    // The checkout is started before an address is typed: the start has
    // none, and nobody is sent to the sign-in for an address that has an
    // account.
    expect(starts[0].body).not.toHaveProperty("email");
    await page.getByLabel("Email address").fill("priya@example.com");
    await payOnCheckoutPage(page);
    await openPaidOrder(page);
    await expect(page).toHaveURL(
      /\/en\/guest\/orders\/RF-1085\?token=[A-Za-z0-9_-]+$/,
    );
  });

  test("the way back from the checkout page without paying leaves no order and keeps the cart and the form", async ({
    page,
  }) => {
    await seedGuestCart(page, "chakki-atta-5kg", 1);
    await page.goto("/en/cart");
    await toCheckoutPage(page, "guest");
    await page.getByLabel("Email address").fill("gita@example.com");
    await page.getByLabel("First name").fill("Gita");
    await page.getByRole("link", { name: "Back to cart" }).click();
    await expect(page).toHaveURL(/\/en\/cart$/);
    // Nothing paid, nothing ordered: the cart is still there.
    await expect(cartControl(page, /Cart, 1 item/)).toBeVisible();
    await expect(cartSummary(page)).toContainText("€17.98");
    // What was typed is kept for the tab: the way on shows it again.
    await toCheckoutPage(page, "guest");
    await expect(page.getByLabel("Email address")).toHaveValue(
      "gita@example.com",
    );
    await expect(page.getByLabel("First name")).toHaveValue("Gita");
  });

  test("a guest order that waits for its payment offers to pay now, and can be given up", async ({
    page,
    request,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    const { orderNumber, token } = await waitingGuestOrder(request, atta);
    await page.goto(`/en/guest/orders/${orderNumber}?token=${token}`);
    await expect(
      page.getByRole("heading", { level: 1, name: `Order ${orderNumber}` }),
    ).toBeVisible();
    await expect(page.getByText("Gita Guest")).toBeVisible();
    // "Pay now" stays (store-api.md 37): it leads to the payment page of
    // the order, as before.
    await expect(
      page.getByRole("button", { name: "Pay €17.98 now" }).first(),
    ).toBeVisible();

    await page.getByRole("button", { name: "Cancel order" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cancel the order now" })
      .click();
    await expect(page.getByText("Your order is cancelled.")).toBeVisible();
  });

  test("a paid guest order that is cancelled shows its cancellation invoice, in both languages", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    await seedGuestCart(page, "chakki-atta-5kg", 1);
    await orderAsGuest(page);
    await openPaidOrder(page);

    await page.getByRole("button", { name: "Cancel order" }).click();
    const dialog = page.getByRole("dialog", { name: "Cancel order RF-1085" });
    await dialog.getByLabel("I ordered by mistake").check();
    await dialog.getByRole("button", { name: "Cancel the order now" }).click();
    await expect(page.getByText("Your order is cancelled.")).toBeVisible();

    // Issued after the cancellation: shown without a reload.
    const documents = page
      .getByRole("region", { name: "Invoices and credit notes" })
      .getByRole("listitem");
    await expect(documents).toHaveCount(2);
    await expect(documents.filter({ hasText: /^Invoice INV-/ })).toHaveCount(1);
    const cancellation = documents.filter({
      hasText: /^Cancellation invoice CN-\d{4}-\d{6}/,
    });
    await expect(cancellation).toContainText(/for invoice INV-\d{4}-\d{6}/);
    await expect(page.getByRole("region", { name: "Payment" })).toContainText(
      "Credited:",
    );
    // Its PDF opens with the token of the order.
    const download = page.waitForEvent("download");
    await cancellation
      .getByRole("button", { name: /Download CN-.* as PDF/ })
      .click();
    expect((await download).suggestedFilename()).toMatch(
      /^CN-\d{4}-\d{6}\.pdf$/,
    );

    // In German; the token is kept for the tab.
    await page.goto("/de/guest/orders/RF-1085");
    await expect(
      page
        .getByRole("region", { name: "Rechnungen und Korrekturen" })
        .getByRole("listitem")
        .filter({ hasText: /^Stornorechnung CN-\d{4}-\d{6}/ }),
    ).toContainText(/zu Rechnung INV-\d{4}-\d{6}/);

    await expect(page.getByText(/documents\./)).toHaveCount(0);
    expect(missing).toEqual([]);
  });
});

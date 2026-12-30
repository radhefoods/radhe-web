import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import {
  MOCK,
  cartControl,
  cartLines,
  cartSummary,
  checkoutStarts,
  createAccount,
  discountCode,
  missingTexts,
  openPaidOrder,
  payOnPaymentPage,
  setCheckout,
  toPaymentPage,
  wayOn,
} from "./helpers";

// Ordering without an account (doc 20, and store-api.md 37 since
// 2026-12-28): a visitor goes from the cart to the payment page, which
// asks for the email address and the address, and comes back to the thanks
// and to the guest order page, which the emails lead to as well. The
// payment page of the mock asks nothing: its guest is "Stripe Guest",
// stripe-guest@example.com, Musterstraße 1, 10115 Berlin.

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

/** From the cart of a visitor to the thanks. */
async function orderAsGuest(page: Page) {
  await page.goto("/en/cart");
  await toPaymentPage(page, "guest");
  await payOnPaymentPage(page);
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
  test("from the cart, pays on the payment page, and sees the order by its token", async ({
    page,
  }) => {
    await seedGuestCart(page, "chakki-atta-5kg", 2);
    await page.goto("/en/cart");
    const summary = cartSummary(page);
    await expect(cartLines(page)).toContainText("Chakki Atta");
    await expect(summary).toContainText("€30.97");
    // A guest has nothing to type in the cart: no address, no email
    // address, nothing to accept. Stripe's page asks for all of it, and
    // the cart has no sentence about it (owner, 2026-12-30).
    await expect(summary).not.toContainText("You enter your address");
    await expect(page.getByLabel("First name")).toHaveCount(0);
    await expect(page.getByLabel("Postcode")).toHaveCount(0);
    await expect(
      page.getByRole("checkbox", { name: /Terms and Conditions/ }),
    ).toHaveCount(0);

    // A discount code is priced with the preview.
    await (await discountCode(page)).fill("diwali10");
    await summary.getByRole("button", { name: "Apply" }).click();
    await expect(summary).toContainText("Code DIWALI10 applied");
    await expect(summary).toContainText("€28.37");

    await toPaymentPage(page, "guest");
    await expect(page.getByText("28.37 EUR")).toBeVisible();
    await payOnPaymentPage(page);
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
    await page.goto("/en/cart");
    const summary = cartSummary(page);
    await (await discountCode(page)).fill("diwali10");
    await summary.getByRole("button", { name: "Apply" }).click();
    await expect(summary).toContainText("Code DIWALI10 applied");
    // A reload keeps the code: it is kept with the cart for the tab.
    await page.reload();
    await expect(summary).toContainText("Code DIWALI10 applied");
    await expect(summary).toContainText("€28.37");

    await toPaymentPage(page, "guest");
    await payOnPaymentPage(page);
    // The cart of the next order (the same products again) has no code.
    await page.goto("/en/cart");
    await expect(summary).toContainText("€30.97");
    await expect(summary).not.toContainText("DIWALI10");
    await expect(
      summary.getByRole("button", { name: "Add a discount code" }),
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
    await toPaymentPage(page, "guest");
    const checkout = starts[0].checkout!;
    // The address is typed on Stripe's page: the shop never sees it
    // before the payment, so it cannot send anybody to the sign-in.
    expect(starts[0].body).not.toHaveProperty("email");
    await setCheckout(request, {
      checkoutId: checkout.checkoutId,
      pay: true,
      email: "priya@example.com",
    });
    await page.goto(
      `/en/checkout/complete?checkout=${checkout.checkoutId}&token=${checkout.token}`,
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "Thank you for your order" }),
    ).toBeVisible();
    await openPaidOrder(page);
    await expect(page).toHaveURL(
      /\/en\/guest\/orders\/RF-1085\?token=[A-Za-z0-9_-]+$/,
    );
  });

  test("the way back from the payment page without paying leaves no order and keeps the cart", async ({
    page,
  }) => {
    await seedGuestCart(page, "chakki-atta-5kg", 1);
    await page.goto("/en/cart");
    await toPaymentPage(page, "guest");
    await page.getByRole("link", { name: "Back", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/cart$/);
    await expect(
      page.getByText("You have not been charged. Your cart is as you left it."),
    ).toBeVisible();
    // Nothing paid, nothing ordered: the cart is still there.
    await expect(cartControl(page, /Cart, 1 item/)).toBeVisible();
    await expect(cartSummary(page)).toContainText("€17.98");
    await expect(wayOn(page, "guest")).toBeEnabled();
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

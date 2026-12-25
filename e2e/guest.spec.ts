import { expect, test, type Page } from "@playwright/test";
import {
  MOCK,
  cartControl,
  createAccount,
  discountCode,
  missingTexts,
} from "./helpers";

// Ordering without an account (doc 20): the guest checkout and the guest
// order page the emails and the way back from Stripe lead to.

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
});

/** The id of the pack size a product page stands for: the cart's key. */
async function variantId(page: Page, slug: string): Promise<string> {
  const response = await page.request.get(`${MOCK}/v1/store/products/${slug}`);
  return (await response.json()).product.variantId;
}

/** Puts pack sizes into the visitor's cart before the page loads. */
async function seedGuestCart(page: Page, slug: string, quantity: number) {
  const id = await variantId(page, slug);
  await page.addInitScript(
    (cart) => {
      window.localStorage.setItem("rf.cart.v2", JSON.stringify(cart));
    },
    [{ variantId: id, quantity }],
  );
}

async function fillAddress(page: Page) {
  await page.getByLabel("First name").fill("Gita");
  await page.getByLabel("Last name").fill("Guest");
  await page.getByLabel("Street").fill("Hauptstraße");
  await page.getByLabel("House number").fill("12a");
  await page.getByLabel("Postcode").fill("60311");
  await page.getByLabel("City").fill("Frankfurt am Main");
  // Nothing to save: a guest's address goes with the order.
  await expect(page.getByRole("button", { name: "Save address" })).toHaveCount(
    0,
  );
  await expect(page.getByLabel("Label (optional)")).toHaveCount(0);
}

test.describe("a guest orders", () => {
  test("with an email address and an address, pays, and sees the order by its token", async ({
    page,
  }) => {
    await seedGuestCart(page, "chakki-atta-5kg", 2);
    await page.goto("/en/checkout");
    await page.getByRole("button", { name: "Continue as guest" }).click();

    // The email first; a bad one is said at the field.
    const order = page.getByRole("complementary", { name: "Your order" });
    await expect(order).toContainText("Chakki Atta (5kg)");
    await expect(order).toContainText("€30.97");
    await fillAddress(page);
    // A guest has the one address, typed into the page: nothing to choose
    // and nothing to add.
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(page.getByLabel("First name")).toHaveValue("Gita");
    await expect(
      page.getByRole("button", { name: "Add an address" }),
    ).toHaveCount(0);

    await page
      .getByRole("textbox", { name: "Email address" })
      .fill("not-an-email");
    await page.getByRole("checkbox", { name: /Terms and Conditions/ }).check();
    await page.getByRole("button", { name: "Buy now" }).click();
    await expect(
      page.getByText("Please enter a valid email address."),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/en\/checkout$/);

    // A discount code is priced with the preview.
    await (await discountCode(page)).fill("diwali10");
    await order.getByRole("button", { name: "Apply" }).click();
    await expect(order).toContainText("Code DIWALI10 applied");
    await expect(order).toContainText("€28.37");

    await page
      .getByRole("textbox", { name: "Email address" })
      .fill("Gita@Example.com");
    await page.getByRole("button", { name: "Buy now" }).click();
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1085$/);
    await expect(page.getByText("28.37 EUR")).toBeVisible();
    await page.getByRole("link", { name: "Pay by card" }).click();

    // Back on the guest order page, with the token in the address.
    await expect(page).toHaveURL(
      /\/en\/guest\/orders\/RF-1085\?token=[A-Za-z0-9_-]+&payment=success$/,
    );
    await expect(page.getByText("Thank you, your order is paid")).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 1, name: "Order RF-1085" }),
    ).toBeVisible();
    await expect(page.getByText("Gita Guest")).toBeVisible();
    await expect(page.getByText("Discount code DIWALI10")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Create an account" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Request a return" }),
    ).toHaveCount(0);
    // The browser's cart did its work.
    await expect(cartControl(page, "Cart, empty")).toBeVisible();

    // The token is kept for the tab: the page opens without it too.
    await page.goto("/en/guest/orders/RF-1085");
    await expect(
      page.getByRole("heading", { level: 1, name: "Order RF-1085" }),
    ).toBeVisible();
    // A wrong token is refused.
    await page.goto("/en/guest/orders/RF-1085?token=not-the-token-0000");
    await expect(page.getByText("This link is not valid.")).toBeVisible();
  });

  test("with a billing address of its own, which goes with the order and shows on its page", async ({
    page,
  }) => {
    await seedGuestCart(page, "chakki-atta-5kg", 2);
    await page.goto("/en/checkout");
    await page.getByRole("button", { name: "Continue as guest" }).click();
    await fillAddress(page);
    await page
      .getByRole("textbox", { name: "Email address" })
      .fill("gita@example.com");

    // Ticked from the start: the one address of the page is the guest's.
    const same = page.getByRole("checkbox", {
      name: "Billing address is the same as shipping address",
    });
    await expect(same).toBeChecked();
    await same.uncheck();
    const fields = page.getByRole("group", { name: "Billing address" });
    // A guest has no saved address to take the fields from.
    await expect(fields.getByRole("button")).toHaveCount(0);
    await expect(fields.getByLabel("Phone (optional)")).toHaveCount(0);

    // An empty billing address stops the order, with the consent given.
    await page.getByRole("checkbox", { name: /Terms and Conditions/ }).check();
    await page.getByRole("button", { name: "Buy now" }).click();
    await expect(fields.getByText("Please fill in this field.")).toHaveCount(5);
    await expect(page).toHaveURL(/\/en\/checkout$/);

    await fields.getByLabel("First name").fill("Bina");
    await fields.getByLabel("Last name").fill("Payer");
    await fields.getByLabel("Company (optional)").fill("Payer & Töchter");
    await fields.getByLabel("Street").fill("Rechnungsweg");
    await fields.getByLabel("House number").fill("7");
    await fields.getByLabel("Postcode").fill("80331");
    await fields.getByLabel("City").fill("München");

    const sent = page.waitForRequest(
      (request) =>
        request.method() === "POST" &&
        new URL(request.url()).pathname === "/v1/store/guest/checkout",
    );
    await page.getByRole("button", { name: "Buy now" }).click();
    const body = (await sent).postDataJSON();
    expect(body.billingAddress).toEqual({
      firstName: "Bina",
      lastName: "Payer",
      company: "Payer & Töchter",
      street: "Rechnungsweg",
      houseNumber: "7",
      postalCode: "80331",
      city: "München",
      countryCode: "DE",
    });
    expect(body.address).toMatchObject({
      firstName: "Gita",
      city: "Frankfurt am Main",
    });
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1085$/);
    await page.getByRole("link", { name: "Pay by card" }).click();

    await expect(page).toHaveURL(
      /\/en\/guest\/orders\/RF-1085\?token=[A-Za-z0-9_-]+&payment=success$/,
    );
    const shipping = page.getByRole("region", { name: "Shipping address" });
    await expect(shipping).toContainText("Gita Guest");
    await expect(shipping).toContainText("Hauptstraße 12a");
    const billing = page.getByRole("region", { name: "Billing address" });
    await expect(billing).toContainText("Bina Payer");
    await expect(billing).toContainText("Payer & Töchter");
    await expect(billing).toContainText("Rechnungsweg 7");
    await expect(billing).toContainText("80331 München");
  });

  test("an email address that has an account leads to the sign-in, filled in, with the cart kept", async ({
    page,
    request,
  }) => {
    await createAccount(request, { email: "priya@example.com" });
    await seedGuestCart(page, "chakki-atta-5kg", 1);
    await page.goto("/en/checkout");
    await page.getByRole("button", { name: "Continue as guest" }).click();
    await fillAddress(page);
    await page
      .getByRole("textbox", { name: "Email address" })
      .fill("priya@example.com");
    await page.getByRole("checkbox", { name: /Terms and Conditions/ }).check();
    await page.getByRole("button", { name: "Buy now" }).click();
    await expect(page).toHaveURL(
      /\/en\/sign-in\?returnTo=%2Fcheckout&email=priya%40example\.com$/,
    );
    await expect(
      page.getByRole("textbox", { name: "Email address" }),
    ).toHaveValue("priya@example.com");
    await expect(cartControl(page, /Cart, 1 item/)).toBeVisible();
  });

  test("the way back from Stripe without paying, and giving the order up", async ({
    page,
  }) => {
    await seedGuestCart(page, "chakki-atta-5kg", 1);
    await page.goto("/en/checkout");
    await page.getByRole("button", { name: "Continue as guest" }).click();
    await fillAddress(page);
    await page
      .getByRole("textbox", { name: "Email address" })
      .fill("gita@example.com");
    await page.getByRole("checkbox", { name: /Terms and Conditions/ }).check();
    await page.getByRole("button", { name: "Buy now" }).click();
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1085$/);
    await page.getByRole("link", { name: "Cancel" }).click();
    await expect(page).toHaveURL(
      /\/en\/guest\/orders\/RF-1085\?token=.*payment=cancelled$/,
    );
    await expect(page.getByText("Payment not completed")).toBeVisible();
    // "Pay now" stands in the outcome and in the payment panel.
    await expect(
      page.getByRole("button", { name: "Pay €17.98 now" }).first(),
    ).toBeVisible();
    // Nothing paid: the cart is still there for a new order.
    await expect(cartControl(page, /Cart, 1 item/)).toBeVisible();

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
    await page.goto("/en/checkout");
    await page.getByRole("button", { name: "Continue as guest" }).click();
    await fillAddress(page);
    await page
      .getByRole("textbox", { name: "Email address" })
      .fill("gita@example.com");
    await page.getByRole("checkbox", { name: /Terms and Conditions/ }).check();
    await page.getByRole("button", { name: "Buy now" }).click();
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1085$/);
    await page.getByRole("link", { name: "Pay by card" }).click();
    await expect(page.getByText("Thank you, your order is paid")).toBeVisible();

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

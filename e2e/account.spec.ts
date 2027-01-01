import { expect, test, type Page } from "@playwright/test";
import { createAccount, missingTexts, MOCK, PASSWORD } from "./helpers";

const DEMO = "demo@radhefoods.de";

// The demo account of the mock comes with six orders:
//   RF-1085 delivered and paid, with a return request waiting
//   RF-1086 waiting for its payment, 36.95, the payment page open
//   RF-1087 paid, on its way with DHL
//   RF-1088 paid, cancelled by the customer and refunded; it has its
//           cancellation invoice
//   RF-1089 paid and confirmed (can be cancelled)
//   RF-1090 cancelled by the API: a product sold out before the capture

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
});

/** Signs the browser in through the API; the account is created when new. */
async function signIn(page: Page, email = DEMO) {
  await createAccount(page.request, { email });
}

const payButton = (page: Page) =>
  page.getByRole("button", { name: "Pay €36.95 now" });

test.describe("the account", () => {
  test("greets, puts what waits for its payment first, and lists the latest orders", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/en/account");
    await expect(
      page.getByRole("heading", { level: 1, name: "Hello Priya" }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Hello Priya" }),
    ).toContainText(DEMO);
    await expect(
      page.getByRole("link", { name: "Order RF-1086: €36.95" }),
    ).toBeVisible();
    // The four latest orders, each a row.
    await expect(page.getByRole("article")).toHaveCount(4);

    await page.getByRole("link", { name: "All orders" }).click();
    await expect(page).toHaveURL(/\/en\/account\/orders$/);
    await expect(page.getByRole("article")).toHaveCount(6);
    const waiting = page.getByRole("article").filter({ hasText: "RF-1086" });
    await expect(waiting).toContainText("Waiting for payment");
    const refunded = page.getByRole("article").filter({ hasText: "RF-1088" });
    await expect(refunded).toContainText("Cancelled");
    await expect(refunded).toContainText("Refunded");
  });

  test("shows the account at a glance: the tiles, the standard address and the invitation link", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/en/account");
    await expect(page.getByText("Namaste")).toBeVisible();
    await expect(page.getByText(/Member since/)).toBeVisible();
    const tiles = page
      .getByRole("list")
      .filter({ hasText: "Download any time" });
    await expect(tiles.getByRole("link", { name: /Orders/ })).toContainText(
      "6",
    );
    await expect(tiles.getByRole("link", { name: /Orders/ })).toContainText(
      "2 on the way",
    );
    await expect(tiles.getByRole("link", { name: /Addresses/ })).toContainText(
      "1",
    );
    await expect(
      page.getByRole("region", { name: "Standard address" }),
    ).toContainText("Hauptstraße 12");
    const invite = page.getByRole("region", { name: "Invite friends" });
    await expect(invite.getByLabel("Your invitation link")).toHaveValue(
      /\/\?ref=[A-Z2-9]{8}$/,
    );
    await expect(invite).toContainText("0 signed up · 0 ordered");
    // The sidebar carries the counts.
    const nav = page.getByRole("navigation", { name: "Account" });
    await expect(nav.getByRole("link", { name: /Orders/ })).toContainText("6");
    await nav.getByRole("link", { name: "Referrals" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Your invitations" }),
    ).toBeVisible();
    await expect(
      page.getByText("Nobody has used your link yet", { exact: false }),
    ).toBeVisible();
  });

  test("a visitor is sent to sign in and comes back to the same order", async ({
    page,
    request,
  }) => {
    // The account exists; this browser has no session yet.
    await createAccount(request, { email: DEMO });
    await page.goto("/en/account/orders/RF-1087");
    await expect(page).toHaveURL(
      /\/en\/sign-in\?returnTo=%2Faccount%2Forders%2FRF-1087$/,
    );
    await page.getByLabel("Email address").fill(DEMO);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/en\/account\/orders\/RF-1087$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Order RF-1087" }),
    ).toBeVisible();
  });

  test("in German, with German addresses and words", async ({ page }) => {
    await signIn(page);
    await page.goto("/de/konto/bestellungen");
    await expect(
      page.getByRole("heading", { level: 1, name: "Ihre Bestellungen" }),
    ).toBeVisible();
    const waiting = page.getByRole("article").filter({ hasText: "RF-1086" });
    await expect(waiting).toContainText("Wartet auf Zahlung");
    await expect(waiting).toContainText("36,95 €");
    await waiting
      .getByRole("link", { name: "Bestellung RF-1086 ansehen" })
      .click();
    await expect(page).toHaveURL(/\/de\/konto\/bestellungen\/RF-1086$/);
    await expect(
      page.getByRole("button", { name: "Jetzt 36,95 € bezahlen" }),
    ).toBeVisible();
  });
});

test.describe("an order", () => {
  test("shows where it is, with the parcel link", async ({ page }) => {
    await signIn(page);
    await page.goto("/en/account/orders/RF-1087");
    const progress = page.getByRole("region", { name: "Progress" });
    await expect(progress.locator("[aria-current=step]")).toHaveText(
      /On its way/,
    );
    await expect(progress).toContainText("Parcel with DHL");
    await expect(
      progress.getByRole("link", { name: "Track parcel" }),
    ).toHaveAttribute("href", /dhl\.de/);
    await expect(page.getByRole("region", { name: "Payment" })).toContainText(
      "Paid on",
    );
  });

  test("waits for its payment, is paid on the payment page and confirmed at once", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/en/account/orders/RF-1086");
    const payment = page.getByRole("region", { name: "Payment" });
    await expect(payment).toContainText("€36.95");
    await expect(payment).toContainText("waits for the payment");
    const progress = page.getByRole("region", { name: "Progress" });
    await expect(progress.locator("[aria-current=step]")).toHaveText(/Payment/);
    await expect(progress).toContainText("Estimated delivery: 2 to 4");

    await payment.getByRole("button", { name: "Pay €36.95 now" }).click();
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1086$/);
    await page.getByRole("link", { name: "Pay by card" }).click();

    await expect(page).toHaveURL(
      /\/en\/account\/orders\/RF-1086\?payment=success$/,
    );
    await expect(page.getByText("Thank you, your order is paid")).toBeVisible();
    await expect(payment).toContainText("Paid on");
    await expect(payment).toContainText("Card");
    await expect(payment).toContainText("Invoice INV-");
    await expect(payButton(page)).toHaveCount(0);
    await expect(
      page
        .getByRole("heading", { level: 1 })
        .locator("..")
        .getByText("Confirmed"),
    ).toBeVisible();
  });

  test("a payment page that was left charges nothing and can be opened again", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/en/account/orders/RF-1086");
    await payButton(page).click();
    await page.getByRole("link", { name: "Cancel" }).click();
    await expect(page).toHaveURL(/RF-1086\?payment=cancelled$/);
    await expect(page.getByText("Payment not completed")).toBeVisible();
    await expect(page.getByText("Nothing was charged.").first()).toBeVisible();
    await expect(payButton(page).first()).toBeVisible();
  });

  test("with PayPal the confirmation arrives a moment later", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/en/account/orders/RF-1086");
    await payButton(page).click();
    await page.getByRole("link", { name: "Pay with PayPal" }).click();
    await expect(page).toHaveURL(/RF-1086\?payment=success$/);
    await expect(
      page.getByText("We are confirming your payment"),
    ).toBeVisible();
    // The mock's "webhook" settles a few seconds after the return; the page
    // asks again every three seconds.
    await expect(page.getByText("Thank you, your order is paid")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole("region", { name: "Payment" })).toContainText(
      "PayPal",
    );
  });

  test("a failed attempt is explained and can be tried again", async ({
    page,
    request,
  }) => {
    await signIn(page);
    await request.post(`${MOCK}/__mock/payment`, {
      data: { orderNumber: "RF-1086", action: "fail" },
    });
    await page.goto("/en/account/orders/RF-1086");
    await expect(
      page.getByText("The payment did not go through"),
    ).toBeVisible();
    await expect(page.getByRole("region", { name: "Progress" })).toContainText(
      "The last attempt did not go through.",
    );
    await payButton(page).first().click();
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1086$/);
    await page.getByRole("link", { name: "Pay by card" }).click();
    await expect(page.getByText("Thank you, your order is paid")).toBeVisible();
  });

  test("the link of the payment email opens the payment page at once", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/en/account/orders/RF-1086?pay=1");
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1086$/);
  });

  test("a product that sold out before the capture is said plainly", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/en/account/orders/RF-1090");
    await expect(
      page.getByText("A product sold out before your payment was captured"),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "To the cart" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Payment" })).toContainText(
      "Nothing was charged for this order.",
    );
    await expect(page.getByRole("region", { name: "Progress" })).toContainText(
      "Nothing was charged.",
    );
    await expect(page.getByRole("button", { name: /Pay/ })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Cancel order" }),
    ).toHaveCount(0);
  });

  test("offers no online payment while it is not set up", async ({
    page,
    request,
  }) => {
    await signIn(page);
    await request.post(`${MOCK}/__mock/stripe`, { data: { enabled: false } });
    await page.goto("/en/account/orders/RF-1086");
    const payment = page.getByRole("region", { name: "Payment" });
    await expect(payment).toContainText(
      "Online payment is not available at the moment",
    );
    await expect(payment.getByRole("button", { name: /Pay/ })).toHaveCount(0);
  });

  test("can be cancelled while it is only confirmed", async ({ page }) => {
    await signIn(page);
    await page.goto("/en/account/orders/RF-1089");
    await page.getByRole("button", { name: "Cancel order" }).click();
    const dialog = page.getByRole("dialog", { name: "Cancel order RF-1089" });
    await expect(dialog).toContainText("Radhe refunds what you paid");
    await dialog.getByLabel("I ordered by mistake").check();
    await dialog.getByRole("button", { name: "Cancel the order now" }).click();
    await expect(page.getByText("Your order is cancelled.")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Cancel order" }),
    ).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Progress" })).toContainText(
      "Cancelled by you",
    );
    // The cancellation invoice is issued after the cancellation: the page
    // asks again, and shows it and what it credits without a reload.
    const documents = page.getByRole("region", {
      name: "Invoices and credit notes",
    });
    await expect(
      documents
        .getByRole("listitem")
        .filter({ hasText: "Cancellation invoice CN-" }),
    ).toContainText(/for invoice INV-\d{4}-\d{6}/);
    await expect(page.getByRole("region", { name: "Payment" })).toContainText(
      "Credited:",
    );
    // A delivered order offers no cancelling.
    await page.goto("/en/account/orders/RF-1085");
    await expect(
      page.getByRole("heading", { level: 1, name: "Order RF-1085" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Cancel order" }),
    ).toHaveCount(0);
  });

  test("an unpaid order can be given up, and nothing is charged", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/en/account/orders/RF-1086");
    await page.getByRole("button", { name: "Cancel order" }).click();
    const dialog = page.getByRole("dialog", { name: "Cancel order RF-1086" });
    await expect(dialog).toContainText("This order is not paid yet.");
    await dialog.getByRole("button", { name: "Cancel the order now" }).click();
    // An order given up unpaid is removed by the API (doc 9, 2026-11-01):
    // the account lands on its list instead of the order.
    await expect(page).toHaveURL(/\/en\/account\/orders$/);
    // From then on the order is hidden: its detail answers 404.
    const gone = await page.request.get(`${MOCK}/v1/store/orders/RF-1086`);
    expect(gone.status()).toBe(404);
    await expect(page.getByRole("article")).toHaveCount(5);
  });

  test("a return is requested with a reason, and can be withdrawn", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/en/account/orders/RF-1085");
    await page.getByRole("link", { name: "Request a return" }).click();
    await expect(page).toHaveURL(/\/en\/account\/orders\/RF-1085\/return$/);

    await page.getByRole("button", { name: "Send the request" }).click();
    await expect(page.getByText("Choose at least one product.")).toBeVisible();

    const rice = page.getByRole("group", {
      name: "Units of Basmati Rice (5kg) to return",
    });
    await rice.getByRole("button", { name: "One more" }).click();
    await page.getByRole("button", { name: "Send the request" }).click();
    await expect(page.getByText("Please choose a reason.")).toBeVisible();

    await page.getByLabel("Reason").first().selectOption("damaged");
    await page
      .getByLabel("What is wrong? (optional)")
      .first()
      .fill("Bag was torn");
    await page.getByRole("button", { name: "Send the request" }).click();

    await expect(page).toHaveURL(/\/en\/account\/orders\/RF-1085$/);
    const returns = page.getByRole("region", { name: "Returns" });
    const request = returns
      .getByRole("listitem")
      .filter({ hasText: "Return RF-1085-R2" });
    await expect(request).toContainText("Waiting for our answer");
    await expect(request).toContainText("1 × Basmati Rice (5kg)");

    await request.getByRole("button", { name: "Withdraw the request" }).click();
    await expect(request).toContainText("Withdrawn");
  });
});

test.describe("documents, addresses, profile", () => {
  test("invoices are listed and download as PDF", async ({ page }) => {
    await signIn(page);
    await page.goto("/en/account/invoices");
    // Four paid orders; the cancellation invoice of RF-1088 names its
    // invoice too, and is not one of them.
    const rows = page
      .getByRole("listitem")
      .filter({ hasText: /^Invoice INV-/ });
    await expect(rows).toHaveCount(4);
    const download = page.waitForEvent("download");
    await rows
      .first()
      .getByRole("button", { name: /Download INV-.* as PDF/ })
      .click();
    expect((await download).suggestedFilename()).toMatch(
      /^INV-\d{4}-\d{6}\.pdf$/,
    );
  });

  test("a cancelled paid order has its cancellation invoice, named as its PDF names it, in both languages", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    await signIn(page);

    // The list of the account.
    await page.goto("/en/account/invoices");
    const row = page
      .getByRole("listitem")
      .filter({ hasText: "Cancellation invoice CN-" });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(/Cancellation invoice CN-\d{4}-\d{6}/);
    await expect(row).toContainText(/for invoice INV-\d{4}-\d{6}/);
    await expect(row).toContainText(/· Cancellation/);
    await expect(
      row.getByRole("link", { name: "Order RF-1088" }),
    ).toBeVisible();
    // What it takes back, with a minus like every credit note.
    await expect(row).toContainText(/[-−]€\d/);
    await expect(row).not.toContainText("Credit note");
    const download = page.waitForEvent("download");
    await row.getByRole("button", { name: /Download CN-.* as PDF/ }).click();
    expect((await download).suggestedFilename()).toMatch(
      /^CN-\d{4}-\d{6}\.pdf$/,
    );

    // On the order: the invoice and what cancelled it.
    await page.goto("/en/account/orders/RF-1088");
    const onOrder = page
      .getByRole("region", { name: "Invoices and credit notes" })
      .getByRole("listitem");
    await expect(onOrder).toHaveCount(2);
    await expect(onOrder.filter({ hasText: /^Invoice INV-/ })).toHaveCount(1);
    await expect(
      onOrder.filter({ hasText: /^Cancellation invoice CN-/ }),
    ).toContainText(/for invoice INV-\d{4}-\d{6}/);
    const payment = page.getByRole("region", { name: "Payment" });
    await expect(payment).toContainText("Credited:");
    await expect(payment).toContainText("Refunded:");

    // In German.
    await page.goto("/de/konto/rechnungen");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Rechnungen und Korrekturen",
      }),
    ).toBeVisible();
    const zeile = page
      .getByRole("listitem")
      .filter({ hasText: "Stornorechnung CN-" });
    await expect(zeile).toHaveCount(1);
    await expect(zeile).toContainText(/zu Rechnung INV-\d{4}-\d{6}/);
    await expect(zeile).toContainText(/· Stornierung/);
    await expect(zeile).not.toContainText("Rechnungskorrektur");
    await page.goto("/de/konto/bestellungen/RF-1088");
    await expect(
      page
        .getByRole("region", { name: "Rechnungen und Korrekturen" })
        .getByRole("listitem")
        .filter({ hasText: /^Stornorechnung CN-\d{4}-\d{6}/ }),
    ).toContainText(/zu Rechnung INV-\d{4}-\d{6}/);

    // Every document had its texts.
    await expect(page.getByText(/documents\./)).toHaveCount(0);
    expect(missing).toEqual([]);
  });

  test("a return still has its credit note with its reason, in German a Rechnungskorrektur", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    await signIn(page);
    // What the admin does: the return of RF-1085 that waits is completed.
    const done = await page.request.post(`${MOCK}/__mock/return`, {
      data: { returnNumber: "RF-1085-R1", action: "complete" },
    });
    expect(done.status()).toBe(204);

    await page.goto("/en/account/invoices");
    const row = page
      .getByRole("listitem")
      .filter({ hasText: /^Credit note CN-/ });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(/for invoice INV-\d{4}-\d{6}/);
    await expect(row).toContainText(/· Return/);
    await expect(
      row.getByRole("link", { name: "Order RF-1085" }),
    ).toBeVisible();
    // The cancellation invoice of the other order stands beside it.
    await expect(
      page
        .getByRole("listitem")
        .filter({ hasText: "Cancellation invoice CN-" }),
    ).toHaveCount(1);

    await page.goto("/de/konto/rechnungen");
    const zeile = page
      .getByRole("listitem")
      .filter({ hasText: /^Rechnungskorrektur CN-/ });
    await expect(zeile).toHaveCount(1);
    await expect(zeile).toContainText(/zu Rechnung INV-\d{4}-\d{6}/);
    await expect(zeile).toContainText(/· Rücksendung/);
    await expect(page.getByText("Gutschrift")).toHaveCount(0);
    await page.goto("/de/konto/bestellungen/RF-1085");
    await expect(
      page
        .getByRole("region", { name: "Rechnungen und Korrekturen" })
        .getByRole("listitem")
        .filter({ hasText: /^Rechnungskorrektur CN-\d{4}-\d{6}/ }),
    ).toContainText(/· Rücksendung/);

    await expect(page.getByText(/documents\./)).toHaveCount(0);
    expect(missing).toEqual([]);
  });

  test("addresses are added, made standard and deleted", async ({
    page,
    isMobile,
  }) => {
    await signIn(page);
    await page.goto("/en/account/addresses");
    await expect(page.getByText("Hauptstraße 12")).toBeVisible();

    await page.getByRole("button", { name: "Add an address" }).click();
    await page.getByLabel("Label (optional)").fill("Work");
    await page.getByLabel("First name").fill("Priya");
    await page.getByLabel("Last name").fill("Office");
    await page.getByLabel("Street").fill("Kastanienallee");
    await page.getByLabel("House number").fill("7b");
    await page.getByLabel("Postcode").fill("10435");
    await page.getByLabel("City").fill("Berlin");
    await page.getByRole("button", { name: "Save address" }).click();
    await expect(page.getByText("Kastanienallee 7b")).toBeVisible();
    await expect(
      page.getByRole("listitem").filter({ hasText: "Kastanienallee 7b" }),
    ).toContainText("Work");
    // Each address is a card of its own (the design of 2027-01-01): side
    // by side where the page has the room, one under the other on a
    // phone, each with what can be done with it.
    const home = page
      .getByRole("listitem")
      .filter({ hasText: "Hauptstraße 12" });
    const work = page
      .getByRole("listitem")
      .filter({ hasText: "Kastanienallee 7b" });
    const [first, second] = [
      (await home.boundingBox())!,
      (await work.boundingBox())!,
    ];
    if (isMobile) {
      expect(second.y).toBeGreaterThan(first.y + first.height);
    } else {
      expect(second.y).toBe(first.y);
      expect(second.x).toBeGreaterThan(first.x + first.width);
      expect(second.height).toBe(first.height);
    }
    await expect(home.getByText("Standard", { exact: true })).toBeVisible();
    for (const card of [home, work]) {
      await expect(card.getByRole("button", { name: /^Edit/ })).toBeVisible();
      await expect(card.getByRole("button", { name: /^Delete/ })).toBeVisible();
    }

    await page
      .getByRole("button", {
        name: "Make the address of Priya Office the standard",
      })
      .click();
    await expect(
      page
        .getByRole("listitem")
        .filter({ hasText: "Kastanienallee 7b" })
        .getByText("Standard", { exact: true }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Delete the address of Priya Shah" })
      .click();
    await expect(page.getByText("Hauptstraße 12")).toHaveCount(0);
  });

  test("the profile is saved, news switched on, and signing out works", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/en/account/profile");
    await page.getByLabel("First name").fill("Anjali");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(
      page.getByText("Your profile has been saved successfully."),
    ).toBeVisible();

    // The words of the API's box for marketing emails, under its heading;
    // the shop has none of its own.
    await expect(
      page.getByRole("group", { name: "Marketing emails" }),
    ).toBeVisible();
    const news = page.getByRole("checkbox", {
      name: "I agree to receive exclusive deals and special promotions. I can unsubscribe at any time.",
    });
    await expect(news).not.toBeChecked();
    await news.check();
    await expect(news).toBeChecked();
    // WhatsApp is built but switched off for now.
    await expect(page.getByText("WhatsApp")).toHaveCount(0);

    await page
      .getByRole("navigation", { name: "Account" })
      .getByRole("link", { name: "Overview" })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Hello Anjali" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/\/en$/);
    await page.goto("/en/account");
    await expect(page).toHaveURL(/\/en\/sign-in\?returnTo=%2Faccount$/);
  });

  test("the account is deleted with the password and a tick, unless an order is open", async ({
    page,
  }) => {
    // The demo customer has orders on the way: the API refuses and says which.
    await signIn(page);
    await page.goto("/en/account/profile");
    const section = page.getByRole("form", { name: "Delete account" });
    await section.getByLabel("Your password").fill(PASSWORD);
    await section.getByRole("button", { name: "Delete my account" }).click();
    await expect(
      section.getByText("Please tick the box to go on."),
    ).toBeVisible();
    await section.getByRole("checkbox").check();
    await section.getByRole("button", { name: "Delete my account" }).click();
    await expect(
      section.getByText("Your account cannot be deleted yet"),
    ).toBeVisible();
    await expect(section).toContainText("RF-1086");
    await expect(section).toContainText("1 open return");

    // A customer without open orders: gone, and signed out.
    await page.request.post(`${MOCK}/v1/store/auth/logout`);
    await signIn(page, "anna@example.com");
    await page.goto("/en/account/profile");
    const fresh = page.getByRole("form", { name: "Delete account" });
    await fresh.getByLabel("Your password").fill("not-the-one");
    await fresh.getByRole("checkbox").check();
    await fresh.getByRole("button", { name: "Delete my account" }).click();
    await expect(fresh.getByText("The password is not right.")).toBeVisible();
    await fresh.getByLabel("Your password").fill(PASSWORD);
    await fresh.getByRole("button", { name: "Delete my account" }).click();
    // A full load of the home page, which the dev server may still compile.
    await expect(page).toHaveURL(/\/en$/, { timeout: 20_000 });
    await page.goto("/en/account");
    await expect(page).toHaveURL(/\/en\/sign-in\?returnTo=%2Faccount$/);
  });
});

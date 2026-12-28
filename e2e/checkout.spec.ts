import { expect, test, type Page } from "@playwright/test";
import {
  MOCK,
  PASSWORD,
  createAccount,
  discountCode,
  missingTexts,
  signupCode,
} from "./helpers";

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK}/__mock/reset`);
});

/** The id of the pack size a product page stands for: the cart's key. */
async function variantId(page: Page, slug: string): Promise<string> {
  const response = await page.request.get(`${MOCK}/v1/store/products/${slug}`);
  return (await response.json()).product.variantId;
}

/**
 * A signed-in customer with an address and two bags of atta in the stored
 * cart (30.97 in total), set up through the API so that a test can start at
 * the checkout. The browser gets the session cookies of these calls.
 */
async function seedCustomer(page: Page, email = "priya@example.com") {
  const api = page.request;
  await createAccount(api, { email });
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
  const atta = await variantId(page, "chakki-atta-5kg");
  await api.put(`${MOCK}/v1/store/cart/items/${atta}`, {
    data: { quantity: 2 },
  });
  return { atta };
}

/** Puts pack sizes into the visitor's cart before the page loads. */
async function seedGuestCart(
  page: Page,
  items: { variantId: string; quantity: number }[],
) {
  await page.addInitScript((cart) => {
    window.localStorage.setItem("rf.cart.v2", JSON.stringify(cart));
  }, items);
}

const buyButton = (page: Page) => page.getByRole("button", { name: "Buy now" });
const consentBox = (page: Page) =>
  page.getByRole("checkbox", { name: /Terms and Conditions/ });

test.describe("from the cart to the paid order", () => {
  test("a visitor orders: cart, sign-in, address, consent, payment page, confirmed order", async ({
    page,
  }) => {
    await page.goto("/en/products");
    const atta = page
      .getByRole("article")
      .filter({ hasText: "Chakki Atta (5kg)" });
    await atta
      .getByRole("button", { name: /Add to cart: Chakki Atta/ })
      .click();
    await atta.getByRole("button", { name: "One more" }).click();

    // The cart shows the bill of the API.
    await page.goto("/en/cart");
    const summary = page.getByRole("complementary", { name: "Summary" });
    await expect(summary).toContainText("€25.98");
    await expect(summary).toContainText("€4.99");
    await expect(summary).toContainText("€30.97");
    await expect(summary).toContainText("Tax included.");
    await expect(summary).not.toContainText("VAT");
    await expect(summary).toContainText("Add €24.02 more for free delivery");
    await expect(summary).toContainText("You pay in the next step");
    await expect(summary).toContainText(
      "sign in, create an account, or order as a guest",
    );

    // A visitor at the checkout chooses: a new customer creates an
    // account from the sign-in page and comes back to the checkout.
    await summary.getByRole("link", { name: "Secure Checkout" }).click();
    await expect(page).toHaveURL(/\/en\/checkout$/);
    await expect(
      page.getByRole("heading", { name: "How would you like to order?" }),
    ).toBeVisible();
    await page
      .getByRole("main")
      .getByRole("link", { name: "Sign in", exact: true })
      .click();
    await expect(page).toHaveURL(/\/en\/sign-in\?returnTo=%2Fcheckout$/);
    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page).toHaveURL(/\/en\/sign-up\?returnTo=%2Fcheckout$/);
    await expect(
      page.getByText("Create your account to pay for your order."),
    ).toBeVisible();
    await page.getByLabel("First name").fill("Priya");
    await page.getByLabel("Last name").fill("Shah");
    await page.getByLabel("Email address").fill("priya@example.com");
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    // The code from the email makes the account (doc 1).
    await expect(page.getByText(/We sent a 6-digit code/)).toBeVisible();
    await page
      .getByLabel("Code")
      .fill(await signupCode(page.request, "priya@example.com"));
    await page.getByRole("button", { name: "Confirm" }).click();
    // The welcome coins (REWARDS 8), then on to the checkout.
    await expect(page.getByText("You received 100 coins.")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/en\/checkout$/);

    // No address yet: the form is there at once.
    await page.getByLabel("First name").fill("Priya");
    await page.getByLabel("Last name").fill("Shah");
    await page.getByLabel("Street").fill("Hauptstraße");
    await page.getByLabel("House number").fill("12");
    await page.getByLabel("Postcode").fill("6031");
    await page.getByLabel("City").fill("Frankfurt am Main");
    await page.getByRole("button", { name: "Save address" }).click();
    await expect(page.getByText("Enter a 5-digit postcode.")).toBeVisible();
    await page.getByLabel("Postcode").fill("60311");
    await page.getByRole("button", { name: "Save address" }).click();
    await expect(page.getByRole("radio")).toBeChecked();

    // The visitor's cart came along; the customer pays now.
    const order = page.getByRole("complementary", { name: "Your order" });
    await expect(order).toContainText("Chakki Atta (5kg)");
    await expect(order).toContainText("€30.97");
    await expect(order).toContainText("2 to 4 working days");
    await expect(order).toContainText("Tax included.");
    await expect(order).not.toContainText("You pay now");
    await expect(order).not.toContainText("By clicking");

    await buyButton(page).click();
    await expect(
      page.getByText("Please accept the terms to place your order."),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/en\/checkout$/);

    // The order is placed and the browser goes to the payment page.
    await consentBox(page).check();
    await buyButton(page).click();
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1085$/);
    await expect(page.getByText("30.97 EUR")).toBeVisible();
    await page.getByRole("link", { name: "Pay by card" }).click();

    // Back on the order, which is paid and confirmed.
    await expect(page).toHaveURL(
      /\/en\/account\/orders\/RF-1085\?payment=success$/,
    );
    await expect(page.getByText("Thank you, your order is paid")).toBeVisible();
    await expect(page.getByText("priya@example.com")).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 1, name: "Order RF-1085" }),
    ).toBeVisible();
    const payment = page.getByRole("region", { name: "Payment" });
    await expect(payment).toContainText("Paid on");
    await expect(payment).toContainText("Card");
    await expect(payment).toContainText("Invoice INV-");

    // The payment emptied the cart.
    await page.goto("/en/cart");
    await expect(
      page.getByRole("heading", { name: "Your cart is empty" }),
    ).toBeVisible();
  });

  test("in German the button says that the customer pays, and the way back speaks German", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.goto("/de/kasse");
    const order = page.getByRole("complementary", {
      name: "Ihre Bestellung",
    });
    await expect(order).toContainText("30,97 €");
    await expect(order).toContainText("Inkl. MwSt.");
    await page.getByRole("checkbox", { name: /Geschäftsbedingungen/ }).check();
    await page
      .getByRole("button", { name: "Zahlungspflichtig bestellen" })
      .click();
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1085$/);
    await page.getByRole("link", { name: "Pay by card" }).click();
    await expect(page).toHaveURL(
      /\/de\/konto\/bestellungen\/RF-1085\?payment=success$/,
    );
    await expect(
      page.getByText("Vielen Dank, Ihre Bestellung ist bezahlt"),
    ).toBeVisible();
  });

  test("the consent stands above the button and links to the texts, without versions", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/checkout");
    const summary = page.getByRole("complementary", { name: "Your order" });
    await expect(summary.getByRole("checkbox")).toBeVisible();
    await expect(summary).toContainText(
      "I have read and accept the Terms and Conditions, and I have read the Privacy Policy.",
    );
    await expect(summary).not.toContainText("version");
    await expect(
      page.getByRole("link", { name: "Terms and Conditions", exact: true }),
    ).toHaveAttribute("href", "/en/legal/terms");
    await expect(
      page.getByRole("link", { name: "Privacy Policy", exact: true }),
    ).toHaveAttribute("href", "/en/legal/privacy");
    await page.goto("/en/legal/terms");
    await expect(
      page.getByRole("heading", { level: 1, name: "Terms and Conditions" }),
    ).toBeVisible();
    await expect(page.getByText(/Version 3, published on/)).toBeVisible();
  });

  test("with six legal pages published, the order carries the terms and the privacy policy only", async ({
    page,
    request,
  }) => {
    await seedCustomer(page);
    for (const type of ["imprint", "refund"]) {
      await request.post(`${MOCK}/__mock/legal/publish`, { data: { type } });
    }
    const list = await (await request.get(`${MOCK}/v1/store/legal`)).json();
    expect(list.items).toHaveLength(6);

    await page.goto("/en/checkout");
    // Nothing more to accept than before.
    await expect(
      page.getByRole("complementary", { name: "Your order" }),
    ).toContainText(
      "I have read and accept the Terms and Conditions, and I have read the Privacy Policy.",
    );
    await consentBox(page).check();
    const [order] = await Promise.all([
      page.waitForRequest(
        (sent) =>
          sent.method() === "POST" &&
          new URL(sent.url()).pathname === "/v1/store/checkout",
      ),
      buyButton(page).click(),
    ]);
    // The API refuses any other key in `consent.versions`.
    expect(order.postDataJSON().consent).toEqual({
      accepted: true,
      versions: { terms: 3, privacy: 2 },
    });
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1085$/);
  });
});

test.describe("when something changed since the page was loaded", () => {
  test("a changed total is shown and must be confirmed again", async ({
    page,
    request,
  }) => {
    const { atta } = await seedCustomer(page);
    await page.goto("/en/checkout");
    await consentBox(page).check();
    await expect(buyButton(page)).toBeEnabled();

    await request.post(`${MOCK}/__mock/price`, {
      data: { variantId: atta, price: 1399 },
    });
    await buyButton(page).click();
    await expect(page.getByText("The total has changed")).toBeVisible();
    await expect(
      page.getByText(/It was €30\.97 and is now €32\.97/),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/en\/checkout$/);

    await buyButton(page).click();
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1085$/);
    await expect(page.getByText("32.97 EUR")).toBeVisible();
  });

  test("republished terms must be accepted again", async ({
    page,
    request,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/checkout");
    await consentBox(page).check();
    await request.post(`${MOCK}/__mock/legal/republish`, {
      data: { type: "terms" },
    });
    await buyButton(page).click();
    await expect(page.getByText("Our terms were updated")).toBeVisible();
    await expect(consentBox(page)).not.toBeChecked();

    await consentBox(page).check();
    await buyButton(page).click();
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1085$/);
  });

  test("a product that sold out meanwhile is named, and the cart is the way out", async ({
    page,
    request,
  }) => {
    const { atta } = await seedCustomer(page);
    await page.goto("/en/checkout");
    await consentBox(page).check();
    await request.post(`${MOCK}/__mock/stock`, {
      data: { variantId: atta, quantity: 1 },
    });
    await buyButton(page).click();
    const issues = page.getByRole("alert").filter({
      hasText: "Some products cannot be ordered right now.",
    });
    await expect(issues).toBeVisible();
    await expect(issues).toContainText("Chakki Atta (5kg)");
    await expect(
      issues.getByRole("link", { name: "To the cart" }),
    ).toBeVisible();
    await expect(buyButton(page)).toBeDisabled();
  });

  test("when online payment is not set up, the checkout says so", async ({
    page,
    request,
  }) => {
    await seedCustomer(page);
    await request.post(`${MOCK}/__mock/stripe`, { data: { enabled: false } });
    await page.goto("/en/checkout");
    await consentBox(page).check();
    await buyButton(page).click();
    await expect(
      page.getByText("Checkout is not available right now"),
    ).toBeVisible();
    await expect(buyButton(page)).toBeDisabled();
  });
});

test.describe("the saved addresses of the checkout", () => {
  test("the chosen one has one leaf border and nothing around it, and choosing moves nothing", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.request.post(`${MOCK}/v1/store/me/addresses`, {
      data: {
        firstName: "Priya",
        lastName: "Shah",
        street: "Zeil",
        houseNumber: "5",
        postalCode: "60313",
        city: "Frankfurt am Main",
      },
    });
    await page.goto("/en/checkout");
    const radios = page.getByRole("radio");
    await expect(radios).toHaveCount(2);
    const card = (index: number) => radios.nth(index).locator("xpath=..");
    const look = (index: number) =>
      card(index).evaluate((element) => {
        const style = getComputedStyle(element);
        const box = element.getBoundingClientRect();
        // Within the list: the section rises into place as the page
        // comes, and the page may scroll to the radio that takes the focus.
        const list = element.closest("ul")!.getBoundingClientRect();
        return {
          border: `${style.borderTopWidth} ${style.borderTopColor}`,
          // A shadow that spreads around the card: a ring.
          rings: style.boxShadow
            .split(/,(?![^(]*\))/)
            .filter((layer) => / 0px 0px 0px [1-9][\d.]*px$/.test(layer.trim()))
            .map((layer) => layer.trim()),
          background: style.backgroundColor,
          box: [box.x - list.x, box.y - list.y, box.width, box.height].map(
            (n) => n.toFixed(1),
          ),
        };
      });
    const chosen = (await radios.nth(0).isChecked()) ? 0 : 1;
    const other = 1 - chosen;
    const before = [await look(0), await look(1)];
    // Chosen: the leaf line of a focused field, the pale leaf fill, the
    // filled radio, and no ring (owner, 2026-12-24).
    expect(before[chosen].border).toBe("2px rgb(21, 122, 75)");
    expect(before[chosen].rings).toEqual([]);
    expect(before[chosen].background).not.toBe(before[other].background);
    // Not chosen: the same border, clear, inside a hairline.
    expect(before[other].border).toBe("2px rgba(0, 0, 0, 0)");
    expect(before[other].rings).toHaveLength(1);
    expect(before[other].rings[0]).toMatch(/ 0px 0px 0px 1px$/);

    // The other one, chosen with the keyboard: the cards stand where they
    // stood, and the radio shows where the keyboard is.
    await radios.nth(chosen).focus();
    await page.keyboard.press(other > chosen ? "ArrowDown" : "ArrowUp");
    await expect(radios.nth(other)).toBeChecked();
    await expect(radios.nth(other)).toBeFocused();
    await expect
      .poll(async () => (await look(other)).border)
      .toBe("2px rgb(21, 122, 75)");
    const after = [await look(0), await look(1)];
    expect(after[other].rings).toEqual([]);
    expect(after.map((state) => state.box)).toEqual(
      before.map((state) => state.box),
    );
    expect(
      await radios.nth(other).evaluate((element) => {
        const style = getComputedStyle(element);
        return `${style.outlineStyle} ${style.outlineWidth}`;
      }),
    ).toBe("solid 3px");
  });
});

test.describe("the billing address", () => {
  const sameBox = (page: Page) =>
    page.getByRole("checkbox", {
      name: "Billing address is the same as shipping address",
    });
  const billingFields = (page: Page) =>
    page.getByRole("group", { name: "Billing address" });
  /** The body of the order the page sends when "Buy now" is pressed. */
  const orderRequest = (page: Page) =>
    page.waitForRequest(
      (request) =>
        request.method() === "POST" &&
        new URL(request.url()).pathname === "/v1/store/checkout",
    );

  test("is the shipping address from the start: nothing is asked, nothing is sent, and the order says so", async ({
    page,
  }) => {
    const missing = missingTexts(page);
    await seedCustomer(page);
    await page.goto("/de/kasse");
    await expect(
      page.getByRole("checkbox", {
        name: "Rechnungsadresse entspricht der Lieferadresse",
      }),
    ).toBeChecked();

    await page.goto("/en/checkout");
    await expect(sameBox(page)).toBeChecked();
    await expect(billingFields(page)).toHaveCount(0);
    await consentBox(page).check();
    const sent = orderRequest(page);
    await buyButton(page).click();
    expect((await sent).postDataJSON()).not.toHaveProperty("billingAddress");
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1085$/);
    await page.getByRole("link", { name: "Pay by card" }).click();

    await expect(page).toHaveURL(
      /\/en\/account\/orders\/RF-1085\?payment=success$/,
    );
    await expect(
      page.getByRole("region", { name: "Shipping address" }),
    ).toContainText("Priya Shah");
    const billing = page.getByRole("region", { name: "Billing address" });
    await expect(billing).toHaveText(/Same as shipping address$/);
    await expect(billing).not.toContainText("Priya Shah");

    await page.goto("/de/konto/bestellungen/RF-1085");
    await expect(
      page.getByRole("region", { name: "Lieferadresse" }),
    ).toContainText("Priya Shah");
    await expect(
      page.getByRole("region", { name: "Rechnungsadresse" }),
    ).toContainText("Entspricht der Lieferadresse");
    expect(missing).toEqual([]);
  });

  test("of its own: checked like the shipping address, filled from a saved one, kept while hidden, sent with the order and shown on it", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/checkout");
    await sameBox(page).uncheck();
    const fields = billingFields(page);
    await expect(fields).toBeVisible();
    // The fields of an invoice: no phone number, no label, nothing to
    // save, and the company is there without asking for it.
    await expect(fields.getByLabel("Company (optional)")).toBeVisible();
    await expect(fields.getByLabel("Phone (optional)")).toHaveCount(0);
    await expect(fields.getByLabel("Label (optional)")).toHaveCount(0);
    await expect(fields.getByRole("checkbox")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Save address" }),
    ).toHaveCount(0);

    // Empty, the order is not placed: the fields say what is missing.
    await consentBox(page).check();
    await buyButton(page).click();
    await expect(fields.getByText("Please fill in this field.")).toHaveCount(5);
    await expect(fields.getByText("Enter a 5-digit postcode.")).toBeVisible();
    await expect(
      page.getByText("Please fill in the marked fields."),
    ).toBeVisible();
    await expect(fields.getByLabel("First name")).toBeFocused();
    await expect(page).toHaveURL(/\/en\/checkout$/);

    // A saved address fills the fields; what is typed afterwards counts.
    await fields
      .getByRole("button", { name: "Priya Shah, Hauptstraße 12" })
      .click();
    await expect(fields.getByLabel("First name")).toHaveValue("Priya");
    await expect(fields.getByLabel("Postcode")).toHaveValue("60311");
    await expect(fields.getByText("Please fill in this field.")).toHaveCount(0);
    await fields.getByLabel("First name").fill("Bina");
    await fields.getByLabel("Last name").fill("Payer");
    await fields.getByLabel("Company (optional)").fill("Payer & Töchter");
    await fields.getByLabel("Street").fill("Rechnungsweg");
    await fields.getByLabel("House number").fill("7");
    await fields
      .getByLabel("Address line 2 (optional)")
      .fill("c/o Buchhaltung");
    await fields.getByLabel("Postcode").fill("8033");
    await fields.getByLabel("City").fill("München");
    await buyButton(page).click();
    await expect(fields.getByText("Enter a 5-digit postcode.")).toBeVisible();
    await expect(page).toHaveURL(/\/en\/checkout$/);
    await fields.getByLabel("Postcode").fill("80331");

    // Ticked again, the fields go; unticked, what was typed is back.
    await sameBox(page).check();
    await expect(billingFields(page)).toHaveCount(0);
    await sameBox(page).uncheck();
    await expect(fields.getByLabel("First name")).toHaveValue("Bina");
    await expect(fields.getByLabel("City")).toHaveValue("München");

    const sent = orderRequest(page);
    await buyButton(page).click();
    const body = (await sent).postDataJSON();
    expect(body.billingAddress).toEqual({
      firstName: "Bina",
      lastName: "Payer",
      company: "Payer & Töchter",
      street: "Rechnungsweg",
      houseNumber: "7",
      additionalLine: "c/o Buchhaltung",
      postalCode: "80331",
      city: "München",
      countryCode: "DE",
    });
    // The shipping address stays the saved one, by its id.
    expect(body.addressId).toMatch(/^[0-9a-f]{24}$/);
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1085$/);
    await page.getByRole("link", { name: "Pay by card" }).click();

    await expect(page).toHaveURL(
      /\/en\/account\/orders\/RF-1085\?payment=success$/,
    );
    const shipping = page.getByRole("region", { name: "Shipping address" });
    await expect(shipping).toContainText("Priya Shah");
    await expect(shipping).toContainText("Hauptstraße 12");
    const billing = page.getByRole("region", { name: "Billing address" });
    await expect(billing).toContainText("Bina Payer");
    await expect(billing).toContainText("Payer & Töchter");
    await expect(billing).toContainText("Rechnungsweg 7");
    await expect(billing).toContainText("c/o Buchhaltung");
    await expect(billing).toContainText("80331 München");
    await expect(billing).not.toContainText("Same as shipping address");

    // The billing address belongs to the order, not to the address book.
    const saved = await page.request.get(`${MOCK}/v1/store/me/addresses`);
    expect((await saved.json()).items).toHaveLength(1);
  });

  test("a field the API refuses says so where it stands, and no order is made", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/checkout");
    await sameBox(page).uncheck();
    const fields = billingFields(page);
    await fields
      .getByRole("button", { name: "Priya Shah, Hauptstraße 12" })
      .click();
    await fields.getByLabel("City").fill("Offenbach am Main");
    await consentBox(page).check();

    // The page checks what the API checks, so the API is made to see a
    // postcode the page never sent: it answers 400 for
    // `billingAddress.postalCode`.
    await page.route("**/v1/store/checkout*", async (route) => {
      const request = route.request();
      if (request.method() !== "POST") return route.continue();
      const body = request.postDataJSON();
      await route.continue({
        postData: JSON.stringify({
          ...body,
          billingAddress: { ...body.billingAddress, postalCode: "6031" },
        }),
      });
    });
    await buyButton(page).click();
    await expect(fields.getByText("Please check this field.")).toBeVisible();
    await expect(fields.getByLabel("Postcode")).toBeFocused();
    await expect(fields.getByLabel("Postcode")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(
      page.getByText("Please fill in the marked fields."),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/en\/checkout$/);
    await expect(buyButton(page)).toBeEnabled();
    const orders = await page.request.get(`${MOCK}/v1/store/orders`);
    expect((await orders.json()).items).toHaveLength(0);
  });
});

test.describe("discount codes on the checkout page", () => {
  const order = (page: Page) =>
    page.getByRole("complementary", { name: "Your order" });

  test("a code is refused with its reason, applied with the new total, and carried to the order", async ({
    page,
  }) => {
    await seedCustomer(page);
    await page.goto("/en/checkout");
    const field = await discountCode(page);
    const apply = order(page).getByRole("button", { name: "Apply" });
    await expect(apply).toBeDisabled();

    await field.fill("nope");
    await apply.click();
    await expect(page.getByText("This code does not exist.")).toBeVisible();
    await expect(field).toHaveAttribute("aria-invalid", "true");

    // Typed in any case; the bill answers with the discount taken off.
    await field.fill("diwali10");
    await apply.click();
    const summary = order(page);
    await expect(summary).toContainText("Code DIWALI10 applied");
    await expect(summary).toContainText("You save €2.60.");
    await expect(summary).toContainText("Discount code DIWALI10");
    await expect(summary).toContainText("−€2.60");
    await expect(summary).toContainText("€28.37");
    await expect(field).toBeHidden();

    // The order is placed with that total and keeps the code.
    await consentBox(page).check();
    await buyButton(page).click();
    await expect(page).toHaveURL(/__mock\/stripe\/RF-1085$/);
    await expect(page.getByText("28.37 EUR")).toBeVisible();
    await page.getByRole("link", { name: "Pay by card" }).click();
    await expect(page).toHaveURL(/\/en\/account\/orders\/RF-1085/);
    const bill = page.locator("section[aria-labelledby='order-bill']");
    await expect(bill).toContainText("Discount code DIWALI10");
    await expect(bill).toContainText("−€2.60");
    await expect(bill).toContainText("€28.37");
  });

  test("removing the code brings the plain bill back", async ({ page }) => {
    await seedCustomer(page);
    await page.goto("/en/checkout");
    await (await discountCode(page)).fill("DIWALI10");
    await order(page).getByRole("button", { name: "Apply" }).click();
    await expect(order(page)).toContainText("€28.37");
    await order(page)
      .getByRole("button", { name: "Remove the code DIWALI10" })
      .click();
    await expect(page.getByLabel("Discount code")).toBeVisible();
    await expect(order(page)).not.toContainText("Discount DIWALI10");
    await expect(order(page)).toContainText("€30.97");
  });

  test("a code that stopped applying is removed at checkout and the customer is told", async ({
    page,
  }) => {
    const { atta } = await seedCustomer(page);
    await page.goto("/en/checkout");
    await (await discountCode(page)).fill("welcome5");
    await order(page).getByRole("button", { name: "Apply" }).click();
    await expect(order(page)).toContainText("Code WELCOME5 applied");

    // The cart shrinks below the code's minimum behind the page's back.
    await page.request.put(`${MOCK}/v1/store/cart/items/${atta}`, {
      data: { quantity: 1 },
    });
    await consentBox(page).check();
    await buyButton(page).click();
    const alert = page
      .getByRole("alert")
      .filter({ hasText: "Your discount code WELCOME5 was removed" });
    await expect(alert).toBeVisible();
    // The API's own sentence for the reason (since 2026-12-24).
    await expect(alert).toContainText(
      "The goods in the cart are worth less than this code requires.",
    );
    await expect(order(page)).toContainText("€17.98");
    await expect(page.getByLabel("Discount code")).toBeVisible();
    await expect(page).toHaveURL(/\/en\/checkout$/);
  });
});

test.describe("the summary of the bill", () => {
  test("names the regular prices, what reduced prices take off, the delivery and the total", async ({
    page,
  }) => {
    // Basmati 5 kg is reduced from €24.99 to €19.99; the dal is not.
    const basmati = await variantId(page, "basmati-rice-5kg");
    const dal = await variantId(page, "toor-dal-1kg");
    await seedGuestCart(page, [
      { variantId: basmati, quantity: 2 },
      { variantId: dal, quantity: 1 },
    ]);
    await page.goto("/en/cart");
    const rows = page
      .getByRole("complementary", { name: "Summary" })
      .locator("dl");
    await expect(rows).toContainText("Subtotal€54.47");
    await expect(rows).toContainText("Product discount−€10.00");
    await expect(rows).toContainText("Delivery€4.99");
    await expect(rows).toContainText("€49.46");
    await expect(rows).toContainText("Tax included.");
    await expect(rows).not.toContainText("VAT");

    // The total is as large as the amounts above it, and bold (owner,
    // 2026-12-25): no figure of a summary is set larger than another, and
    // the word "Total" is as large as "Subtotal".
    const type = (cells: Element[]) =>
      cells.map((cell) => {
        const style = getComputedStyle(cell);
        return { size: style.fontSize, weight: Number(style.fontWeight) };
      });
    const amounts = await rows
      .locator("div > dd:first-of-type")
      .evaluateAll(type);
    expect(amounts.length).toBe(4);
    expect(new Set(amounts.map((amount) => amount.size)).size).toBe(1);
    expect(amounts.at(-1)!.weight).toBe(700);
    // The word of a row: the term itself, or the first of its two lines
    // ("Total" over "Tax included.").
    const words = await rows
      .locator("div > dt > :first-child, div > dt:not(:has(*))")
      .evaluateAll(type);
    expect(words.length).toBe(4);
    expect(new Set(words.map((word) => word.size)).size).toBe(1);
    expect(words.at(-1)!.weight).toBe(700);
  });

  test("tells where the lines of the order go on, until the customer scrolls", async ({
    page,
  }) => {
    await seedCustomer(page);
    const more = await Promise.all(
      [
        "basmati-rice-5kg",
        "toor-dal-1kg",
        "sona-masoori-rice-5kg",
        "pure-ghee-1l",
        "chana-dal-1kg",
        "garam-masala-100g",
      ].map((slug) => variantId(page, slug)),
    );
    for (const id of more) {
      await page.request.put(`${MOCK}/v1/store/cart/items/${id}`, {
        data: { quantity: 1 },
      });
    }
    await page.goto("/en/checkout");
    const order = page.getByRole("complementary", { name: "Your order" });
    const hint = order.getByText("Scroll to see more items");
    await expect(hint).toBeVisible();
    await order
      .locator("ul")
      .first()
      .evaluate((list) => {
        list.scrollTop = 120;
      });
    await expect(hint).toHaveCount(0);
  });
});

test.describe("the cart", () => {
  test("a line below its minimum is fixed with one tap", async ({ page }) => {
    const khakhra = await variantId(page, "methi-khakhra-200g");
    await seedGuestCart(page, [{ variantId: khakhra, quantity: 1 }]);
    await page.goto("/en/cart");
    await expect(
      page.getByText("The minimum order for this product is 2."),
    ).toBeVisible();
    const summary = page.getByRole("complementary", { name: "Summary" });
    await expect(
      summary.getByRole("button", { name: "Secure Checkout" }),
    ).toBeDisabled();

    await page.getByRole("button", { name: "Set to 2" }).click();
    await expect(
      page.getByText("The minimum order for this product is 2."),
    ).toHaveCount(0);
    await expect(
      summary.getByRole("link", { name: "Secure Checkout" }),
    ).toBeVisible();
    await expect(summary).toContainText("€5.98");
  });

  test("a sold-out product blocks the order until it is removed", async ({
    page,
  }) => {
    const mango = await variantId(page, "kesar-mango-box-3kg");
    const dal = await variantId(page, "toor-dal-1kg");
    await seedGuestCart(page, [
      { variantId: mango, quantity: 1 },
      { variantId: dal, quantity: 1 },
    ]);
    await page.goto("/en/cart");
    await expect(page.getByText(/Sold out\. Please remove it/)).toBeVisible();
    const summary = page.getByRole("complementary", { name: "Summary" });
    // Only what can be ordered is in the total.
    await expect(summary).toContainText("€4.49");
    await expect(
      summary.getByRole("button", { name: "Secure Checkout" }),
    ).toBeDisabled();

    await page
      .getByRole("button", {
        name: "Remove Kesar Mango, Box (3kg) from the cart",
      })
      .click();
    await expect(
      summary.getByRole("link", { name: "Secure Checkout" }),
    ).toBeVisible();
  });

  test("more than the stock is capped with one tap", async ({
    page,
    request,
  }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await request.post(`${MOCK}/__mock/stock`, {
      data: { variantId: atta, quantity: 3 },
    });
    await seedGuestCart(page, [{ variantId: atta, quantity: 5 }]);
    await page.goto("/en/cart");
    await expect(
      page.getByText("Only 3 can be ordered right now."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Set to 3" }).click();
    await expect(
      page.getByText("Only 3 can be ordered right now."),
    ).toHaveCount(0);
  });

  test("free delivery is reached and said so", async ({ page }) => {
    const atta = await variantId(page, "chakki-atta-5kg");
    await seedGuestCart(page, [{ variantId: atta, quantity: 4 }]);
    await page.goto("/en/cart");
    const summary = page.getByRole("complementary", { name: "Summary" });
    await expect(summary).toContainText("Delivery is free for this order");
    await expect(summary).toContainText("€51.96");
  });

  test("on a phone the cart follows along above the tab bar", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the bar exists on phones only");
    await page.goto("/en/products");
    await page
      .getByRole("article")
      .filter({ hasText: "Toor Dal (1kg)" })
      .getByRole("button", { name: /Add to cart: Toor Dal/ })
      .click();
    const bar = page.getByRole("link", { name: /1 item.*View cart/ });
    await expect(bar).toContainText("€9.48");
    await bar.click();
    await expect(page).toHaveURL(/\/en\/cart$/);
  });
});

test.describe("signing in and the password", () => {
  const anna = {
    firstName: "Anna",
    lastName: "Schmidt",
    email: "anna@example.com",
    password: PASSWORD,
  };
  const password = (page: Page) => page.getByLabel("Password", { exact: true });

  test("a wrong password gets one message that names neither part; the right one signs in", async ({
    page,
    request,
  }) => {
    await createAccount(request, anna);
    await page.goto("/en/sign-in");
    await page.getByLabel("Email address").fill("not-an-email");
    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(
      page.getByText("Please enter a valid email address."),
    ).toBeVisible();

    await page.getByLabel("Email address").fill("Anna@Example.com");
    await password(page).fill("not-the-one");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(
      page.getByText("The email address or the password is incorrect."),
    ).toBeVisible();
    // The address stays, the password is typed again.
    await expect(page.getByLabel("Email address")).toHaveValue(
      "Anna@Example.com",
    );
    await expect(password(page)).toHaveValue("");

    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/en\/account$/);
  });

  test("an unknown address gets the same message as a wrong password", async ({
    page,
  }) => {
    await page.goto("/en/sign-in");
    await page.getByLabel("Email address").fill("nobody@example.com");
    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(
      page.getByText("The email address or the password is incorrect."),
    ).toBeVisible();
  });

  test("a new customer creates an account and lands where they wanted to go; an address is taken once", async ({
    page,
  }) => {
    await page.goto("/en/sign-up?returnTo=%2Fcart");
    await page.getByLabel("First name").fill("Anna");
    await page.getByLabel("Last name").fill("Schmidt");
    await page.getByLabel("Email address").fill("anna@example.com");
    await password(page).fill("short");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(
      page.getByText("Please use at least 8 characters."),
    ).toBeVisible();
    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    // The code step: a wrong code says how many tries are left, the right
    // one signs in.
    await expect(page.getByText(/We sent a 6-digit code/)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Resend code \(\d+ s\)/ }),
    ).toBeDisabled();
    const code = await signupCode(page.request, "anna@example.com");
    await page.getByLabel("Code").fill(code === "000000" ? "111111" : "000000");
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText("Wrong code. 4 attempts left.")).toBeVisible();
    await page.getByLabel("Code").fill(code);
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText("You received 100 coins.")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/en\/cart$/);
    await page.goto("/en/account");
    await expect(
      page.getByRole("heading", { level: 1, name: "Hello Anna" }),
    ).toBeVisible();

    // Signed out again, the same address cannot get a second account.
    await page.request.post(`${MOCK}/v1/store/auth/logout`);
    await page.goto("/en/sign-up");
    await page.getByLabel("First name").fill("Anna");
    await page.getByLabel("Last name").fill("Schmidt");
    await page.getByLabel("Email address").fill("anna@example.com");
    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(
      page.getByText("An account with this email address already exists."),
    ).toBeVisible();
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await expect(page).toHaveURL(/\/en\/forgot-password$/);
  });

  test("a forgotten password is replaced by the link of the email", async ({
    page,
    request,
  }) => {
    await createAccount(request, anna);
    await page.goto("/en/sign-in");
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await expect(page).toHaveURL(/\/en\/forgot-password$/);
    await page.getByLabel("Email address").fill("anna@example.com");
    await page.getByRole("button", { name: "Send link" }).click();
    await expect(
      page.getByText(
        "If an account exists for this address, we have sent an email with a link.",
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "Send again" }).click();
    await expect(page.getByText("We have sent the email again.")).toBeVisible();

    // The link of the email carries no language and keeps its token.
    const tokens = (await (
      await request.get(`${MOCK}/__mock/tokens?email=anna%40example.com`)
    ).json()) as { passwordReset: string };
    await page.goto(`/reset-password?token=${tokens.passwordReset}`);
    await expect(page).toHaveURL(
      new RegExp(`/en/reset-password\\?token=${tokens.passwordReset}$`),
    );
    const fresh = page.getByLabel("New password", { exact: true });
    const repeat = page.getByLabel("Repeat the new password", { exact: true });
    await fresh.fill("Coriander-and-Cumin-7");
    await repeat.fill("Coriander-and-Cumin-8");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByText("The passwords do not match.")).toBeVisible();
    await repeat.fill("Coriander-and-Cumin-7");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(
      page.getByText("Your password has been changed"),
    ).toBeVisible();

    await page.getByRole("main").getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/en\/sign-in$/);
    await page.getByLabel("Email address").fill("anna@example.com");
    await password(page).fill("Coriander-and-Cumin-7");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/en\/account$/);

    // The link worked once.
    await page.goto(`/en/reset-password?token=${tokens.passwordReset}`);
    await fresh.fill("Coriander-and-Cumin-9");
    await repeat.fill("Coriander-and-Cumin-9");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByText("This link is no longer valid")).toBeVisible();
    await page.getByRole("link", { name: "Request a new link" }).click();
    await expect(page).toHaveURL(/\/en\/forgot-password$/);
  });

  test("a link without a token is not valid, in German too", async ({
    page,
  }) => {
    await page.goto("/de/reset-password");
    await expect(
      page.getByRole("heading", { level: 1, name: "Neues Passwort wählen" }),
    ).toBeVisible();
    await expect(
      page.getByText("Dieser Link ist nicht mehr gültig"),
    ).toBeVisible();
    await page.getByRole("link", { name: "Neuen Link anfordern" }).click();
    await expect(page).toHaveURL(/\/de\/passwort-vergessen$/);
  });

  test("the way back after sign-in never leaves the shop", async ({
    page,
    request,
  }) => {
    await createAccount(request, anna);
    await page.goto("/en/sign-in?returnTo=https://evil.example/");
    await page.getByLabel("Email address").fill("anna@example.com");
    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/localhost:3001\/en\/account$/);
  });

  test("checkout without a session offers to sign in, to sign up or to order as a guest", async ({
    page,
  }) => {
    await page.goto("/en/checkout");
    await expect(
      page.getByRole("heading", { name: "How would you like to order?" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Continue as guest" }),
    ).toBeVisible();
    await page
      .getByRole("main")
      .getByRole("link", { name: "Sign in", exact: true })
      .click();
    await expect(page).toHaveURL(/\/en\/sign-in\?returnTo=%2Fcheckout$/);
    await expect(
      page.getByText("Sign in to pay for your order."),
    ).toBeVisible();
  });
});

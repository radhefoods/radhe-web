import { describe, expect, it } from "vitest";
import { hasErrorCode, isApiError } from "../src/lib/api/errors.ts";
import type { CheckoutFormInput } from "../src/lib/api/types.ts";
import { SKU } from "./data/catalogue.ts";
import { MOCK_PUBLISHABLE_KEY } from "./hosted-checkout.ts";
import { startMockApi } from "./testing.ts";

// The checkout on the page of the shop (store-api.md 38) of the mock,
// exercised through the shop's API client: the start call with
// `ui: "elements"`, the form call with each of its refusals, and the order
// that is made of the form once the checkout is paid.

const mock = startMockApi();

const atta = [{ variantId: SKU.chakkiAtta5kg, quantity: 2 }];

const ADDRESS = {
  firstName: "Anna Maria",
  lastName: "van der Berg",
  company: null,
  street: "Am Alten Markt",
  houseNumber: "12 a",
  additionalLine: "3. OG",
  postalCode: "60313",
  city: "Frankfurt am Main",
  countryCode: "DE" as const,
  phone: "+4915112345678",
};

const BILLING = {
  firstName: "Berta",
  lastName: "Berg",
  street: "Kaiserstraße",
  houseNumber: "5",
  postalCode: "60311",
  city: "Frankfurt am Main",
  countryCode: "DE" as const,
};

const form = (change: Partial<CheckoutFormInput> = {}): CheckoutFormInput => ({
  address: ADDRESS,
  billingAddress: null,
  note: null,
  ...change,
});

/** A signed-in customer with two bags of atta and a checkout on the page of the shop. */
async function customerCheckout(
  email = "priya@example.com",
  key = "shop-checkout-1",
) {
  const client = await mock.signIn(email);
  const bill = await client.api.setCartItem(SKU.chakkiAtta5kg, 2);
  const { checkout } = await client.api.startCheckout(
    { ui: "elements", expectedTotal: bill.totals.total, language: "en" },
    key,
  );
  return { ...client, bill, checkout };
}

/** A visitor with the same cart and a checkout on the page of the shop. */
async function guestCheckout(key = "shop-guest-1") {
  const api = mock.guestApi();
  const bill = await api.previewCart(atta);
  const { checkout } = await api.startGuestCheckout(
    {
      ui: "elements",
      items: atta,
      expectedTotal: bill.totals.total,
      language: "de",
    },
    key,
  );
  return { api, bill, checkout };
}

/** The status, the code and the details of a call that is to be refused. */
async function refusalOf(call: () => Promise<unknown>) {
  try {
    await call();
  } catch (error) {
    if (!isApiError(error)) throw error;
    return { status: error.status, code: error.code, details: error.details };
  }
  throw new Error("The call was not refused.");
}

describe("starting a checkout on the page of the shop", () => {
  it("answers what Stripe.js is opened with, and no page at Stripe", async () => {
    const { api, checkout } = await customerCheckout();
    expect(checkout).toMatchObject({
      ui: "elements",
      status: "open",
      url: null,
      publishableKey: MOCK_PUBLISHABLE_KEY,
      // The field of the shop takes every code.
      codeField: false,
      order: null,
      failure: null,
    });
    expect(checkout.clientSecret).toMatch(/^cs_test_.+_secret_.+$/);
    // The order is made after the payment.
    expect((await api.listOrders()).items).toEqual([]);
  });

  it("has no field for a code even when the cart has none", async () => {
    const { checkout } = await guestCheckout();
    expect(checkout.codeField).toBe(false);
  });

  it("answers the same session for the same key, and a new one for a new key", async () => {
    const { api, bill, checkout } = await customerCheckout();
    const input = {
      ui: "elements" as const,
      expectedTotal: bill.totals.total,
      language: "en" as const,
    };
    const again = await api.startCheckout(input, "shop-checkout-1");
    expect(again.created).toBe(false);
    expect(again.checkout.checkoutId).toBe(checkout.checkoutId);
    expect(again.checkout.clientSecret).toBe(checkout.clientSecret);

    // A cart that changed is a new checkout: the one of before is closed.
    const next = await api.startCheckout(input, "shop-checkout-2");
    expect(next.created).toBe(true);
    expect(next.checkout.clientSecret).not.toBe(checkout.clientSecret);
    const earlier = await api.getCheckout(checkout.checkoutId, checkout.token);
    expect(earlier.checkout).toMatchObject({
      status: "replaced",
      clientSecret: null,
    });
  });

  it("keeps Stripe's page for a start without ui, with no client secret", async () => {
    const client = await mock.signIn("hosted@example.com");
    const bill = await client.api.setCartItem(SKU.chakkiAtta5kg, 2);
    const { checkout } = await client.api.startCheckout(
      { expectedTotal: bill.totals.total },
      "shop-hosted-1",
    );
    expect(checkout).toMatchObject({
      ui: "hosted",
      clientSecret: null,
      publishableKey: null,
    });
    expect(checkout.url).toContain("/__mock/checkout/");
  });

  it("refuses a ui it does not know", async () => {
    const client = await mock.signIn("ui@example.com");
    const bill = await client.api.setCartItem(SKU.chakkiAtta5kg, 2);
    expect(
      await refusalOf(() =>
        client.api.startCheckout(
          { ui: "embedded" as never, expectedTotal: bill.totals.total },
          "shop-ui-1",
        ),
      ),
    ).toMatchObject({ status: 400, code: "VALIDATION_FAILED" });
  });
});

describe("the form of the checkout page", () => {
  it("answers the form in the shape Stripe.js takes it, with the email of the account", async () => {
    const { api, checkout } = await customerCheckout("anna@example.com");
    const saved = await api.saveCheckoutForm(
      checkout.checkoutId,
      checkout.token,
      form(),
    );
    expect(saved.checkout).toMatchObject({
      checkoutId: checkout.checkoutId,
      ui: "elements",
      status: "open",
      clientSecret: checkout.clientSecret,
    });
    expect(saved.stripe).toEqual({
      email: "anna@example.com",
      shipping: {
        name: "Anna Maria van der Berg",
        address: {
          line1: "Am Alten Markt 12 a",
          line2: "3. OG",
          city: "Frankfurt am Main",
          postal_code: "60313",
          country: "DE",
        },
      },
      // "The same as the delivery address": one address for both.
      billing: {
        name: "Anna Maria van der Berg",
        address: {
          line1: "Am Alten Markt 12 a",
          line2: "3. OG",
          city: "Frankfurt am Main",
          postal_code: "60313",
          country: "DE",
        },
      },
    });
  });

  it("answers a billing address of its own, and the email a visitor typed", async () => {
    const { api, checkout } = await guestCheckout();
    const saved = await api.saveCheckoutForm(
      checkout.checkoutId,
      checkout.token,
      form({ email: "  Gast@Example.com ", billingAddress: BILLING }),
    );
    expect(saved.stripe.email).toBe("gast@example.com");
    expect(saved.stripe.billing).toEqual({
      name: "Berta Berg",
      address: {
        line1: "Kaiserstraße 5",
        line2: null,
        city: "Frankfurt am Main",
        postal_code: "60311",
        country: "DE",
      },
    });
    expect(saved.stripe.shipping.name).toBe("Anna Maria van der Berg");
  });

  it("does not look at the email a signed-in customer sends", async () => {
    const { api, checkout } = await customerCheckout("fixed@example.com");
    const saved = await api.saveCheckoutForm(
      checkout.checkoutId,
      checkout.token,
      form({ email: "other@example.com" }),
    );
    expect(saved.stripe.email).toBe("fixed@example.com");
  });

  it("400 VALIDATION_FAILED names the field of the address", async () => {
    const { api, checkout } = await customerCheckout();
    const refusal = await refusalOf(() =>
      api.saveCheckoutForm(
        checkout.checkoutId,
        checkout.token,
        form({ address: { ...ADDRESS, postalCode: "6031" } }),
      ),
    );
    expect(refusal).toMatchObject({ status: 400, code: "VALIDATION_FAILED" });
    expect(refusal.details).toEqual([
      { field: "address.postalCode", problems: [expect.any(String)] },
    ]);
  });

  it("400 VALIDATION_FAILED names the field of the billing address, and takes no phone number there", async () => {
    const { api, checkout } = await customerCheckout();
    const refusal = await refusalOf(() =>
      api.saveCheckoutForm(
        checkout.checkoutId,
        checkout.token,
        form({ billingAddress: { ...BILLING, city: "" } }),
      ),
    );
    expect(refusal.details).toEqual([
      { field: "billingAddress.city", problems: [expect.any(String)] },
    ]);
    expect(
      await refusalOf(() =>
        api.saveCheckoutForm(
          checkout.checkoutId,
          checkout.token,
          form({
            billingAddress: { ...BILLING, phone: "+4915112345678" } as never,
          }),
        ),
      ),
    ).toMatchObject({ status: 400, code: "VALIDATION_FAILED" });
  });

  it("400 VALIDATION_FAILED when a visitor sends no email", async () => {
    const { api, checkout } = await guestCheckout();
    const refusal = await refusalOf(() =>
      api.saveCheckoutForm(checkout.checkoutId, checkout.token, form()),
    );
    expect(refusal).toMatchObject({ status: 400, code: "VALIDATION_FAILED" });
    expect(refusal.details).toEqual([
      { field: "email", problems: [expect.any(String)] },
    ]);
  });

  it("400 VALIDATION_FAILED for a note that is too long", async () => {
    const { api, checkout } = await customerCheckout();
    expect(
      await refusalOf(() =>
        api.saveCheckoutForm(
          checkout.checkoutId,
          checkout.token,
          form({ note: "x".repeat(501) }),
        ),
      ),
    ).toMatchObject({ status: 400, code: "VALIDATION_FAILED" });
  });

  it("403 CUSTOMER_BLOCKED for a visitor whose address cannot place orders", async () => {
    await mock.signIn("blocked-form@example.com");
    await mock.control("customer", {
      email: "blocked-form@example.com",
      blocked: true,
    });
    const { api, checkout } = await guestCheckout();
    expect(
      await refusalOf(() =>
        api.saveCheckoutForm(
          checkout.checkoutId,
          checkout.token,
          form({ email: "blocked-form@example.com" }),
        ),
      ),
    ).toMatchObject({ status: 403, code: "CUSTOMER_BLOCKED" });
  });

  it("409 DELIVERY_COUNTRY_NOT_SERVED with the countries the shop delivers to", async () => {
    const { api, checkout } = await customerCheckout();
    await mock.control("shipping", { countries: ["AT"] });
    const refusal = await refusalOf(() =>
      api.saveCheckoutForm(checkout.checkoutId, checkout.token, form()),
    );
    expect(refusal).toMatchObject({
      status: 409,
      code: "DELIVERY_COUNTRY_NOT_SERVED",
      details: { countryCode: "DE", countries: ["AT"] },
    });
  });

  it.each(["completed", "processing", "replaced", "expired", "failed"])(
    "409 CHECKOUT_NOT_OPEN with the status %s",
    async (status) => {
      const { api, checkout } = await customerCheckout();
      await mock.control("checkout", {
        checkoutId: checkout.checkoutId,
        status,
      });
      const refusal = await refusalOf(() =>
        api.saveCheckoutForm(checkout.checkoutId, checkout.token, form()),
      );
      expect(refusal).toMatchObject({
        status: 409,
        code: "CHECKOUT_NOT_OPEN",
        details: { status },
      });
    },
  );

  it("409 CHECKOUT_NOT_OPEN for a checkout of Stripe's page", async () => {
    const client = await mock.signIn("page@example.com");
    const bill = await client.api.setCartItem(SKU.chakkiAtta5kg, 2);
    const { checkout } = await client.api.startCheckout(
      { expectedTotal: bill.totals.total },
      "shop-hosted-2",
    );
    expect(
      await refusalOf(() =>
        client.api.saveCheckoutForm(
          checkout.checkoutId,
          checkout.token,
          form(),
        ),
      ),
    ).toMatchObject({
      status: 409,
      code: "CHECKOUT_NOT_OPEN",
      details: { status: "open" },
    });
  });

  it("404 CHECKOUT_NOT_FOUND for an unknown checkout and for a wrong token", async () => {
    const { api, checkout } = await customerCheckout();
    for (const [id, token] of [
      ["0123456789abcdef01234567", checkout.token],
      [checkout.checkoutId, "wrong"],
    ]) {
      const refusal = await refusalOf(() =>
        api.saveCheckoutForm(id, token, form()),
      );
      expect(refusal).toMatchObject({
        status: 404,
        code: "CHECKOUT_NOT_FOUND",
      });
    }
  });

  it("a form that is refused changes nothing: the form of before stays", async () => {
    const { api, checkout } = await customerCheckout("stays@example.com");
    await api.saveCheckoutForm(checkout.checkoutId, checkout.token, form());
    await refusalOf(() =>
      api.saveCheckoutForm(
        checkout.checkoutId,
        checkout.token,
        form({ address: { ...ADDRESS, city: "" } }),
      ),
    );
    await mock.control("checkout", {
      checkoutId: checkout.checkoutId,
      pay: true,
    });
    const paid = await api.getCheckout(checkout.checkoutId, checkout.token);
    const { order } = await api.getOrder(paid.checkout.order!.orderNumber);
    expect(order.deliveryAddress.city).toBe("Frankfurt am Main");
  });
});

describe("the order of a checkout on the page of the shop", () => {
  it("has the fields of the form, the note and the billing address", async () => {
    const { api, bill, checkout } = await customerCheckout("order@example.com");
    await api.saveCheckoutForm(
      checkout.checkoutId,
      checkout.token,
      form({ note: "Bitte klingeln.", billingAddress: BILLING }),
    );
    // What the confirmation of Stripe.js does: found by the client secret.
    await mock.control("checkout", {
      clientSecret: checkout.clientSecret,
      pay: true,
    });
    const paid = await api.getCheckout(checkout.checkoutId, checkout.token);
    expect(paid.checkout).toMatchObject({
      status: "completed",
      clientSecret: null,
      order: { isGuest: false },
    });
    const { order } = await api.getOrder(paid.checkout.order!.orderNumber);
    expect(order.totals.total).toBe(bill.totals.total);
    expect(order.note).toBe("Bitte klingeln.");
    expect(order.deliveryAddress).toMatchObject({
      firstName: "Anna Maria",
      lastName: "van der Berg",
      street: "Am Alten Markt",
      houseNumber: "12 a",
      additionalLine: "3. OG",
      postalCode: "60313",
      city: "Frankfurt am Main",
      phone: "+4915112345678",
    });
    expect(order.billingAddress).toMatchObject({
      firstName: "Berta",
      lastName: "Berg",
      street: "Kaiserstraße",
      houseNumber: "5",
    });
    expect(order.billingSameAsDelivery).toBe(false);
    // The cart did its work.
    expect((await api.getCart()).lines).toEqual([]);
  });

  it("is made of what was sent last", async () => {
    const { api, checkout } = await customerCheckout("last@example.com");
    await api.saveCheckoutForm(
      checkout.checkoutId,
      checkout.token,
      form({ note: "First" }),
    );
    await api.saveCheckoutForm(
      checkout.checkoutId,
      checkout.token,
      form({ address: { ...ADDRESS, city: "Offenbach" }, note: null }),
    );
    await mock.control("checkout", {
      checkoutId: checkout.checkoutId,
      pay: true,
    });
    const paid = await api.getCheckout(checkout.checkoutId, checkout.token);
    const { order } = await api.getOrder(paid.checkout.order!.orderNumber);
    expect(order.deliveryAddress.city).toBe("Offenbach");
    // `null` took the note off.
    expect(order.note ?? null).toBeNull();
  });

  it("is a guest order for the address of the form", async () => {
    const { api, checkout } = await guestCheckout();
    await api.saveCheckoutForm(
      checkout.checkoutId,
      checkout.token,
      form({ email: "gast@example.com" }),
    );
    await mock.control("checkout", {
      checkoutId: checkout.checkoutId,
      pay: true,
    });
    const paid = await api.getCheckout(checkout.checkoutId, checkout.token);
    expect(paid.checkout).toMatchObject({
      status: "completed",
      order: { isGuest: true },
    });
    const { orderNumber, token } = paid.checkout.order!;
    const opened = await api.getGuestOrder(orderNumber, token!);
    expect(opened.order.deliveryAddress).toMatchObject({
      firstName: "Anna Maria",
      lastName: "van der Berg",
      street: "Am Alten Markt",
      houseNumber: "12 a",
    });
    expect(opened.payment.status).toBe("paid");
  });

  it("has what the wallet said when a wallet button paid, not the form", async () => {
    const { api, checkout } = await customerCheckout("wallet@example.com");
    await api.saveCheckoutForm(checkout.checkoutId, checkout.token, form());
    await mock.control("checkout", {
      checkoutId: checkout.checkoutId,
      pay: true,
      wallet: "apple_pay",
    });
    const paid = await api.getCheckout(checkout.checkoutId, checkout.token);
    const { order } = await api.getOrder(paid.checkout.order!.orderNumber);
    expect(order.deliveryAddress.street).not.toBe("Am Alten Markt");
  });

  it("subscribes the account when the box of the form was ticked and the order is paid", async () => {
    const { api, checkout } = await customerCheckout("news@example.com");
    await api.saveCheckoutForm(
      checkout.checkoutId,
      checkout.token,
      form({ marketingOptIn: true }),
    );
    expect((await api.getMe()).customer.communication.marketingOptIn).toBe(
      false,
    );
    await mock.control("checkout", {
      checkoutId: checkout.checkoutId,
      pay: true,
    });
    expect((await api.getMe()).customer.communication.marketingOptIn).toBe(
      true,
    );
  });

  it("the form of a paid checkout cannot be sent again", async () => {
    const { api, checkout } = await customerCheckout("done@example.com");
    await api.saveCheckoutForm(checkout.checkoutId, checkout.token, form());
    await mock.control("checkout", {
      checkoutId: checkout.checkoutId,
      pay: true,
    });
    try {
      await api.saveCheckoutForm(checkout.checkoutId, checkout.token, form());
      throw new Error("The call was not refused.");
    } catch (error) {
      expect(hasErrorCode(error, "CHECKOUT_NOT_OPEN")).toBe(true);
      if (hasErrorCode(error, "CHECKOUT_NOT_OPEN")) {
        expect(error.details.status).toBe("completed");
      }
    }
  });
});

describe("what the stand-in for Stripe.js of the browser tests asks the mock", () => {
  /** `GET /__mock/checkout-session`: what Stripe.js would know of a session. */
  const sessionOf = (clientSecret: string) =>
    fetch(
      `${mock.base()}/__mock/checkout-session?clientSecret=${encodeURIComponent(clientSecret)}`,
    );

  it("answers the total and the status of an open session, found by its client secret", async () => {
    const { api, bill, checkout } = await customerCheckout(
      "session@example.com",
    );
    const open = await sessionOf(checkout.clientSecret!);
    expect(open.status).toBe(200);
    expect(await open.json()).toEqual({
      status: "open",
      currency: "eur",
      total: bill.totals.total,
    });

    await api.saveCheckoutForm(checkout.checkoutId, checkout.token, form());
    await mock.control("checkout", {
      clientSecret: checkout.clientSecret,
      pay: true,
    });
    // A checkout that is paid has no client secret any more: its session
    // is over, and the page after the payment asks the API instead.
    expect((await sessionOf(checkout.clientSecret!)).status).toBe(400);
    const paid = await api.getCheckout(checkout.checkoutId, checkout.token);
    expect(paid.checkout).toMatchObject({
      status: "completed",
      clientSecret: null,
    });
  });

  it("knows no session for a client secret it did not make", async () => {
    expect((await sessionOf("cs_test_unknown_secret_x")).status).toBe(400);
    expect((await sessionOf("")).status).toBe(400);
  });

  it("a slow payment is processing first, and the form cannot be sent any more", async () => {
    const { api, checkout } = await customerCheckout("slow@example.com");
    await api.saveCheckoutForm(checkout.checkoutId, checkout.token, form());
    await mock.control("checkout", {
      clientSecret: checkout.clientSecret,
      pay: true,
      slow: true,
    });
    const waiting = await api.getCheckout(checkout.checkoutId, checkout.token);
    expect(waiting.checkout.status).toBe("processing");
    expect(waiting.checkout.order).toBeFalsy();
    const refusal = await refusalOf(() =>
      api.saveCheckoutForm(checkout.checkoutId, checkout.token, form()),
    );
    expect(refusal).toMatchObject({
      status: 409,
      code: "CHECKOUT_NOT_OPEN",
      details: { status: "processing" },
    });
  });
});

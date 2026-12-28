import { describe, expect, it } from "vitest";
import { hasErrorCode, isApiError } from "../src/lib/api/errors.ts";
import { SKU } from "./data/catalogue.ts";
import { startMockApi } from "./testing.ts";

// The checkout on Stripe's page (store-api.md 37) of the mock, exercised
// through the shop's API client: the start call of a customer and of a
// visitor, each refusal of the table, the status call in every state, and
// the page of the mock that stands in for Stripe's.

const mock = startMockApi();

const atta = [{ variantId: SKU.chakkiAtta5kg, quantity: 2 }];

/** A signed-in customer with two bags of atta in the cart. */
async function withAtta(email = "priya@example.com") {
  const client = await mock.signIn(email);
  const bill = await client.api.setCartItem(SKU.chakkiAtta5kg, 2);
  return { ...client, bill };
}

/** The status and the code of a call that is to be refused. */
async function refusalOf(call: () => Promise<unknown>) {
  try {
    await call();
  } catch (error) {
    if (!isApiError(error)) throw error;
    return { status: error.status, code: error.code };
  }
  throw new Error("The call was not refused.");
}

/** Follows no redirect: where the page of the mock sends the browser. */
async function locationOf(url: string): Promise<string> {
  const response = await fetch(url, { redirect: "manual" });
  expect(response.status).toBe(302);
  return response.headers.get("location") ?? "";
}

describe("the record of a cart (doc 34)", () => {
  const KEY = "7b1d3f52-9a6e-4c08-b2d4-5e8f0a1c3d27";
  const recorded = async () =>
    (await (await fetch(`${mock.base()}/__mock/consent`)).json()) as {
      carts: { cartKey: string; checkoutViewed: boolean }[];
      visits: { customerId: string; checkoutViewed: boolean }[];
    };

  it("notes the start of a visitor's checkout as the step the website no longer sends", async () => {
    const api = mock.guestApi();
    const { consent } = await api.recordCookieConsent({ action: "accept_all" });
    await api.trackCart({
      cartKey: KEY,
      consentId: consent.consentId,
      items: atta,
    });
    expect((await recorded()).carts[0].checkoutViewed).toBe(false);
    const bill = await api.previewCart(atta);
    await api.startGuestCheckout(
      {
        items: atta,
        expectedTotal: bill.totals.total,
        language: "en",
        cartKey: KEY,
      },
      "attempt-hosted-record-1",
    );
    expect((await recorded()).carts[0]).toMatchObject({
      cartKey: KEY,
      checkoutViewed: true,
    });
  });

  it("notes it for the cart of a customer whose visit is recorded", async () => {
    const { api, bill } = await withAtta("record-visit@example.com");
    await api.recordCartVisit({ referrer: "https://www.google.de" });
    expect((await recorded()).visits[0].checkoutViewed).toBe(false);
    await api.startCheckout(
      { expectedTotal: bill.totals.total, language: "en" },
      "attempt-hosted-record-2",
    );
    expect((await recorded()).visits[0].checkoutViewed).toBe(true);
  });
});

describe("starting the checkout of a customer", () => {
  it("opens a payment page for the stored cart, and no order", async () => {
    const { api, bill } = await withAtta();
    const started = await api.startCheckout(
      { expectedTotal: bill.totals.total, language: "en" },
      "attempt-hosted-1",
    );
    expect(started.created).toBe(true);
    expect(started.checkout).toMatchObject({
      status: "open",
      // No code and no coins in the cart: Stripe's page has the field.
      codeField: true,
      order: null,
      failure: null,
    });
    expect(started.checkout.url).toContain(
      `/__mock/checkout/${started.checkout.checkoutId}`,
    );
    expect(started.checkout.token.length).toBeGreaterThan(8);
    // The order is made after the payment.
    expect((await api.listOrders()).items).toEqual([]);
    // The cart stays until then.
    expect((await api.getCart()).lines).toHaveLength(1);
  });

  it("answers the same page for the same key, and replaces it for a new one", async () => {
    const { api, bill } = await withAtta();
    const input = { expectedTotal: bill.totals.total, language: "en" as const };
    const first = await api.startCheckout(input, "attempt-hosted-2");
    const again = await api.startCheckout(input, "attempt-hosted-2");
    expect(again.created).toBe(false);
    expect(again.checkout.checkoutId).toBe(first.checkout.checkoutId);
    expect(again.checkout.url).toBe(first.checkout.url);

    // One page per cart: a new attempt closes the earlier one.
    const next = await api.startCheckout(input, "attempt-hosted-3");
    expect(next.created).toBe(true);
    expect(next.checkout.checkoutId).not.toBe(first.checkout.checkoutId);
    const earlier = await api.getCheckout(
      first.checkout.checkoutId,
      first.checkout.token,
    );
    expect(earlier.checkout).toMatchObject({ status: "replaced", url: null });
  });

  it("takes the note and the box, and nothing it does not know", async () => {
    const { api, bill } = await withAtta("box@example.com");
    const started = await api.startCheckout(
      {
        expectedTotal: bill.totals.total,
        language: "de",
        note: "Bitte klingeln.",
        marketingOptIn: true,
      },
      "attempt-hosted-4",
    );
    expect(started.created).toBe(true);
    // The box of a signed-in customer counts from the start call.
    const { customer } = await api.getMe();
    expect(customer.communication.marketingOptIn).toBe(true);

    // No address, no consent: an unknown field is refused.
    expect(
      await refusalOf(() =>
        api.startCheckout(
          {
            expectedTotal: bill.totals.total,
            addressId: "66e1aaaaaaaaaaaaaaaaaaaa",
          } as never,
          "attempt-hosted-5",
        ),
      ),
    ).toEqual({ status: 400, code: "VALIDATION_FAILED" });
    expect(
      await refusalOf(() =>
        api.startCheckout(
          { expectedTotal: bill.totals.total, note: "x".repeat(501) },
          "attempt-hosted-6",
        ),
      ),
    ).toEqual({ status: 400, code: "VALIDATION_FAILED" });
  });

  it("says that the cart has a code: the page then has no field for one", async () => {
    const { api } = await withAtta("code@example.com");
    const bill = await api.applyDiscount("DIWALI10");
    expect(bill.discount?.applied).toBe(true);
    const started = await api.startCheckout(
      { expectedTotal: bill.totals.total, language: "en" },
      "attempt-hosted-7",
    );
    expect(started.checkout.codeField).toBe(false);
  });
});

describe("starting the checkout of a visitor", () => {
  it("opens a payment page for the cart of the browser", async () => {
    const api = mock.guestApi();
    const bill = await api.previewCart(atta);
    const started = await api.startGuestCheckout(
      {
        items: atta,
        expectedTotal: bill.totals.total,
        language: "de",
        note: "Hinterhaus",
        marketingOptIn: true,
      },
      "attempt-guest-1",
    );
    expect(started.created).toBe(true);
    expect(started.checkout).toMatchObject({ status: "open", codeField: true });
    // The way back is in the language of the start call.
    expect(await locationOf(`${started.checkout.url}/cancel`)).toBe(
      "http://localhost:3001/de/cart?checkout=cancelled",
    );
  });

  it("prices the code of the body", async () => {
    const api = mock.guestApi();
    const bill = await api.previewCart(atta, { discountCode: "DIWALI10" });
    expect(bill.discount?.applied).toBe(true);
    const started = await api.startGuestCheckout(
      {
        items: atta,
        discountCode: "DIWALI10",
        expectedTotal: bill.totals.total,
        language: "en",
      },
      "attempt-guest-2",
    );
    expect(started.checkout.codeField).toBe(false);
    // Without the code the total is another one.
    expect(
      await refusalOf(() =>
        api.startGuestCheckout(
          { items: atta, expectedTotal: bill.totals.total, language: "en" },
          "attempt-guest-3",
        ),
      ),
    ).toEqual({ status: 409, code: "ORDER_TOTAL_CHANGED" });
  });

  it("needs a cart", async () => {
    expect(
      await refusalOf(() =>
        mock
          .guestApi()
          .startGuestCheckout(
            { items: [], expectedTotal: 100, language: "en" },
            "attempt-guest-4",
          ),
      ),
    ).toEqual({ status: 400, code: "VALIDATION_FAILED" });
  });
});

describe("a start call that is refused", () => {
  it("400 IDEMPOTENCY_KEY_REQUIRED without a usable key", async () => {
    const { api, bill } = await withAtta();
    expect(
      await refusalOf(() =>
        api.startCheckout({ expectedTotal: bill.totals.total }, "short"),
      ),
    ).toEqual({ status: 400, code: "IDEMPOTENCY_KEY_REQUIRED" });
  });

  it("409 CART_EMPTY", async () => {
    const { api } = await mock.signIn("empty@example.com");
    expect(
      await refusalOf(() =>
        api.startCheckout({ expectedTotal: 100 }, "attempt-refused-1"),
      ),
    ).toEqual({ status: 409, code: "CART_EMPTY" });
  });

  it("409 ORDER_TOTAL_CHANGED with the bill of now", async () => {
    const { api, bill } = await withAtta();
    try {
      await api.startCheckout(
        { expectedTotal: bill.totals.total + 1 },
        "attempt-refused-2",
      );
      throw new Error("not refused");
    } catch (error) {
      if (!hasErrorCode(error, "ORDER_TOTAL_CHANGED")) throw error;
      expect(error.status).toBe(409);
      expect(error.details).toMatchObject({
        expectedTotal: bill.totals.total + 1,
        total: bill.totals.total,
      });
      expect(error.details.totals.total).toBe(bill.totals.total);
    }
  });

  it("409 ORDER_ITEMS_NOT_ORDERABLE with the lines", async () => {
    const { api, bill } = await withAtta();
    await mock.control("stock", { variantId: SKU.chakkiAtta5kg, quantity: 0 });
    try {
      await api.startCheckout(
        { expectedTotal: bill.totals.total },
        "attempt-refused-3",
      );
      throw new Error("not refused");
    } catch (error) {
      if (!hasErrorCode(error, "ORDER_ITEMS_NOT_ORDERABLE")) throw error;
      expect(error.status).toBe(409);
      expect(error.details.lines).toMatchObject([
        { variantId: SKU.chakkiAtta5kg, quantity: 2, issue: "sold_out" },
      ]);
    }
  });

  it("409 DISCOUNT_NOT_APPLICABLE for a visitor's code that does not exist", async () => {
    try {
      await mock
        .guestApi()
        .startGuestCheckout(
          { items: atta, discountCode: "NOSUCHCODE", expectedTotal: 100 },
          "attempt-refused-4",
        );
      throw new Error("not refused");
    } catch (error) {
      if (!hasErrorCode(error, "DISCOUNT_NOT_APPLICABLE")) throw error;
      expect(error.status).toBe(409);
      expect(error.details).toMatchObject({
        code: "NOSUCHCODE",
        reason: "not_found",
      });
    }
  });

  it("409 REWARDS_NOT_APPLICABLE when the coins stopped applying, and drops them", async () => {
    const { api } = await withAtta();
    const bill = await api.redeemCoins();
    expect(bill.rewards?.applied).toBe(true);
    await mock.control("rewards", {
      adjust: { email: "priya@example.com", coins: -100, reason: "misuse" },
    });
    try {
      await api.startCheckout(
        { expectedTotal: bill.totals.total },
        "attempt-refused-5",
      );
      throw new Error("not refused");
    } catch (error) {
      if (!hasErrorCode(error, "REWARDS_NOT_APPLICABLE")) throw error;
      expect(error.status).toBe(409);
      expect(error.details.reason).toBe("no_coins");
    }
    expect((await api.getCart()).rewards?.applied).toBe(false);
  });

  it("403 CUSTOMER_BLOCKED", async () => {
    const { api, bill } = await withAtta("blocked@example.com");
    await mock.control("customer", {
      email: "blocked@example.com",
      blocked: true,
    });
    const refusal = await refusalOf(() =>
      api.startCheckout(
        { expectedTotal: bill.totals.total },
        "attempt-refused-6",
      ),
    );
    // A blocked account may lose its session first; either way no page.
    expect([403, 401]).toContain(refusal.status);
  });

  it("409 LEGAL_DOCUMENTS_MISSING while the terms are not published", async () => {
    const { api, bill } = await withAtta();
    await mock.control("legal/publish", { type: "terms", published: false });
    expect(
      await refusalOf(() =>
        api.startCheckout(
          { expectedTotal: bill.totals.total },
          "attempt-refused-7",
        ),
      ),
    ).toEqual({ status: 409, code: "LEGAL_DOCUMENTS_MISSING" });
  });

  it("503 PAYMENTS_NOT_CONFIGURED while Stripe is not set up", async () => {
    const { api, bill } = await withAtta();
    await mock.control("stripe", { enabled: false });
    expect(
      await refusalOf(() =>
        api.startCheckout(
          { expectedTotal: bill.totals.total },
          "attempt-refused-8",
        ),
      ),
    ).toEqual({ status: 503, code: "PAYMENTS_NOT_CONFIGURED" });
  });
});

describe("how a checkout stands", () => {
  it("is asked with its token, with or without a session", async () => {
    const { api, bill } = await withAtta();
    const { checkout } = await api.startCheckout(
      { expectedTotal: bill.totals.total, language: "en" },
      "attempt-status-1",
    );
    const visitor = mock.guestApi();
    const asked = await visitor.getCheckout(
      checkout.checkoutId,
      checkout.token,
    );
    expect(asked.checkout).toMatchObject({
      checkoutId: checkout.checkoutId,
      status: "open",
      url: checkout.url,
    });
    expect(
      await refusalOf(() => visitor.getCheckout(checkout.checkoutId, "wrong")),
    ).toEqual({ status: 404, code: "CHECKOUT_NOT_FOUND" });
    expect(
      await refusalOf(() =>
        visitor.getCheckout("nosuchcheckout", checkout.token),
      ),
    ).toEqual({ status: 404, code: "CHECKOUT_NOT_FOUND" });
  });

  it("is completed with the order of the account once the page is paid", async () => {
    const { api, bill } = await withAtta();
    const { checkout } = await api.startCheckout(
      { expectedTotal: bill.totals.total, language: "en", note: "Ring twice" },
      "attempt-status-2",
    );
    expect(await locationOf(`${checkout.url}/pay`)).toBe(
      `http://localhost:3001/en/checkout/complete?checkout=${checkout.checkoutId}&token=${encodeURIComponent(checkout.token)}`,
    );
    const paid = await api.getCheckout(checkout.checkoutId, checkout.token);
    expect(paid.checkout).toMatchObject({
      status: "completed",
      url: null,
      failure: null,
      order: { isGuest: false },
    });
    const orderNumber = paid.checkout.order!.orderNumber;
    const { order } = await api.getOrder(orderNumber);
    expect(order.totals.total).toBe(bill.totals.total);
    expect(order.note).toBe("Ring twice");
    expect((await api.getOrderPayment(orderNumber)).payment.status).toBe(
      "paid",
    );
    // The cart did its work.
    expect((await api.getCart()).lines).toEqual([]);
    // The same key again: the checkout as it stands, no second page.
    const again = await api.startCheckout(
      { expectedTotal: bill.totals.total, language: "en", note: "Ring twice" },
      "attempt-status-2",
    );
    expect(again).toMatchObject({
      created: false,
      checkout: { status: "completed", url: null },
    });
  });

  it("is completed with a guest order and the token that opens it", async () => {
    const api = mock.guestApi();
    const bill = await api.previewCart(atta);
    const { checkout } = await api.startGuestCheckout(
      { items: atta, expectedTotal: bill.totals.total, language: "en" },
      "attempt-status-3",
    );
    await mock.control("checkout", {
      checkoutId: checkout.checkoutId,
      pay: true,
      email: "guest-of-stripe@example.com",
    });
    const paid = await api.getCheckout(checkout.checkoutId, checkout.token);
    expect(paid.checkout).toMatchObject({
      status: "completed",
      order: { isGuest: true },
    });
    const { orderNumber, token } = paid.checkout.order!;
    expect(typeof token).toBe("string");
    const opened = await api.getGuestOrder(orderNumber, token!);
    expect(opened.order.orderNumber).toBe(orderNumber);
    expect(opened.payment.status).toBe("paid");
  });

  it("is failed, with the reason, when the order could not be made after the payment", async () => {
    const { api, bill } = await withAtta();
    const { checkout } = await api.startCheckout(
      { expectedTotal: bill.totals.total },
      "attempt-status-4",
    );
    // The last bag went to somebody else while the customer paid.
    await mock.control("stock", { variantId: SKU.chakkiAtta5kg, quantity: 0 });
    await mock.control("checkout", {
      checkoutId: checkout.checkoutId,
      pay: true,
    });
    const failed = await api.getCheckout(checkout.checkoutId, checkout.token);
    expect(failed.checkout).toMatchObject({
      status: "failed",
      url: null,
      order: null,
      failure: { reason: "sold_out" },
    });
    expect((await api.listOrders()).items).toEqual([]);
  });

  it("can be processing, expired and replaced", async () => {
    const { api, bill } = await withAtta();
    const { checkout } = await api.startCheckout(
      { expectedTotal: bill.totals.total },
      "attempt-status-5",
    );
    const ask = async () =>
      (await api.getCheckout(checkout.checkoutId, checkout.token)).checkout;
    for (const status of ["processing", "expired", "replaced"] as const) {
      await mock.control("checkout", {
        checkoutId: checkout.checkoutId,
        status,
      });
      expect(await ask()).toMatchObject({ status, url: null, order: null });
    }
    await mock.control("checkout", {
      checkoutId: checkout.checkoutId,
      status: "failed",
      reason: "address_unusable",
    });
    expect(await ask()).toMatchObject({
      status: "failed",
      failure: { reason: "address_unusable" },
    });
  });

  it("a page that is not open any more pays nothing", async () => {
    const { api, bill } = await withAtta();
    const { checkout } = await api.startCheckout(
      { expectedTotal: bill.totals.total, language: "en" },
      "attempt-status-6",
    );
    const url = checkout.url!;
    await mock.control("checkout", {
      checkoutId: checkout.checkoutId,
      status: "expired",
    });
    expect(await locationOf(`${url}/pay`)).toBe(
      "http://localhost:3001/en/cart?checkout=cancelled",
    );
    expect((await api.listOrders()).items).toEqual([]);
  });
});

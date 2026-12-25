import { describe, expect, it } from "vitest";
import { fieldProblems, hasErrorCode } from "../src/lib/api/errors.ts";
import type {
  AddressInput,
  BillingAddressInput,
  CheckoutInput,
} from "../src/lib/api/types.ts";
import { consentVersions } from "../src/lib/checkout/order-attempt.ts";
import { SKU } from "./data/catalogue.ts";
import { startMockApi } from "./testing.ts";

// Addresses, checkout and orders of the mock, exercised through the shop's
// API client.

const mock = startMockApi();

const home: AddressInput = {
  firstName: "Priya",
  lastName: "Shah",
  street: "Hauptstraße",
  houseNumber: "12",
  postalCode: "60311",
  city: "Frankfurt am Main",
};

/** A customer with an address and two bags of atta in the cart (30.97 in total). */
async function readyToOrder(email = "priya@example.com") {
  const client = await mock.signIn(email);
  const { items } = await client.api.createAddress(home);
  const bill = await client.api.setCartItem(SKU.chakkiAtta5kg, 2);
  const legal = await client.api.listLegal();
  const input: CheckoutInput = {
    addressId: items[0].id,
    expectedTotal: bill.totals.total,
    consent: {
      accepted: true,
      versions: consentVersions(legal.items),
    },
  };
  return { ...client, input, bill };
}

/** Pays on the mock's payment page, as the browser would. */
function payOnPage(url: string, type: "card" | "paypal" = "card") {
  return fetch(`${url}/pay?type=${type}`, { redirect: "manual" });
}

describe("the picture of an order line", () => {
  it("is the one of the pack size that was ordered, or none", async () => {
    const { api, input } = await readyToOrder("pictures@example.com");
    await api.clearCart();
    await api.setCartItem(SKU.turmeric400g, 1);
    const bill = await api.setCartItem(SKU.turmeric1kg, 1);
    const { product: bag } = await api.getProduct("turmeric-powder-400g");
    const { order } = await api.checkout(
      { ...input, expectedTotal: bill.totals.total },
      "attempt-pictures",
    );
    // The small main picture of the 400 g bag; the 1 kg bag has none, and
    // is not shown with the picture of another size (doc VARIANT_IMAGES).
    expect(order.items.map((item) => item.imageUrl)).toEqual([
      bag.image!.sizes.small.url,
      null,
    ]);
    expect(order.preview.map((item) => item.imageUrl)).toEqual([
      bag.image!.sizes.small.url,
      null,
    ]);
  });
});

describe("addresses", () => {
  it("makes the first address the default and keeps one default", async () => {
    const { api } = await mock.signIn("anna@example.com");
    const first = await api.createAddress(home);
    expect(first.items).toHaveLength(1);
    expect(first.items[0]).toMatchObject({
      isDefault: true,
      countryCode: "DE",
      company: null,
    });
    const second = await api.createAddress({
      ...home,
      street: "Nebenweg",
      company: "Shah GmbH",
      isDefault: true,
    });
    expect(second.items.map((a) => a.isDefault)).toEqual([false, true]);
    const back = await api.setDefaultAddress(second.items[0].id);
    expect(back.items.map((a) => a.isDefault)).toEqual([true, false]);
  });

  it("changes single fields and clears optional ones with null", async () => {
    const { api } = await mock.signIn("anna@example.com");
    const { items } = await api.createAddress({
      ...home,
      company: "Shah GmbH",
    });
    const changed = await api.updateAddress(items[0].id, {
      city: "Berlin",
      postalCode: "10115",
      company: null,
    });
    expect(changed.items[0]).toMatchObject({
      city: "Berlin",
      postalCode: "10115",
      company: null,
      street: "Hauptstraße",
    });
  });

  it("gives the default to the first remaining address on delete", async () => {
    const { api } = await mock.signIn("anna@example.com");
    await api.createAddress(home);
    const two = await api.createAddress({ ...home, street: "Nebenweg" });
    const left = await api.deleteAddress(two.items[0].id);
    expect(left.items).toHaveLength(1);
    expect(left.items[0].isDefault).toBe(true);
  });

  it("validates like the API and names the field", async () => {
    const { api } = await mock.signIn("anna@example.com");
    const error = await api
      .createAddress({ ...home, postalCode: "6031" })
      .catch((e) => e);
    expect(hasErrorCode(error, "VALIDATION_FAILED")).toBe(true);
    if (hasErrorCode(error, "VALIDATION_FAILED")) {
      expect(error.details[0].field).toBe("postalCode");
    }
    const missing = await api
      .updateAddress("66e100000000000000000099", { city: "Köln" })
      .catch((e) => e);
    expect(hasErrorCode(missing, "ADDRESS_NOT_FOUND")).toBe(true);
  });

  it("stops at ten addresses", async () => {
    const { api } = await mock.signIn("anna@example.com");
    for (let i = 0; i < 10; i += 1) {
      await api.createAddress({ ...home, houseNumber: String(i + 1) });
    }
    const error = await api.createAddress(home).catch((e) => e);
    expect(hasErrorCode(error, "ADDRESS_LIMIT_REACHED")).toBe(true);
  });
});

describe("checkout", () => {
  it("turns the cart into an order that waits for its payment", async () => {
    const { api, input } = await readyToOrder();
    const result = await api.checkout(input, "attempt-0001");
    expect(result.created).toBe(true);
    const { order } = result;
    expect(order.orderNumber).toBe("RF-1085");
    expect(order).toMatchObject({
      status: "pending_payment",
      paymentStatus: "pending",
      total: 3097,
      itemCount: 2,
      canCancel: true,
    });
    expect(order.payment).toMatchObject({
      status: "pending",
      amount: 3097,
      paidAmount: 0,
      invoice: null,
      canPayOnline: true,
      lastFailure: null,
    });
    expect(result.checkout.url).toContain("/__mock/stripe/RF-1085");
    expect(order.payment.checkout).toEqual(result.checkout);
    expect(order.items[0]).toMatchObject({
      name: "Chakki Atta",
      quantity: 2,
      unitPrice: 1299,
      lineTotal: 2598,
    });
    // Optional address fields are absent on the order, not null.
    expect(order.deliveryAddress).not.toHaveProperty("company");
    expect(order.acceptedTerms.documents).toEqual([
      { type: "terms", version: 3 },
      { type: "privacy", version: 2 },
    ]);
    // Nothing is reserved and the cart is kept until the payment goes through.
    const cart = await api.getCart();
    expect(cart.lines).toHaveLength(1);
    const product = await api.getProduct("chakki-atta-5kg");
    expect(product.product.ordering?.remaining).toBe(120);
  });

  it("answers the first order and its page when the same key is sent again", async () => {
    const { api, input } = await readyToOrder();
    const first = await api.checkout(input, "attempt-0001");
    const again = await api.checkout(input, "attempt-0001");
    expect(again.created).toBe(false);
    expect(again.order.orderNumber).toBe(first.order.orderNumber);
    expect(again.checkout.url).toBe(first.checkout.url);
    const { items } = await api.listOrders();
    expect(items).toHaveLength(1);
  });

  it("needs an idempotency key", async () => {
    const { api, input } = await readyToOrder();
    const error = await api.checkout(input, "short").catch((e) => e);
    expect(hasErrorCode(error, "IDEMPOTENCY_KEY_REQUIRED")).toBe(true);
  });

  it("refuses when the total is not the one the customer saw", async () => {
    const { api, input } = await readyToOrder();
    await mock.control("price", { variantId: SKU.chakkiAtta5kg, price: 1399 });
    const error = await api.checkout(input, "attempt-0001").catch((e) => e);
    expect(hasErrorCode(error, "ORDER_TOTAL_CHANGED")).toBe(true);
    if (hasErrorCode(error, "ORDER_TOTAL_CHANGED")) {
      expect(error.details).toMatchObject({ expectedTotal: 3097, total: 3297 });
      expect(error.details.totals.subtotal).toBe(2798);
    }
    // Nothing was created: the same key works once the customer agrees.
    const agreed = await api.checkout(
      { ...input, expectedTotal: 3297 },
      "attempt-0001",
    );
    expect(agreed.created).toBe(true);
  });

  it("refuses when a legal text was republished meanwhile", async () => {
    const { api, input } = await readyToOrder();
    await mock.control("legal/republish", { type: "terms" });
    const error = await api.checkout(input, "attempt-0001").catch((e) => e);
    expect(hasErrorCode(error, "LEGAL_VERSION_CHANGED")).toBe(true);
    if (hasErrorCode(error, "LEGAL_VERSION_CHANGED")) {
      expect(error.details.current.terms).toBe(4);
    }
  });

  it("refuses lines that cannot be ordered and names them", async () => {
    const { api, input } = await readyToOrder();
    const bill = await api.setCartItem(SKU.kesarMango, 1);
    const error = await api
      .checkout({ ...input, expectedTotal: bill.totals.total }, "attempt-0001")
      .catch((e) => e);
    expect(hasErrorCode(error, "ORDER_ITEMS_NOT_ORDERABLE")).toBe(true);
    if (hasErrorCode(error, "ORDER_ITEMS_NOT_ORDERABLE")) {
      expect(error.details.lines).toEqual([
        expect.objectContaining({
          variantId: SKU.kesarMango,
          issue: "sold_out",
          remaining: 0,
        }),
      ]);
    }
  });

  it("refuses when the address is gone, payment is not set up, or the cart is empty", async () => {
    const { api, input } = await readyToOrder();
    const gone = await api
      .checkout(
        { ...input, addressId: "66e100000000000000000099" },
        "attempt-0001",
      )
      .catch((e) => e);
    expect(hasErrorCode(gone, "ADDRESS_NOT_FOUND")).toBe(true);

    await mock.control("stripe", { enabled: false });
    const off = await api.checkout(input, "attempt-0001").catch((e) => e);
    expect(hasErrorCode(off, "PAYMENTS_NOT_CONFIGURED")).toBe(true);

    await mock.control("stripe", { enabled: true });
    await api.clearCart();
    const empty = await api.checkout(input, "attempt-0001").catch((e) => e);
    expect(hasErrorCode(empty, "CART_EMPTY")).toBe(true);
  });

  it("is paid on the payment page: the stock is taken, the invoice issued, the cart emptied", async () => {
    const { api, input } = await readyToOrder();
    // 37 bags of bhujia are in stock, at most 12 per order.
    const bill = await api.setCartItem(SKU.bhujia, 12);
    const result = await api.checkout(
      { ...input, expectedTotal: bill.totals.total },
      "attempt-0001",
    );
    const back = await payOnPage(result.checkout.url);
    expect(back.status).toBe(302);
    expect(back.headers.get("location")).toBe(
      "http://localhost:3001/account/orders/RF-1085?payment=success",
    );

    const { order } = await api.getOrder("RF-1085");
    expect(order).toMatchObject({
      status: "confirmed",
      paymentStatus: "paid",
      canCancel: true,
    });
    expect(order.payment).toMatchObject({
      status: "paid",
      paidAmount: bill.totals.total,
      method: "card",
      checkout: null,
      canPayOnline: false,
    });
    expect(order.payment.invoice?.number).toMatch(/^INV-\d{4}-\d{6}$/);
    expect(
      (await api.getProduct("aloo-bhujia-400g")).product.ordering,
    ).toMatchObject({ remaining: 25, maxQuantity: 12 });
    expect((await api.getCart()).lines).toHaveLength(0);

    // The key of a paid order opens no new page.
    const again = await api
      .checkout({ ...input, expectedTotal: bill.totals.total }, "attempt-0001")
      .catch((e) => e);
    expect(hasErrorCode(again, "ORDER_NOT_PAYABLE")).toBe(true);
  });
});

describe("orders of a customer", () => {
  it("lists own orders newest first and reads one", async () => {
    const { api, input } = await readyToOrder();
    await api.checkout(input, "attempt-0001");
    const bill = await api.setCartItem(SKU.toorDal1kg, 1);
    await api.checkout(
      { ...input, expectedTotal: bill.totals.total },
      "attempt-0002",
    );
    const list = await api.listOrders();
    expect(list.items.map((o) => o.orderNumber)).toEqual([
      "RF-1086",
      "RF-1085",
    ]);
    expect(list.nextCursor).toBeNull();
    const { order } = await api.getOrder("rf-1085");
    expect(order.orderNumber).toBe("RF-1085");

    const stranger = await mock.signIn("someone@example.com");
    const error = await stranger.api.getOrder("RF-1085").catch((e) => e);
    expect(hasErrorCode(error, "ORDER_NOT_FOUND")).toBe(true);
  });

  it("gives an unpaid order up: the page is closed, nothing is charged", async () => {
    const { api, input } = await readyToOrder();
    const result = await api.checkout(input, "attempt-0001");
    const { order } = await api.cancelOrder("RF-1085", {
      reason: "changed_mind",
    });
    expect(order).toMatchObject({
      status: "cancelled",
      paymentStatus: "pending",
      canCancel: false,
    });
    expect(order.payment).toMatchObject({ checkout: null, paidAmount: 0 });
    expect(order.cancellation).toMatchObject({
      reason: "changed_mind",
      by: "customer",
    });
    // The page was closed: paying on it leads back without a payment.
    const back = await payOnPage(result.checkout.url);
    expect(back.headers.get("location")).toContain("?payment=cancelled");
    // Given up unpaid, the order is hidden from the customer (doc 9).
    const gone = await api.getOrder("RF-1085").catch((e) => e);
    expect(hasErrorCode(gone, "ORDER_NOT_FOUND")).toBe(true);
    expect((await api.listOrders()).items).toEqual([]);
    // Never paid: no invoice, and so no cancellation invoice.
    expect((await api.listInvoices()).items).toEqual([]);
  });

  it("cancels a paid order and puts its units back", async () => {
    const { api, input } = await readyToOrder();
    const bill = await api.setCartItem(SKU.bhujia, 10);
    const result = await api.checkout(
      { ...input, expectedTotal: bill.totals.total },
      "attempt-0001",
    );
    await payOnPage(result.checkout.url);
    expect(
      (await api.getProduct("aloo-bhujia-400g")).product.ordering?.remaining,
    ).toBe(27);
    const { order } = await api.cancelOrder("RF-1085", {
      reason: "ordered_by_mistake",
      text: "Wrong size.",
    });
    expect(order).toMatchObject({
      status: "cancelled",
      paymentStatus: "paid",
      canCancel: false,
    });
    expect(order.cancellation).toMatchObject({
      reason: "ordered_by_mistake",
      text: "Wrong size.",
      by: "customer",
    });
    expect(
      (await api.getProduct("aloo-bhujia-400g")).product.ordering?.remaining,
    ).toBe(37);
  });

  it("a cancelled paid order gets its cancellation invoice, once", async () => {
    const { api, input } = await readyToOrder();
    const result = await api.checkout(input, "attempt-0001");
    await payOnPage(result.checkout.url);
    const paid = (await api.getOrder("RF-1085")).order.payment;
    const { order: answer } = await api.cancelOrder("RF-1085", {
      reason: "changed_mind",
    });
    // The answer is from before the invoice step, as the API's is.
    expect(answer.payment.creditedAmount).toBe(0);

    const { order } = await api.getOrder("RF-1085");
    expect(order.payment).toMatchObject({
      status: "paid",
      paidAmount: paid.paidAmount,
      creditedAmount: paid.paidAmount,
      refundedAmount: 0,
    });
    // Oldest first on the order, newest first in the list of the account.
    const onOrder = await api.getOrderPayment("RF-1085");
    expect(onOrder.documents.map((d) => [d.type, d.creditReason])).toEqual([
      ["invoice", null],
      ["credit_note", "cancellation"],
    ]);
    const { items } = await api.listInvoices();
    expect(items[0]).toMatchObject({
      type: "credit_note",
      creditReason: "cancellation",
      invoiceNumber: paid.invoice!.number,
      orderNumber: "RF-1085",
      total: paid.paidAmount,
      paidAt: null,
    });
    expect(items[0].number).toMatch(/^CN-\d{4}-\d{6}$/);
    const { invoice: cancellation } = await api.getInvoice(items[0].number);
    expect(cancellation.creditReference).toBe("RF-1085");
    expect(cancellation.totals.total).toBe(paid.paidAmount);

    // Cancelling again answers the order unchanged and issues nothing more.
    await api.cancelOrder("RF-1085", { reason: "changed_mind" });
    expect((await api.listInvoices()).items).toHaveLength(2);
    expect((await api.getOrder("RF-1085")).order.payment.creditedAmount).toBe(
      paid.paidAmount,
    );
  });
});

describe("guest checkout", () => {
  const guestInput = async (email = "gita@example.com") => {
    const api = mock.guestApi();
    const items = [{ variantId: SKU.chakkiAtta5kg, quantity: 2 }];
    const bill = await api.previewCart(items);
    const legal = await api.listLegal();
    return {
      api,
      input: {
        email,
        items,
        address: home,
        expectedTotal: bill.totals.total,
        consent: {
          accepted: true as const,
          versions: consentVersions(legal.items),
        },
      },
    };
  };

  it("makes an order without an account, opened by its token", async () => {
    const { api, input } = await guestInput();
    const result = await api.guestCheckout(input, "guest-attempt-0001");
    expect(result.created).toBe(true);
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    expect(result.order).toMatchObject({
      orderNumber: "RF-1085",
      isGuest: true,
      status: "pending_payment",
      total: 3097,
    });
    expect(result.order.deliveryAddress).toMatchObject({
      firstName: "Priya",
      city: "Frankfurt am Main",
    });

    const opened = await api.getGuestOrder("rf-1085", result.token);
    expect(opened.order.orderNumber).toBe("RF-1085");
    expect(opened.payment.canPayOnline).toBe(true);
    expect(opened.documents).toEqual([]);

    const wrong = await api
      .getGuestOrder("RF-1085", "not-the-token-0000")
      .catch((e) => e);
    expect(hasErrorCode(wrong, "ORDER_TOKEN_INVALID")).toBe(true);
    const unknown = await api
      .getGuestOrder("RF-1099", result.token)
      .catch((e) => e);
    expect(hasErrorCode(unknown, "ORDER_NOT_FOUND")).toBe(true);

    // The same attempt again answers the first order, with its token.
    const again = await api.guestCheckout(input, "guest-attempt-0001");
    expect(again.created).toBe(false);
    expect(again.order.orderNumber).toBe("RF-1085");
    expect(again.token).toBe(result.token);
  });

  it("is paid on the page, which leads back to the guest order page, and has its invoice", async () => {
    const { api, input } = await guestInput();
    const { token, checkout } = await api.guestCheckout(
      input,
      "guest-attempt-0002",
    );
    const back = await payOnPage(checkout.url);
    expect(back.status).toBe(302);
    expect(back.headers.get("location")).toBe(
      `http://localhost:3001/guest/orders/RF-1085?token=${encodeURIComponent(token)}&payment=success`,
    );
    const paid = await api.getGuestOrder("RF-1085", token);
    expect(paid.order.status).toBe("confirmed");
    expect(paid.payment.status).toBe("paid");
    expect(paid.documents).toHaveLength(1);
    expect(paid.payment.invoice?.pdfPath).toBe(
      `/v1/store/guest/orders/RF-1085/invoices/${paid.documents[0].number}/pdf`,
    );
    const pdf = await fetch(
      `${mock.base()}${paid.payment.invoice!.pdfPath}?token=${encodeURIComponent(token)}`,
    );
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
    const refused = await fetch(
      `${mock.base()}${paid.payment.invoice!.pdfPath}?token=wrong-token-000`,
    );
    expect(refused.status).toBe(403);
  });

  it("a paid guest order that is cancelled has its cancellation invoice, with its PDF by the token", async () => {
    const { api, input } = await guestInput();
    const { token, checkout } = await api.guestCheckout(
      input,
      "guest-attempt-0005",
    );
    await payOnPage(checkout.url);
    await api.cancelGuestOrder("RF-1085", token, { reason: "changed_mind" });
    const cancelled = await api.getGuestOrder("RF-1085", token);
    expect(cancelled.order.status).toBe("cancelled");
    expect(cancelled.payment.creditedAmount).toBe(cancelled.payment.paidAmount);
    expect(cancelled.documents.map((d) => [d.type, d.creditReason])).toEqual([
      ["invoice", null],
      ["credit_note", "cancellation"],
    ]);
    expect(cancelled.documents[1].invoiceNumber).toBe(
      cancelled.documents[0].number,
    );
    const pdf = await fetch(
      `${mock.base()}/v1/store/guest/orders/RF-1085/invoices/${cancelled.documents[1].number}/pdf?token=${encodeURIComponent(token)}`,
    );
    expect(pdf.status).toBe(200);
    expect(Buffer.from(await pdf.arrayBuffer()).toString("latin1")).toContain(
      "Cancellation invoice CN-",
    );
  });

  it("can be given up unpaid by the guest; a wrong token cannot", async () => {
    const { api, input } = await guestInput();
    const { token } = await api.guestCheckout(input, "guest-attempt-0003");
    const refused = await api
      .cancelGuestOrder("RF-1085", "not-the-token-0000", {
        reason: "changed_mind",
      })
      .catch((e) => e);
    expect(hasErrorCode(refused, "ORDER_TOKEN_INVALID")).toBe(true);
    const { order } = await api.cancelGuestOrder("RF-1085", token, {
      reason: "changed_mind",
    });
    expect(order).toMatchObject({
      status: "cancelled",
      paymentStatus: "pending",
    });
    // Given up unpaid, the order is gone for the guest too (doc 20).
    const page = await api.payGuestOrder("RF-1085", token).catch((e) => e);
    expect(hasErrorCode(page, "ORDER_NOT_FOUND")).toBe(true);
  });

  it("says to sign in when the address has an account, and keeps a guest's orders under one record", async () => {
    await mock.signIn("anna@example.com");
    const { api, input } = await guestInput("anna@example.com");
    const taken = await api
      .guestCheckout(input, "guest-attempt-0004")
      .catch((e) => e);
    expect(hasErrorCode(taken, "CUSTOMER_EMAIL_TAKEN")).toBe(true);
    if (hasErrorCode(taken, "CUSTOMER_EMAIL_TAKEN")) {
      expect(taken.details).toEqual({ action: "sign_in" });
    }
    // A guest who orders twice has one record: the second order has the
    // next number, under the same email.
    const first = await guestInput("gita@example.com");
    await first.api.guestCheckout(first.input, "guest-attempt-0005");
    const second = await guestInput("gita@example.com");
    const result = await second.api.guestCheckout(
      second.input,
      "guest-attempt-0006",
    );
    expect(result.order.orderNumber).toBe("RF-1086");
    // A guest record cannot sign in: no password.
    const login = await mock
      .customerApi()
      .api.login({ email: "gita@example.com", password: "anything-at-all" })
      .catch((e) => e);
    expect(hasErrorCode(login, "CUSTOMER_CREDENTIALS_INVALID")).toBe(true);
  });

  it("checks the body like the account checkout", async () => {
    const { api, input } = await guestInput();
    const noKey = await api.guestCheckout(input, "x").catch((e) => e);
    expect(hasErrorCode(noKey, "IDEMPOTENCY_KEY_REQUIRED")).toBe(true);
    const badEmail = await api
      .guestCheckout({ ...input, email: "nope" }, "guest-attempt-0007")
      .catch((e) => e);
    expect(hasErrorCode(badEmail, "VALIDATION_FAILED")).toBe(true);
    const withLabel = await api
      .guestCheckout(
        { ...input, address: { ...home, label: "Home" } as typeof home },
        "guest-attempt-0008",
      )
      .catch((e) => e);
    expect(hasErrorCode(withLabel, "VALIDATION_FAILED")).toBe(true);
    const changed = await api
      .guestCheckout(
        { ...input, expectedTotal: input.expectedTotal + 1 },
        "guest-attempt-0009",
      )
      .catch((e) => e);
    expect(hasErrorCode(changed, "ORDER_TOTAL_CHANGED")).toBe(true);
  });
});

describe("the billing address of an order", () => {
  const billing: BillingAddressInput = {
    firstName: "Bina",
    lastName: "Payer",
    company: "Payer & Töchter",
    street: "Rechnungsweg",
    houseNumber: "7",
    additionalLine: "c/o Buchhaltung",
    postalCode: "80331",
    city: "München",
    countryCode: "DE",
  };

  it("is the delivery address while the checkout names no other", async () => {
    const { api, input } = await readyToOrder();
    const { order, checkout } = await api.checkout(input, "billing-0001");
    expect(checkout.url).toContain("/__mock/stripe/RF-1085");
    expect(order.billingSameAsDelivery).toBe(true);
    expect(order.billingAddress).toEqual(order.deliveryAddress);
    // `null` says the same as leaving the field out.
    const again = await api.checkout(
      { ...input, billingAddress: null },
      "billing-0002",
    );
    expect(again.order.orderNumber).toBe("RF-1086");
    expect(again.order.billingSameAsDelivery).toBe(true);
    expect(again.order.billingAddress).toEqual(again.order.deliveryAddress);
  });

  it("is kept with the order when the customer typed one, and the invoice is made out to it", async () => {
    const { api, input } = await readyToOrder();
    const result = await api.checkout(
      { ...input, billingAddress: billing },
      "billing-0003",
    );
    // The order is made and has its payment page.
    expect(result.created).toBe(true);
    expect(result.checkout.url).toContain("/__mock/stripe/RF-1085");
    expect(result.order.billingSameAsDelivery).toBe(false);
    expect(result.order.billingAddress).toEqual(billing);
    expect(result.order.deliveryAddress).toMatchObject({
      firstName: "Priya",
      street: "Hauptstraße",
      city: "Frankfurt am Main",
    });
    // The order page reads the same two addresses.
    const { order } = await api.getOrder("RF-1085");
    expect(order.billingAddress).toEqual(billing);
    expect(order.billingSameAsDelivery).toBe(false);
    // It is the address of this order, not one of the address book.
    expect((await api.listAddresses()).items).toHaveLength(1);

    await payOnPage(result.checkout.url);
    const paid = (await api.getOrder("RF-1085")).order;
    const { invoice } = await api.getInvoice(paid.payment.invoice!.number);
    expect(invoice.customer).toMatchObject({
      name: "Bina Payer",
      company: "Payer & Töchter",
      addressLines: [
        "Rechnungsweg 7",
        "c/o Buchhaltung",
        "80331 München",
        "Deutschland",
      ],
    });
    expect(invoice.deliveryAddress).toEqual({
      name: "Priya Shah",
      company: null,
      addressLines: [
        "Hauptstraße 12",
        "60311 Frankfurt am Main",
        "Deutschland",
      ],
    });
  });

  it("is not a second address when it is the delivery address typed again", async () => {
    const { api, input } = await readyToOrder();
    const result = await api.checkout(
      { ...input, billingAddress: { ...home, countryCode: "DE" } },
      "billing-0004",
    );
    expect(result.order.billingSameAsDelivery).toBe(true);
    expect(result.order.billingAddress).toEqual(result.order.deliveryAddress);
    await payOnPage(result.checkout.url);
    const paid = (await api.getOrder("RF-1085")).order;
    const { invoice } = await api.getInvoice(paid.payment.invoice!.number);
    expect(invoice.customer.name).toBe("Priya Shah");
    expect(invoice.deliveryAddress).toBeNull();
  });

  it("is checked like a delivery address, and a refusal names its field", async () => {
    const { api, input } = await readyToOrder();
    const refusedFor = async (billingAddress: unknown, key: string) => {
      const error = await api
        .checkout(
          { ...input, billingAddress: billingAddress as BillingAddressInput },
          key,
        )
        .catch((e) => e);
      expect(hasErrorCode(error, "VALIDATION_FAILED")).toBe(true);
      return Object.keys(fieldProblems(error));
    };
    expect(
      await refusedFor({ ...billing, postalCode: "8033" }, "billing-0005"),
    ).toEqual(["billingAddress.postalCode"]);
    const withoutCity: Record<string, unknown> = { ...billing };
    delete withoutCity.city;
    expect(await refusedFor(withoutCity, "billing-0006")).toEqual([
      "billingAddress.city",
    ]);
    expect(
      await refusedFor({ ...billing, countryCode: "AT" }, "billing-0007"),
    ).toEqual(["billingAddress.countryCode"]);
    // What a delivery address may carry and a billing address may not.
    expect(
      await refusedFor({ ...billing, phone: "+4915112345678" }, "billing-0008"),
    ).toEqual(["billingAddress.phone"]);
    expect(
      await refusedFor({ ...billing, label: "Office" }, "billing-0009"),
    ).toEqual(["billingAddress.label"]);
    expect(
      await refusedFor({ ...billing, isDefault: true }, "billing-0010"),
    ).toEqual(["billingAddress.isDefault"]);
    expect(await refusedFor("Bina Payer", "billing-0011")).toEqual([
      "billingAddress",
    ]);
    // No order was made by any of them.
    expect((await api.listOrders()).items).toHaveLength(0);
  });

  it("goes with a guest order the same way", async () => {
    const api = mock.guestApi();
    const items = [{ variantId: SKU.chakkiAtta5kg, quantity: 2 }];
    const bill = await api.previewCart(items);
    const legal = await api.listLegal();
    const input = {
      email: "gita@example.com",
      items,
      address: home,
      expectedTotal: bill.totals.total,
      consent: {
        accepted: true as const,
        versions: consentVersions(legal.items),
      },
    };

    const refused = await api
      .guestCheckout(
        {
          ...input,
          billingAddress: {
            ...billing,
            phone: "+4915112345678",
          } as BillingAddressInput,
        },
        "billing-guest-0001",
      )
      .catch((e) => e);
    expect(Object.keys(fieldProblems(refused))).toEqual([
      "billingAddress.phone",
    ]);

    const result = await api.guestCheckout(
      { ...input, billingAddress: billing },
      "billing-guest-0002",
    );
    expect(result.checkout.url).toContain(
      `/__mock/stripe/${result.order.orderNumber}`,
    );
    expect(result.order.billingSameAsDelivery).toBe(false);
    expect(result.order.billingAddress).toEqual(billing);
    // The guest order page reads the same.
    const opened = await api.getGuestOrder(
      result.order.orderNumber,
      result.token,
    );
    expect(opened.order.billingAddress).toEqual(billing);
    expect(opened.order.deliveryAddress).toMatchObject({ firstName: "Priya" });

    // Without one, the order has one address.
    const plain = await mock
      .guestApi()
      .guestCheckout(
        { ...input, email: "hari@example.com" },
        "billing-guest-0003",
      );
    expect(plain.order.billingSameAsDelivery).toBe(true);
    expect(plain.order.billingAddress).toEqual(plain.order.deliveryAddress);
  });
});

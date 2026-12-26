import { describe, expect, it } from "vitest";
import { ApiError } from "../src/lib/api/errors.ts";
import { consentVersions } from "../src/lib/checkout/order-attempt.ts";
import { SKU } from "./data/catalogue.ts";
import { startMockApi } from "./testing.ts";

// The ways of paying (doc 10.6) and the wallet of a paid order (10.1), as
// the mock answers them, through the shop's API client.

const mock = startMockApi();

const ids = async () =>
  (await mock.guestApi().listPaymentMethods()).methods.map(({ id }) => id);

describe("GET /v1/store/payment-methods", () => {
  it("answers the six ways of the shop, in the order to show them", async () => {
    const { methods } = await mock.guestApi().listPaymentMethods();
    expect(methods).toEqual([
      {
        id: "card",
        name: { en: "Credit or debit card", de: "Kredit- oder Debitkarte" },
        kind: "card",
        brands: ["visa", "mastercard", "amex"],
      },
      {
        id: "apple_pay",
        name: { en: "Apple Pay", de: "Apple Pay" },
        kind: "wallet",
      },
      { id: "klarna", name: { en: "Klarna", de: "Klarna" }, kind: "redirect" },
      {
        id: "google_pay",
        name: { en: "Google Pay", de: "Google Pay" },
        kind: "wallet",
      },
      { id: "paypal", name: { en: "PayPal", de: "PayPal" }, kind: "redirect" },
      { id: "link", name: { en: "Link", de: "Link" }, kind: "wallet" },
    ]);
  });

  it("may be kept for five minutes", async () => {
    const response = await fetch(`${mock.base()}/v1/store/payment-methods`);
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
  });

  it("answers only what is switched on, cards always among it", async () => {
    await mock.control("payment-methods", { methods: ["card", "paypal"] });
    expect(await ids()).toEqual(["card", "paypal"]);
    await mock.control("payment-methods", { methods: ["klarna"] });
    expect(await ids()).toEqual(["card", "klarna"]);
    await mock.control("payment-methods", { methods: [] });
    expect(await ids()).toEqual(["card"]);
  });

  it("fails when told to, and answers again afterwards", async () => {
    await mock.control("payment-methods", { answering: false });
    await expect(mock.guestApi().listPaymentMethods()).rejects.toBeInstanceOf(
      ApiError,
    );
    await mock.control("payment-methods", { answering: true });
    expect(await ids()).toHaveLength(6);
  });

  it("is whole again after a reset", async () => {
    await mock.control("payment-methods", {
      methods: ["card"],
      answering: false,
    });
    await fetch(`${mock.base()}/__mock/reset`, { method: "POST" });
    expect(await ids()).toHaveLength(6);
  });
});

/** An order of two bags of atta that waits on the mock's payment page. */
async function pendingOrder() {
  const client = await mock.signIn("priya@example.com");
  const { items } = await client.api.createAddress({
    firstName: "Priya",
    lastName: "Shah",
    street: "Hauptstraße",
    houseNumber: "12",
    postalCode: "60311",
    city: "Frankfurt am Main",
  });
  const bill = await client.api.setCartItem(SKU.chakkiAtta5kg, 2);
  const legal = await client.api.listLegal();
  const result = await client.api.checkout(
    {
      addressId: items[0].id,
      expectedTotal: bill.totals.total,
      consent: { accepted: true, versions: consentVersions(legal.items) },
    },
    "attempt-0001",
  );
  return {
    ...client,
    orderNumber: result.order.orderNumber,
    page: result.checkout.url,
  };
}

describe("the payment of an order", () => {
  it("has no wallet while it waits", async () => {
    const { api, orderNumber } = await pendingOrder();
    const { payment } = await api.getOrderPayment(orderNumber);
    expect(payment).toMatchObject({ method: null, wallet: null });
  });

  it("names the wallet a card payment came from", async () => {
    const { api, orderNumber, page } = await pendingOrder();
    await fetch(`${page}/pay?type=card&wallet=apple_pay`, {
      redirect: "manual",
    });
    const { payment } = await api.getOrderPayment(orderNumber);
    expect(payment).toMatchObject({
      status: "paid",
      method: "card",
      wallet: "apple_pay",
    });
  });

  it("names Klarna, and no wallet for a plain card", async () => {
    const klarna = await pendingOrder();
    await fetch(`${klarna.page}/pay?type=klarna`, { redirect: "manual" });
    expect(
      (await klarna.api.getOrderPayment(klarna.orderNumber)).payment,
    ).toMatchObject({ status: "paid", method: "klarna", wallet: null });
  });

  it("offers on its payment page only what is switched on", async () => {
    const { page } = await pendingOrder();
    const all = await (await fetch(page)).text();
    for (const label of [
      "card",
      "Apple Pay",
      "PayPal",
      "Klarna",
      "Google Pay",
    ]) {
      expect(all).toContain(label);
    }
    await mock.control("payment-methods", { methods: ["card", "paypal"] });
    const some = await (await fetch(page)).text();
    expect(some).toContain("Pay by card");
    expect(some).toContain("Pay with PayPal");
    expect(some).not.toMatch(/Apple Pay|Klarna|Google Pay/);
  });
});

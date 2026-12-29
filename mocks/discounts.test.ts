import { describe, expect, it } from "vitest";
import { hasErrorCode } from "../src/lib/api/errors.ts";
import type {
  AddressInput,
  CheckoutInput,
  GuestCheckoutInput,
} from "../src/lib/api/types.ts";
import {
  cartStamp,
  followCart,
  tryCode,
  type CodeAnswer,
} from "../src/features/cart/waiting-code.ts";
import { consentVersions } from "../src/lib/checkout/order-attempt.ts";
import { SKU } from "./data/catalogue.ts";
import { findDiscount } from "./discounts.ts";
import { startMockApi } from "./testing.ts";

// Discount codes on the checkout page (doc/DISCOUNT_CODES.md 1, 3 and 5;
// CUSTOMER_WEB_API_DOCUMENTATION 9.6), exercised through the shop's API
// client against the mock.

const mock = startMockApi();

const home: AddressInput = {
  firstName: "Priya",
  lastName: "Shah",
  street: "Hauptstraße",
  houseNumber: "12",
  postalCode: "60311",
  city: "Frankfurt am Main",
};

/** A customer with an address and two bags of atta (25.98 of goods, 4.99 delivery). */
async function withAtta(email = "priya@example.com", bags = 2) {
  const client = await mock.signIn(email);
  const { items } = await client.api.createAddress(home);
  await client.api.setCartItem(SKU.chakkiAtta5kg, bags);
  const legal = await client.api.listLegal();
  const input = (expectedTotal: number): CheckoutInput => ({
    addressId: items[0].id,
    expectedTotal,
    consent: {
      accepted: true,
      versions: consentVersions(legal.items),
    },
  });
  return { ...client, input };
}

/** Pays on the mock's payment page, as the browser would. */
function payOnPage(url: string) {
  return fetch(`${url}/pay?type=card`, { redirect: "manual" });
}

/** The code and the reason of a refusal; its texts have a test of their own. */
async function reasonOf(promise: Promise<unknown>) {
  try {
    await promise;
    return null;
  } catch (error) {
    if (hasErrorCode(error, "DISCOUNT_NOT_APPLICABLE")) {
      const { code, reason } = error.details;
      return { code, reason };
    }
    throw error;
  }
}

describe("applying a code", () => {
  it("takes a percent off the goods, not off delivery, and keeps the code with the cart", async () => {
    const { api } = await withAtta();
    // Typed in any case; stored upper case.
    const bill = await api.applyDiscount("diwali10");
    expect(bill.discount).toEqual({
      code: "DIWALI10",
      type: "percent",
      value: 10,
      amount: 260,
      applied: true,
      reason: null,
      // Nothing to say about a code that is applied.
      message: null,
      // Nothing is missing for a minimum (2026-12-29).
      minOrderValue: null,
      missingAmount: null,
      // A code for all products.
      scope: null,
    });
    expect(bill.lines[0]).toMatchObject({
      unitPrice: 1299,
      discountAmount: 260,
      lineTotal: 2338,
    });
    expect(bill.totals).toMatchObject({
      subtotal: 2598,
      discount: 260,
      deliveryFee: 499,
      total: 2837,
    });
    // VAT is computed on what is paid.
    expect(bill.totals.vat[0].gross).toBe(2837);
    expect(bill.totals.netTotal + bill.totals.vatTotal).toBe(2837);
    // Free delivery counts what is paid for the goods.
    expect(bill.delivery.missingForFree).toBe(5000 - 2338);

    // Every cart endpoint answers the same bill from now on.
    const again = await api.getCart();
    expect(again.discount?.code).toBe("DIWALI10");
    expect(again.totals.total).toBe(2837);
    const more = await api.setCartItem(SKU.chakkiAtta5kg, 3);
    expect(more.totals).toMatchObject({ subtotal: 3897, discount: 390 });
  });

  it("caps a fixed amount at the goods it applies to, and a second code replaces the first", async () => {
    const { api } = await withAtta();
    const five = await api.applyDiscount("WELCOME5");
    expect(five.discount).toMatchObject({
      type: "fixed",
      value: 500,
      amount: 500,
    });
    expect(five.totals.total).toBe(2598 - 500 + 499);
    const ten = await api.applyDiscount("DIWALI10");
    expect(ten.discount?.code).toBe("DIWALI10");
    expect(ten.totals.discount).toBe(260);
  });

  it("spreads the amount over the eligible lines in proportion, to the cent", async () => {
    const { api } = await withAtta();
    await api.setCartItem(SKU.mangoDrink, 4);
    const bill = await api.applyDiscount("DIWALI10");
    const shares = bill.lines.map((line) => line.discountAmount);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(bill.totals.discount);
    expect(bill.totals.discount).toBe(Math.round((2598 + 4 * 249) / 10));
    expect(bill.totals.vat.map((g) => g.vatRate)).toEqual([700, 1900]);
    expect(bill.totals.vat.reduce((sum, g) => sum + g.gross, 0)).toBe(
      bill.totals.total,
    );
    expect(bill.totals.total).toBe(
      bill.totals.subtotal - bill.totals.discount + bill.totals.deliveryFee,
    );
  });

  it("leaves reduced products out when the code excludes them", async () => {
    const { api } = await withAtta();
    await api.setCartItem(SKU.basmati5kg, 1); // on sale: 19.99 instead of 24.99
    const bill = await api.applyDiscount("NOSALE15");
    expect(bill.lines.map((line) => line.discountAmount)).toEqual([
      Math.round(2598 * 0.15),
      0,
    ]);
  });

  it("refuses with the reason, and keeps nothing", async () => {
    const { api } = await withAtta();
    const cases: [string, string][] = [
      ["NOPE", "not_found"],
      ["PAUSED", "inactive"],
      ["SOON", "not_started"],
      ["OLDTIMES", "expired"],
      ["GONE", "exhausted"],
    ];
    for (const [code, reason] of cases) {
      expect(await reasonOf(api.applyDiscount(code))).toEqual({ code, reason });
    }
    await api.setCartItem(SKU.chakkiAtta5kg, 1); // 12.99: below 20 €
    expect(await reasonOf(api.applyDiscount("WELCOME5"))).toEqual({
      code: "WELCOME5",
      reason: "below_minimum",
    });
    await api.removeCartItem(SKU.chakkiAtta5kg);
    await api.setCartItem(SKU.basmati5kg, 1); // only a product on sale
    expect(await reasonOf(api.applyDiscount("NOSALE15"))).toEqual({
      code: "NOSALE15",
      reason: "nothing_eligible",
    });
    expect((await api.getCart()).discount).toBeNull();
  });

  it("removes the code and answers the bill without it", async () => {
    const { api } = await withAtta();
    await api.applyDiscount("DIWALI10");
    const bill = await api.removeDiscount();
    expect(bill.discount).toBeNull();
    expect(bill.totals).toMatchObject({ discount: 0, total: 3097 });
    expect(bill.lines[0]).toMatchObject({ discountAmount: 0, lineTotal: 2598 });
  });
});

describe("at the checkout", () => {
  it("makes the order with the code, reserves a use, counts it when paid, and the invoice shows the line", async () => {
    const { api, input } = await withAtta();
    const bill = await api.applyDiscount("DIWALI10");
    const result = await api.checkout(
      input(bill.totals.total),
      "key-discount-1",
    );
    expect(result.order.discount).toEqual({
      code: "DIWALI10",
      type: "percent",
      value: 10,
      amount: 260,
      state: "reserved",
    });
    expect(result.order.totals.discount).toBe(260);
    expect(result.order.items[0].discountAmount).toBe(260);
    expect(result.order.payment.amount).toBe(2837);

    await payOnPage(result.checkout.url);
    const { order } = await api.getOrder(result.order.orderNumber);
    expect(order.status).toBe("confirmed");
    expect(order.discount?.state).toBe("used");
    expect(order.finalTotals.discount).toBe(260);

    const documents = await api.listInvoices({
      orderNumber: order.orderNumber,
    });
    const { invoice } = await api.getInvoice(documents.items[0].number);
    expect(invoice.lines.at(-1)).toMatchObject({
      description: "Discount DIWALI10",
      quantity: 1,
      lineTotal: -260,
      vatRate: 700,
    });
    expect(invoice.totals.discount).toBe(260);
    expect(invoice.totals.total).toBe(2837);

    // The paid order let go of the code: the next cart starts without one.
    const next = await api.setCartItem(SKU.toorDal1kg, 1);
    expect(next.discount).toBeNull();
  });

  it("gives a use back when the order is given up unpaid", async () => {
    const { api, input } = await withAtta();
    const bill = await api.applyDiscount("DIWALI10");
    const result = await api.checkout(
      input(bill.totals.total),
      "key-discount-2",
    );
    const { order } = await api.cancelOrder(result.order.orderNumber, {
      reason: "changed_mind",
    });
    expect(order.discount?.state).toBe("released");
  });

  it("a code the customer already paid with once is refused the second time", async () => {
    const { api, input } = await withAtta();
    const bill = await api.applyDiscount("WELCOME5");
    const result = await api.checkout(
      input(bill.totals.total),
      "key-discount-3",
    );
    await payOnPage(result.checkout.url);
    await api.setCartItem(SKU.chakkiAtta5kg, 2);
    expect(await reasonOf(api.applyDiscount("WELCOME5"))).toEqual({
      code: "WELCOME5",
      reason: "already_used",
    });
  });

  it("refuses a code that stopped applying with 409, removes it, and the bill is plain again", async () => {
    const { api, input } = await withAtta();
    await api.applyDiscount("WELCOME5");
    // The cart shrinks below the minimum of 20 €: the code stays on the
    // bill, not applied, with its reason.
    const shrunk = await api.setCartItem(SKU.chakkiAtta5kg, 1);
    expect(shrunk.discount).toMatchObject({
      code: "WELCOME5",
      amount: 0,
      applied: false,
      reason: "below_minimum",
    });
    expect(shrunk.totals).toMatchObject({ discount: 0, total: 1299 + 499 });

    const error = await api
      .checkout(input(shrunk.totals.total), "key-discount-4")
      .catch((caught: unknown) => caught);
    expect(hasErrorCode(error, "DISCOUNT_NOT_APPLICABLE")).toBe(true);
    if (hasErrorCode(error, "DISCOUNT_NOT_APPLICABLE")) {
      expect(error.status).toBe(409);
      expect(error.details).toEqual({
        code: "WELCOME5",
        reason: "below_minimum",
        // The text for the reason in both languages (2026-12-24), with
        // the amount to add and the two figures (2026-12-29).
        messages: {
          en: "Add €7.01 more to your cart to use this discount code.",
          de: "Legen Sie noch Artikel im Wert von 7,01\u00a0€ in den Warenkorb, um diesen Rabattcode zu nutzen.",
        },
        minOrderValue: 2000,
        missingAmount: 701,
      });
    }
    expect((await api.getCart()).discount).toBeNull();

    // The order goes through without the code.
    const result = await api.checkout(input(1798), "key-discount-4");
    expect(result.order.discount).toBeNull();
    expect(result.order.totals.discount).toBe(0);
  });

  it("validates the body", async () => {
    const { api } = await withAtta();
    const tooLong = await api
      .applyDiscount("X".repeat(41))
      .catch((caught: unknown) => caught);
    expect(hasErrorCode(tooLong, "VALIDATION_FAILED")).toBe(true);
    const empty = await api
      .applyDiscount("  ")
      .catch((caught: unknown) => caught);
    expect(hasErrorCode(empty, "VALIDATION_FAILED")).toBe(true);
  });
});

// The amount that is missing for the minimum of a code (store-api.md 9.6,
// since 2026-12-29). WELCOME5 takes 5 € off from 20 € of goods; a bag of
// atta is 12.99, a pack of toor dal 4.49.
describe("a code under its minimum", () => {
  const ADD_701 = "Add €7.01 more to your cart to use this discount code.";
  const ADD_701_DE =
    "Legen Sie noch Artikel im Wert von 7,01\u00a0€ in den Warenkorb, um diesen Rabattcode zu nutzen.";
  const ADD_252 = "Add €2.52 more to your cart to use this discount code.";
  const bag = { variantId: SKU.chakkiAtta5kg, quantity: 1 };
  const dal = (quantity: number) => ({ variantId: SKU.toorDal1kg, quantity });

  it("refuses a customer with the amount to add in both languages and the two figures, and keeps nothing", async () => {
    const { api } = await withAtta("priya@example.com", 1);
    const error = await api
      .applyDiscount("welcome5")
      .catch((caught: unknown) => caught);
    expect(hasErrorCode(error, "DISCOUNT_NOT_APPLICABLE")).toBe(true);
    if (hasErrorCode(error, "DISCOUNT_NOT_APPLICABLE")) {
      expect(error.status).toBe(400);
      // The message of the error is the English text.
      expect(error.message).toBe(ADD_701);
      expect(error.details).toEqual({
        code: "WELCOME5",
        reason: "below_minimum",
        messages: { en: ADD_701, de: ADD_701_DE },
        minOrderValue: 2000,
        missingAmount: 701,
      });
    }
    expect((await api.getCart()).discount).toBeNull();
  });

  it("answers the amount of the moment to the same call after the cart changed, and applies the code once the minimum is reached", async () => {
    const { api } = await withAtta("priya@example.com", 1);
    const missing = async () => {
      const error = await api
        .applyDiscount("WELCOME5")
        .catch((caught: unknown) => caught);
      if (!hasErrorCode(error, "DISCOUNT_NOT_APPLICABLE")) throw error;
      return [error.details.missingAmount, error.details.messages?.en];
    };
    expect(await missing()).toEqual([701, ADD_701]);
    await api.setCartItem(SKU.toorDal1kg, 1);
    expect(await missing()).toEqual([252, ADD_252]);
    await api.setCartItem(SKU.toorDal1kg, 2);
    const bill = await api.applyDiscount("WELCOME5");
    expect(bill.discount).toMatchObject({
      code: "WELCOME5",
      amount: 500,
      applied: true,
      reason: null,
      message: null,
      minOrderValue: null,
      missingAmount: null,
    });
  });

  it("a visitor's bill says the same with every pricing, in the language of the request, until the code applies by itself", async () => {
    const api = mock.guestApi();
    const first = await api.previewCart([bag], { discountCode: "WELCOME5" });
    expect(first.discount).toMatchObject({
      code: "WELCOME5",
      amount: 0,
      applied: false,
      reason: "below_minimum",
      message: ADD_701,
      minOrderValue: 2000,
      missingAmount: 701,
    });
    expect(first.totals.discount).toBe(0);
    const german = await api.previewCart([bag], {
      discountCode: "WELCOME5",
      locale: "de",
    });
    // The German amount has a non-breaking space before the euro sign.
    expect(german.discount?.message).toBe(ADD_701_DE);

    const closer = await api.previewCart([bag, dal(1)], {
      discountCode: "WELCOME5",
    });
    expect(closer.discount).toMatchObject({
      applied: false,
      message: ADD_252,
      missingAmount: 252,
    });

    const reached = await api.previewCart([bag, dal(2)], {
      discountCode: "WELCOME5",
    });
    expect(reached.discount).toMatchObject({
      applied: true,
      amount: 500,
      reason: null,
      message: null,
      minOrderValue: null,
      missingAmount: null,
    });
    expect(reached.totals.discount).toBe(500);
  });

  it("a code that was applied and falls under its minimum stays with the cart, says the amount, and applies again when the cart grows", async () => {
    const { api } = await withAtta();
    await api.applyDiscount("WELCOME5");
    const shrunk = await api.setCartItem(SKU.chakkiAtta5kg, 1);
    expect(shrunk.discount).toMatchObject({
      applied: false,
      reason: "below_minimum",
      message: ADD_701,
      minOrderValue: 2000,
      missingAmount: 701,
    });
    const grown = await api.setCartItem(SKU.chakkiAtta5kg, 2);
    expect(grown.discount).toMatchObject({
      applied: true,
      amount: 500,
      message: null,
      missingAmount: null,
    });
  });

  it("says nothing about a minimum for another reason", async () => {
    const api = mock.guestApi();
    const expired = await api.previewCart([bag], { discountCode: "OLDTIMES" });
    expect(expired.discount).toMatchObject({
      reason: "expired",
      minOrderValue: null,
      missingAmount: null,
    });
    const { api: customer } = await withAtta("priya@example.com", 1);
    const error = await customer
      .applyDiscount("OLDTIMES")
      .catch((caught: unknown) => caught);
    if (!hasErrorCode(error, "DISCOUNT_NOT_APPLICABLE")) throw error;
    expect(error.details).not.toHaveProperty("minOrderValue");
    expect(error.details).not.toHaveProperty("missingAmount");
  });

  // The field of the cart, as the shop drives it for a customer
  // (`src/features/cart/waiting-code.ts`): the refused code waits, is sent
  // again when the cart changed, and applies by itself.
  it("a customer's waiting code follows the cart through the shop's own follower, and another reason ends the waiting", async () => {
    const { api } = await withAtta("priya@example.com", 1);
    const page = { cart: cartStamp(await api.getCart()) };
    const said: CodeAnswer[] = [];
    const first = await tryCode(
      (code) => api.applyDiscount(code),
      "welcome5",
      "de",
    );
    expect(first).toEqual({ kind: "waiting", message: ADD_701_DE, bill: null });

    const follower = followCart({
      tried: page.cart,
      cart: () => page.cart,
      retry: () => tryCode((code) => api.applyDiscount(code), "welcome5", "en"),
      onAnswer: (answer) => said.push(answer),
      delay: 5,
    });
    /** The cart changed; the page shows its bill and looks. */
    const change = async (quantity: number) => {
      page.cart = cartStamp(await api.setCartItem(SKU.toorDal1kg, quantity));
      follower.look();
      await new Promise((resolve) => setTimeout(resolve, 30));
      await follower.idle();
    };
    await change(1);
    expect(said).toEqual([{ kind: "waiting", message: ADD_252, bill: null }]);
    await change(2);
    expect(said[1]).toMatchObject({
      kind: "kept",
      bill: { discount: { code: "WELCOME5", applied: true, amount: 500 } },
    });
    // The API keeps the code with the cart now.
    expect((await api.getCart()).discount).toMatchObject({ applied: true });
    // Nothing is sent any more.
    await change(3);
    expect(said).toHaveLength(2);

    // A code that waits and then runs out is refused, and the waiting ends.
    const other = await withAtta("gita@example.com", 1);
    const heard: CodeAnswer[] = [];
    const stamp = { cart: cartStamp(await other.api.getCart()) };
    const ending = followCart({
      tried: stamp.cart,
      cart: () => stamp.cart,
      retry: () =>
        tryCode((code) => other.api.applyDiscount(code), "WELCOME5", "en"),
      onAnswer: (answer) => heard.push(answer),
      delay: 5,
    });
    // Switched off by the admin meanwhile (the mock runs in this process;
    // its reset before the next test switches the code on again).
    findDiscount("WELCOME5")!.isActive = false;
    stamp.cart = cartStamp(await other.api.setCartItem(SKU.toorDal1kg, 1));
    ending.look();
    await new Promise((resolve) => setTimeout(resolve, 30));
    await ending.idle();
    expect(heard).toEqual([
      {
        kind: "refused",
        reason: "inactive",
        message: "This code is no longer valid.",
      },
    ]);
  });
});

// Who a code is for (discount-codes.md 2.2 and 5.1, 2026-12-24): everybody,
// customers with an account, or the people behind some email addresses.
// MEMBERS10 is for customers with an account; VIP10 for gita@example.com
// and priya@example.com; FRIENDS5 for anna@example.com.
describe("who a code is for", () => {
  const atta = [{ variantId: SKU.chakkiAtta5kg, quantity: 2 }];

  /** A guest's order of two bags of atta, as the checkout page sends it. */
  async function guestOrder(
    email: string,
    code: { discountCode: string; discountEmailToken?: string },
    expectedTotal: number,
  ): Promise<GuestCheckoutInput> {
    const legal = await mock.guestApi().listLegal();
    return {
      email,
      items: atta,
      address: home,
      ...code,
      expectedTotal,
      consent: { accepted: true, versions: consentVersions(legal.items) },
    };
  }

  /** The address confirmed with the six digits the mock "emailed". */
  async function confirmed(email: string, discountCode = "VIP10") {
    const api = mock.guestApi();
    await api.requestDiscountEmailCode({ discountCode, email });
    const verificationCode = await mock.discountEmailCode(email);
    if (!verificationCode) throw new Error(`No code was sent to ${email}.`);
    return api.confirmDiscountEmail({ email, verificationCode });
  }

  it("says why in the language of the request on the bill, and in both languages on the error", async () => {
    const api = mock.guestApi();
    const english = await api.previewCart(atta, { discountCode: "OLDTIMES" });
    expect(english.discount).toMatchObject({
      applied: false,
      reason: "expired",
      message: "This code has expired.",
    });
    const german = await api.previewCart(atta, {
      discountCode: "OLDTIMES",
      locale: "de",
    });
    expect(german.discount?.message).toBe("Dieser Code ist abgelaufen.");
    // A code nobody made has its text too.
    const unknown = await api.previewCart(atta, { discountCode: "NOPE" });
    expect(unknown.discount).toMatchObject({
      reason: "not_found",
      message: "This code does not exist.",
    });

    const { api: customer } = await withAtta();
    const error = await customer
      .applyDiscount("OLDTIMES")
      .catch((caught: unknown) => caught);
    expect(hasErrorCode(error, "DISCOUNT_NOT_APPLICABLE")).toBe(true);
    if (hasErrorCode(error, "DISCOUNT_NOT_APPLICABLE")) {
      expect(error.status).toBe(400);
      // The message of the error is the English text.
      expect(error.message).toBe("This code has expired.");
      expect(error.details.messages).toEqual({
        en: "This code has expired.",
        de: "Dieser Code ist abgelaufen.",
      });
    }
  });

  it("a code for customers with an account is refused to a visitor and taken from a customer", async () => {
    const visitor = await mock
      .guestApi()
      .previewCart(atta, { discountCode: "members10" });
    expect(visitor.discount).toMatchObject({
      code: "MEMBERS10",
      amount: 0,
      applied: false,
      reason: "sign_in_required",
      message:
        "This code is for customers with an account. Please sign in to use it.",
    });
    expect(visitor.totals.discount).toBe(0);

    // The guest checkout refuses it too, and makes no order.
    const refused = await mock
      .guestApi()
      .guestCheckout(
        await guestOrder(
          "gita@example.com",
          { discountCode: "MEMBERS10" },
          visitor.totals.total,
        ),
        "eligibility-0001",
      )
      .catch((caught: unknown) => caught);
    expect(hasErrorCode(refused, "DISCOUNT_NOT_APPLICABLE")).toBe(true);
    if (hasErrorCode(refused, "DISCOUNT_NOT_APPLICABLE")) {
      expect(refused.status).toBe(409);
      expect(refused.details.reason).toBe("sign_in_required");
    }

    const { api } = await withAtta();
    const bill = await api.applyDiscount("MEMBERS10");
    expect(bill.discount).toMatchObject({ applied: true, amount: 260 });
  });

  it("a customer uses a code for some addresses with the address of the account, and has nothing to confirm", async () => {
    const { api } = await withAtta("priya@example.com");
    const bill = await api.applyDiscount("VIP10");
    expect(bill.discount).toMatchObject({
      code: "VIP10",
      applied: true,
      amount: 260,
      message: null,
    });

    // An account whose address is not on the code is told so.
    const other = await withAtta("anna@example.com");
    expect(await reasonOf(other.api.applyDiscount("VIP10"))).toEqual({
      code: "VIP10",
      reason: "email_not_eligible",
    });
    expect((await other.api.getCart()).discount).toBeNull();
  });

  it("a guest gives the address, confirms it, and the bill and the order carry the discount", async () => {
    const api = mock.guestApi();
    // No address yet.
    const first = await api.previewCart(atta, { discountCode: "VIP10" });
    expect(first.discount).toMatchObject({
      applied: false,
      reason: "email_required",
      message:
        "This code is for certain email addresses. Please enter your email address first.",
    });
    // An address, not confirmed: the answer is the same for an address of
    // the code and for any other.
    for (const email of ["gita@example.com", "stranger@example.com"]) {
      const bill = await api.previewCart(atta, {
        discountCode: "VIP10",
        email,
      });
      expect(bill.discount).toMatchObject({
        applied: false,
        reason: "email_verification_required",
      });
    }

    const proof = await confirmed("gita@example.com");
    expect(proof.discountEmailToken).toMatch(
      /^[a-z0-9]{6,12}\.[A-Za-z0-9_-]{43}$/,
    );
    // Two hours from now.
    const minutes = (Date.parse(proof.expiresAt) - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(119);
    expect(minutes).toBeLessThanOrEqual(120);

    const bill = await api.previewCart(atta, {
      discountCode: "VIP10",
      email: "Gita@Example.com",
      discountEmailToken: proof.discountEmailToken,
    });
    expect(bill.discount).toMatchObject({ applied: true, amount: 260 });
    expect(bill.totals).toMatchObject({ discount: 260, total: 2837 });

    // The proof is of that one address.
    const borrowed = await api.previewCart(atta, {
      discountCode: "VIP10",
      email: "priya@example.com",
      discountEmailToken: proof.discountEmailToken,
    });
    expect(borrowed.discount?.reason).toBe("email_verification_required");

    const result = await api.guestCheckout(
      await guestOrder(
        "gita@example.com",
        { discountCode: "VIP10", discountEmailToken: proof.discountEmailToken },
        bill.totals.total,
      ),
      "eligibility-0002",
    );
    expect(result.order.discount).toMatchObject({
      code: "VIP10",
      amount: 260,
      state: "reserved",
    });
    expect(result.order.totals.total).toBe(2837);
  });

  it("sends a code only to an address of the discount code, and answers the same either way", async () => {
    const api = mock.guestApi();
    const answer = { accepted: true, validMinutes: 15, resendAfterSeconds: 60 };
    expect(
      await api.requestDiscountEmailCode({
        discountCode: "vip10",
        email: "Gita@Example.com",
      }),
    ).toEqual(answer);
    const code = await mock.discountEmailCode("gita@example.com");
    expect(code).toMatch(/^\d{6}$/);
    // Not within the minute: the code that waits stays the one.
    await api.requestDiscountEmailCode({
      discountCode: "VIP10",
      email: "gita@example.com",
    });
    expect(await mock.discountEmailCode("gita@example.com")).toBe(code);

    // An address the code does not name, a code for everybody, a code
    // nobody made: the same answer, and nothing is sent.
    for (const [discountCode, email] of [
      ["VIP10", "stranger@example.com"],
      ["DIWALI10", "gita2@example.com"],
      ["NOPE", "gita3@example.com"],
    ]) {
      expect(
        await api.requestDiscountEmailCode({ discountCode, email }),
      ).toEqual(answer);
      expect(await mock.discountEmailCode(email)).toBeNull();
    }
  });

  it("answers a wrong code, a dead one and an address without a code alike, and five wrong codes end it", async () => {
    const api = mock.guestApi();
    const invalid = async (email: string, verificationCode: string) => {
      const error = await api
        .confirmDiscountEmail({ email, verificationCode })
        .catch((caught: unknown) => caught);
      if (!hasErrorCode(error, "DISCOUNT_EMAIL_CODE_INVALID")) throw error;
      expect(error.status).toBe(400);
      return error.details?.messages;
    };
    const texts = {
      en: "The confirmation code is not right or no longer valid. Please request a new one.",
      de: "Der Bestätigungscode ist nicht richtig oder nicht mehr gültig. Bitte fordern Sie einen neuen an.",
    };
    // Nobody sent a code to this address.
    expect(await invalid("stranger@example.com", "123456")).toEqual(texts);

    await api.requestDiscountEmailCode({
      discountCode: "VIP10",
      email: "gita@example.com",
    });
    const code = (await mock.discountEmailCode("gita@example.com"))!;
    const wrong = code === "000000" ? "000001" : "000000";
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(await invalid("gita@example.com", wrong)).toEqual(texts);
    }
    // The right code is dead by now.
    expect(await invalid("gita@example.com", code)).toEqual(texts);

    // Not six digits: the body is refused.
    const malformed = await api
      .confirmDiscountEmail({
        email: "gita@example.com",
        verificationCode: "12",
      })
      .catch((caught: unknown) => caught);
    expect(hasErrorCode(malformed, "VALIDATION_FAILED")).toBe(true);
  });

  it("a proven address that is not on the code is told so, and a proof that ran out is asked for again", async () => {
    const api = mock.guestApi();
    const proof = await confirmed("gita@example.com");
    // The proof is of the address, whatever code it is used with.
    const applied = await api.previewCart(atta, {
      discountCode: "VIP10",
      email: "gita@example.com",
      discountEmailToken: proof.discountEmailToken,
    });
    expect(applied.discount?.applied).toBe(true);

    // The two hours are over: the bill and the guest checkout ask again.
    await mock.control("discount-email-proofs/expire");
    const late = await api.previewCart(atta, {
      discountCode: "VIP10",
      email: "gita@example.com",
      discountEmailToken: proof.discountEmailToken,
    });
    expect(late.discount?.reason).toBe("email_verification_required");
    const refused = await api
      .guestCheckout(
        await guestOrder(
          "gita@example.com",
          {
            discountCode: "VIP10",
            discountEmailToken: proof.discountEmailToken,
          },
          applied.totals.total,
        ),
        "eligibility-0003",
      )
      .catch((caught: unknown) => caught);
    expect(hasErrorCode(refused, "DISCOUNT_NOT_APPLICABLE")).toBe(true);
    if (hasErrorCode(refused, "DISCOUNT_NOT_APPLICABLE")) {
      expect(refused.status).toBe(409);
      expect(refused.details).toMatchObject({
        code: "VIP10",
        reason: "email_verification_required",
      });
    }

    // A token that is not one is a body that is refused.
    const malformed = await api
      .previewCart(atta, {
        discountCode: "VIP10",
        email: "gita@example.com",
        discountEmailToken: "not-a-token",
      })
      .catch((caught: unknown) => caught);
    expect(hasErrorCode(malformed, "VALIDATION_FAILED")).toBe(true);
  });

  it("tells an address that is not on the code only once it is proven", async () => {
    const api = mock.guestApi();
    // Anna's address is on FRIENDS5 and proven with it; VIP10 is not for her.
    const unproven = await api.previewCart(atta, {
      discountCode: "VIP10",
      email: "anna@example.com",
    });
    expect(unproven.discount?.reason).toBe("email_verification_required");
    const proof = await confirmed("anna@example.com", "FRIENDS5");
    const bill = await api.previewCart(atta, {
      discountCode: "VIP10",
      email: "anna@example.com",
      discountEmailToken: proof.discountEmailToken,
    });
    expect(bill.discount).toMatchObject({
      applied: false,
      reason: "email_not_eligible",
      message: "This code is not valid for your email address.",
    });
    // No answer of the shop carries the addresses of a code.
    expect(JSON.stringify(bill)).not.toContain("gita@example.com");
    // The proof is of the address: her own code takes it.
    const own = await api.previewCart(atta, {
      discountCode: "FRIENDS5",
      email: "anna@example.com",
      discountEmailToken: proof.discountEmailToken,
    });
    expect(own.discount).toMatchObject({ applied: true, amount: 500 });
  });
});

// Codes for categories and brands (discount-codes.md 2.1, 2026-12-14).
describe("a code for categories or brands", () => {
  const lineOf = (bill: { lines: { variantId: string }[] }, id: string) =>
    bill.lines.find((line) => line.variantId === id);

  it("takes its discount off the lines of its products only, and the bill says what it is for", async () => {
    const { api } = await withAtta();
    await api.setCartItem(SKU.basmati1kg, 1); // rice, 5.99
    const bill = await api.applyDiscount("RICE10");
    expect(bill.discount).toMatchObject({
      code: "RICE10",
      amount: 60,
      applied: true,
      scope: {
        categories: [{ slug: "rice", name: "Rice" }],
        brands: [],
      },
    });
    // A category includes the ones under it: basmati rice is rice.
    expect(lineOf(bill, SKU.basmati1kg)).toMatchObject({ discountAmount: 60 });
    expect(lineOf(bill, SKU.chakkiAtta5kg)).toMatchObject({
      discountAmount: 0,
      lineTotal: 2598,
    });
    expect(bill.totals.discount).toBe(60);
    // The names come in the language of the request.
    const german = await api.getCart({ locale: "de" });
    expect(german.discount?.scope?.categories).toMatchObject([
      { slug: "reis", name: "Reis" },
    ]);
  });

  it("names a brand, and with both a product must match a category and a brand", async () => {
    const { api } = await withAtta();
    await api.setCartItem(SKU.turmeric100g, 2); // MDH, 2 × 1.79
    const brand = await api.applyDiscount("MDH15");
    expect(brand.discount?.scope).toEqual({ categories: [], brands: ["MDH"] });
    expect(lineOf(brand, SKU.turmeric100g)).toMatchObject({
      discountAmount: Math.round(358 * 0.15),
    });
    expect(lineOf(brand, SKU.chakkiAtta5kg)).toMatchObject({
      discountAmount: 0,
    });

    // India Gate rice only: the fixed amount is never more than those cost.
    await api.setCartItem(SKU.basmati1kg, 1);
    const both = await api.applyDiscount("GATERICE5");
    expect(both.discount).toMatchObject({
      amount: 500,
      scope: {
        categories: [{ slug: "rice", name: "Rice" }],
        brands: ["India Gate"],
      },
    });
    expect(both.lines.map((line) => line.discountAmount).sort()).toEqual([
      0, 0, 500,
    ]);
  });

  it("is refused for a cart with none of its products, and stops applying when they leave the cart", async () => {
    const { api } = await withAtta();
    expect(await reasonOf(api.applyDiscount("RICE10"))).toEqual({
      code: "RICE10",
      reason: "no_matching_products",
    });
    expect((await api.getCart()).discount).toBeNull();

    await api.setCartItem(SKU.basmati1kg, 1);
    await api.applyDiscount("RICE10");
    const bill = await api.removeCartItem(SKU.basmati1kg);
    expect(bill.discount).toMatchObject({
      code: "RICE10",
      amount: 0,
      applied: false,
      reason: "no_matching_products",
      scope: { categories: [{ name: "Rice" }], brands: [] },
    });
    expect(bill.totals.discount).toBe(0);
  });
});

// Automatic discounts (automatic-discounts.md 2, 4 and 7, 2026-12-14): the
// admin reduces the prices of a brand or category without a code.
describe("an automatic discount", () => {
  async function turmeric() {
    const api = mock.guestApi();
    const page = await api.listProducts({ q: "turmeric" }, { locale: "en" });
    return Object.fromEntries(
      page.items[0].variants.map((v) => [v.packSize.label, v.pricing]),
    );
  }

  it("arrives like a sale price, leaves an excluded pack size alone, and names the lowest price of the 30 days before", async () => {
    expect((await turmeric())["100 g"]).toMatchObject({
      price: 179,
      onSale: false,
      lowestPriorPrice: null,
    });
    await mock.control("automatic-discount", {
      percent: 20,
      brand: "MDH",
      exclude: [SKU.turmeric1kg],
      priorPrices: { [SKU.turmeric400g]: 499 },
    });
    const sizes = await turmeric();
    // The percentage off the regular price, rounded down to the cent.
    expect(sizes["100 g"]).toMatchObject({
      price: 143,
      regularPrice: 179,
      salePrice: 143,
      onSale: true,
      discountPercent: 20,
      discountAmount: 36,
      lowestPriorPrice: 179,
    });
    expect(sizes["400 g"]).toMatchObject({
      price: 439,
      regularPrice: 549,
      onSale: true,
      lowestPriorPrice: 499,
    });
    expect(sizes["1 kg"]).toMatchObject({
      price: 1199,
      regularPrice: 1199,
      salePrice: null,
      onSale: false,
      lowestPriorPrice: null,
    });

    // The lists count it as a reduction, and the cart charges it.
    const reduced = await mock
      .guestApi()
      .listProducts({ onSale: true, brand: ["MDH"] }, { locale: "en" });
    expect(reduced.total).toBeGreaterThan(0);
    const { api } = await mock.signIn("priya@example.com");
    const bill = await api.setCartItem(SKU.turmeric100g, 2);
    expect(bill.lines[0]).toMatchObject({ unitPrice: 143, lineTotal: 286 });
    // A code that leaves reduced products out leaves these out too.
    expect(await reasonOf(api.applyDiscount("NOSALE15"))).toEqual({
      code: "NOSALE15",
      reason: "nothing_eligible",
    });

    // The admin takes the rule away: the prices are the regular ones again.
    await mock.control("automatic-discount", {});
    expect((await turmeric())["100 g"]).toMatchObject({
      price: 179,
      onSale: false,
      lowestPriorPrice: null,
    });
  });

  it("gives way to a lower sale price, which stays the admin's own statement", async () => {
    await mock.control("automatic-discount", { percent: 10, category: "rice" });
    const api = mock.guestApi();
    const page = await api.listProducts({ q: "basmati" }, { locale: "en" });
    const [small, big] = page.items[0].variants;
    // 10 % off 5.99, rounded down.
    expect(small.pricing).toMatchObject({
      price: 539,
      regularPrice: 599,
      onSale: true,
      lowestPriorPrice: 599,
    });
    // 19.99 by its sale price is less than 22.49 by the rule.
    expect(big.pricing).toMatchObject({
      price: 1999,
      regularPrice: 2499,
      onSale: true,
      lowestPriorPrice: null,
    });
  });
});

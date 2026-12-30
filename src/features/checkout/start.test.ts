import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import type { Bill } from "@/lib/api/types";
import { orderFingerprint } from "@/lib/checkout/order-attempt";
import {
  attemptOf,
  checkoutInput,
  guestCheckoutInput,
  shopCheckoutInput,
  startProblemOf,
  waitsForEmail,
} from "./start";

// What the cart sends to start the checkout on Stripe's page
// (store-api.md 37), and what each refusal of the API means for the cart.

const bill = { totals: { total: 3097 } } as Bill;
const items = [
  { variantId: "v1", quantity: 2 },
  { variantId: "v2", quantity: 1 },
];
const nothing = { note: "", news: false };

function error(status: number, code: string, details?: unknown): ApiError {
  return new ApiError({ status, code, message: code, details });
}

describe("the body of the start call", () => {
  it("is the total on screen and the language of the website, nothing else", () => {
    expect(checkoutInput(bill, "de", nothing, true)).toEqual({
      expectedTotal: 3097,
      language: "de",
    });
  });

  it("carries the note when one was typed, trimmed", () => {
    expect(
      checkoutInput(bill, "en", { note: "  Ring twice \n", news: false }, true),
    ).toEqual({ expectedTotal: 3097, language: "en", note: "Ring twice" });
    expect(
      checkoutInput(bill, "en", { note: "   ", news: false }, true),
    ).not.toHaveProperty("note");
  });

  it("carries the box only when it was on the page and ticked", () => {
    expect(
      checkoutInput(bill, "en", { note: "", news: true }, true).marketingOptIn,
    ).toBe(true);
    // The box was not offered (the newsletter is off, or the customer
    // said yes before): a tick kept from before does not travel.
    expect(
      checkoutInput(bill, "en", { note: "", news: true }, false),
    ).not.toHaveProperty("marketingOptIn");
    expect(checkoutInput(bill, "en", nothing, true)).not.toHaveProperty(
      "marketingOptIn",
    );
  });

  it("never carries an address, a phone number or a consent", () => {
    const body = guestCheckoutInput(
      checkoutInput(bill, "en", { note: "x", news: true }, true),
      items,
      { discountCode: "VIP", email: "a@example.com", emailToken: "proof" },
      "0b0f3c9e-7a51-4c58-9d0e-3f6f0a4f7c11",
    );
    expect(Object.keys(body).sort()).toEqual([
      "cartKey",
      "discountCode",
      "discountEmailToken",
      "email",
      "expectedTotal",
      "items",
      "language",
      "marketingOptIn",
      "note",
    ]);
  });
});

describe("the body of the start call of the checkout page (store-api.md 38)", () => {
  it("asks for a checkout on the page of the shop, with the total on screen and the language", () => {
    expect(shopCheckoutInput(bill, "de")).toEqual({
      ui: "elements",
      expectedTotal: 3097,
      language: "de",
    });
  });

  it("carries no note and no box: the page sends them with its form", () => {
    const body = shopCheckoutInput(bill, "en");
    expect(body).not.toHaveProperty("note");
    expect(body).not.toHaveProperty("marketingOptIn");
  });

  it("is the same attempt while the cart is the same, so a page loaded again finds its session", () => {
    const one = orderFingerprint(
      attemptOf(shopCheckoutInput(bill, "en"), items),
    );
    expect(
      orderFingerprint(attemptOf(shopCheckoutInput(bill, "en"), [...items])),
    ).toBe(one);
  });

  it("is a new attempt when the bill or the cart changed", () => {
    const one = orderFingerprint(
      attemptOf(shopCheckoutInput(bill, "en"), items),
    );
    // A code or coins changed the total.
    expect(
      orderFingerprint(
        attemptOf(
          shopCheckoutInput({ totals: { total: 2797 } } as Bill, "en"),
          items,
        ),
      ),
    ).not.toBe(one);
    // A quantity changed.
    expect(
      orderFingerprint(
        attemptOf(shopCheckoutInput(bill, "en"), [
          { variantId: "v1", quantity: 3 },
          { variantId: "v2", quantity: 1 },
        ]),
      ),
    ).not.toBe(one);
    // A line was removed.
    expect(
      orderFingerprint(
        attemptOf(shopCheckoutInput(bill, "en"), items.slice(0, 1)),
      ),
    ).not.toBe(one);
  });

  it("is another attempt than the one of Stripe's page", () => {
    expect(
      orderFingerprint(attemptOf(shopCheckoutInput(bill, "en"), items)),
    ).not.toBe(
      orderFingerprint(
        attemptOf(checkoutInput(bill, "en", nothing, true), items),
      ),
    );
  });

  it("travels with a visitor's cart, code and proof like the start of Stripe's page", () => {
    expect(
      guestCheckoutInput(
        shopCheckoutInput(bill, "en"),
        items,
        { discountCode: "DIWALI10", email: "", emailToken: null },
        undefined,
      ),
    ).toEqual({
      ui: "elements",
      expectedTotal: 3097,
      language: "en",
      items,
      discountCode: "DIWALI10",
    });
  });
});

describe("the body of a visitor's start call", () => {
  const base = checkoutInput(bill, "en", nothing, false);

  it("is the cart of the browser, pack size and quantity alone", () => {
    const body = guestCheckoutInput(
      base,
      [{ variantId: "v1", quantity: 2, addedAt: "x" } as never],
      { discountCode: null, email: "", emailToken: null },
      undefined,
    );
    expect(body).toEqual({
      expectedTotal: 3097,
      language: "en",
      items: [{ variantId: "v1", quantity: 2 }],
    });
  });

  it("carries the key of the cart's record only when there is one to share", () => {
    const none = { discountCode: null, email: "", emailToken: null };
    expect(guestCheckoutInput(base, items, none, undefined)).not.toHaveProperty(
      "cartKey",
    );
    expect(guestCheckoutInput(base, items, none, "key-1").cartKey).toBe(
      "key-1",
    );
  });

  it("carries a code, and the address with its proof only for a code that needed the confirmation", () => {
    expect(
      guestCheckoutInput(
        base,
        items,
        { discountCode: "DIWALI10", email: "", emailToken: null },
        undefined,
      ),
    ).toMatchObject({ discountCode: "DIWALI10" });
    const proven = guestCheckoutInput(
      base,
      items,
      { discountCode: "VIP", email: "a@example.com", emailToken: "proof" },
      undefined,
    );
    expect(proven).toMatchObject({
      discountCode: "VIP",
      email: "a@example.com",
      discountEmailToken: "proof",
    });
    // An address that is not confirmed yet does not travel.
    const unproven = guestCheckoutInput(
      base,
      items,
      { discountCode: "VIP", email: "a@example.com", emailToken: null },
      undefined,
    );
    expect(unproven).not.toHaveProperty("email");
    expect(unproven).not.toHaveProperty("discountEmailToken");
    // No code: nothing of it.
    const without = guestCheckoutInput(
      base,
      items,
      { discountCode: null, email: "a@example.com", emailToken: "proof" },
      undefined,
    );
    expect(without).not.toHaveProperty("discountCode");
    expect(without).not.toHaveProperty("email");
  });
});

describe("one attempt to order", () => {
  const input = guestCheckoutInput(
    checkoutInput(bill, "en", { note: "x", news: false }, true),
    items,
    { discountCode: "VIP", email: "a@example.com", emailToken: "proof" },
    "key-1",
  );
  const same = (a: unknown, b: unknown) =>
    orderFingerprint(a) === orderFingerprint(b);

  it("is the same for the same cart with the same wishes", () => {
    expect(same(attemptOf(input, items), attemptOf({ ...input }, items))).toBe(
      true,
    );
  });

  it("does not depend on the key of the cart's record, and holds no proof", () => {
    const { cartKey, ...withoutKey } = input;
    void cartKey;
    expect(same(attemptOf(input, items), attemptOf(withoutKey, items))).toBe(
      true,
    );
    expect(JSON.stringify(attemptOf(input, items))).not.toContain("proof");
    expect(JSON.stringify(attemptOf(input, items))).not.toContain("key-1");
  });

  it("is another one when the cart or a wish changed", () => {
    const first = attemptOf(input, items);
    expect(
      same(first, attemptOf(input, [{ variantId: "v1", quantity: 3 }])),
    ).toBe(false);
    expect(same(first, attemptOf({ ...input, expectedTotal: 1 }, items))).toBe(
      false,
    );
    expect(same(first, attemptOf({ ...input, note: "y" }, items))).toBe(false);
    expect(
      same(first, attemptOf({ ...input, marketingOptIn: true }, items)),
    ).toBe(false);
    expect(same(first, attemptOf({ ...input, language: "de" }, items))).toBe(
      false,
    );
    const { discountEmailToken, ...unproven } = input;
    void discountEmailToken;
    expect(same(first, attemptOf(unproven, items))).toBe(false);
  });
});

describe("what a refusal of the start call means", () => {
  it("409 ORDER_TOTAL_CHANGED: the total of before and of now", () => {
    expect(
      startProblemOf(
        error(409, "ORDER_TOTAL_CHANGED", {
          expectedTotal: 3097,
          total: 3297,
          totals: {},
        }),
      ),
    ).toEqual({ kind: "total_changed", before: 3097, after: 3297 });
  });

  it("409 ORDER_ITEMS_NOT_ORDERABLE: the lines and their issues", () => {
    expect(
      startProblemOf(
        error(409, "ORDER_ITEMS_NOT_ORDERABLE", {
          lines: [{ variantId: "v1", quantity: 2, issue: "sold_out" }],
        }),
      ),
    ).toEqual({
      kind: "not_orderable",
      lines: [{ variantId: "v1", issue: "sold_out" }],
    });
  });

  it("409 CART_EMPTY", () => {
    expect(startProblemOf(error(409, "CART_EMPTY"))).toEqual({
      kind: "cart_empty",
    });
  });

  it("409 DISCOUNT_NOT_APPLICABLE: the code left the cart", () => {
    expect(
      startProblemOf(
        error(409, "DISCOUNT_NOT_APPLICABLE", {
          code: "DIWALI10",
          reason: "exhausted",
          messages: { en: "Used up." },
        }),
        "DIWALI10",
      ),
    ).toEqual({
      kind: "discount",
      code: "DIWALI10",
      reason: "exhausted",
      messages: { en: "Used up." },
      kept: false,
    });
  });

  it("409 DISCOUNT_NOT_APPLICABLE: a visitor keeps a code whose address can still be confirmed", () => {
    for (const reason of [
      "email_required",
      "email_verification_required",
    ] as const) {
      const details = { code: "VIP", reason };
      expect(
        startProblemOf(error(409, "DISCOUNT_NOT_APPLICABLE", details), "VIP"),
      ).toMatchObject({ kind: "discount", kept: true });
      // A customer's code is the API's to keep: it took it off the cart.
      expect(
        startProblemOf(error(409, "DISCOUNT_NOT_APPLICABLE", details), null),
      ).toMatchObject({ kind: "discount", kept: false });
    }
    expect(waitsForEmail("email_required")).toBe(true);
    expect(waitsForEmail("email_not_eligible")).toBe(false);
    expect(waitsForEmail(null)).toBe(false);
  });

  it("409 REWARDS_NOT_APPLICABLE: the reason", () => {
    expect(
      startProblemOf(
        error(409, "REWARDS_NOT_APPLICABLE", { reason: "no_coins" }),
      ),
    ).toEqual({ kind: "rewards", reason: "no_coins" });
  });

  it("409 ORDER_TOTAL_TOO_LOW", () => {
    expect(startProblemOf(error(409, "ORDER_TOTAL_TOO_LOW"))).toEqual({
      kind: "too_low",
    });
  });

  it("the page cannot be opened now: the shop's side, Stripe's, or the network", () => {
    for (const [status, code] of [
      [409, "LEGAL_DOCUMENTS_MISSING"],
      [409, "COMPANY_DETAILS_MISSING"],
      [503, "PAYMENTS_NOT_CONFIGURED"],
      [502, "PAYMENT_PROVIDER_ERROR"],
      [0, "NETWORK_ERROR"],
    ] as const) {
      expect(startProblemOf(error(status, code))).toEqual({
        kind: "unavailable",
      });
    }
  });

  it("anything else is said by its own text: a blocked account, the rate limit", () => {
    for (const [status, code] of [
      [403, "CUSTOMER_BLOCKED"],
      [429, "RATE_LIMITED"],
      [400, "IDEMPOTENCY_KEY_REQUIRED"],
      [500, "INTERNAL_ERROR"],
    ] as const) {
      const refused = error(status, code);
      expect(startProblemOf(refused)).toEqual({
        kind: "other",
        error: refused,
      });
    }
    const thrown = new Error("boom");
    expect(startProblemOf(thrown)).toEqual({ kind: "other", error: thrown });
  });
});

import { describe, expect, it, vi } from "vitest";
import type { Bill, BillDiscount, HostedCheckout } from "@/lib/api/types";
import { checkoutStamp, startAnswerOf, waitingCodeOf } from "./shop-checkout";

vi.mock("@/lib/api/browser", () => ({ api: {} }));

// What decides when the checkout page starts a checkout, and what it does
// with the answer (store-api.md 38). The calls themselves and the page are
// `e2e/checkout.spec.ts`.

const checkout = (change: Partial<HostedCheckout>): HostedCheckout =>
  ({
    checkoutId: "66f900000000000000000001",
    token: "token",
    status: "open",
    ui: "elements",
    url: null,
    clientSecret: "cs_test_a_secret_b",
    publishableKey: "pk_test_radhe",
    ...change,
  }) as HostedCheckout;

describe("the stamp of a checkout", () => {
  const attempt = [true, 3097, "en", '[["v1",2]]', null, "", false];

  it("is the same for the same bill, so that one bill starts one checkout", () => {
    expect(checkoutStamp(attempt, 0)).toBe(checkoutStamp([...attempt], 0));
  });

  it("is another one when the bill is: the total, the lines, the code, the language, who orders", () => {
    const stamp = checkoutStamp(attempt, 0);
    for (const [index, value] of [
      [0, false],
      [1, 2837],
      [2, "de"],
      [3, '[["v1",3]]'],
      [4, "DIWALI10"],
      [5, "gita@example.com"],
      [6, true],
    ] as const) {
      const other = [...attempt];
      other[index] = value;
      expect(checkoutStamp(other, 0), `part ${index}`).not.toBe(stamp);
    }
  });

  it("is another one when the checkout was thrown away: the same bill starts again", () => {
    expect(checkoutStamp(attempt, 1)).not.toBe(checkoutStamp(attempt, 0));
  });
});

describe("the answer of a start", () => {
  it("opens Stripe's fields for an open checkout with its secret", () => {
    const open = checkout({});
    expect(startAnswerOf(open)).toEqual({ kind: "open", checkout: open });
  });

  it("leads to the page after the payment when the checkout is paid or being made into an order", () => {
    for (const status of ["completed", "processing"] as const) {
      const paid = checkout({ status, clientSecret: null });
      expect(startAnswerOf(paid)).toEqual({ kind: "complete", checkout: paid });
    }
  });

  it("starts again when the same key answered a checkout that is over", () => {
    for (const status of ["expired", "replaced", "failed"] as const) {
      expect(startAnswerOf(checkout({ status, clientSecret: null }))).toEqual({
        kind: "again",
      });
    }
  });

  it("starts again for an open checkout without a secret: a page at Stripe is not used", () => {
    expect(
      startAnswerOf(
        checkout({
          ui: "hosted",
          clientSecret: null,
          url: "https://checkout.stripe.com/c/pay/cs_test_a",
        }),
      ),
    ).toEqual({ kind: "again" });
  });
});

describe("a visitor's code that waits for its address", () => {
  const bill = (discount: Partial<BillDiscount> | null): Bill =>
    ({
      canOrder: true,
      discount:
        discount === null
          ? null
          : { code: "VIP10", applied: false, reason: null, ...discount },
    }) as Bill;

  it("waits while the bill asks for the address or for its confirmation", () => {
    for (const reason of [
      "email_required",
      "email_verification_required",
    ] as const) {
      expect(waitingCodeOf(bill({ reason }), false)).toMatchObject({
        code: "VIP10",
        reason,
      });
    }
  });

  it("does not wait once the code is applied, without a code, or for another reason", () => {
    expect(waitingCodeOf(bill({ applied: true }), false)).toBeNull();
    expect(waitingCodeOf(bill(null), false)).toBeNull();
    expect(waitingCodeOf(null, false)).toBeNull();
    // Under its minimum the code is priced with every bill and stops nothing.
    expect(waitingCodeOf(bill({ reason: "below_minimum" }), false)).toBeNull();
  });

  it("never waits for a signed-in customer: the account has its address", () => {
    expect(
      waitingCodeOf(bill({ reason: "email_verification_required" }), true),
    ).toBeNull();
  });
});

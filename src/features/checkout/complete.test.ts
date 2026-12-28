import { describe, expect, it } from "vitest";
import {
  CHECKOUT_DONE_STORAGE,
  checkoutParams,
  completeView,
  failureSentence,
  firstTimePaid,
  isSettled,
  pollDelay,
} from "./complete";

// The page the customer comes back to from Stripe's page (store-api.md
// 37): how often it asks, and what each answer shows.

describe("pollDelay", () => {
  it("asks every second for ten seconds, then every three, one minute in all", () => {
    expect(pollDelay(0)).toBe(1_000);
    expect(pollDelay(9_999)).toBe(1_000);
    expect(pollDelay(10_000)).toBe(3_000);
    expect(pollDelay(59_999)).toBe(3_000);
    expect(pollDelay(60_000)).toBeNull();
    expect(pollDelay(600_000)).toBeNull();
  });

  it("asks about 27 times in the minute", () => {
    let elapsed = 0;
    let questions = 1;
    for (let delay = pollDelay(elapsed); delay !== null;) {
      elapsed += delay;
      questions += 1;
      delay = pollDelay(elapsed);
    }
    expect(elapsed).toBeGreaterThanOrEqual(60_000);
    expect(elapsed).toBeLessThan(63_000);
    expect(questions).toBe(28);
  });
});

describe("isSettled", () => {
  it("stops asking once nothing can change any more", () => {
    expect(isSettled("completed")).toBe(true);
    expect(isSettled("failed")).toBe(true);
    expect(isSettled("expired")).toBe(true);
    expect(isSettled("replaced")).toBe(true);
    expect(isSettled("open")).toBe(false);
    expect(isSettled("processing")).toBe(false);
  });
});

describe("completeView", () => {
  it("thanks for a completed order, whenever it is asked", () => {
    expect(completeView("completed", 0)).toBe("completed");
    expect(completeView("completed", 90_000)).toBe("completed");
  });

  it("confirms a payment that is being made into an order, for a minute", () => {
    expect(completeView("processing", 0)).toBe("confirming");
    expect(completeView("processing", 59_000)).toBe("confirming");
    expect(completeView("processing", 60_000)).toBe("late");
  });

  it("waits ten seconds for an open page, then says that nothing was paid", () => {
    expect(completeView("open", 0)).toBe("confirming");
    expect(completeView("open", 9_000)).toBe("confirming");
    expect(completeView("open", 10_000)).toBe("unpaid");
    expect(completeView("open", 61_000)).toBe("unpaid");
  });

  it("says that the order was refused", () => {
    expect(completeView("failed", 0)).toBe("failed");
  });

  it("sends a page that closed unpaid to the cart", () => {
    expect(completeView("expired", 0)).toBe("cart");
    expect(completeView("replaced", 0)).toBe("cart");
  });

  it("waits for a status this shop does not know yet", () => {
    expect(completeView("reviewing", 5_000)).toBe("confirming");
    expect(completeView("reviewing", 60_000)).toBe("late");
  });
});

describe("failureSentence", () => {
  it("has a sentence of its own for five reasons", () => {
    for (const reason of [
      "discount_unavailable",
      "rewards_unavailable",
      "sold_out",
      "address_unusable",
      "customer_blocked",
    ] as const) {
      expect(failureSentence(reason)).toBe(reason);
    }
  });

  it("has one sentence for every other reason", () => {
    for (const reason of [
      "email_mismatch",
      "terms_not_accepted",
      "amount_mismatch",
      "no_payment",
      "payment_failed",
      "something_new",
      null,
      undefined,
    ]) {
      expect(failureSentence(reason)).toBe("other");
    }
  });
});

describe("checkoutParams", () => {
  it("reads the two values of the address", () => {
    expect(
      checkoutParams("?checkout=66f0a1b2c3d4&token=abc.DEF_ghi-123"),
    ).toEqual({
      checkoutId: "66f0a1b2c3d4",
      token: "abc.DEF_ghi-123",
    });
  });

  it("is nothing when one of them is missing or is not an id or a token", () => {
    expect(checkoutParams("")).toBeNull();
    expect(checkoutParams("?checkout=66f0a1b2c3d4")).toBeNull();
    expect(checkoutParams("?token=abc")).toBeNull();
    expect(checkoutParams("?checkout=&token=abc")).toBeNull();
    expect(checkoutParams("?checkout=a/b&token=abc")).toBeNull();
    expect(checkoutParams("?checkout=abc&token=a%20b")).toBeNull();
    expect(checkoutParams(`?checkout=abc&token=${"x".repeat(513)}`)).toBeNull();
  });
});

describe("firstTimePaid", () => {
  function fakeStorage() {
    const entries = new Map<string, string>();
    return {
      entries,
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => void entries.set(key, value),
    };
  }

  it("is true once per checkout, also after a reload", () => {
    const storage = fakeStorage();
    expect(firstTimePaid("checkout-1", storage)).toBe(true);
    expect(firstTimePaid("checkout-1", storage)).toBe(false);
    expect(storage.entries.get(CHECKOUT_DONE_STORAGE)).toBe("checkout-1");
    // The next order is a first time again.
    expect(firstTimePaid("checkout-2", storage)).toBe(true);
    expect(firstTimePaid("checkout-2", storage)).toBe(false);
  });

  it("remembers for the page when the storage is blocked", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(firstTimePaid("checkout-3", blocked)).toBe(true);
    expect(firstTimePaid("checkout-3", blocked)).toBe(false);
    expect(firstTimePaid("checkout-4", null)).toBe(true);
    expect(firstTimePaid("checkout-4", null)).toBe(false);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import type { Bill, BillDiscount } from "@/lib/api/types";
import {
  FOLLOW_DELAY_MS,
  cartStamp,
  followCart,
  refusalText,
  tryCode,
  waitsForMinimum,
  type CodeAnswer,
} from "./waiting-code";

// A discount code that waits for its minimum (store-api.md 9.6, since
// 2026-12-29): what an answer of the API means for the field, and how a
// customer's code is sent again when the cart changed. The API's answers
// themselves are in `mocks/discounts.test.ts`.

const ADD_1050 = "Add €10.50 more to your cart to use this discount code.";
const ADD_1050_DE =
  "Legen Sie noch Artikel im Wert von 10,50\u00a0€ in den Warenkorb, um diesen Rabattcode zu nutzen.";
const ADD_200 = "Add €2.00 more to your cart to use this discount code.";

const discount = (change: Partial<BillDiscount> = {}): BillDiscount => ({
  code: "SAVE5",
  type: "fixed",
  value: 500,
  amount: 500,
  applied: true,
  reason: null,
  message: null,
  minOrderValue: null,
  missingAmount: null,
  scope: null,
  ...change,
});

const under = (message: string | null = ADD_1050, missing = 1050) =>
  discount({
    amount: 0,
    applied: false,
    reason: "below_minimum",
    message,
    minOrderValue: 2000,
    missingAmount: missing,
  });

const bill = (with_: BillDiscount | null, subtotal = 950): Bill =>
  ({
    lines: [{ variantId: "a", quantity: 1 }],
    totals: { subtotal },
    discount: with_,
  }) as unknown as Bill;

/** `400 DISCOUNT_NOT_APPLICABLE`, as the API answers a customer. */
const refused = (
  reason: string,
  messages?: { en?: string; de?: string },
  figures: object = {},
) =>
  new ApiError({
    status: 400,
    code: "DISCOUNT_NOT_APPLICABLE",
    message: messages?.en ?? "",
    details: { code: "SAVE5", reason, messages, ...figures },
  });

describe("what an answer means for the field", () => {
  it("a bill with the code applied: the code is kept", async () => {
    const applied = bill(discount());
    expect(await tryCode(async () => applied, "save5", "en")).toEqual({
      kind: "kept",
      bill: applied,
    });
  });

  it("a customer's refusal under the minimum: the code waits, with the API's sentence in the language of the page", async () => {
    const apply = () =>
      Promise.reject(
        refused(
          "below_minimum",
          { en: ADD_1050, de: ADD_1050_DE },
          { minOrderValue: 2000, missingAmount: 1050 },
        ),
      );
    expect(await tryCode(apply, "SAVE5", "en")).toEqual({
      kind: "waiting",
      message: ADD_1050,
      bill: null,
    });
    // The German amount keeps its non-breaking space: nothing is rebuilt here.
    expect(await tryCode(apply, "SAVE5", "de")).toEqual({
      kind: "waiting",
      message: ADD_1050_DE,
      bill: null,
    });
  });

  it("an answer without a sentence (an older API) waits too; the shop's own sentence stands in", async () => {
    const apply = () => Promise.reject(refused("below_minimum"));
    expect(await tryCode(apply, "SAVE5", "en")).toEqual({
      kind: "waiting",
      message: null,
      bill: null,
    });
  });

  it("a visitor's bill that keeps the code under its minimum: the code waits, with the bill's sentence", async () => {
    const waiting = bill(under());
    expect(await tryCode(async () => waiting, "SAVE5", "en")).toEqual({
      kind: "waiting",
      message: ADD_1050,
      bill: waiting,
    });
  });

  it("a bill whose code waits for something else is kept, not waited for", async () => {
    const asks = bill(
      discount({ applied: false, amount: 0, reason: "email_required" }),
    );
    expect((await tryCode(async () => asks, "VIP", "en")).kind).toBe("kept");
  });

  it("any other reason refuses, with its sentence", async () => {
    const apply = () =>
      Promise.reject(refused("expired", { en: "This code has expired." }));
    expect(await tryCode(apply, "OLD", "en")).toEqual({
      kind: "refused",
      reason: "expired",
      message: "This code has expired.",
    });
  });

  it("anything else is no answer about the code", async () => {
    const down = new ApiError({
      status: 429,
      code: "RATE_LIMITED",
      message: "Too many requests",
    });
    expect(await tryCode(() => Promise.reject(down), "SAVE5", "en")).toEqual({
      kind: "failed",
      error: down,
    });
  });
});

describe("the helpers", () => {
  it("know a code under its minimum on a bill", () => {
    expect(waitsForMinimum(under())).toBe(true);
    expect(waitsForMinimum(discount())).toBe(false);
    expect(
      waitsForMinimum(discount({ applied: false, reason: "expired" })),
    ).toBe(false);
    expect(waitsForMinimum(null)).toBe(false);
    expect(waitsForMinimum(undefined)).toBe(false);
  });

  it("give one text per cart: the same for the same cart, another after any change", () => {
    const one = bill(null);
    expect(cartStamp(one)).toBe(cartStamp(bill(discount())));
    expect(cartStamp(one)).not.toBe(cartStamp(bill(null, 1900)));
    const more = {
      ...one,
      lines: [{ variantId: "a", quantity: 2 }],
    } as unknown as Bill;
    expect(cartStamp(one)).not.toBe(cartStamp(more));
  });

  it("take the API's text of the page's language, or none", () => {
    expect(refusalText({ en: "No.", de: "Nein." }, "de")).toBe("Nein.");
    expect(refusalText({ en: "No." }, "de")).toBeNull();
    expect(refusalText({ en: "  " }, "en")).toBeNull();
    expect(refusalText(undefined, "en")).toBeNull();
  });
});

describe("a customer's code that waits follows the cart", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** The cart of the page, the API's answers in turn, and what was handed over. */
  function scene(answers: CodeAnswer[]) {
    const state = { cart: "a:1=950" as string | null };
    const heard: { answer: CodeAnswer; current: boolean }[] = [];
    const calls = { sent: 0, open: 0, most: 0 };
    const waits: (() => void)[] = [];
    const follower = followCart({
      tried: state.cart,
      cart: () => state.cart,
      retry: () => {
        calls.sent += 1;
        calls.open += 1;
        calls.most = Math.max(calls.most, calls.open);
        const answer = answers.shift();
        if (!answer) throw new Error("No answer left.");
        return new Promise<CodeAnswer>((resolve) => {
          waits.push(() => {
            calls.open -= 1;
            resolve(answer);
          });
        });
      },
      onAnswer: (answer, current) => heard.push({ answer, current }),
    });
    return {
      follower,
      heard,
      calls,
      /** The cart changed and its bill is there. */
      change(cart: string | null) {
        state.cart = cart;
        follower.look();
      },
      /** The API answers the call that is on its way. */
      async answer() {
        waits.shift()!();
        await vi.advanceTimersByTimeAsync(0);
      },
      rest: () => vi.advanceTimersByTimeAsync(FOLLOW_DELAY_MS),
    };
  }

  const waiting = (message: string): CodeAnswer => ({
    kind: "waiting",
    message,
    bill: null,
  });
  const kept: CodeAnswer = { kind: "kept", bill: bill(discount(), 2100) };

  it("sends nothing while the cart is the one the code was refused for", async () => {
    const { follower, calls, rest } = scene([]);
    follower.look();
    await rest();
    expect(calls.sent).toBe(0);
  });

  it("sends the code again a moment after the cart changed, and hands over the amount of that moment", async () => {
    const { heard, calls, change, answer, rest } = scene([waiting(ADD_200)]);
    change("a:2=1800");
    await vi.advanceTimersByTimeAsync(FOLLOW_DELAY_MS - 1);
    expect(calls.sent).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls.sent).toBe(1);
    await answer();
    expect(heard).toEqual([{ answer: waiting(ADD_200), current: true }]);
    // The same cart again is not asked about twice.
    await rest();
    expect(calls.sent).toBe(1);
  });

  it("applies by itself once the minimum is reached, and is over then", async () => {
    const { heard, calls, change, answer, rest } = scene([
      waiting(ADD_200),
      kept,
    ]);
    change("a:2=1800");
    await rest();
    await answer();
    change("a:3=2100");
    await rest();
    await answer();
    expect(heard.map(({ answer: said }) => said.kind)).toEqual([
      "waiting",
      "kept",
    ]);
    expect(heard[1]).toEqual({ answer: kept, current: true });
    // Nothing waits any more.
    change("a:4=2800");
    await rest();
    expect(calls.sent).toBe(2);
  });

  it("another reason ends the waiting", async () => {
    const expired: CodeAnswer = {
      kind: "refused",
      reason: "expired",
      message: "This code has expired.",
    };
    const { heard, calls, change, answer, rest } = scene([expired]);
    change("a:2=1800");
    await rest();
    await answer();
    expect(heard).toEqual([{ answer: expired, current: true }]);
    change("a:3=2100");
    await rest();
    expect(calls.sent).toBe(1);
  });

  it("collects quick changes into one call", async () => {
    const { calls, change, rest } = scene([waiting(ADD_200)]);
    change("a:2=1800");
    await vi.advanceTimersByTimeAsync(FOLLOW_DELAY_MS / 2);
    change("a:3=1900");
    await vi.advanceTimersByTimeAsync(FOLLOW_DELAY_MS / 2);
    expect(calls.sent).toBe(0);
    await rest();
    expect(calls.sent).toBe(1);
  });

  it("does not start the moment again when the page only looks again", async () => {
    const { follower, calls, change } = scene([waiting(ADD_200)]);
    change("a:2=1800");
    await vi.advanceTimersByTimeAsync(FOLLOW_DELAY_MS - 1);
    follower.look();
    await vi.advanceTimersByTimeAsync(1);
    expect(calls.sent).toBe(1);
  });

  it("sends one call at a time: a change during a call is asked about after it", async () => {
    const { heard, calls, change, answer, rest } = scene([
      waiting(ADD_200),
      kept,
    ]);
    change("a:2=1800");
    await rest();
    expect(calls.sent).toBe(1);
    // The cart changes while the first call is on its way.
    change("a:3=2100");
    await rest();
    expect(calls.sent).toBe(1);
    await answer();
    // The first answer is about a cart that moved on meanwhile.
    expect(heard[0].current).toBe(false);
    await rest();
    expect(calls.sent).toBe(2);
    await answer();
    expect(heard[1]).toEqual({ answer: kept, current: true });
    expect(calls.most).toBe(1);
  });

  it("waits while the bill on screen is not the latest", async () => {
    const { calls, change, rest } = scene([waiting(ADD_200)]);
    change(null);
    await rest();
    expect(calls.sent).toBe(0);
    change("a:2=1800");
    await rest();
    expect(calls.sent).toBe(1);
  });

  it("goes on waiting after a call that failed, and tries again with the next change", async () => {
    const failed: CodeAnswer = { kind: "failed", error: new Error("offline") };
    const { heard, calls, change, answer, rest } = scene([failed, kept]);
    change("a:2=1800");
    await rest();
    await answer();
    expect(heard[0].answer).toBe(failed);
    await rest();
    expect(calls.sent).toBe(1);
    change("a:3=2100");
    await rest();
    await answer();
    expect(heard[1].answer).toBe(kept);
  });

  it("sends nothing once it is stopped", async () => {
    const { follower, calls, change, rest } = scene([]);
    change("a:2=1800");
    follower.stop();
    await rest();
    change("a:3=2100");
    await rest();
    expect(calls.sent).toBe(0);
  });

  it("stopped during a call: a bill is still handed over, a sentence is not", async () => {
    const late = scene([kept]);
    late.change("a:3=2100");
    await late.rest();
    late.follower.stop();
    const idle = late.follower.idle();
    await late.answer();
    await idle;
    // The API keeps the code with the cart: the page has to show it.
    expect(late.heard).toEqual([{ answer: kept, current: true }]);

    const quiet = scene([waiting(ADD_200)]);
    quiet.change("a:2=1800");
    await quiet.rest();
    quiet.follower.stop();
    await quiet.answer();
    expect(quiet.heard).toEqual([]);
  });
});

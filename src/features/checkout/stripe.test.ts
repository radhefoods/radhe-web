import type { StripeCheckoutElementsValue } from "@stripe/react-stripe-js/checkout";
import type { StripeExpressCheckoutElementConfirmEvent } from "@stripe/stripe-js";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import type { CheckoutFormSaved } from "@/lib/api/types";
import {
  confirmOrder,
  confirmWallet,
  EXPRESS_BUTTON_TYPES,
  EXPRESS_METHOD_ORDER,
  EXPRESS_METHODS,
  EXPRESS_ROW_FROM,
  handOver,
  placeOrder,
  publishableKeyOf,
  sessionTotal,
  totalMatches,
  type CheckoutActions,
  type SessionTotal,
} from "./stripe";

// What the checkout page does with Stripe.js (store-api.md 38): the form
// answer is handed over unchanged, the total is compared, and the payment
// is confirmed. Stripe.js itself is not here: its actions are stand-ins.

// The value of `useCheckoutElements()` of the installed packages is what
// these functions take: checked by the type checker, not at run time.
export type Fits = StripeCheckoutElementsValue extends CheckoutActions &
  SessionTotal
  ? true
  : never;
const fits: Fits = true;
void fits;

const session = (minorUnitsAmount: number): SessionTotal => ({
  currency: "eur",
  minorUnitsAmountDivisor: 100,
  total: { total: { minorUnitsAmount } },
});

const saved: CheckoutFormSaved = {
  checkout: {
    checkoutId: "6790a1b2c3d4e5f6a7b8c9d0",
    token: "p3q",
    ui: "elements",
    status: "open",
    url: null,
    clientSecret: "cs_test_x_secret_y",
    publishableKey: "pk_test_x",
    expiresAt: "2026-12-30T15:30:00.000Z",
    codeField: false,
    order: null,
    failure: null,
  },
  stripe: {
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
    billing: {
      name: "Berta Berg",
      address: {
        line1: "Kaiserstraße 5",
        line2: null,
        city: "Frankfurt am Main",
        postal_code: "60311",
        country: "DE",
      },
    },
  },
};

type Answer = { type: "success"; session: SessionTotal };

/** Stand-ins for the actions of Stripe.js, which note the order of their calls. */
function actionsOf(total = 3097) {
  const calls: string[] = [];
  const ok = (name: string) =>
    vi.fn<(value?: unknown) => Promise<Answer>>(async () => {
      calls.push(name);
      return { type: "success", session: session(total) };
    });
  const actions = {
    updateEmail: ok("email"),
    updateShippingAddress: ok("shipping"),
    updateBillingAddress: ok("billing"),
    confirm: ok("confirm"),
  };
  return { actions: actions as typeof actions & CheckoutActions, calls };
}

const refuses = (message: string) =>
  vi.fn(async () => ({ type: "error" as const, error: { message } }));

describe("the express buttons", () => {
  it("are asked for in the owner's order: Apple Pay, Google Pay, Klarna, Link", () => {
    expect(EXPRESS_METHOD_ORDER).toEqual([
      "apple_pay",
      "google_pay",
      "klarna",
      "link",
    ]);
  });

  it("always ask for Apple Pay and Google Pay, in every browser and without a card in the wallet", () => {
    expect(EXPRESS_METHODS.applePay).toBe("always");
    expect(EXPRESS_METHODS.googlePay).toBe("always");
  });

  it("leave Klarna and Link to Stripe, and PayPal to the list", () => {
    expect(EXPRESS_METHODS).toEqual({
      applePay: "always",
      googlePay: "always",
      klarna: "auto",
      link: "auto",
      paypal: "never",
      amazonPay: "never",
    });
  });

  it("stand in one row from the width of a tablet, with Google Pay as its mark alone (owner, 2027-01-02)", () => {
    // Google Pay's button with words asks for up to 240 px, and Stripe
    // sets as many buttons side by side as the widest of them allows.
    expect(EXPRESS_BUTTON_TYPES).toEqual({ googlePay: "plain" });
    expect(EXPRESS_ROW_FROM).toBe("(min-width: 40rem)");
  });
});

describe("the publishable key", () => {
  it("is the one the API answered with the checkout", () => {
    expect(publishableKeyOf({ publishableKey: "pk_live_api" }, "pk_own")).toBe(
      "pk_live_api",
    );
  });

  it("is the one of the shop's configuration when the API answers none", () => {
    expect(publishableKeyOf({ publishableKey: null }, "pk_own")).toBe("pk_own");
    expect(publishableKeyOf({}, " pk_own ")).toBe("pk_own");
  });

  it("is missing when neither has one", () => {
    expect(publishableKeyOf({ publishableKey: null }, "")).toBeNull();
    expect(publishableKeyOf({ publishableKey: "  " }, "")).toBeNull();
  });
});

describe("the total Stripe.js reports", () => {
  it("is in cents, as the bill's", () => {
    expect(sessionTotal(session(3097))).toBe(3097);
    expect(totalMatches(session(3097), 3097)).toBe(true);
    expect(totalMatches(session(3098), 3097)).toBe(false);
  });

  it("is not compared in another currency or without a divisor", () => {
    expect(sessionTotal({ ...session(3097), currency: "usd" })).toBeNull();
    expect(
      totalMatches({ ...session(3097), minorUnitsAmountDivisor: 0 }, 3097),
    ).toBe(false);
  });

  it("reads the currency whatever its case", () => {
    expect(sessionTotal({ ...session(500), currency: "EUR" })).toBe(500);
  });
});

describe("handing the form to Stripe.js", () => {
  it("hands over the email, the shipping and the billing address of the answer, unchanged and in this order", async () => {
    const { actions, calls } = actionsOf();
    const result = await handOver(actions, saved.stripe, { emailFixed: false });
    expect(result).toEqual({ ok: true, session: session(3097) });
    expect(calls).toEqual(["email", "shipping", "billing"]);
    expect(actions.updateEmail).toHaveBeenCalledWith("anna@example.com");
    // The very objects of the answer: nothing is composed or copied.
    expect(actions.updateShippingAddress.mock.calls[0][0]).toBe(
      saved.stripe.shipping,
    );
    expect(actions.updateBillingAddress.mock.calls[0][0]).toBe(
      saved.stripe.billing,
    );
    expect(actions.updateShippingAddress).toHaveBeenCalledWith({
      name: "Anna Maria van der Berg",
      address: {
        line1: "Am Alten Markt 12 a",
        line2: "3. OG",
        city: "Frankfurt am Main",
        postal_code: "60313",
        country: "DE",
      },
    });
    expect(actions.updateBillingAddress).toHaveBeenCalledWith({
      name: "Berta Berg",
      address: {
        line1: "Kaiserstraße 5",
        line2: null,
        city: "Frankfurt am Main",
        postal_code: "60311",
        country: "DE",
      },
    });
  });

  it("does not hand over the email when the session has one already", async () => {
    const { actions, calls } = actionsOf();
    await handOver(actions, saved.stripe, { emailFixed: true });
    expect(actions.updateEmail).not.toHaveBeenCalled();
    expect(calls).toEqual(["shipping", "billing"]);
  });

  it("stops at the first value Stripe.js refuses, with its words", async () => {
    const { actions } = actionsOf();
    actions.updateShippingAddress = refuses("We do not ship there.") as never;
    const result = await handOver(actions, saved.stripe, { emailFixed: false });
    expect(result).toEqual({ ok: false, message: "We do not ship there." });
    expect(actions.updateBillingAddress).not.toHaveBeenCalled();
  });
});

describe("the click on the button that places the order", () => {
  const click = (
    actions: CheckoutActions,
    change: Partial<Parameters<typeof placeOrder>[0]> = {},
  ) =>
    placeOrder({
      saveForm: async () => saved,
      actions,
      billTotal: 3097,
      emailFixed: false,
      ...change,
    });

  it("sends the form once more, hands it over, and confirms the payment", async () => {
    const { actions, calls } = actionsOf();
    const saveForm = vi.fn(async () => {
      calls.push("form");
      return saved;
    });
    expect(await click(actions, { saveForm })).toEqual({ kind: "confirmed" });
    expect(calls).toEqual(["form", "email", "shipping", "billing", "confirm"]);
    expect(saveForm).toHaveBeenCalledTimes(1);
    // The shop goes to the page after the payment itself; only a way of
    // paying that leaves the page is redirected by Stripe.js.
    expect(actions.confirm).toHaveBeenCalledWith({ redirect: "if_required" });
  });

  it("confirms nothing when the form call is refused", async () => {
    const { actions } = actionsOf();
    const refused = new ApiError({
      status: 409,
      code: "CHECKOUT_NOT_OPEN",
      message: "closed",
      details: { status: "replaced" },
    });
    expect(
      await click(actions, {
        saveForm: async () => {
          throw refused;
        },
      }),
    ).toEqual({ kind: "form", error: refused });
    expect(actions.updateShippingAddress).not.toHaveBeenCalled();
    expect(actions.confirm).not.toHaveBeenCalled();
  });

  it("confirms nothing when Stripe.js would charge another total than the bill shows", async () => {
    const { actions } = actionsOf(3197);
    expect(await click(actions)).toEqual({ kind: "total_changed" });
    expect(actions.confirm).not.toHaveBeenCalled();
  });

  it("compares the total of the session after the form was handed over", async () => {
    const { actions } = actionsOf(3097);
    // The address changed what the session holds: the last answer counts.
    actions.updateBillingAddress = vi.fn(async () => ({
      type: "success" as const,
      session: session(3597),
    })) as never;
    expect(await click(actions)).toEqual({ kind: "total_changed" });
  });

  it("confirms nothing when Stripe.js refuses a value of the form", async () => {
    const { actions } = actionsOf();
    actions.updateEmail = refuses("Invalid email.") as never;
    expect(await click(actions)).toEqual({
      kind: "stripe",
      message: "Invalid email.",
    });
    expect(actions.confirm).not.toHaveBeenCalled();
  });

  it("says an error of the confirmation in Stripe's words", async () => {
    const { actions } = actionsOf();
    actions.confirm = refuses("Your card was declined.") as never;
    expect(await click(actions)).toEqual({
      kind: "stripe",
      message: "Your card was declined.",
    });
  });

  it("does not hand over the email of an account", async () => {
    const { actions } = actionsOf();
    expect(await click(actions, { emailFixed: true })).toEqual({
      kind: "confirmed",
    });
    expect(actions.updateEmail).not.toHaveBeenCalled();
  });

  it("ends without words when Stripe.js could not be asked", async () => {
    const { actions } = actionsOf();
    actions.confirm = vi.fn(async () => {
      throw new Error("offline");
    }) as never;
    expect(await click(actions)).toEqual({ kind: "stripe", message: null });
  });

  it("says when Stripe.js holds the form, before the payment is confirmed", async () => {
    const { actions, calls } = actionsOf();
    const onHanded = vi.fn(() => {
      calls.push("handed");
    });
    expect(await click(actions, { onHanded })).toEqual({ kind: "confirmed" });
    expect(calls).toEqual([
      "email",
      "shipping",
      "billing",
      "handed",
      "confirm",
    ]);
  });

  it("does not say so when Stripe.js refused a value", async () => {
    const { actions } = actionsOf();
    actions.updateBillingAddress = refuses("Invalid address.") as never;
    const onHanded = vi.fn();
    await click(actions, { onHanded });
    expect(onHanded).not.toHaveBeenCalled();
  });
});

describe("the click when the form is handed over already", () => {
  it("confirms in the moment of the click, before anything is waited for", () => {
    const { actions, calls } = actionsOf();
    // Not awaited: what was called when the click handler returns.
    void confirmOrder({ actions, session: session(3097), billTotal: 3097 });
    expect(calls).toEqual(["confirm"]);
    expect(actions.confirm).toHaveBeenCalledWith({ redirect: "if_required" });
  });

  it("sends and hands over nothing", async () => {
    const { actions, calls } = actionsOf();
    expect(
      await confirmOrder({ actions, session: session(3097), billTotal: 3097 }),
    ).toEqual({ kind: "confirmed" });
    expect(calls).toEqual(["confirm"]);
  });

  it("confirms nothing when Stripe.js would charge another total than the bill shows", async () => {
    const { actions } = actionsOf();
    expect(
      await confirmOrder({ actions, session: session(3197), billTotal: 3097 }),
    ).toEqual({ kind: "total_changed" });
    expect(actions.confirm).not.toHaveBeenCalled();
  });

  it("says an error of the confirmation in Stripe's words", async () => {
    const { actions } = actionsOf();
    actions.confirm = refuses("Your card was declined.") as never;
    expect(
      await confirmOrder({ actions, session: session(3097), billTotal: 3097 }),
    ).toEqual({ kind: "stripe", message: "Your card was declined." });
  });

  it("ends without words when Stripe.js could not be asked", async () => {
    const { actions } = actionsOf();
    actions.confirm = vi.fn(async () => {
      throw new Error("offline");
    }) as never;
    expect(
      await confirmOrder({ actions, session: session(3097), billTotal: 3097 }),
    ).toEqual({ kind: "stripe", message: null });
  });
});

describe("the confirmation of an express button", () => {
  const event = {
    expressPaymentType: "apple_pay",
    paymentFailed: () => undefined,
  } as StripeExpressCheckoutElementConfirmEvent;

  it("confirms with the event of the button, and needs no form", async () => {
    const { actions, calls } = actionsOf();
    expect(await confirmWallet(actions, event)).toEqual({ kind: "confirmed" });
    expect(actions.confirm).toHaveBeenCalledWith({
      expressCheckoutConfirmEvent: event,
      redirect: "if_required",
    });
    // The wallet brings the email, the name and the addresses.
    expect(calls).toEqual(["confirm"]);
  });

  it("says an error in Stripe's words", async () => {
    const { actions } = actionsOf();
    actions.confirm = refuses("The payment was not approved.") as never;
    expect(await confirmWallet(actions, event)).toEqual({
      kind: "stripe",
      message: "The payment was not approved.",
    });
  });

  it("ends without words when Stripe.js could not be asked", async () => {
    const { actions } = actionsOf();
    actions.confirm = vi.fn(async () => {
      throw new Error("offline");
    }) as never;
    expect(await confirmWallet(actions, event)).toEqual({
      kind: "stripe",
      message: null,
    });
  });
});

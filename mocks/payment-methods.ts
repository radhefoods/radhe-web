import type { PaymentWay, PaymentWays } from "../src/lib/api/types.ts";

// The ways of paying of the shop (doc 10.6), as the mock answers them. In
// the real API the list follows the Stripe account; here the "account" is
// a set of ids that `POST /__mock/payment-methods` switches.

/** The six ways of the shop, in the order the API shows them (since 2026-12-26). */
const SHOP_PAYMENT_METHODS: readonly PaymentWay[] = [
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
  // Stripe's own wallet (since 2026-12-26).
  { id: "link", name: { en: "Link", de: "Link" }, kind: "wallet" },
];

export const PAYMENT_METHOD_IDS = SHOP_PAYMENT_METHODS.map(({ id }) => id);

const state = {
  /** What is switched on "at Stripe". Cards are always there. */
  offered: new Set<string>(PAYMENT_METHOD_IDS),
  /** `false`: the call fails, as while the API is away. */
  answering: true,
};

/** `GET /v1/store/payment-methods`: only what is offered now, in order. */
export function paymentMethodsView(): PaymentWays {
  return {
    methods: SHOP_PAYMENT_METHODS.filter(
      ({ id }) => id === "card" || state.offered.has(id),
    ).map((way) => structuredClone(way)),
  };
}

export const paymentMethodsAnswering = (): boolean => state.answering;

/** Whether the payment page offers this way now. */
export const paymentMethodOffered = (id: string): boolean =>
  id === "card" || state.offered.has(id);

/** Switches the ways of paying: the ids that are on, cards always among them. */
export function offerPaymentMethods(ids: readonly string[]): void {
  state.offered = new Set(ids);
}

export function answerPaymentMethods(answering: boolean): void {
  state.answering = answering;
}

export function resetPaymentMethods(): void {
  state.offered = new Set(PAYMENT_METHOD_IDS);
  state.answering = true;
}

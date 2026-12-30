"use client";

import { useSyncExternalStore } from "react";
import { forgetCheckoutForm } from "@/features/checkout/form-store";

/**
 * What the cart keeps beside its products until the order is paid
 * (store-api.md 37): Stripe's page cannot ask for these, so they are typed
 * in the cart and travel with the call that starts the checkout.
 *
 * - `discountCode`, `email`, `emailToken`: a visitor's discount code and,
 *   for a code that is for some email addresses, the address the visitor
 *   gave when the API asked for one and the proof that the address was
 *   confirmed (discount-codes.md 5.1). No other code ever has an address
 *   beside it. The code of a signed-in customer is kept with the cart by
 *   the API, not here.
 * - `note`: a note for Radhe Foods, up to 500 characters.
 * - `news`: the optional box "news and offers by email", never ticked for
 *   the customer.
 *
 * They are kept for the tab (session storage): the way to Stripe and back
 * is a new page each time, and a customer who turns back on Stripe's page
 * finds the cart as it was left. Nothing here goes to analytics. The entry
 * is removed when the order is paid, and with the tab.
 */
export interface CartExtras {
  discountCode: string | null;
  /** Trimmed and in lower case; `""`: none given. */
  email: string;
  /** The proof that `email` was confirmed; `null`: none. */
  emailToken: string | null;
  note: string;
  news: boolean;
}

export const CART_EXTRAS_STORAGE = "rf.cart-extras.v1";

/** The longest note the API takes. */
export const NOTE_MAX = 500;

export const NO_EXTRAS: CartExtras = Object.freeze({
  discountCode: null,
  email: "",
  emailToken: null,
  note: "",
  news: false,
});

type ExtrasStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * What a stored text holds, read as data: anything that is not what the
 * shop wrote is left out, so a damaged entry is an empty one.
 */
export function parseCartExtras(raw: string | null): CartExtras {
  if (!raw) return NO_EXTRAS;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return NO_EXTRAS;
  }
  if (typeof value !== "object" || value === null) return NO_EXTRAS;
  const entry = value as Record<string, unknown>;
  const text = (field: unknown, max: number): string =>
    typeof field === "string" ? field.slice(0, max) : "";
  const discountCode = text(entry.discountCode, 40).trim() || null;
  // An address and its proof belong to a code: without one they are dropped.
  const email = discountCode ? text(entry.email, 254) : "";
  const emailToken = email ? text(entry.emailToken, 4096) || null : null;
  return {
    discountCode,
    email,
    emailToken,
    note: text(entry.note, NOTE_MAX),
    news: entry.news === true,
  };
}

function isEmpty(extras: CartExtras): boolean {
  return (
    extras.discountCode === null &&
    extras.email === "" &&
    extras.note === "" &&
    !extras.news
  );
}

function sessionStore(): ExtrasStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

let current: CartExtras = NO_EXTRAS;
let loaded = false;
const listeners = new Set<() => void>();

function load(): CartExtras {
  if (!loaded) {
    loaded = true;
    try {
      current = parseCartExtras(
        sessionStore()?.getItem(CART_EXTRAS_STORAGE) ?? null,
      );
    } catch {
      current = NO_EXTRAS;
    }
  }
  return current;
}

function store(next: CartExtras): void {
  current = next;
  loaded = true;
  try {
    const storage = sessionStore();
    if (isEmpty(next)) storage?.removeItem(CART_EXTRAS_STORAGE);
    else storage?.setItem(CART_EXTRAS_STORAGE, JSON.stringify(next));
  } catch {
    // Storage blocked: the extras live in memory for this page.
  }
  for (const listener of listeners) listener();
}

/** What the cart keeps now. */
export function cartExtras(): CartExtras {
  return load();
}

/** Changes some of what the cart keeps; the rest stays. */
export function updateCartExtras(change: Partial<CartExtras>): void {
  // Through the parser, so that what is kept obeys its rules (no address
  // without a code, no proof without an address, a note of 500 at most).
  store(parseCartExtras(JSON.stringify({ ...load(), ...change })));
}

/**
 * After the order is paid: nothing of the cart is kept, and nothing of
 * the form of the checkout page either (store-api.md 38).
 */
export function forgetCartExtras(): void {
  store(NO_EXTRAS);
  forgetCheckoutForm();
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/**
 * What the cart keeps beside its products, for a component. On the server
 * and until the browser has read its storage: nothing.
 */
export function useCartExtras(): CartExtras {
  return useSyncExternalStore(subscribe, load, () => NO_EXTRAS);
}

/** For tests: start from what the storage holds. */
export function resetCartExtrasForTests(): void {
  loaded = false;
  current = NO_EXTRAS;
}

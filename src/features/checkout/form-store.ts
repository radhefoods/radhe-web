"use client";

import { useSyncExternalStore } from "react";
import type { AddressFormValues } from "./address-schema";
import {
  EMPTY_CHECKOUT_FORM,
  NO_ADDRESS,
  type CheckoutFormValues,
} from "./form-values";

/**
 * The form of the checkout page, kept for the tab (store-api.md 38): a
 * page that is loaded again, and a customer who comes back from PayPal or
 * Klarna without having paid, find the form as it was typed. The same way
 * the cart keeps its code, its note and its box (`cart-extras`): in
 * session storage, which ends with the tab and is not shared with other
 * tabs. Nothing here goes to analytics. The entry is removed when the
 * order is paid.
 *
 * Only what the customer typed is kept: no card data (the shop never sees
 * any), no `clientSecret`, no token. The module does not load the rules of
 * the form (`form-values`), so it costs a page nothing to import it.
 */
export const CHECKOUT_FORM_STORAGE = "rf.checkout-form.v1";

type FormStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The longest value of each field, as the form and the API allow it. */
const LIMITS: Record<
  Exclude<keyof AddressFormValues, "isDefault" | "label">,
  number
> = {
  firstName: 80,
  lastName: 80,
  company: 120,
  street: 120,
  houseNumber: 20,
  additionalLine: 120,
  postalCode: 5,
  city: 80,
  phone: 40,
};

function addressOf(value: unknown, withPhone: boolean): AddressFormValues {
  if (typeof value !== "object" || value === null) return NO_ADDRESS;
  const entry = value as Record<string, unknown>;
  const address: AddressFormValues = { ...NO_ADDRESS };
  for (const [field, max] of Object.entries(LIMITS) as [
    keyof typeof LIMITS,
    number,
  ][]) {
    const text = entry[field];
    if (typeof text === "string" && (withPhone || field !== "phone")) {
      address[field] = text.slice(0, max);
    }
  }
  return address;
}

/**
 * What a stored text holds, read as data: anything that is not what the
 * shop wrote is left out, so a damaged entry is an empty form.
 */
export function parseCheckoutForm(raw: string | null): CheckoutFormValues {
  if (!raw) return EMPTY_CHECKOUT_FORM;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return EMPTY_CHECKOUT_FORM;
  }
  if (typeof value !== "object" || value === null) return EMPTY_CHECKOUT_FORM;
  const entry = value as Record<string, unknown>;
  return {
    email: typeof entry.email === "string" ? entry.email.slice(0, 254) : "",
    address: addressOf(entry.address, true),
    // Ticked unless the customer unticked it.
    billingSame: entry.billingSame !== false,
    billing: addressOf(entry.billing, false),
  };
}

function sessionStore(): FormStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

let current: CheckoutFormValues = EMPTY_CHECKOUT_FORM;
let loaded = false;
const listeners = new Set<() => void>();

function load(): CheckoutFormValues {
  if (!loaded) {
    loaded = true;
    try {
      current = parseCheckoutForm(
        sessionStore()?.getItem(CHECKOUT_FORM_STORAGE) ?? null,
      );
    } catch {
      current = EMPTY_CHECKOUT_FORM;
    }
  }
  return current;
}

function store(next: CheckoutFormValues, keep: boolean): void {
  current = next;
  loaded = true;
  try {
    const storage = sessionStore();
    if (keep) storage?.setItem(CHECKOUT_FORM_STORAGE, JSON.stringify(next));
    else storage?.removeItem(CHECKOUT_FORM_STORAGE);
  } catch {
    // Storage blocked: the form lives in memory for this page.
  }
  for (const listener of listeners) listener();
}

/** The form as it stands now. */
export function checkoutForm(): CheckoutFormValues {
  return load();
}

/** Changes some of the form; the rest stays. */
export function updateCheckoutForm(change: Partial<CheckoutFormValues>): void {
  // Through the parser, so that what is kept obeys its rules (no field
  // longer than the form allows, no phone number in the billing address).
  store(parseCheckoutForm(JSON.stringify({ ...load(), ...change })), true);
}

/** After the order is paid: nothing of the form is kept. */
export function forgetCheckoutForm(): void {
  store(EMPTY_CHECKOUT_FORM, false);
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/**
 * The form of the checkout page, for a component. On the server and until
 * the browser has read its storage: an empty form.
 */
export function useCheckoutForm(): CheckoutFormValues {
  return useSyncExternalStore(subscribe, load, () => EMPTY_CHECKOUT_FORM);
}

/** For tests: start from what the storage holds. */
export function resetCheckoutFormForTests(): void {
  loaded = false;
  current = EMPTY_CHECKOUT_FORM;
}

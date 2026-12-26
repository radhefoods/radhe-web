import type { CartItemInput } from "@/lib/api/types";

// The key of a visitor's cart (shopping-carts.md 6): a random UUID the
// browser makes once per cart and keeps beside it, under which the API
// records the cart of a visitor who allows analytics
// (`POST /v1/store/cart/track`). It is made with the first cart that is
// sent, travels with the merge at a sign-in and with the guest checkout,
// and is dropped after an order, after a sign-in and when analytics are
// refused. Beside it the cart as it was last sent, so that a cart is sent
// after a change and not again unchanged.

export const CART_KEY_KEY = "rf.cart-key.v1";

export interface CartKeyRecord {
  key: string;
  /** The cart as the API last took it (`cartSignature`); `null` before. */
  sent: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type KeyStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): KeyStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // Storage can be blocked (private mode, site data switched off).
    return null;
  }
}

/**
 * The cart as one text, whatever the order of its lines: two carts with
 * the same pack sizes and quantities read the same. An empty cart is "".
 */
export function cartSignature(items: readonly CartItemInput[]): string {
  return items
    .map((item) => `${item.variantId}:${item.quantity}`)
    .sort()
    .join(",");
}

/** A new key, or `null` in a browser that cannot make one. */
export function newCartKey(): string | null {
  try {
    const key = globalThis.crypto?.randomUUID?.();
    return key && UUID.test(key) ? key : null;
  } catch {
    return null;
  }
}

/** The kept key with what was last sent under it, or `null`. */
export function loadCartKey(
  storage: KeyStorage | null = browserStorage(),
): CartKeyRecord | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CART_KEY_KEY);
    if (!raw) return null;
    const { key, sent } = JSON.parse(raw) as Record<string, unknown>;
    if (typeof key !== "string" || !UUID.test(key)) return null;
    return { key, sent: typeof sent === "string" ? sent : null };
  } catch {
    return null;
  }
}

export function saveCartKey(
  record: CartKeyRecord,
  storage: KeyStorage | null = browserStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(CART_KEY_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

/** Drops the key: after an order, after a sign-in, when analytics are refused. */
export function forgetCartKey(
  storage: KeyStorage | null = browserStorage(),
): void {
  try {
    storage?.removeItem(CART_KEY_KEY);
  } catch {
    // Nothing to drop when storage is not available.
  }
}

/**
 * What to do with the cart of a visitor who allows analytics, given what
 * was last sent: `null` when there is nothing to send. A cart that is
 * unchanged is not sent again, and an empty cart that was never recorded
 * begins no record.
 */
export function cartToSend(
  items: readonly CartItemInput[],
  record: CartKeyRecord | null,
): { signature: string } | null {
  const signature = cartSignature(items);
  if (record === null) return items.length === 0 ? null : { signature };
  if (record.sent === null && items.length === 0) return null;
  return record.sent === signature ? null : { signature };
}

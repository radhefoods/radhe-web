import type { CartItemInput, CartRecovery } from "@/lib/api/types";
import { CART_MAX_LINES, sanitizeCart, type GuestCart } from "./guest-cart";

// The cart a reminder email leads back to (store-api.md 35): what of it
// goes into the cart of the browser, and the token of the link.

/**
 * The pack sizes of the cart of a reminder that the cart at hand does not
 * hold yet, with their quantities. A pack size the cart holds is left as
 * it is, whatever the reminder says: a quantity is never lowered, and the
 * customer's later choice counts. What the API sent is checked like
 * anything from outside (ids, whole quantities), and no more lines are
 * added than a cart may hold.
 *
 * @param recovered `recovery.items` of the API, as they came
 * @param held the cart of the browser, or of the account, as it is now
 */
export function missingFromCart(
  recovered: unknown,
  held: GuestCart,
): CartItemInput[] {
  const has = new Set(held.map((item) => item.variantId));
  const room = Math.max(0, CART_MAX_LINES - held.length);
  return sanitizeCart(recovered)
    .filter((item) => !has.has(item.variantId))
    .slice(0, room);
}

/** What the page of the link does with the answer of the API. */
export type RecoveryMove =
  /** Who is here, or what the cart holds, is not known yet. */
  | { kind: "wait" }
  /** Paid for meanwhile: said in place. */
  | { kind: "ordered" }
  /** Open the cart, after putting `add` into it. */
  | { kind: "cart"; add: CartItemInput[] }
  /** The cart is in an account: the sign-in, then the cart. */
  | { kind: "signIn" };

/**
 * Where the answer of `GET /v1/store/cart-recovery/{token}` leads
 * (store-api.md 35):
 *
 * | Answer | Move |
 * | --- | --- |
 * | `ordered` | said in place |
 * | `empty` | the cart, nothing added |
 * | `ready`, `signInRequired` | signed in: the cart. Else: the sign-in |
 * | `ready`, a guest | the cart, with the pack sizes it does not hold |
 *
 * A status the shop does not know (a newer API) opens the cart and adds
 * nothing.
 *
 * @param who who is here; `loading` while that is being asked
 * @param cart the cart at hand; `ready` once it is read
 */
export function recoveryMove(
  recovery: Pick<CartRecovery, "status" | "signInRequired" | "items">,
  who: "loading" | "guest" | "customer",
  cart: { ready: boolean; items: GuestCart },
): RecoveryMove {
  if (recovery.status === "ordered") return { kind: "ordered" };
  if (recovery.status !== "ready") return { kind: "cart", add: [] };
  if (recovery.signInRequired) {
    if (who === "loading") return { kind: "wait" };
    return who === "customer" ? { kind: "cart", add: [] } : { kind: "signIn" };
  }
  if (!cart.ready) return { kind: "wait" };
  return { kind: "cart", add: missingFromCart(recovery.items, cart.items) };
}

/**
 * The token of the link, out of the query of the address
 * (`?token=…`), exactly as it came; `null` when there is none.
 */
export function recoveryTokenOf(search: string): string | null {
  let token: string | null;
  try {
    token = new URLSearchParams(search).get("token");
  } catch {
    return null;
  }
  return token !== null && token.trim() !== "" ? token.trim() : null;
}

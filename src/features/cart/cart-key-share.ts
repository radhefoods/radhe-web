import { allowsNow } from "@/features/consent/store";
import { loadCartKey } from "@/lib/cart/cart-key";

/**
 * The key of the browser's cart for a call that carries it (the merge at
 * a sign-in, the guest checkout; doc 34), or `undefined`: a key travels
 * only while the visitor allows analytics.
 */
export function cartKeyToShare(): string | undefined {
  if (!allowsNow("analytics")) return undefined;
  return loadCartKey()?.key;
}

"use client";

import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { api } from "@/lib/api/browser";
import type { Bill, CartItemInput } from "@/lib/api/types";
import { cartQueryKey, useCart } from "./cart";
import { useCartExtras } from "./cart-extras";
import { cartKeyToShare } from "./cart-key-share";

/** How long changes are collected before the API is asked for prices. */
const PREVIEW_DELAY_MS = 350;

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export interface BillState {
  /** `null`: the cart is empty, or the bill is not there yet. */
  bill: Bill | null;
  /** The first bill is on its way. */
  loading: boolean;
  /** The cart changed and the bill on screen is not the latest yet. */
  updating: boolean;
  error: unknown;
  refetch: () => void;
  /**
   * A bill the API answered to a change of the cart's code or coins: it
   * takes the place of the one on screen at once. A visitor's bill follows
   * what the cart keeps instead (`cart-extras`), so nothing is put here.
   */
  replace: (bill: Bill) => void;
}

/**
 * The bill of the cart: prices, delivery fee, VAT and totals, always from
 * the API. A visitor's cart is priced with `POST /cart/preview` (a short
 * moment after the last change, the endpoint is rate-limited); a customer's
 * cart answers with its bill anyway.
 *
 * A visitor's discount code is kept with the cart in the browser
 * (`cart-extras`, store-api.md 37) and priced with the preview; the code of
 * a customer is kept by the API with the stored cart. Only a code that is
 * for some email addresses is priced with the address the visitor gave for
 * it and the proof that it was confirmed (discount-codes.md 5.1).
 *
 * @param enabled set to false where the bill is not shown
 */
export function useBill({ enabled = true } = {}): BillState {
  const locale = useLocale();
  const cart = useCart();
  const guestItems = useDebounced<readonly CartItemInput[]>(
    cart.items,
    PREVIEW_DELAY_MS,
  );
  const isGuest = cart.mode === "guest";
  const client = useQueryClient();
  const { discountCode, email, emailToken } = useCartExtras();

  const preview = useQuery({
    // The proof itself stays out of the key: whether there is one is enough.
    queryKey: [
      "bill",
      "guest",
      locale,
      guestItems,
      discountCode,
      discountCode ? email : "",
      discountCode ? emailToken !== null : false,
    ],
    // With the key of the cart's record while analytics are allowed (doc
    // 34): a sold-out pack size is noted there. The bill is the same.
    queryFn: () =>
      api.previewCart([...guestItems], {
        ...(discountCode && {
          discountCode,
          ...(email && {
            email,
            ...(emailToken && { discountEmailToken: emailToken }),
          }),
        }),
        cartKey: cartKeyToShare(),
      }),
    enabled: enabled && cart.ready && isGuest && guestItems.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
  const stored = useQuery({
    queryKey: cartQueryKey(locale),
    queryFn: () => api.getCart(),
    enabled: enabled && cart.ready && !isGuest,
    staleTime: 30_000,
  });

  const query = isGuest ? preview : stored;
  const empty = cart.items.length === 0;
  // A customer's stored cart that could not be read is not an empty cart:
  // the lines come from that answer, so without it there are none to count.
  const unread = !isGuest && stored.isError && stored.data === undefined;
  const bill = empty ? null : (query.data ?? null);
  const inSync =
    bill !== null &&
    bill.lines.length === cart.items.length &&
    bill.lines.every(
      (line) => cart.quantityOf(line.variantId) === line.quantity,
    );

  return {
    bill,
    loading: !cart.ready || (!empty && bill === null && !query.isError),
    updating: !empty && bill !== null && (!inSync || query.isFetching),
    error: unread ? stored.error : empty ? null : query.error,
    refetch: () => void query.refetch(),
    replace: (next) => {
      if (!isGuest) client.setQueryData(cartQueryKey(locale), next);
    },
  };
}

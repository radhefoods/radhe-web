"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { updateCartExtras, type CartExtras } from "@/features/cart/cart-extras";
import { cartKeyToShare } from "@/features/cart/cart-key-share";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import type {
  Bill,
  BillDiscount,
  CartItemInput,
  HostedCheckout,
} from "@/lib/api/types";
import {
  checkoutKey,
  clearCheckoutKey,
  orderFingerprint,
} from "@/lib/checkout/order-attempt";
import {
  attemptOf,
  guestCheckoutInput,
  shopCheckoutInput,
  startProblemOf,
  waitsForEmail,
  type StartProblem,
} from "./start";

/**
 * The checkout of the checkout page (store-api.md 38): one session at
 * Stripe per bill. The page starts it when the bill is there, and again
 * whenever the bill or the cart is another one (a code, coins, a quantity,
 * a line): the API then closes the session of before, and Stripe's fields
 * are opened with the new `clientSecret`.
 *
 * The `Idempotency-Key` is the cart's (`checkoutKey`): one key per attempt.
 * A page that is loaded again sends the same key and gets the same
 * session; a changed bill is another attempt and gets a new key by
 * itself. `restart` throws the key away: for a session that is closed,
 * unknown, or holds another total than the bill.
 */

/** What decides which checkout a page needs: the attempt, and how often it was thrown away. */
export function checkoutStamp(attempt: unknown, generation: number): string {
  return `${generation}:${orderFingerprint(attempt)}`;
}

/** What the page does with the answer of a start call. */
export type StartAnswer =
  /** Stripe's fields can be opened. */
  | { kind: "open"; checkout: HostedCheckout }
  /** Paid already, or being made into an order: the page after the payment. */
  | { kind: "complete"; checkout: HostedCheckout }
  /** The same key answered a session that is over: start once more with a new key. */
  | { kind: "again" };

export function startAnswerOf(checkout: HostedCheckout): StartAnswer {
  if (checkout.status === "completed" || checkout.status === "processing") {
    return { kind: "complete", checkout };
  }
  if (checkout.status === "open" && checkout.clientSecret) {
    return { kind: "open", checkout };
  }
  return { kind: "again" };
}

/**
 * A visitor's code for some email addresses that is not applied yet: it
 * waits for the address or for its confirmation (discount-codes.md 5).
 * The API refuses the start of a checkout for such a cart
 * (`DISCOUNT_NOT_APPLICABLE`), so the page starts none until the address
 * is confirmed or the code removed, and says so from the bill.
 */
export function waitingCodeOf(
  bill: Bill | null,
  isCustomer: boolean,
): BillDiscount | null {
  const discount = bill?.discount ?? null;
  return !isCustomer &&
    discount !== null &&
    !discount.applied &&
    waitsForEmail(discount.reason)
    ? discount
    : null;
}

/**
 * A start that was refused because the cart is not what the page showed:
 * the total is another one, or a code or coins were taken off. The page
 * reads the bill again and starts a checkout for the new one by itself;
 * what happened stays said.
 */
export type CheckoutNotice = Extract<
  StartProblem,
  { kind: "total_changed" | "discount" | "rewards" }
>;

interface Opened {
  stamp: string;
  checkout: HostedCheckout | null;
  problem: StartProblem | null;
  /** An earlier session of this page was open: its payment fields are gone. */
  reopened: boolean;
}

export interface ShopCheckout {
  /** The open checkout of the bill on the screen, or `null`. */
  checkout: HostedCheckout | null;
  /** A start call for the bill on the screen is on its way. */
  starting: boolean;
  /** Why the checkout of the bill on the screen could not be started. */
  problem: StartProblem | null;
  /** What the last refused start changed in the cart: said until the page is left. */
  notice: CheckoutNotice | null;
  /** Stripe's fields were opened anew, so what was typed into them is gone. */
  reopened: boolean;
  /** A new checkout for the same bill, with a new key. */
  restart: () => void;
}

/**
 * @param bill       the bill on the screen; `null`, a bill that is not the
 *                   latest (`ready: false`) and one that cannot be ordered
 *                   start nothing
 * @param onComplete the checkout is paid already (the same attempt again)
 * @param onChanged  the cart is not what the page shows: read it again
 */
export function useShopCheckout({
  bill,
  ready,
  isCustomer,
  items,
  extras,
  locale,
  onComplete,
  onChanged,
}: {
  bill: Bill | null;
  ready: boolean;
  isCustomer: boolean;
  items: readonly CartItemInput[];
  extras: Pick<CartExtras, "discountCode" | "email" | "emailToken">;
  locale: Locale;
  onComplete: (checkout: HostedCheckout) => void;
  onChanged: () => void;
}): ShopCheckout {
  const [opened, setOpened] = useState<Opened | null>(null);
  const [generation, setGeneration] = useState(0);
  const [notice, setNotice] = useState<CheckoutNotice | null>(null);
  /** The stamp the last start call was made for. */
  const asked = useRef<string | null>(null);
  /** The attempt that was started once more with a new key. */
  const retried = useRef<string | null>(null);
  const handlers = useRef({ onComplete, onChanged });
  useEffect(() => {
    handlers.current = { onComplete, onChanged };
  });

  const { discountCode, email, emailToken } = extras;
  const total = bill?.totals.total ?? null;
  const canStart =
    bill !== null &&
    ready &&
    bill.canOrder &&
    waitingCodeOf(bill, isCustomer) === null;
  // The lines as one text: the same cart is the same value in every render.
  const lines = JSON.stringify(
    (isCustomer ? (bill?.lines ?? []) : items).map((line) => [
      line.variantId,
      line.quantity,
    ]),
  );
  const proven = Boolean(discountCode && email && emailToken);
  const stamp =
    canStart && total !== null
      ? checkoutStamp(
          [isCustomer, total, locale, lines, discountCode, email, proven],
          generation,
        )
      : null;

  useEffect(() => {
    if (stamp === null || bill === null || asked.current === stamp) return;
    asked.current = stamp;
    const base = shopCheckoutInput(bill, locale);
    const start = async (): Promise<HostedCheckout> => {
      if (isCustomer) {
        const { checkout } = await api.startCheckout(
          base,
          checkoutKey(attemptOf(base, bill.lines)),
        );
        return checkout;
      }
      // The key of the cart's record only while analytics are allowed
      // and the cart is recorded (doc 34).
      const input = guestCheckoutInput(
        base,
        items,
        { discountCode, email, emailToken },
        cartKeyToShare(),
      );
      const { checkout } = await api.startGuestCheckout(
        input,
        checkoutKey(attemptOf(input, input.items)),
      );
      return checkout;
    };
    void start().then(
      (checkout) => {
        // An answer for a bill that is not on the screen any more.
        if (asked.current !== stamp) return;
        const answer = startAnswerOf(checkout);
        if (answer.kind === "complete") {
          handlers.current.onComplete(checkout);
          return;
        }
        if (
          answer.kind === "again" &&
          retried.current !== attemptOfStamp(stamp)
        ) {
          retried.current = attemptOfStamp(stamp);
          clearCheckoutKey();
          setGeneration((value) => value + 1);
          return;
        }
        setOpened((before) => ({
          stamp,
          checkout: answer.kind === "open" ? checkout : null,
          problem: answer.kind === "open" ? null : { kind: "unavailable" },
          reopened:
            answer.kind === "open" &&
            before !== null &&
            (before.reopened ||
              (before.checkout !== null &&
                before.checkout.checkoutId !== checkout.checkoutId)),
        }));
      },
      (error: unknown) => {
        if (asked.current !== stamp) return;
        const problem = startProblemOf(error, isCustomer ? null : discountCode);
        if (problem.kind === "discount" && !isCustomer) {
          // A visitor whose address is not confirmed (any more) keeps the
          // code and confirms again; any other code leaves the cart, as
          // the API takes it off an account's.
          if (problem.kept) updateCartExtras({ emailToken: null });
          else updateCartExtras({ discountCode: null });
        }
        setOpened((before) => ({
          stamp,
          checkout: null,
          problem,
          reopened: before?.reopened ?? false,
        }));
        // A code that waits for its address again is said by the bill
        // that is read now (`waitingCodeOf`), until it is confirmed or
        // removed; everything else stays said.
        if (
          problem.kind === "total_changed" ||
          (problem.kind === "discount" && !problem.kept) ||
          problem.kind === "rewards"
        ) {
          setNotice(problem);
        }
        if (
          problem.kind !== "unavailable" &&
          problem.kind !== "too_low" &&
          problem.kind !== "other"
        ) {
          handlers.current.onChanged();
        }
      },
    );
  }, [stamp, bill, locale, isCustomer, items, discountCode, email, emailToken]);

  const restart = useCallback(() => {
    retried.current = null;
    clearCheckoutKey();
    setGeneration((value) => value + 1);
  }, []);

  const current = opened !== null && opened.stamp === stamp ? opened : null;
  return {
    checkout: current?.checkout ?? null,
    starting: stamp !== null && current === null,
    problem: current?.problem ?? null,
    notice,
    reopened: current?.reopened ?? false,
    restart,
  };
}

/** The attempt of a stamp, without how often it was thrown away. */
function attemptOfStamp(stamp: string): string {
  return stamp.slice(stamp.indexOf(":") + 1);
}

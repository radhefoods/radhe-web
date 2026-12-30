import type { CartExtras } from "@/features/cart/cart-extras";
import type { Locale } from "@/i18n/routing";
import { hasErrorCode, isApiError } from "@/lib/api/errors";
import type {
  Bill,
  CartItemInput,
  CartLineIssue,
  DiscountReason,
  GuestHostedCheckoutInput,
  HostedCheckoutInput,
  Id,
  RewardsReason,
} from "@/lib/api/types";

/**
 * From the cart to Stripe's page (store-api.md 37): what the start call
 * sends, and what an answer that is not a page means for the cart. Nothing
 * here asks the API; the cart does (`CartCheckout`).
 */

/** A code for some email addresses that waits for a visitor's address or its confirmation. */
export const waitsForEmail = (reason: DiscountReason | null | undefined) =>
  reason === "email_required" || reason === "email_verification_required";

/**
 * What both start calls send: the total the customer saw, the language of
 * the website, the note when one was typed and the box for news when it
 * was ticked. No address, no phone number and no consent: Stripe's page
 * asks for them.
 */
export function checkoutInput(
  bill: Bill,
  locale: Locale,
  extras: Pick<CartExtras, "note" | "news">,
  /** The box was on the page: only then does its tick travel. */
  asksForNews: boolean,
): HostedCheckoutInput {
  const note = extras.note.trim();
  return {
    expectedTotal: bill.totals.total,
    language: locale,
    ...(note && { note }),
    ...(asksForNews && extras.news && { marketingOptIn: true as const }),
  };
}

/**
 * What the start call of the checkout page of the shop sends (store-api.md
 * 38): `ui: "elements"`, the total the customer saw and the language of
 * the website. The note and the box for marketing emails are not here:
 * the page sends them with its form, so changing them does not make a new
 * checkout.
 */
export function shopCheckoutInput(
  bill: Bill,
  locale: Locale,
): HostedCheckoutInput {
  return {
    ui: "elements",
    expectedTotal: bill.totals.total,
    language: locale,
  };
}

/**
 * What a visitor's start call sends on top: the cart of the browser, its
 * code, and, only for a code that needed the confirmation, the address
 * and its proof. `cartKey` is the caller's to give: only while analytics
 * are allowed and the cart is recorded.
 */
export function guestCheckoutInput(
  base: HostedCheckoutInput,
  items: readonly CartItemInput[],
  extras: Pick<CartExtras, "discountCode" | "email" | "emailToken">,
  cartKey: string | undefined,
): GuestHostedCheckoutInput {
  const { discountCode, email, emailToken } = extras;
  return {
    ...base,
    items: items.map(({ variantId, quantity }) => ({ variantId, quantity })),
    ...(cartKey && { cartKey }),
    ...(discountCode && {
      discountCode,
      ...(email && emailToken && { email, discountEmailToken: emailToken }),
    }),
  };
}

/**
 * What one attempt to order is, for its `Idempotency-Key`: the same cart
 * with the same wishes is the same attempt (a retry of the same click
 * sends the same key), anything else is a new one. The key of the cart's
 * record says nothing about the order and stays out; the proof of the
 * address is long and secret, so only whether there is one counts.
 */
export function attemptOf(
  input: HostedCheckoutInput | GuestHostedCheckoutInput,
  lines: readonly { variantId: Id; quantity: number }[],
): unknown {
  const { cartKey, discountEmailToken, ...request } =
    input as GuestHostedCheckoutInput;
  void cartKey;
  return {
    request: { ...request, proven: discountEmailToken !== undefined },
    lines: lines.map(({ variantId, quantity }) => [variantId, quantity]),
  };
}

/** Why the cart could not go on to the payment page. */
export type StartProblem =
  /** The bill is another one now; the cart was read again. */
  | { kind: "total_changed"; before: number; after: number }
  /** Some lines cannot be ordered; the cart was read again and marks them. */
  | { kind: "not_orderable"; lines: { variantId: Id; issue: CartLineIssue }[] }
  | { kind: "cart_empty" }
  /** The code stopped applying; `kept`: a visitor can still confirm the address. */
  | {
      kind: "discount";
      code: string;
      reason: DiscountReason;
      messages: Partial<Record<Locale, string>> | undefined;
      kept: boolean;
    }
  | { kind: "rewards"; reason: RewardsReason }
  | { kind: "too_low" }
  /** The page cannot be opened now: the shop's side, Stripe's, or the network. */
  | { kind: "unavailable" }
  /** Anything else, said by its own text (a blocked account, the rate limit). */
  | { kind: "other"; error: unknown };

const UNAVAILABLE = [
  "LEGAL_DOCUMENTS_MISSING",
  "COMPANY_DETAILS_MISSING",
  "PAYMENTS_NOT_CONFIGURED",
  "PAYMENT_PROVIDER_ERROR",
] as const;

/**
 * What an error of the start call means for the cart (the table of
 * store-api.md 37).
 *
 * @param guestCode the code a visitor's cart keeps, or `null`
 */
export function startProblemOf(
  error: unknown,
  guestCode: string | null = null,
): StartProblem {
  if (hasErrorCode(error, "ORDER_TOTAL_CHANGED")) {
    return {
      kind: "total_changed",
      before: error.details.expectedTotal,
      after: error.details.total,
    };
  }
  if (hasErrorCode(error, "ORDER_ITEMS_NOT_ORDERABLE")) {
    return {
      kind: "not_orderable",
      lines: (error.details?.lines ?? []).map(({ variantId, issue }) => ({
        variantId,
        issue,
      })),
    };
  }
  if (hasErrorCode(error, "CART_EMPTY")) return { kind: "cart_empty" };
  if (hasErrorCode(error, "DISCOUNT_NOT_APPLICABLE")) {
    const { code, reason, messages } = error.details;
    return {
      kind: "discount",
      code,
      reason,
      messages,
      kept: guestCode !== null && waitsForEmail(reason),
    };
  }
  if (hasErrorCode(error, "REWARDS_NOT_APPLICABLE")) {
    return { kind: "rewards", reason: error.details.reason };
  }
  if (hasErrorCode(error, "ORDER_TOTAL_TOO_LOW")) return { kind: "too_low" };
  if (
    UNAVAILABLE.some((code) => hasErrorCode(error, code)) ||
    (isApiError(error) && error.code === "NETWORK_ERROR")
  ) {
    return { kind: "unavailable" };
  }
  return { kind: "other", error };
}

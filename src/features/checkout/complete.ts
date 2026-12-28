import type {
  HostedCheckoutFailureReason,
  HostedCheckoutStatus,
} from "@/lib/api/types";

/**
 * The page the customer comes back to from Stripe's page
 * (`/checkout/complete`, store-api.md 37): what it asks, how often, and
 * what each answer shows. The order is made after the payment, so the page
 * may arrive before the order: it asks again until it is there.
 */

/** Every second at first … */
export const POLL_FAST_MS = 1_000;
/** … for ten seconds, … */
export const POLL_FAST_FOR_MS = 10_000;
/** … then every three seconds, … */
export const POLL_SLOW_MS = 3_000;
/** … one minute in all. */
export const POLL_FOR_MS = 60_000;

/**
 * How long to wait before the next question, `null` once the minute is
 * over.
 *
 * @param elapsedMs since the page first asked
 */
export function pollDelay(elapsedMs: number): number | null {
  if (elapsedMs >= POLL_FOR_MS) return null;
  return elapsedMs < POLL_FAST_FOR_MS ? POLL_FAST_MS : POLL_SLOW_MS;
}

/** A checkout that will not change any more: nothing is asked again. */
export function isSettled(status: HostedCheckoutStatus): boolean {
  return (
    status === "completed" ||
    status === "failed" ||
    status === "expired" ||
    status === "replaced"
  );
}

/**
 * What the page shows:
 *
 * - `confirming`: "One moment, we are confirming your payment";
 * - `completed`: the thanks, with the number of the order;
 * - `unpaid`: the page at Stripe is still open and nothing was paid;
 * - `failed`: the shop could not accept the order, nothing was charged;
 * - `late`: still not there after the minute, an email follows;
 * - `cart`: the page closed unpaid (`expired`, `replaced`): to the cart.
 */
export type CompleteView =
  "confirming" | "completed" | "unpaid" | "failed" | "late" | "cart";

/**
 * @param status the checkout as the API last answered it; a status this
 *               shop does not know yet waits like `processing`
 * @param elapsedMs since the page first asked
 */
export function completeView(
  status: HostedCheckoutStatus | (string & {}),
  elapsedMs: number,
): CompleteView {
  switch (status) {
    case "completed":
      return "completed";
    case "failed":
      return "failed";
    case "expired":
    case "replaced":
      return "cart";
    case "open":
      // A payment that just went through may not have arrived yet: the
      // first ten seconds wait like a payment that is being confirmed.
      return elapsedMs < POLL_FAST_FOR_MS ? "confirming" : "unpaid";
    default:
      return elapsedMs < POLL_FOR_MS ? "confirming" : "late";
  }
}

/** The reasons the page has a sentence of its own for; every other gets one sentence. */
export const FAILURE_SENTENCES = [
  "discount_unavailable",
  "rewards_unavailable",
  "sold_out",
  "address_unusable",
  "customer_blocked",
] as const;

export type FailureSentence = (typeof FAILURE_SENTENCES)[number] | "other";

export function failureSentence(
  reason: HostedCheckoutFailureReason | null | undefined,
): FailureSentence {
  return (FAILURE_SENTENCES as readonly string[]).includes(reason ?? "")
    ? (reason as FailureSentence)
    : "other";
}

/** What the address Stripe sends the customer back to carries. */
export interface CheckoutParams {
  checkoutId: string;
  token: string;
}

const PARAM = /^[A-Za-z0-9._~-]{1,512}$/;

/**
 * `?checkout=…&token=…` of the address, or `null` when one of them is
 * missing or is not what an id or a token is made of (nothing is asked
 * with it then).
 */
export function checkoutParams(search: string): CheckoutParams | null {
  const query = new URLSearchParams(search);
  const checkoutId = query.get("checkout") ?? "";
  const token = query.get("token") ?? "";
  return PARAM.test(checkoutId) && PARAM.test(token)
    ? { checkoutId, token }
    : null;
}

export const CHECKOUT_DONE_STORAGE = "rf.checkout.done.v1";

type DoneStorage = Pick<Storage, "getItem" | "setItem">;

function localStore(): DoneStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

let doneInMemory: string | null = null;

/**
 * Whether this is the first time the browser sees this checkout paid.
 * What follows a paid order happens once (the cart of the browser is
 * emptied, what was kept for the cart is forgotten): the page can be
 * loaded again, from the history too, and must not empty a cart that was
 * filled since. Only the id of the last paid checkout is kept.
 */
export function firstTimePaid(
  checkoutId: string,
  storage: DoneStorage | null = localStore(),
): boolean {
  try {
    if (storage) {
      if (storage.getItem(CHECKOUT_DONE_STORAGE) === checkoutId) return false;
      storage.setItem(CHECKOUT_DONE_STORAGE, checkoutId);
      return true;
    }
  } catch {
    // Storage blocked: remembered for this page.
  }
  if (doneInMemory === checkoutId) return false;
  doneInMemory = checkoutId;
  return true;
}

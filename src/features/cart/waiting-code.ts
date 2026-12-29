import type { Locale } from "@/i18n/routing";
import { hasErrorCode } from "@/lib/api/errors";
import type {
  Bill,
  BillDiscount,
  DiscountReason,
  RefusalMessages,
} from "@/lib/api/types";

// A discount code that waits for its minimum (store-api.md 9.6, since
// 2026-12-29). The goods in the cart are worth less than the code
// requires: the API says the amount to add ("Add €10.50 more to your cart
// to use this discount code."), worked out anew with every answer. The
// code stays in the field, the sentence follows the cart, and the code
// applies by itself once the cart is large enough. The shop computes
// nothing: it asks again and shows what the API says.
//
// - A visitor's code travels with every pricing of the cart (`cart-extras`,
//   `useBill`): each bill carries the amount of that moment.
// - A customer's code is refused with `400` and nothing is kept with the
//   cart, so the same call is sent again after the cart changed
//   (`followCart`).

/**
 * The API's text for a refusal in the language of the page (since
 * 2026-12-24: `details.messages` of the error), or `null` when it sent
 * none: the shop's own text for the reason stands in then.
 */
export function refusalText(
  messages: RefusalMessages | null | undefined,
  locale: Locale,
): string | null {
  const text = messages?.[locale];
  return typeof text === "string" && text.trim() !== "" ? text : null;
}

/** A code on the bill that is not applied because the cart is under its minimum. */
export function waitsForMinimum(
  discount: BillDiscount | null | undefined,
): discount is BillDiscount {
  return (
    discount != null && !discount.applied && discount.reason === "below_minimum"
  );
}

/**
 * What the cart holds, as one text: its pack sizes with their quantities
 * and the value of the goods. Two bills of the same cart give the same
 * text; any change of the cart gives another.
 */
export function cartStamp(bill: Bill): string {
  const lines = bill.lines.map((line) => `${line.variantId}:${line.quantity}`);
  return `${lines.join(",")}=${bill.totals.subtotal}`;
}

/** What the API said to a code that was tried. */
export type CodeAnswer =
  /** A bill: the code is with the cart now (applied, or it waits for an address). */
  | { kind: "kept"; bill: Bill }
  /**
   * The cart is under the minimum of the code. `message`: the API's
   * sentence with the amount, `null` when it sent none. `bill`: a
   * visitor's, whose cart keeps the code; `null` for a customer, whose
   * cart keeps nothing.
   */
  | { kind: "waiting"; message: string | null; bill: Bill | null }
  /** Any other reason: nothing waits. */
  | { kind: "refused"; reason: DiscountReason; message: string | null }
  /** No answer about the code: the network, the rate limit. */
  | { kind: "failed"; error: unknown };

/**
 * Tries a code and says what the answer means for the field. `apply` is
 * the call of the cart: `PUT /v1/store/checkout/discount` for a customer,
 * the preview with `discountCode` for a visitor.
 */
export async function tryCode(
  apply: (code: string) => Promise<Bill>,
  code: string,
  locale: Locale,
): Promise<CodeAnswer> {
  try {
    const bill = await apply(code);
    if (waitsForMinimum(bill.discount)) {
      return {
        kind: "waiting",
        message: bill.discount.message?.trim() || null,
        bill,
      };
    }
    return { kind: "kept", bill };
  } catch (error) {
    if (!hasErrorCode(error, "DISCOUNT_NOT_APPLICABLE")) {
      return { kind: "failed", error };
    }
    const { reason, messages } = error.details;
    const message = refusalText(messages, locale);
    return reason === "below_minimum"
      ? { kind: "waiting", message, bill: null }
      : { kind: "refused", reason, message };
  }
}

/**
 * How long the cart rests before a waiting code is sent again: quick taps
 * on plus and minus become one call (the API takes 20 a minute).
 */
export const FOLLOW_DELAY_MS = 600;

export interface CartFollower {
  /** The cart may have changed: when it did, the code is sent again a moment later. */
  look: () => void;
  /**
   * Nothing more is sent. An answer that is on its way is still handed
   * over when it is a bill: the API keeps that code with the cart then.
   */
  stop: () => void;
  /** Over once no call is on its way. */
  idle: () => Promise<void>;
}

/**
 * Sends a customer's waiting code again after every change of the cart:
 * debounced, and one call at a time. A bill (the minimum is reached) or
 * another reason ends it; `below_minimum` and a failed call go on waiting
 * for the next change.
 */
export function followCart({
  tried,
  cart,
  retry,
  onAnswer,
  delay = FOLLOW_DELAY_MS,
}: {
  /** The cart the code was refused for (`cartStamp`), `null` when not known. */
  tried: string | null;
  /** The cart now; `null` while the bill on screen is not the latest. */
  cart: () => string | null;
  retry: () => Promise<CodeAnswer>;
  /**
   * `current`: the cart is still the one the code was sent against. A
   * bill that is not current is older than the cart on screen.
   */
  onAnswer: (answer: CodeAnswer, current: boolean) => void;
  delay?: number;
}): CartFollower {
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** The cart the moment is counted for. */
  let counting: string | null = null;
  let flight: Promise<void> | null = null;
  let stopped = false;

  async function send(): Promise<void> {
    const sent = cart();
    if (stopped || sent === null || sent === tried) return;
    tried = sent;
    const answer = await retry();
    const current = cart() === sent;
    if (stopped) {
      if (answer.kind === "kept") onAnswer(answer, current);
      return;
    }
    if (answer.kind === "kept" || answer.kind === "refused") stopped = true;
    onAnswer(answer, current);
  }

  function look(): void {
    const now = cart();
    const due = !stopped && now !== null && now !== tried;
    if (timer !== null) {
      // The moment for this cart runs already: looking again changes nothing.
      if (due && now === counting) return;
      clearTimeout(timer);
      timer = null;
    }
    if (!due) return;
    counting = now;
    timer = setTimeout(() => {
      timer = null;
      // One call at a time: the cart is looked at again when this one is over.
      if (flight) return;
      flight = send()
        .catch(() => {})
        .finally(() => {
          flight = null;
          look();
        });
    }, delay);
  }

  return {
    look,
    stop: () => {
      stopped = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
    idle: () => flight ?? Promise.resolve(),
  };
}

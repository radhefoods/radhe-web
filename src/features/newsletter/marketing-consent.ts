import type { Locale } from "@/i18n/routing";
import type { ShopSettings } from "@/lib/api/types";

// The box for news by email (doc 29): the same box at the sign-up, at
// the checkout and in the account, and its words under the newsletter
// field of the footer. The words are the API's (`marketingConsent.text`
// of the settings), in the language of the page; the shop has none of
// its own for it, because the proof of every yes records the words the
// person saw. Since 2026-12-27 they are version 2 and name reminders of
// products left in the cart (doc 35).

/**
 * The words beside the box, or `null` when the settings have none (they
 * could not be read, or the API is older than 2026-12-26): the box is
 * then not shown, because a box without the recorded words is no consent.
 */
export function marketingConsentText(
  settings: ShopSettings | null,
  locale: Locale,
): string | null {
  const text = settings?.marketingConsent?.text?.[locale];
  return typeof text === "string" && text.trim() !== "" ? text.trim() : null;
}

/** The words of the box and the version the API keeps them under. */
export interface MarketingWords {
  text: string;
  version: number;
}

/**
 * The words beside the box together with their version, for the place
 * that sends the version back (the account, where a yes of before is
 * renewed with the words of today, doc 35): both come from one read of
 * the settings, so the version sent is the one of the words shown.
 * `null` when the settings give no words or no usable version.
 */
export function marketingConsentWords(
  settings: ShopSettings | null,
  locale: Locale,
): MarketingWords | null {
  const text = marketingConsentText(settings, locale);
  const version = settings?.marketingConsent?.version;
  return text !== null &&
    typeof version === "number" &&
    Number.isInteger(version) &&
    version >= 1
    ? { text, version }
    : null;
}

const PREFIX = "rf.newsletter-confirm.v1:";

type NoteStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function sessionStore(): NoteStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

const keyOf = (orderNumber: string) => `${PREFIX}${orderNumber.toUpperCase()}`;

/**
 * A guest ticked the box in the cart and paid on Stripe's page: the API
 * knows the address since the payment and sends the email that confirms
 * it (stripe-checkout.md 3). The page the customer comes back to notes it
 * for the order's page, which says so: kept for this tab, by the number
 * of the order.
 */
export function rememberNewsletterConfirmation(
  orderNumber: string,
  storage: NoteStorage | null = sessionStore(),
): void {
  try {
    storage?.setItem(keyOf(orderNumber), "1");
  } catch {
    // Storage blocked: the email itself says what to do.
  }
}

/** Whether the page of this order says that the email is on its way. */
export function newsletterConfirmationPending(
  orderNumber: string,
  storage: NoteStorage | null = sessionStore(),
): boolean {
  try {
    return storage?.getItem(keyOf(orderNumber)) === "1";
  } catch {
    return false;
  }
}

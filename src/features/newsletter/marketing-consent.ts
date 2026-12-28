import type { Locale } from "@/i18n/routing";
import type { ShopSettings } from "@/lib/api/types";

// The box for marketing emails (doc 29): the same box at the sign-up, in
// the cart and in the account. Its heading and its words are the API's
// (`marketingConsent.label` and `.text` of the settings), in the language
// of the page; the shop has none of its own for it, because the proof of
// every yes records the words the person saw. Since 2026-12-28 they are
// version 3, the owner's: "I agree to receive exclusive deals and special
// promotions. I can unsubscribe at any time." under the heading
// "Marketing emails". The newsletter field of the footer has no box and
// shows the owner's own line (see `NewsletterBand`).

/** One text of the settings in the page's language, or `null` without one. */
function textOf(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/**
 * The words beside the box, or `null` when the settings have none (they
 * could not be read, or the API is older than 2026-12-26): the box is
 * then not shown, because a box without the recorded words is no consent.
 */
export function marketingConsentText(
  settings: ShopSettings | null,
  locale: Locale,
): string | null {
  return textOf(settings?.marketingConsent?.text?.[locale]);
}

/**
 * The heading above the box ("Marketing emails"), which says what the
 * box is about, or `null` when the settings have none (an API older than
 * 2026-12-28): the box then stands without a heading.
 */
export function marketingConsentLabel(
  settings: ShopSettings | null,
  locale: Locale,
): string | null {
  return textOf(settings?.marketingConsent?.label?.[locale]);
}

/** The words of the box and the heading above it. */
export interface MarketingWords {
  text: string;
  label: string | null;
}

/**
 * The words beside the box together with the heading above it, from one
 * read of the settings; `null` when the settings give no words, and no
 * box is shown.
 */
export function marketingConsentWords(
  settings: ShopSettings | null,
  locale: Locale,
): MarketingWords | null {
  const text = marketingConsentText(settings, locale);
  return text === null
    ? null
    : { text, label: marketingConsentLabel(settings, locale) };
}

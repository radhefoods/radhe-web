import { checkEmail, normalizeEmail } from "@/features/auth/validation";
import type { Locale } from "@/i18n/routing";
import { hasErrorCode } from "@/lib/api/errors";
import type {
  NewsletterInput,
  NewsletterSubscribed,
  ShopSettings,
} from "@/lib/api/types";

// The newsletter field of the footer (doc 29): what one press of
// "Subscribe" leads to. The address is subscribed at once; no email
// follows, so nothing here ever says "check your inbox".

/**
 * Whether the footer has the newsletter field. It has, unless the API
 * says that it takes no sign-ups (`newsletter.enabled: false`). Settings
 * without the switch, and settings that could not be read, leave the
 * band in the footer (owner, 2026-12-18): most pages are made ahead and
 * kept, so a band left out for one failed read stays away from a page
 * until that page is made again. A press the API then refuses is
 * answered like any other, and `NEWSLETTER_DISABLED` takes the band away.
 */
export function newsletterOffered(settings: ShopSettings | null): boolean {
  return settings?.newsletter?.enabled !== false;
}

export type NewsletterOutcome =
  /** The address is subscribed from now on. */
  | { kind: "subscribed" }
  /** It was subscribed before this call; nothing changed. */
  | { kind: "already" }
  /** Not an email address: found here, or refused by the API (400). */
  | { kind: "invalid" }
  /** The shop takes no sign-ups (any more): the field goes. */
  | { kind: "off" }
  /** Too many sign-ups from this connection (429). */
  | { kind: "later" }
  /** Everything else: said with the sentence of its code. */
  | { kind: "error"; error: unknown };

/** The text of an outcome (messages `newsletter.<key>`), where it has one of its own. */
export const OUTCOME_TEXT = {
  subscribed: "done",
  already: "already",
  invalid: "invalid",
  later: "later",
} as const satisfies Partial<Record<NewsletterOutcome["kind"], string>>;

/**
 * Signs an address up. The address is checked first, by the rule of the
 * shop's other forms, and one that fails is never sent. `consent: true`
 * is sent here and nowhere else: this function runs when the visitor
 * pressed "Subscribe" under the text of what is agreed to.
 *
 * @param locale the language of the page: the emails come in it
 * @param send   the call (`api.subscribeNewsletter`)
 */
export async function signUp(
  email: string,
  locale: Locale,
  send: (input: NewsletterInput) => Promise<NewsletterSubscribed>,
): Promise<NewsletterOutcome> {
  if (checkEmail(email) !== null) return { kind: "invalid" };
  try {
    const answer = await send({
      email: normalizeEmail(email),
      consent: true,
      locale,
    });
    return { kind: answer.alreadySubscribed ? "already" : "subscribed" };
  } catch (error) {
    // The form sends nothing but the address the visitor typed: a refused
    // request (400) is about that address.
    if (hasErrorCode(error, "VALIDATION_FAILED")) return { kind: "invalid" };
    if (hasErrorCode(error, "NEWSLETTER_DISABLED")) return { kind: "off" };
    if (hasErrorCode(error, "RATE_LIMITED")) return { kind: "later" };
    return { kind: "error", error };
  }
}

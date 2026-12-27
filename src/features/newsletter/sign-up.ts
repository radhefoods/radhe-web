import { checkEmail, normalizeEmail } from "@/features/auth/validation";
import type { Locale } from "@/i18n/routing";
import { hasErrorCode } from "@/lib/api/errors";
import type {
  AccountNewsletterInput,
  NewsletterInput,
  NewsletterSubscribed,
  ShopSettings,
} from "@/lib/api/types";

// The newsletter field of the footer (doc 29): what one press of
// "Subscribe" leads to. Nobody gets news before the address is shown to
// be theirs (since 2026-12-26): a visitor gets one email with a link and
// is subscribed once the link is used, so the answer says "check your
// inbox". Only a customer who is signed in to the account of the address
// is subscribed at once.
//
// There are two calls. The public call counts a yes as given signed in
// only when it carries the session of the account, and it cannot renew a
// session that ran out (the access cookie lives 15 minutes): a customer
// who signs up with the address of the account would be asked to confirm
// like a visitor. So that customer is sent through the call of the
// account, which the browser's client repeats after renewing the session.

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
  /**
   * An email with a link went to the address; it is subscribed once the
   * link is used. The answer for every visitor, whatever the address.
   */
  | { kind: "confirm" }
  /** The news of the account are on from now on (signed in, own address). */
  | { kind: "subscribed" }
  /** They were on before this call; nothing changed. */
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
  confirm: "confirm",
  subscribed: "done",
  already: "already",
  invalid: "invalid",
  later: "later",
} as const satisfies Partial<Record<NewsletterOutcome["kind"], string>>;

/** The signed-in customer, as far as a sign-up needs to know. */
export interface NewsletterAccount {
  /** The address of the account, as the session of the shop holds it. */
  email: string;
  /** The call of the account (`api.subscribeAccountNewsletter`). */
  send: (input: AccountNewsletterInput) => Promise<NewsletterSubscribed>;
}

/**
 * Whether the address typed is the one of the account: compared trimmed
 * and in lower case, as the API stores both.
 */
export function isAccountAddress(typed: string, account: string): boolean {
  return normalizeEmail(typed) === normalizeEmail(account);
}

/**
 * Asks for the news with an address. The address is checked first, by the
 * rule of the shop's other forms, and one that fails is never sent.
 * `consent: true` is sent here and nowhere else: this function runs when
 * the visitor pressed "Subscribe" under the text of what is agreed to.
 *
 * What the answer means: `subscribed` says that the news of an account
 * are on (and `alreadySubscribed` whether they were before); anything
 * else is a visitor's answer, who confirms the address by the link of an
 * email first. An API older than 2026-12-26 answered `subscribed: true`
 * to everybody, and is read the same way.
 *
 * Which call is sent (doc 29, "Which call the footer sends"):
 *
 * - signed in, and the address typed is the one of the account: the call
 *   of the account, without an address and without a language;
 * - signed in with any other address, or not signed in: the public call.
 *
 * When the call of the account finds the session over (the renewal was
 * refused, `AUTH_TOKEN_INVALID`), the visitor is a guest: the public call
 * follows, with the address typed. It follows too when the API does not
 * know the call of the account (`404 NOT_FOUND`, an API older than
 * 2026-12-20): the sign-up works there as it did before that day.
 * Whatever else either call answers is sorted the same way.
 *
 * @param locale  the language of the page: the emails of the public call
 *                come in it
 * @param send    the public call (`api.subscribeNewsletter`)
 * @param account the signed-in customer; `null` for a visitor
 */
export async function signUp(
  email: string,
  locale: Locale,
  send: (input: NewsletterInput) => Promise<NewsletterSubscribed>,
  account: NewsletterAccount | null = null,
): Promise<NewsletterOutcome> {
  if (checkEmail(email) !== null) return { kind: "invalid" };
  const asVisitor = () =>
    send({ email: normalizeEmail(email), consent: true, locale });
  const asCustomer = async (customer: NewsletterAccount) => {
    try {
      return await customer.send({ consent: true });
    } catch (error) {
      const publicCall =
        hasErrorCode(error, "AUTH_TOKEN_INVALID") ||
        hasErrorCode(error, "NOT_FOUND");
      if (!publicCall) throw error;
      return asVisitor();
    }
  };
  try {
    const answer =
      account !== null && isAccountAddress(email, account.email)
        ? await asCustomer(account)
        : await asVisitor();
    if (!answer.subscribed) return { kind: "confirm" };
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

"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Mail } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip } from "@/components/ui/tooltip";
import {
  OUTCOME_TEXT,
  signUp,
  type NewsletterOutcome,
} from "@/features/newsletter/sign-up";
import { SESSION_QUERY_KEY } from "@/features/session/session";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { useErrorText } from "@/lib/api/error-text";
import type { Customer } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { LEGAL_HREF } from "@/lib/legal/pages";

/**
 * The emails of the shop, at the head of the footer (owner, 2026-12-18,
 * as design 01 of the Glass System Lab draws it; reworded and drawn as
 * one field on 2026-12-24; without a hairline under it since the footer
 * is "Soft Horizon", 2026-12-25): on the left what they are, on the right
 * one pill that holds the envelope, the field for an email address and, at
 * its right end, a round button with an arrow that subscribes it; under
 * the pill, small, what the press agrees to and, at its end, the privacy
 * policy. A
 * visitor's address is not subscribed by the press (since 2026-12-26):
 * the API sends one email with a link, and the answer, said in place,
 * asks to confirm the address with it (`POST /v1/store/newsletter`). The
 * answer is the same whatever the address, so nobody learns here whether
 * an address gets the news.
 *
 * Pressing the button is the yes; nothing is ticked for the visitor and
 * nothing else sends it. What the yes is given to is the small print
 * under the field: the words of the API's box for news
 * (`marketingConsent.text` of the settings, doc 29 and 35; owner's brief
 * of 2026-12-27: the words stand wherever the yes can be given, the
 * footer too). They are the words the proof of the yes records, and
 * since version 2 they name reminders of products left in the cart, which
 * no line of the shop's own says. They take the place of the owner's line
 * of 2026-12-25 ("You can unsubscribe anytime, …"), which says the same
 * about leaving and stands only while the settings give no words: one
 * line of small print as before, no paragraph added. The field is
 * described by the line beside it and by the small print, so that a
 * screen reader says the same before the address is sent. The same field
 * serves a signed-in customer: with
 * the address of the account the API switches the news of that account
 * on at once, without an email, and the customer is read again so that
 * the profile shows it. That
 * customer is sent through the call of the account
 * (`POST /v1/store/me/newsletter`), which renews a session that ran out:
 * only so the API surely records the yes as given signed in.
 *
 * The footer shows the band only while the settings say
 * `newsletter.enabled`. When the sign-up was switched off after the page
 * was made (409), the band goes.
 *
 * @param privacy whether the privacy policy is published: an unpublished
 *                page answers 404 and gets no link
 * @param words `marketingConsent.text` of the settings in the language
 *              of the page, or `null` when the settings give none
 */
export function NewsletterBand({
  privacy,
  words = null,
}: {
  privacy: boolean;
  words?: string | null;
}) {
  const t = useTranslations("newsletter");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const client = useQueryClient();
  const field = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<NewsletterOutcome | null>(null);

  if (outcome?.kind === "off") return null;

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    // Who is signed in, as the shop holds it at this press: nothing is
    // asked anew for it. While that is not known yet the public call goes,
    // as for a visitor.
    const customer = client.getQueryData<Customer | null>(SESSION_QUERY_KEY);
    const result = await signUp(
      email,
      locale,
      (input) => api.subscribeNewsletter(input),
      customer
        ? {
            email: customer.email,
            send: (input) => api.subscribeAccountNewsletter(input),
          }
        : null,
    );
    setBusy(false);
    setOutcome(result);
    if (result.kind === "confirm") {
      setEmail("");
    } else if (result.kind === "subscribed" || result.kind === "already") {
      setEmail("");
      // The address of an account switched the news of that account on.
      void client.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
    } else if (result.kind === "invalid") {
      field.current?.focus();
    }
  }

  const good =
    outcome?.kind === "confirm" ||
    outcome?.kind === "subscribed" ||
    outcome?.kind === "already";
  const invalid = outcome?.kind === "invalid";
  const message =
    outcome === null
      ? null
      : outcome.kind === "error"
        ? errorText(outcome.error)
        : t(OUTCOME_TEXT[outcome.kind]);

  return (
    // No landmark of its own: the band lies in the footer's landmark, and
    // the profile page has a section about the same news.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-11 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
      <div>
        <h2 className="font-display text-ink text-2xl">{t("title")}</h2>
        <p
          id="newsletter-about"
          className="text-ink-muted mt-1.5 max-w-[52ch] text-[0.9375rem]"
        >
          {t("text")}
        </p>
      </div>
      <form method="post" onSubmit={send} noValidate>
        <label htmlFor="newsletter-email" className="sr-only">
          {t("email")}
        </label>
        {/* One pill for the envelope, the field and the button. It carries
            the outline of the field: leaf while the field has the focus,
            red while the address is refused. The button shows its own
            outline when the keyboard is on it. */}
        <span className="ease-glass flex h-[3.25rem] min-w-0 items-center gap-2.5 rounded-full bg-white/86 pr-1.5 pl-4 shadow-[inset_0_0_0_1.5px_rgb(23_33_27/0.14)] transition-[background-color,box-shadow] duration-200 has-aria-invalid:shadow-[inset_0_0_0_2px_var(--color-red-600)] has-[input:focus]:bg-white has-[input:focus]:shadow-[inset_0_0_0_2px_var(--color-leaf-600)] has-aria-invalid:has-[input:focus]:shadow-[inset_0_0_0_2px_var(--color-red-600)]">
          <Mail
            aria-hidden="true"
            className="text-ink-subtle size-[1.125rem] shrink-0"
          />
          <input
            id="newsletter-email"
            ref={field}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            placeholder={t("placeholder")}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              // A refused address is being corrected: the red goes.
              if (invalid) setOutcome(null);
            }}
            aria-invalid={invalid || undefined}
            aria-describedby={
              invalid
                ? "newsletter-about newsletter-consent newsletter-answer"
                : "newsletter-about newsletter-consent"
            }
            className="text-ink placeholder:text-ink-subtle h-full min-w-0 flex-1 rounded-full bg-transparent px-2 text-base focus-visible:outline-hidden"
          />
          {/* The arrow alone; its name is said and shown as a tip. */}
          <Tooltip label={t("subscribe")}>
            <button
              type="submit"
              disabled={busy}
              aria-busy={busy || undefined}
              aria-label={t("subscribe")}
              className="group/news bg-leaf-600 hover:bg-leaf-700 ease-glass disabled:hover:bg-leaf-600 grid size-10 flex-none place-items-center rounded-full text-white shadow-[0_6px_14px_-6px_rgb(21_122_75/0.7)] transition-[background-color,transform,translate,scale] duration-200 active:scale-[0.94] disabled:cursor-progress disabled:active:scale-100"
            >
              {busy ? (
                <Spinner className="size-[1.125rem]" />
              ) : (
                <ArrowRight
                  aria-hidden="true"
                  strokeWidth={2.25}
                  className="ease-glass size-[1.125rem] transition-transform duration-200 group-hover/news:translate-x-[2px]"
                />
              )}
            </button>
          </Tooltip>
        </span>
        {/* Always on the page, so that a screen reader says the answer
            when it arrives; it stands between the field and the small
            print, and the field does not move when it comes. */}
        <div role="status" aria-live="polite">
          {message !== null && (
            <p
              id="newsletter-answer"
              className={cn(
                "mt-2 px-4 text-[0.84375rem] leading-snug font-semibold",
                good ? "text-leaf-700" : "text-red-800",
              )}
            >
              {message}
            </p>
          )}
        </div>
        {/* The small print: what the press agrees to, in the API's words,
            and, at its end, the privacy policy. The owner's line stands
            only while the settings give no words. */}
        <p
          id="newsletter-consent"
          data-marketing-words={words !== null ? "" : undefined}
          className="text-ink-subtle mt-2 px-4 text-xs leading-normal"
        >
          {words ?? t("anytime")}
          {privacy && (
            <>
              {" "}
              <Link
                href={LEGAL_HREF.privacy}
                className="hover:text-ink rounded-xs font-semibold underline underline-offset-[3px] transition-colors duration-200"
              >
                {t("privacy")}
              </Link>
            </>
          )}
        </p>
      </form>
    </div>
  );
}

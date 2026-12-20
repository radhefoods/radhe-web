"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Mail } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import { Spinner } from "@/components/ui/spinner";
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
 * The news of the shop, at the head of the footer (owner, 2026-12-18, as
 * design 01 of the Glass System Lab draws it): on the left what they are
 * and what "Subscribe" agrees to, on the right a field for an email
 * address and the button. The address is subscribed at once
 * (`POST /v1/store/newsletter`): no account, no sign-in, and no email
 * that confirms it, so the answer is said in place and nothing asks to
 * look into an inbox.
 *
 * Pressing the button is the yes; nothing is ticked for the visitor and
 * nothing else sends it. The same field serves a signed-in customer: with
 * the address of the account the API switches the news of that account
 * on, and the customer is read again so that the profile shows it. That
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
 */
export function NewsletterBand({ privacy }: { privacy: boolean }) {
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
    if (result.kind === "subscribed" || result.kind === "already") {
      setEmail("");
      // The address of an account switched the news of that account on.
      void client.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
    } else if (result.kind === "invalid") {
      field.current?.focus();
    }
  }

  const good = outcome?.kind === "subscribed" || outcome?.kind === "already";
  const invalid = outcome?.kind === "invalid";
  const message =
    outcome === null
      ? null
      : outcome.kind === "error"
        ? errorText(outcome.error)
        : t(OUTCOME_TEXT[outcome.kind]);

  return (
    // No landmark of its own: the profile page has a section of the same
    // name, and two regions of one name cannot be told apart in a screen
    // reader's list.
    <div className="border-ink/9 grid gap-x-11 gap-y-4 border-b pb-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center">
      <div>
        <h2 className="font-display text-ink text-2xl">{t("title")}</h2>
        <p className="text-ink-muted mt-1.5 max-w-[60ch] text-[0.90625rem]">
          {t("text")}
        </p>
        <p
          id="newsletter-consent"
          className="text-ink-subtle mt-1.5 max-w-[68ch] text-[0.78125rem] leading-normal"
        >
          {t("consent")}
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
      </div>
      <form method="post" onSubmit={send} noValidate className="relative">
        <div className="flex flex-wrap gap-2">
          <label htmlFor="newsletter-email" className="sr-only">
            {t("email")}
          </label>
          {/* The pill carries the outline of the field in it: leaf with
              the focus, red while the address is refused. */}
          <span className="ease-glass flex h-[3.125rem] min-w-0 flex-[1_1_11.875rem] items-center gap-2.5 rounded-full bg-white/82 pr-2 pl-4 shadow-[inset_0_0_0_1.5px_rgb(23_33_27/0.14)] transition-[background-color,box-shadow] duration-200 focus-within:bg-white focus-within:shadow-[inset_0_0_0_2px_var(--color-leaf-600),0_0_0_4px_rgb(21_122_75/0.16)] has-aria-invalid:shadow-[inset_0_0_0_2px_var(--color-red-600)] has-aria-invalid:focus-within:shadow-[inset_0_0_0_2px_var(--color-red-600),0_0_0_4px_rgb(191_60_29/0.16)]">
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
                  ? "newsletter-consent newsletter-answer"
                  : "newsletter-consent"
              }
              className="text-ink placeholder:text-ink-subtle h-full min-w-0 flex-1 rounded-full bg-transparent px-2 text-base focus-visible:outline-hidden"
            />
          </span>
          <button
            type="submit"
            disabled={busy}
            aria-busy={busy || undefined}
            className="group/news bg-leaf-600 hover:bg-leaf-700 ease-glass disabled:hover:bg-leaf-600 inline-flex h-[3.125rem] flex-none items-center justify-center gap-2 rounded-full px-[1.375rem] font-semibold whitespace-nowrap text-white transition-[background-color,transform,translate,scale] duration-200 active:scale-[0.97] disabled:cursor-progress disabled:active:scale-100 max-sm:flex-1"
          >
            {t("subscribe")}
            {busy ? (
              <Spinner className="size-4" />
            ) : (
              <ArrowRight
                aria-hidden="true"
                strokeWidth={2.25}
                className="ease-glass size-4 transition-transform duration-200 group-hover/news:translate-x-[3px]"
              />
            )}
          </button>
        </div>
        {/* Always on the page, so that a screen reader says the answer
            when it arrives. From `lg` it hangs under the row, in the room
            the taller text beside it leaves: the field does not move. */}
        <div
          role="status"
          aria-live="polite"
          className="lg:absolute lg:inset-x-0 lg:top-full"
        >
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
      </form>
    </div>
  );
}

"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { TextField, controlStyles } from "@/components/ui/field";
import { MarketingConsentBox } from "@/components/ui/marketing-consent-box";
import { SuccessToast } from "@/components/shell/success-toast";
import { isFeatureEnabled } from "@/config/env";
import type { MarketingWords } from "@/features/newsletter/marketing-consent";
import { normalizePhone } from "@/lib/format/phone";
import { useSession, useSessionActions } from "@/features/session/session";
import { Link } from "@/i18n/navigation";
import { locales, type Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { fieldProblems } from "@/lib/api/errors";
import type { Customer } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { AccountHeading } from "./account-heading";
import { blockTitle, sectionTitle, textLink } from "./account-ui";
import { DeleteAccount } from "./delete-account";
import { SignOutButton } from "./sign-out";

const PHONE = /^\+[1-9]\d{6,14}$/;

/*
 * The profile is its parts one under the other, a hairline between them
 * and no box around any (owner, 2026-12-25: design A01 "Hairline
 * Sidebar"). The hairlines run as wide as the page's column; what a part
 * holds is as wide as it reads well.
 */

/** One part of the profile: its headline and what belongs to it. */
const part = "grid min-w-0 content-start gap-3 py-6 first:pt-0";
/** The fields of a form are as wide as they need, not as the page. */
const formRoom = "max-w-[40rem]";
/** A line of text is as long as it reads well. */
const textRoom = "max-w-[44rem]";

/**
 * Name, phone and the language of emails (`PATCH /v1/store/me`). A save
 * is told by a toast (owner, 2026-11-02), not by a word beside the button;
 * `saved` counts the saves so that each one brings a fresh toast.
 */
function DetailsForm({ customer }: { customer: Customer }) {
  const t = useTranslations("profile");
  const tAddress = useTranslations("address");
  const tLanguage = useTranslations("language");
  const tCommon = useTranslations("common");
  const { signedIn } = useSessionActions();
  const [firstName, setFirstName] = useState(customer.firstName ?? "");
  const [lastName, setLastName] = useState(customer.lastName ?? "");
  const [phone, setPhone] = useState(customer.phone ?? "");
  const [language, setLanguage] = useState<Locale>(customer.locale);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const dismiss = useCallback(() => setSaved(0), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const found: Record<string, string> = {};
    for (const [key, value] of [
      ["firstName", firstName],
      ["lastName", lastName],
    ] as const) {
      if (!value.trim()) found[key] = tAddress("errors.required");
      else if (value.trim().length > 80)
        found[key] = tAddress("errors.tooLong");
    }
    const cleanPhone = normalizePhone(phone.trim());
    if (cleanPhone && !PHONE.test(cleanPhone)) {
      found.phone = tAddress("errors.phone");
    }
    setProblems(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      // Only what the API accepts: an empty phone is left out, not sent.
      const result = await api.updateMe({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        ...(cleanPhone && { phone: cleanPhone }),
        locale: language,
      });
      signedIn(result.customer);
      setSaved((count) => count + 1);
    } catch (caught) {
      const fromApi = fieldProblems(caught);
      if (Object.keys(fromApi).length > 0) {
        setProblems(
          Object.fromEntries(
            Object.keys(fromApi).map((field) => [
              field,
              tAddress("errors.invalid"),
            ]),
          ),
        );
      } else {
        setError(caught);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} noValidate className={part}>
      <h2 className={sectionTitle}>{t("detailsTitle")}</h2>
      {/* Two fields to a line where the page's column has the room. */}
      <div className={cn(formRoom, "grid gap-4 @[35rem]:grid-cols-2")}>
        <TextField
          id="profile-email"
          label={t("email")}
          value={customer.email}
          hint={t("emailHint")}
          readOnly
          disabled
          className="@[35rem]:col-span-2"
        />
        <TextField
          id="profile-first-name"
          label={t("firstName")}
          autoComplete="given-name"
          value={firstName}
          onChange={(event) => setFirstName(event.target.value)}
          error={problems.firstName}
        />
        <TextField
          id="profile-last-name"
          label={t("lastName")}
          autoComplete="family-name"
          value={lastName}
          onChange={(event) => setLastName(event.target.value)}
          error={problems.lastName}
        />
        <TextField
          id="profile-phone"
          label={t("phone")}
          hint={t("phoneHint")}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          error={problems.phone}
        />
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor="profile-language" className="text-sm font-semibold">
            {t("language")}
          </label>
          <select
            id="profile-language"
            value={language}
            onChange={(event) => setLanguage(event.target.value as Locale)}
            className={controlStyles}
          >
            {locales.map((locale) => (
              <option key={locale} value={locale}>
                {tLanguage(locale)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {error !== null && <ErrorAlert error={error} />}
      <div>
        <Button type="submit" loading={busy}>
          {t("save")}
        </Button>
      </div>
      {saved > 0 && (
        <SuccessToast
          key={saved}
          closeLabel={tCommon("close")}
          onClose={dismiss}
        >
          {t("saved")}
        </SuccessToast>
      )}
    </form>
  );
}

/**
 * How the customer wants to hear from Radhe Foods
 * (`PATCH /v1/store/me/communication`). Each switch is a consent of its own
 * and is stored at once. WhatsApp appears only when the feature is on.
 *
 * The headline is the title of the footer's band (owner, 2026-12-25).
 * The words beside the box are the API's alone (`marketingConsent.text`
 * of the settings, doc 29): the same box as at the sign-up and at the
 * checkout, so that the yes reads the same in every place. The shop has
 * no sentence of its own for it (since 2026-12-27; the owner's checkbox
 * sentence of 2026-12-25 stood in while the settings gave none): where
 * the settings give no words, no box is shown. The box is the one truth
 * of the account: it shows `communication.marketingOptIn` as the API
 * answers it, whichever place set it, and switching it off asks nothing.
 *
 * **A yes of before** (doc 35): the words are version 2 since 2026-12-27
 * and name reminders of products left in the cart. A customer who agreed
 * to the words of before gets the news and no reminder
 * (`marketingCoversCartReminders: false` while `marketingOptIn` is
 * true). They are shown the words of today with a box that is not
 * ticked, a line that says what is new (the line of the backend's brief,
 * `retail-website-cart-reminders.md`) and a way to stop the emails. One
 * box, not a second one under a ticked switch: the switch of this shop
 * is the box with these very words, and the same sentence twice, once
 * ticked and once not, would say nothing clear. Only the tick of that box sends
 * `marketingWordingVersion`, the version of the words shown; nothing
 * else on this page does, because saving the account is no new yes.
 * When the API answers that the yes still does not cover reminders, the
 * words changed since the page was made: the box is unticked again and
 * a line asks to load the page anew.
 * Exported for its test.
 *
 * @param news the API's words in the language of the page with their
 *             version, or `null`
 */
export function CommunicationForm({
  customer,
  news = null,
}: {
  customer: Customer;
  news?: MarketingWords | null;
}) {
  const t = useTranslations("profile");
  const tNews = useTranslations("newsletter");
  const tAddress = useTranslations("address");
  const tCommon = useTranslations("common");
  const { signedIn } = useSessionActions();
  const whatsappEnabled = isFeatureEnabled("whatsapp");
  const [communication, setCommunication] = useState(customer.communication);
  // The newsletter field of the footer can switch the news of the account
  // on while this page is open: the switch follows the customer as the
  // API last answered it.
  const [answered, setAnswered] = useState(customer.communication);
  if (customer.communication !== answered) {
    setAnswered(customer.communication);
    setCommunication(customer.communication);
  }
  const [number, setNumber] = useState(
    customer.communication.whatsappNumber ?? "",
  );
  const [numberProblem, setNumberProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const dismiss = useCallback(() => setSaved(0), []);
  /** The box of the words of today is ticked and on its way to the API. */
  const [renewing, setRenewing] = useState(false);
  /** The API did not take the version sent: the words are newer than the page. */
  const [outdated, setOutdated] = useState(false);

  /**
   * The customer ticked the box beside the words of today: the yes that
   * is on already is renewed with them (doc 35). The one place that sends
   * `marketingWordingVersion`, and only from that tick.
   */
  async function renew(words: MarketingWords): Promise<void> {
    setBusy(true);
    setError(null);
    setOutdated(false);
    setRenewing(true);
    try {
      const result = await api.updateCommunication({
        marketingOptIn: true,
        marketingWordingVersion: words.version,
      });
      setCommunication(result.communication);
      signedIn({ ...customer, communication: result.communication });
      if (result.communication.marketingCoversCartReminders === false) {
        setOutdated(true);
      } else {
        setSaved((count) => count + 1);
      }
    } catch (caught) {
      setError(caught);
    } finally {
      setRenewing(false);
      setBusy(false);
    }
  }

  async function update(
    input: Omit<
      Parameters<typeof api.updateCommunication>[0],
      "marketingWordingVersion"
    >,
  ): Promise<void> {
    setBusy(true);
    setError(null);
    setOutdated(false);
    // The switch moves at once; it moves back when the API refuses.
    const before = communication;
    setCommunication({
      ...communication,
      ...(input.marketingOptIn !== undefined && {
        marketingOptIn: input.marketingOptIn,
      }),
      ...(input.whatsappOptIn !== undefined && {
        whatsappOptIn: input.whatsappOptIn,
      }),
    });
    try {
      const result = await api.updateCommunication(input);
      setCommunication(result.communication);
      signedIn({ ...customer, communication: result.communication });
      setSaved((count) => count + 1);
    } catch (caught) {
      setCommunication(before);
      setError(caught);
    } finally {
      setBusy(false);
    }
  }

  const checkbox = "mt-0.5 size-6 shrink-0 accent-leaf-600";
  // News on, by a yes whose words did not name reminders of a cart. Only
  // an API that says so (`false`) is believed; an older one says nothing.
  const yesOfBefore =
    communication.marketingOptIn &&
    communication.marketingCoversCartReminders === false;

  return (
    <section aria-labelledby="profile-news" className={part}>
      <h2 id="profile-news" className={sectionTitle}>
        {tNews("title")}
      </h2>
      {news === null ? (
        // No words, no box: a tick beside words the shop made up would be
        // recorded with words the customer never saw.
        <p className={cn(textRoom, "text-ink-muted")}>{t("newsUnavailable")}</p>
      ) : yesOfBefore ? (
        <>
          <p id="profile-news-renew" className={cn(textRoom, "text-ink-muted")}>
            {t("newsRenewText")}
          </p>
          <MarketingConsentBox
            id="profile-news-box"
            text={news.text}
            // Never ticked for the customer: ticked only by their press,
            // while that press is on its way.
            checked={renewing}
            disabled={busy}
            describedBy="profile-news-renew"
            onChange={(ticked) => {
              if (ticked) void renew(news);
            }}
            className={textRoom}
          />
          {outdated && (
            <p
              role="status"
              className={cn(textRoom, "text-sm font-semibold text-red-800")}
            >
              {t("newsRenewOutdated")}
            </p>
          )}
          <div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void update({ marketingOptIn: false })}
              className={cn(textLink, "disabled:cursor-progress")}
            >
              {t("newsStop")}
            </button>
          </div>
        </>
      ) : (
        <MarketingConsentBox
          id="profile-news-box"
          text={news.text}
          checked={communication.marketingOptIn}
          disabled={busy}
          onChange={(marketingOptIn) => void update({ marketingOptIn })}
          className={textRoom}
        />
      )}

      {whatsappEnabled && (
        <div className="border-line mt-1 grid gap-4 border-t pt-4">
          <h3 className={blockTitle}>{t("whatsappTitle")}</h3>
          <form
            method="post"
            className={cn(formRoom, "flex flex-wrap items-end gap-3")}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              const clean = normalizePhone(number.trim());
              if (clean && !PHONE.test(clean)) {
                setNumberProblem(tAddress("errors.phone"));
                return;
              }
              setNumberProblem(null);
              // `null` removes the number: the phone of the profile is used.
              void update({ whatsappNumber: clean || null });
            }}
          >
            <TextField
              id="profile-whatsapp"
              label={t("whatsappNumber")}
              hint={t("whatsappHint")}
              type="tel"
              inputMode="tel"
              value={number}
              onChange={(event) => setNumber(event.target.value)}
              error={numberProblem}
              className="min-w-64 flex-1"
            />
            <Button type="submit" variant="outline" loading={busy}>
              {t("save")}
            </Button>
          </form>
          <label
            className={cn(textRoom, "flex cursor-pointer items-start gap-3")}
          >
            <input
              type="checkbox"
              className={checkbox}
              checked={communication.whatsappOptIn}
              disabled={busy}
              onChange={(event) =>
                void update({ whatsappOptIn: event.target.checked })
              }
            />
            <span>{t("whatsappLabel")}</span>
          </label>
        </div>
      )}

      {error !== null && <ErrorAlert error={error} />}
      {saved > 0 && (
        <SuccessToast
          key={saved}
          closeLabel={tCommon("close")}
          onClose={dismiss}
        >
          {t("savedNews")}
        </SuccessToast>
      )}
    </section>
  );
}

/**
 * The profile: the customer's details, the news, the sign-in and, last,
 * the way to close the account, each a part of its own under the other.
 */
export function ProfileView({
  news = null,
}: {
  /** `marketingConsent` of the settings: the words in the page's language and their version, or `null`. */
  news?: MarketingWords | null;
}) {
  const t = useTranslations("profile");
  const tAccount = useTranslations("account");
  const locale = useLocale();
  const { customer } = useSession({ force: true });
  if (!customer) return null;

  return (
    <div className="grid gap-5">
      <AccountHeading title={t("title")} section={tAccount("nav.profile")} />
      <div className="divide-line grid divide-y">
        {/* The forms start from the stored profile; a new language reloads them. */}
        <DetailsForm key={`${customer.id}-${locale}`} customer={customer} />
        <CommunicationForm customer={customer} news={news} />
        <section aria-labelledby="profile-session" className={part}>
          <h2 id="profile-session" className={sectionTitle}>
            {t("sessionTitle")}
          </h2>
          <div className="flex flex-wrap items-start gap-2">
            <SignOutButton />
            <SignOutButton everywhere />
          </div>
          <p className={cn(textRoom, "text-ink-muted text-[0.8125rem]")}>
            {t("signOutAllHint")}
          </p>
          {/* No password section: a new password comes by the link of the
              email, signed in or not (doc 1). */}
          <p className={cn(textRoom, "text-ink-muted")}>
            {t.rich("passwordHint", {
              link: (chunks) => (
                <Link href="/forgot-password" className={textLink}>
                  {chunks}
                </Link>
              ),
            })}
          </p>
        </section>
        <DeleteAccount className={part} />
      </div>
    </div>
  );
}

"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { TextField, controlStyles } from "@/components/ui/field";
import { SuccessToast } from "@/components/shell/success-toast";
import { isFeatureEnabled } from "@/config/env";
import { normalizePhone } from "@/lib/format/phone";
import { useSession, useSessionActions } from "@/features/session/session";
import { Link } from "@/i18n/navigation";
import { locales, type Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { fieldProblems } from "@/lib/api/errors";
import type { Customer } from "@/lib/api/types";
import { DeleteAccount } from "./delete-account";
import { SignOutButton } from "./sign-out";
import { AccountHeading } from "./account-heading";

const PHONE = /^\+[1-9]\d{6,14}$/;
const sectionTitle = "font-display text-xl text-ink";
const panel = "glass-strong flex flex-col gap-4 rounded-2xl p-5";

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
    <form method="post" onSubmit={submit} noValidate className={panel}>
      <h2 className={sectionTitle}>{t("detailsTitle")}</h2>
      <TextField
        id="profile-email"
        label={t("email")}
        value={customer.email}
        hint={t("emailHint")}
        readOnly
        disabled
      />
      <div className="grid gap-4 sm:grid-cols-2">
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
      </div>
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
      <div className="flex flex-col gap-1.5">
        <label htmlFor="profile-language" className="text-sm font-bold">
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
 */
function CommunicationForm({ customer }: { customer: Customer }) {
  const t = useTranslations("profile");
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

  async function update(
    input: Parameters<typeof api.updateCommunication>[0],
  ): Promise<void> {
    setBusy(true);
    setError(null);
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

  return (
    <section aria-labelledby="profile-news" className={panel}>
      <h2 id="profile-news" className={sectionTitle}>
        {t("newsTitle")}
      </h2>
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          className={checkbox}
          checked={communication.marketingOptIn}
          disabled={busy}
          aria-describedby="profile-news-hint"
          onChange={(event) =>
            void update({ marketingOptIn: event.target.checked })
          }
        />
        <span>{t("newsLabel")}</span>
      </label>
      <p id="profile-news-hint" className="text-ink-muted text-sm">
        {t("newsHint")}
      </p>

      {whatsappEnabled && (
        <div className="border-ink/8 flex flex-col gap-4 border-t pt-4">
          <h3 className="text-lg font-bold">{t("whatsappTitle")}</h3>
          <form
            method="post"
            className="flex flex-wrap items-end gap-3"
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
            <Button type="submit" variant="secondary" loading={busy}>
              {t("save")}
            </Button>
          </form>
          <label className="flex cursor-pointer items-start gap-3">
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

export function ProfileView() {
  const t = useTranslations("profile");
  const tAccount = useTranslations("account");
  const locale = useLocale();
  const { customer } = useSession({ force: true });
  if (!customer) return null;

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <AccountHeading title={t("title")} section={tAccount("nav.profile")} />
      {/* The forms start from the stored profile; a new language reloads them. */}
      <DetailsForm key={`${customer.id}-${locale}`} customer={customer} />
      <CommunicationForm customer={customer} />
      <section aria-labelledby="profile-session" className={panel}>
        <h2 id="profile-session" className={sectionTitle}>
          {t("sessionTitle")}
        </h2>
        <div className="flex flex-wrap items-start gap-3">
          <SignOutButton />
          <SignOutButton everywhere variant="quiet" />
        </div>
        <Alert tone="info">{t("signOutAllHint")}</Alert>
        {/* No password section: a new password comes by the link of the
            email, signed in or not (doc 1). */}
        <p className="text-ink-muted text-[0.9375rem]">
          {t.rich("passwordHint", {
            link: (chunks) => (
              <Link
                href="/forgot-password"
                className="text-leaf-700 rounded-xs font-semibold underline underline-offset-4"
              >
                {chunks}
              </Link>
            ),
          })}
        </p>
      </section>
      <DeleteAccount className={panel} />
    </div>
  );
}

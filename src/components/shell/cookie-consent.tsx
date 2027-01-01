"use client";

import { Cookie } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Switch } from "radix-ui";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { consentText, type KindChoices } from "@/features/consent/consent";
import { useConsent } from "@/features/consent/consent-provider";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { CookieCategory, CookieKind } from "@/lib/api/types";
import { cn } from "@/lib/cn";

/**
 * The cookie banner and the cookie settings (cookie-consent.md 4, since
 * 2026-12-26; a notice with "OK" before, while the shop stored only what
 * it needs to work). Which kinds there are, their order, their names and
 * their descriptions are the admin's and come from the API
 * (`GET /v1/store/cookie-consent`); the sentences around them and the
 * buttons are the shop's. Every button is recorded by the API and applied
 * at once (`ConsentProvider`).
 *
 * The banner shows while there is no choice, or one for another version
 * of the settings, or one that expired, and not at all while the API says
 * the banner is switched off. Since 2027-01-01 (the owner's design) it
 * opens with a small cookie before its title and offers "Accept" as the
 * filled button, "Decline" as an outlined button of the same size beside
 * it, and "Customise" as a word that reads as a link and opens the cookie
 * settings (until then "Accept all" and "Decline all" looked alike, with
 * "Manage preferences" as a third button under them). To refuse still
 * takes one press, on the same line as to accept. It does not hold the
 * page: the shop can be used around it, and until a button is pressed no
 * optional kind is on. From `sm` it is at most 720 px wide (448 px, then
 * 544 px, until the owner's words of 2027-01-01) and never nearer than
 * 20 px to the right edge: the text takes three lines in both languages.
 * Below 940 px the banner reaches under the chat button, which then
 * stands above it, as on a phone.
 *
 * The banner is part of the page the server sends, so a first visit
 * paints it together with everything else. For a visitor whose choice is
 * kept, the style sheet hides it before the first paint (the script of the
 * layout marks the page) and React removes it afterwards.
 */
export function CookieConsent() {
  const t = useTranslations("cookieConsent");
  const consent = useConsent();

  return (
    <>
      {consent.asking && (
        <aside
          aria-label={t("label")}
          data-cookie-banner=""
          className="cookie-consent glass-strong shadow-float fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 flex flex-col gap-2.5 rounded-2xl p-4 sm:inset-x-5 sm:bottom-5 sm:max-w-[45rem] sm:p-5"
        >
          <p className="font-display text-ink flex items-start gap-2 text-lg leading-tight">
            <Cookie
              aria-hidden="true"
              className="text-leaf-700 mt-px size-5 shrink-0"
            />
            {t("title")}
          </p>
          <p className="text-ink-muted text-sm leading-normal sm:leading-relaxed">
            {t("text")}{" "}
            <Link
              href="/legal/cookies"
              className="text-leaf-700 rounded-xs font-semibold underline decoration-current/40 underline-offset-4 transition-colors duration-150 hover:decoration-current"
            >
              {t("more")}
            </Link>
          </p>
          {/* The two answers share the room that is there, each as wide as
              the other; the third word stands beside them where it fits
              and under them, in the middle, where it does not (a phone,
              the longer German words). */}
          <div
            data-cookie-answers=""
            className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1"
          >
            <Button
              size="sm"
              className="min-w-30 flex-1"
              onClick={() => consent.decide("accept_all", "banner")}
            >
              {t("accept")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="min-w-30 flex-1"
              onClick={() => consent.decide("decline_all", "banner")}
            >
              {t("decline")}
            </Button>
            {/* A button that reads as a link: it opens a panel and leads
                nowhere. 44 px high, so it is as easy to press. */}
            <button
              type="button"
              onClick={() => consent.setPreferencesOpen(true)}
              className="text-leaf-700 hover:text-leaf-800 inline-flex min-h-11 items-center rounded-xs px-2 text-[0.9375rem] font-semibold underline decoration-current/40 underline-offset-4 transition-colors duration-150 hover:decoration-current"
            >
              {t("customise")}
            </button>
          </div>
        </aside>
      )}
      <CookiePreferences />
    </>
  );
}

/**
 * The cookie settings: the kinds of the API in its order, the required
 * ones shown as on without a switch, every other with a switch that is
 * off until the visitor allows it; under them "Accept all", "Decline all"
 * and "Save my choice", and the consent ID of this browser once the API
 * has given one. Opened from the banner and, at any time, from "Cookie
 * settings" in the footer; it then shows the choice that is kept.
 */
function CookiePreferences() {
  const t = useTranslations("cookieConsent");
  const locale = useLocale() as Locale;
  const {
    settings,
    kept,
    allowed,
    decide,
    preferencesOpen,
    setPreferencesOpen,
  } = useConsent();
  // What the visitor switched since the sheet opened; until then the
  // sheet shows what is allowed now: nothing, before a choice.
  const [ticked, setTicked] = useState<Partial<KindChoices> | null>(null);
  const shown = { ...allowed, ...ticked };

  if (!settings?.enabled) return null;

  const close = () => {
    setTicked(null);
    setPreferencesOpen(false);
  };

  return (
    <Sheet
      open={preferencesOpen}
      onOpenChange={(open) => (open ? setPreferencesOpen(true) : close())}
      title={t("preferencesTitle")}
      closeLabel={t("close")}
      footer={
        <div className="grid grid-cols-2 gap-2" data-cookie-actions="">
          <Button
            size="sm"
            onClick={() => {
              decide("accept_all", "preferences");
              close();
            }}
          >
            {t("acceptAll")}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              decide("decline_all", "preferences");
              close();
            }}
          >
            {t("declineAll")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="col-span-2"
            onClick={() => {
              decide("custom", "preferences", shown);
              close();
            }}
          >
            {t("save")}
          </Button>
        </div>
      }
    >
      <div className="grid gap-4">
        <p className="text-ink-muted text-[0.9375rem]">
          {t("preferencesText")}
        </p>
        <ul className="divide-ink/8 border-ink/8 grid divide-y border-y">
          {settings.categories.map((category) => (
            <CategoryRow
              key={category.id}
              category={category}
              locale={locale}
              alwaysOn={t("alwaysOn")}
              checked={
                category.required || shown[category.id as CookieKind] === true
              }
              onChange={(value) =>
                setTicked((current) => ({ ...current, [category.id]: value }))
              }
            />
          ))}
        </ul>
        {kept?.consentId && (
          <p className="text-ink-muted text-sm">
            {t("consentId")}:
            {/* On a line of its own: the id is one unbroken word, and
                beside its label it broke in the middle. */}
            <span
              data-consent-id=""
              className="text-ink block text-[0.8125rem] font-semibold tracking-tight break-all select-all"
            >
              {kept.consentId}
            </span>
            {t("consentIdNote")}
          </p>
        )}
      </div>
    </Sheet>
  );
}

function CategoryRow({
  category,
  locale,
  alwaysOn,
  checked,
  onChange,
}: {
  category: CookieCategory;
  locale: Locale;
  alwaysOn: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  const description = consentText(category.description, locale);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 py-3.5">
      <label
        htmlFor={category.required ? undefined : id}
        id={`${id}-title`}
        className="text-ink font-bold"
      >
        {consentText(category.title, locale)}
      </label>
      {category.required ? (
        <span className="text-leaf-700 text-sm font-semibold">{alwaysOn}</span>
      ) : (
        <Switch.Root
          id={id}
          checked={checked}
          onCheckedChange={onChange}
          aria-describedby={description ? `${id}-text` : undefined}
          className={cn(
            // The room around the track belongs to the switch: 44 px to press.
            "relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 after:absolute after:-inset-2",
            "bg-ink/55 data-[state=checked]:bg-leaf-600",
          )}
        >
          <Switch.Thumb className="block size-[1.375rem] translate-x-[0.1875rem] rounded-full bg-white shadow-[0_1px_3px_rgb(23_33_27/0.3)] transition-[translate] duration-200 data-[state=checked]:translate-x-[1.4375rem]" />
        </Switch.Root>
      )}
      {description && (
        <p
          id={`${id}-text`}
          className="text-ink-muted col-span-full text-[0.9375rem]"
        >
          {description}
        </p>
      )}
    </li>
  );
}

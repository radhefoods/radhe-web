import type { Locale } from "@/i18n/routing";
import type {
  CookieAction,
  CookieCategory,
  CookieConsentSettings,
  CookieKind,
  CookieSource,
  CookieText,
} from "@/lib/api/types";

// The rules of the cookie banner (cookie-consent.md 1 and 4), free of the
// browser. What the banner asks comes from the API
// (`GET /v1/store/cookie-consent`); the choice of a visitor is kept in the
// browser and recorded by the API. Until a visitor decides, and whenever
// the choice is old or was made for another version of the settings, no
// optional kind is on.

/** The kinds a visitor can allow. Required cookies are never a choice. */
export const COOKIE_KINDS = [
  "personalization",
  "marketing",
  "analytics",
] as const satisfies readonly CookieKind[];

export type KindChoices = Record<CookieKind, boolean>;

/** Nothing optional: before a decision, and after "Decline all". */
export const NOTHING_ALLOWED: KindChoices = {
  personalization: false,
  marketing: false,
  analytics: false,
};

/**
 * The choice as the browser keeps it: the answer of the API, or, while
 * the API has not recorded it yet, what the visitor pressed (`unsent`).
 */
export interface KeptConsent {
  /** The id the API gave with the first decision; `null` until then. */
  consentId: string | null;
  /** The version of the settings the choice was made for. */
  version: number;
  choices: KindChoices;
  expiresAt: string;
  /**
   * The button that is not recorded yet: the call is on its way or
   * failed, and is sent again at the next page load.
   */
  unsent?: { action: CookieAction; source: CookieSource };
}

const DAY_MS = 86_400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIONS: readonly string[] = ["accept_all", "decline_all", "custom"];
const SOURCES: readonly string[] = ["banner", "preferences"];

const isKind = (value: unknown): value is CookieKind =>
  (COOKIE_KINDS as readonly unknown[]).includes(value);

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "";

function kindChoicesOf(value: unknown): KindChoices {
  const given = (value ?? {}) as Record<string, unknown>;
  return {
    personalization: given.personalization === true,
    marketing: given.marketing === true,
    analytics: given.analytics === true,
  };
}

/**
 * A trustworthy choice out of whatever is in storage, or `null`: an
 * unknown shape, a version that is no number and a date that is none are
 * no choice, and the visitor is asked.
 */
export function keptConsentOf(value: unknown): KeptConsent | null {
  if (!value || typeof value !== "object") return null;
  const { consentId, version, choices, expiresAt, unsent } = value as Record<
    string,
    unknown
  >;
  if (typeof version !== "number" || !Number.isFinite(version)) return null;
  if (typeof expiresAt !== "string" || Number.isNaN(Date.parse(expiresAt))) {
    return null;
  }
  const pending = unsent as { action?: unknown; source?: unknown } | undefined;
  return {
    consentId:
      typeof consentId === "string" && UUID.test(consentId) ? consentId : null,
    version,
    choices: kindChoicesOf(choices),
    expiresAt,
    ...(pending &&
      ACTIONS.includes(pending.action as string) && {
        unsent: {
          action: pending.action as CookieAction,
          source: SOURCES.includes(pending.source as string)
            ? (pending.source as CookieSource)
            : "banner",
        },
      }),
  };
}

/**
 * The settings of an answer, as far as the banner can show them, or
 * `null` when the answer is none of 33 (an API from before 2026-12-26
 * answers 404). A kind without an id or without an English title is left
 * out, and so is one that comes twice.
 */
export function consentSettingsOf(
  answer: unknown,
): CookieConsentSettings | null {
  if (!answer || typeof answer !== "object") return null;
  const { enabled, version, renewAfterDays, categories } = answer as Record<
    string,
    unknown
  >;
  if (typeof enabled !== "boolean") return null;
  const seen = new Set<string>();
  const shown: CookieCategory[] = [];
  for (const entry of Array.isArray(categories) ? categories : []) {
    const category = entry as Partial<CookieCategory> | null;
    if (!category || !isText(category.id) || seen.has(category.id)) continue;
    if (!isText(category.title?.en)) continue;
    const required = category.required === true || category.id === "required";
    // A kind the shop does not know could not be switched on or off.
    if (!required && !isKind(category.id)) continue;
    seen.add(category.id);
    shown.push({
      id: category.id,
      required,
      title: category.title,
      description: isText(category.description?.en)
        ? category.description
        : { en: "" },
    });
  }
  return {
    enabled,
    version: typeof version === "number" ? version : 1,
    renewAfterDays:
      typeof renewAfterDays === "number" && renewAfterDays > 0
        ? renewAfterDays
        : 180,
    categories: shown,
    consent: null,
  };
}

/** The kinds the banner offers, in the order of the answer. */
export function offeredKinds(
  settings: Pick<CookieConsentSettings, "categories">,
): CookieKind[] {
  return settings.categories
    .filter((category) => !category.required)
    .map((category) => category.id)
    .filter(isKind);
}

/** A text of the admin in the language of the page; English where no German is written. */
export function consentText(text: CookieText, locale: Locale): string {
  const own = locale === "de" ? text.de : text.en;
  return isText(own) ? own : text.en;
}

/** Whether a kept choice still counts: made for this version, not yet expired. */
function stillValid(
  settings: Pick<CookieConsentSettings, "version"> | null,
  kept: KeptConsent,
  now: number,
): boolean {
  if (Date.parse(kept.expiresAt) <= now) return false;
  return settings === null || kept.version === settings.version;
}

/**
 * Whether the banner shows (cookie-consent.md 4.2): the banner is on, and
 * there is no choice, or it was made for another version, or it expired.
 * While the settings are not known (the API did not answer), nobody is
 * asked: there is nothing to ask with.
 */
export function mustAsk(
  settings: CookieConsentSettings | null,
  kept: KeptConsent | null,
  now: number,
): boolean {
  if (!settings?.enabled) return false;
  return kept === null || !stillValid(settings, kept, now);
}

/**
 * What is allowed right now. Banner switched off: required cookies only.
 * No valid choice: nothing optional. A kind the admin no longer offers
 * counts as refused, whatever was chosen. While the settings are not
 * known, a choice that has not expired is behaved by.
 */
export function allowedKinds(
  settings: CookieConsentSettings | null,
  kept: KeptConsent | null,
  now: number,
): KindChoices {
  if (kept === null || !stillValid(settings, kept, now)) return NOTHING_ALLOWED;
  if (settings === null) return kept.choices;
  if (!settings.enabled) return NOTHING_ALLOWED;
  const offered = offeredKinds(settings);
  return {
    personalization:
      kept.choices.personalization && offered.includes("personalization"),
    marketing: kept.choices.marketing && offered.includes("marketing"),
    analytics: kept.choices.analytics && offered.includes("analytics"),
  };
}

/**
 * What a button means, as the API reads it (cookie-consent.md 1):
 * "Accept all" allows every kind the shop offers, "Decline all" none, and
 * "Save my choice" what is ticked; a kind that is not offered is refused.
 */
export function choicesOf(
  action: CookieAction,
  offered: readonly CookieKind[],
  ticked: Partial<KindChoices> = {},
): KindChoices {
  const allow = (kind: CookieKind) =>
    offered.includes(kind) &&
    (action === "accept_all" || (action === "custom" && ticked[kind] === true));
  return {
    personalization: allow("personalization"),
    marketing: allow("marketing"),
    analytics: allow("analytics"),
  };
}

/**
 * The choice to keep the moment a button is pressed, before the API has
 * answered: applied at once, and sent (again) until it is recorded.
 */
export function decisionOf(
  settings: CookieConsentSettings,
  kept: KeptConsent | null,
  action: CookieAction,
  source: CookieSource,
  ticked: Partial<KindChoices>,
  now: number,
): KeptConsent {
  return {
    consentId: kept?.consentId ?? null,
    version: settings.version,
    choices: choicesOf(action, offeredKinds(settings), ticked),
    expiresAt: new Date(now + settings.renewAfterDays * DAY_MS).toISOString(),
    unsent: { action, source },
  };
}

/** The recorded decision of the API as the browser keeps it. */
export function recordedOf(decision: unknown): KeptConsent | null {
  const kept = keptConsentOf(decision);
  if (!kept || kept.consentId === null) return null;
  return {
    consentId: kept.consentId,
    version: kept.version,
    choices: kept.choices,
    expiresAt: kept.expiresAt,
  };
}

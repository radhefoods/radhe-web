import { randomUUID } from "node:crypto";
import type {
  CookieCategory,
  CookieConsentSettings,
  CookieDecision,
  CookieKind,
} from "../src/lib/api/types.ts";
import {
  HttpError,
  cartItems,
  objectBody,
  validationFailed,
} from "./errors.ts";

// The cookie banner (doc 33) and the record of a visitor's cart (doc 34),
// as the mock answers them. The settings are the admin's in the real API;
// here `POST /__mock/cookie-consent` switches them. What the mock keeps of
// a decision and of a tracked cart can be read at `GET /__mock/consent`,
// for the tests.

const KINDS: readonly CookieKind[] = [
  "personalization",
  "marketing",
  "analytics",
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_MS = 86_400_000;

const TEXTS: Record<
  "required" | CookieKind,
  Omit<CookieCategory, "id" | "required">
> = {
  required: {
    title: { en: "Required", de: "Erforderlich" },
    description: {
      en: "These cookies are needed for the shop to work: signing in, your cart, the checkout and your cookie choice.",
      de: "Diese Cookies sind nötig, damit der Shop funktioniert: Anmeldung, Warenkorb, Kasse und Ihre Cookie-Auswahl.",
    },
  },
  personalization: {
    title: { en: "Personalization", de: "Personalisierung" },
    description: {
      en: "They remember your preferences so that the shop fits you better.",
      de: "Sie merken sich Ihre Vorlieben, damit der Shop besser zu Ihnen passt.",
    },
  },
  marketing: {
    title: { en: "Marketing", de: "Marketing" },
    // A text without `de` is shown in English (doc 33).
    description: {
      en: "They let us show you offers that match your interests.",
    },
  },
  analytics: {
    title: { en: "Analytics", de: "Statistik" },
    description: {
      en: "They help us understand how the shop is used, for example which carts are filled and not ordered.",
      de: "Sie helfen uns zu verstehen, wie der Shop genutzt wird, etwa welche Warenkörbe gefüllt und nicht bestellt werden.",
    },
  },
};

interface Recorded extends CookieDecision {
  source: "banner" | "preferences";
  locale: "en" | "de";
}

export interface TrackedCart {
  cartKey: string;
  consentId: string;
  items: { variantId: string; quantity: number }[];
  /** How often the cart was taken. */
  sends: number;
  /** The account the record went to at a sign-in. */
  customerId: string | null;
  /** The order the record followed at a guest checkout. */
  orderNumber: string | null;
  /** Where the visit came from, as it was told first; `null`: never told. */
  source: VisitSource | null;
  /** The checkout page was opened with the cart. */
  checkoutViewed: boolean;
  /** How often the cart was priced with its key (`cartKey` of the preview). */
  previews: number;
}

/** What the website says of where a visit came from (doc 34). */
export interface VisitSource {
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
}

/** What `POST /v1/store/cart/visit` left for a customer. */
export interface CustomerVisit {
  customerId: string;
  /** Kept only with a cookie choice that allows analytics; the first counts. */
  source: VisitSource | null;
  checkoutViewed: boolean;
  /** How often the call came. */
  calls: number;
}

const fresh = () => ({
  enabled: true,
  version: 1,
  renewAfterDays: 180,
  offered: new Set<CookieKind>(KINDS),
  /** `false`: both calls fail, as while the API is away. */
  answering: true,
  /** `false`: the banner is read, a decision is not taken (a failing call). */
  recording: true,
  /** `false`: the Shopping Carts module is switched off. */
  tracking: true,
  decisions: new Map<string, Recorded[]>(),
  carts: new Map<string, TrackedCart>(),
  visits: new Map<string, CustomerVisit>(),
});

let state = fresh();

export function resetCookieConsent(): void {
  state = fresh();
}

function away(): never {
  throw new HttpError(
    503,
    "SERVICE_UNAVAILABLE",
    "The mock was told not to answer the cookie consent.",
  );
}

function newest(consentId: string | undefined): Recorded | null {
  const list = consentId ? state.decisions.get(consentId) : undefined;
  return list?.[list.length - 1] ?? null;
}

function viewOf(record: Recorded): CookieDecision {
  const { source: _source, locale: _locale, ...decision } = record;
  return {
    ...decision,
    valid:
      state.enabled &&
      record.version === state.version &&
      Date.parse(record.expiresAt) > Date.now(),
  };
}

/** `GET /v1/store/cookie-consent`: what the banner asks, and the choice of this browser. */
export function cookieConsentView(
  consentId: string | null,
): CookieConsentSettings {
  if (!state.answering) away();
  if (consentId !== null && !UUID.test(consentId)) {
    throw validationFailed("consentId", "consentId must be a UUID");
  }
  const kept = newest(consentId ?? undefined);
  return {
    enabled: state.enabled,
    version: state.version,
    renewAfterDays: state.renewAfterDays,
    categories: [
      { id: "required", required: true, ...TEXTS.required },
      ...KINDS.filter((kind) => state.offered.has(kind)).map((kind) => ({
        id: kind,
        required: false,
        ...TEXTS[kind],
      })),
    ],
    consent: kept ? viewOf(kept) : null,
  };
}

/** `POST /v1/store/cookie-consent`: one button of the banner or of the preferences. */
export function recordCookieConsent(
  raw: unknown,
  fallbackLocale: "en" | "de",
): { consent: CookieDecision } {
  if (!state.answering || !state.recording) away();
  const body = objectBody(raw, [
    "consentId",
    "action",
    "choices",
    "source",
    "locale",
  ]);
  const { action } = body;
  if (
    action !== "accept_all" &&
    action !== "decline_all" &&
    action !== "custom"
  ) {
    throw validationFailed(
      "action",
      "action must be one of: accept_all, decline_all, custom",
    );
  }
  if (
    body.consentId !== undefined &&
    !(typeof body.consentId === "string" && UUID.test(body.consentId))
  ) {
    throw validationFailed("consentId", "consentId must be a UUID");
  }
  const source = body.source ?? "banner";
  if (source !== "banner" && source !== "preferences") {
    throw validationFailed(
      "source",
      "source must be one of: banner, preferences",
    );
  }
  const locale = body.locale ?? fallbackLocale;
  if (locale !== "en" && locale !== "de") {
    throw validationFailed("locale", "locale must be one of: en, de");
  }
  const ticked =
    body.choices === undefined ? {} : objectBody(body.choices, [...KINDS]);
  for (const [kind, value] of Object.entries(ticked)) {
    if (typeof value !== "boolean") {
      throw validationFailed(
        `choices.${kind}`,
        `${kind} must be a boolean value`,
      );
    }
  }
  if (!state.enabled) {
    throw new HttpError(
      409,
      "COOKIE_CONSENT_DISABLED",
      "The cookie banner is switched off.",
    );
  }
  const allow = (kind: CookieKind) =>
    state.offered.has(kind) &&
    (action === "accept_all" || (action === "custom" && ticked[kind] === true));
  const now = Date.now();
  const consentId = (body.consentId as string | undefined) ?? randomUUID();
  const record: Recorded = {
    consentId,
    version: state.version,
    action,
    choices: {
      required: true,
      personalization: allow("personalization"),
      marketing: allow("marketing"),
      analytics: allow("analytics"),
    },
    decidedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + state.renewAfterDays * DAY_MS).toISOString(),
    valid: true,
    source,
    locale,
  };
  const list = state.decisions.get(consentId) ?? [];
  const last = list[list.length - 1];
  // The same decision sent twice is recorded once.
  const again =
    last &&
    last.version === record.version &&
    last.action === record.action &&
    JSON.stringify(last.choices) === JSON.stringify(record.choices);
  if (!again) list.push(record);
  state.decisions.set(consentId, list);
  return { consent: viewOf(again ? last : record) };
}

/** Whether the newest valid choice under the id allows analytics. */
function allowsAnalytics(consentId: string): boolean {
  const kept = newest(consentId);
  return kept !== null && viewOf(kept).valid && kept.choices.analytics;
}

function cartKeyOf(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) {
    throw validationFailed("cartKey", "cartKey must be a UUID");
  }
  return value;
}

/** An optional `cartKey` of the merge and of the guest checkout (doc 34). */
export function optionalCartKey(value: unknown): string | null {
  return value === undefined ? null : cartKeyOf(value);
}

const VISIT_TEXTS = [
  "referrer",
  "utmSource",
  "utmMedium",
  "utmCampaign",
] as const;

/**
 * The fields of a visit (doc 34): four optional texts and the optional
 * `step`, which is `checkout` or nothing. Any other key is refused, as
 * the API refuses it.
 */
function visitOf(value: Record<string, unknown>): {
  source: VisitSource | null;
  checkout: boolean;
} {
  const source: VisitSource = {};
  for (const key of VISIT_TEXTS) {
    const text = value[key];
    if (text === undefined) continue;
    if (typeof text !== "string") {
      throw validationFailed(key, `${key} must be a string`);
    }
    source[key] = text.slice(0, key === "referrer" ? 300 : 200);
  }
  if (value.step !== undefined && value.step !== "checkout") {
    throw validationFailed("step", "step must be one of: checkout");
  }
  return {
    // Nothing said of the source: it stays unknown.
    source: Object.keys(source).length > 0 ? source : null,
    checkout: value.step === "checkout",
  };
}

/** `POST /v1/store/cart/track`: the whole cart of a visitor who allows analytics. */
export function trackCart(raw: unknown): { tracked: boolean } {
  if (!state.answering) away();
  const body = objectBody(raw, ["cartKey", "consentId", "items", "visit"]);
  const visit =
    body.visit === undefined
      ? null
      : visitOf(objectBody(body.visit, [...VISIT_TEXTS, "step"]));
  const cartKey = cartKeyOf(body.cartKey);
  if (typeof body.consentId !== "string" || !UUID.test(body.consentId)) {
    throw validationFailed("consentId", "consentId must be a UUID");
  }
  const items = cartItems(body.items, 0);
  if (!state.tracking || !allowsAnalytics(body.consentId)) {
    return { tracked: false };
  }
  const known = state.carts.get(cartKey);
  state.carts.set(cartKey, {
    cartKey,
    consentId: body.consentId,
    items,
    sends: (known?.sends ?? 0) + 1,
    customerId: known?.customerId ?? null,
    orderNumber: known?.orderNumber ?? null,
    // Each is kept once: the first source counts.
    source: known?.source ?? visit?.source ?? null,
    checkoutViewed:
      (known?.checkoutViewed ?? false) || visit?.checkout === true,
    previews: known?.previews ?? 0,
  });
  return { tracked: true };
}

/**
 * `cartKey` of `POST /v1/store/cart/preview` (doc 34, since 2026-12-27):
 * noted on the record of the visitor's cart, when there is one. The
 * answer of the preview is the same with and without it.
 */
export function notePreview(cartKey: string | null): void {
  const cart = cartKey ? state.carts.get(cartKey) : undefined;
  if (cart) cart.previews += 1;
}

/**
 * `POST /v1/store/cart/visit`: what is known of the visit of a signed-in
 * customer's cart. Where the visit came from is kept only when the cookie
 * choice under `consentId` allows analytics; the step is noted either
 * way. `recorded` false: the customer has no recorded cart (in the mock:
 * nothing in the cart), or the module is switched off.
 */
export function recordCustomerVisit(
  raw: unknown,
  customerId: string,
  hasCart: boolean,
): { recorded: boolean } {
  const body = objectBody(raw, [...VISIT_TEXTS, "step", "consentId"]);
  const { source, checkout } = visitOf(body);
  if (
    body.consentId !== undefined &&
    (typeof body.consentId !== "string" || !UUID.test(body.consentId))
  ) {
    throw validationFailed("consentId", "consentId must be a UUID");
  }
  if (!state.tracking || !hasCart) return { recorded: false };
  const allowed =
    typeof body.consentId === "string" && allowsAnalytics(body.consentId);
  const known = state.visits.get(customerId);
  state.visits.set(customerId, {
    customerId,
    source: known?.source ?? (allowed ? source : null),
    checkoutViewed: (known?.checkoutViewed ?? false) || checkout,
    calls: (known?.calls ?? 0) + 1,
  });
  return { recorded: true };
}

/** At a sign-in: the record of the visitor's cart becomes the customer's. */
export function linkCartToCustomer(
  cartKey: string | null,
  customerId: string,
): void {
  const cart = cartKey ? state.carts.get(cartKey) : undefined;
  if (cart) cart.customerId = customerId;
}

/**
 * A checkout was started on Stripe's page (doc 37): that counts as the
 * step "checkout viewed" of the cart's record, a visitor's by its key and
 * a customer's by the account. The website sends no step of its own.
 */
export function noteCheckoutStarted(
  cartKey: string | null,
  customerId: string | null,
): void {
  const cart = cartKey ? state.carts.get(cartKey) : undefined;
  if (cart) cart.checkoutViewed = true;
  const visit = customerId ? state.visits.get(customerId) : undefined;
  if (visit) visit.checkoutViewed = true;
}

/** At a guest checkout: the record follows the cart to its order. */
export function linkCartToOrder(
  cartKey: string | null,
  orderNumber: string,
): void {
  const cart = cartKey ? state.carts.get(cartKey) : undefined;
  if (cart) cart.orderNumber = orderNumber;
}

/** `POST /__mock/cookie-consent`: the switches of the admin, and of the tests. */
export function controlCookieConsent(raw: unknown): void {
  const body = objectBody(raw, [
    "enabled",
    "kinds",
    "askAgain",
    "renewAfterDays",
    "answering",
    "recording",
    "tracking",
  ]);
  for (const key of [
    "enabled",
    "answering",
    "recording",
    "tracking",
  ] as const) {
    const value = body[key];
    if (value === undefined) continue;
    if (typeof value !== "boolean") {
      throw validationFailed(key, `${key} must be a boolean value`);
    }
    state[key] = value;
  }
  if (body.kinds !== undefined) {
    const kinds = body.kinds;
    if (!Array.isArray(kinds) || !kinds.every((kind) => KINDS.includes(kind))) {
      throw validationFailed(
        "kinds",
        `kinds must be a list of: ${KINDS.join(", ")}`,
      );
    }
    // A kind that was off and is switched on: nobody decided about it.
    if ((kinds as CookieKind[]).some((kind) => !state.offered.has(kind))) {
      state.version += 1;
    }
    state.offered = new Set(kinds as CookieKind[]);
  }
  if (body.renewAfterDays !== undefined) {
    if (typeof body.renewAfterDays !== "number") {
      throw validationFailed(
        "renewAfterDays",
        "renewAfterDays must be a number",
      );
    }
    state.renewAfterDays = body.renewAfterDays;
  }
  if (body.askAgain === true) state.version += 1;
}

/** `GET /__mock/consent`: what was recorded, for the tests. */
export function consentRecords(): {
  version: number;
  decisions: Recorded[];
  carts: TrackedCart[];
  visits: CustomerVisit[];
} {
  return {
    version: state.version,
    decisions: [...state.decisions.values()].flat(),
    carts: [...state.carts.values()],
    visits: [...state.visits.values()],
  };
}

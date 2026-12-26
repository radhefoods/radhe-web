import type { CookieConsentSettings, CookieKind } from "@/lib/api/types";
import { allowedKinds, keptConsentOf, type KeptConsent } from "./consent";

// The cookie choice in the browser (cookie-consent.md 4): `consentId`,
// `version`, `choices` and `expiresAt`, in localStorage. Keeping the
// choice itself needs no consent: it is a required cookie. With blocked
// storage the choice lives as long as the page.

export const CONSENT_KEY = "rf.cookie-consent.v1";
/** The mark of the notice the shop showed until 2026-12-26; removed when met. */
const OLD_NOTICE_KEY = "rf.cookie-notice.v1";
const EVENT = "rf:cookie-consent";

let snapshot: KeptConsent | null = null;
let snapshotRaw: string | null | undefined;
/** The choice of this page, where the browser lets nothing be stored. */
let unstored: KeptConsent | null = null;

/**
 * Runs before the first paint (see the layout): marks the page when a
 * choice is kept that was made for this version and has not expired, so
 * that the banner is never drawn for a visitor who decided, not even for
 * a moment. With blocked storage the banner would come back on every
 * page, and no choice could be kept anyway: it stays away, and nothing
 * optional is on.
 */
export function consentScript(version: number): string {
  return `try{var c=JSON.parse(localStorage.getItem(${JSON.stringify(CONSENT_KEY)}));if(c&&c.version===${Number(version)}&&Date.parse(c.expiresAt)>Date.now())document.documentElement.dataset.cookieConsent="kept"}catch(e){document.documentElement.dataset.cookieConsent="kept"}`;
}

/** The kept choice; the same object while the stored text is the same. */
export function readKept(): KeptConsent | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(CONSENT_KEY);
  } catch {
    return unstored;
  }
  if (raw !== snapshotRaw) {
    snapshotRaw = raw;
    try {
      snapshot = raw ? keptConsentOf(JSON.parse(raw)) : null;
    } catch {
      snapshot = null;
    }
  }
  return snapshot ?? unstored;
}

/** Keeps the choice and tells every part of the page that reads it. */
export function writeKept(kept: KeptConsent): void {
  unstored = kept;
  try {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify(kept));
    window.localStorage.removeItem(OLD_NOTICE_KEY);
    unstored = null;
  } catch {
    // Nothing to keep it with: the choice counts for this page.
  }
  document.documentElement.dataset.cookieConsent = "kept";
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeKept(onChange: () => void): () => void {
  // `storage` fires for a choice made in another tab.
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

// --- For code outside React ---------------------------------------------------

let liveSettings: CookieConsentSettings | null = null;

/** The settings the page knows now; set by the provider. */
export function setLiveSettings(settings: CookieConsentSettings | null): void {
  liveSettings = settings;
}

/**
 * Whether a kind is allowed at this moment, for code that runs outside a
 * component (a call on its way). `false` on the server.
 */
export function allowsNow(kind: CookieKind): boolean {
  if (typeof window === "undefined") return false;
  return allowedKinds(liveSettings, readKept(), Date.now())[kind];
}

/** The id of the kept choice, or `null` while the API has given none. */
export function consentIdNow(): string | null {
  if (typeof window === "undefined") return null;
  return readKept()?.consentId ?? null;
}

"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { isApiError } from "@/lib/api/errors";
import type {
  CookieAction,
  CookieConsentSettings,
  CookieSource,
} from "@/lib/api/types";
import {
  allowedKinds,
  consentSettingsOf,
  decisionOf,
  mustAsk,
  recordedOf,
  NOTHING_ALLOWED,
  type KeptConsent,
  type KindChoices,
} from "./consent";
import { readKept, setLiveSettings, subscribeKept, writeKept } from "./store";

// The cookie choice of the visitor, for every part of the page
// (cookie-consent.md 4). The settings come with the page the server sends
// and are read again in the browser at every page load; the choice is kept
// in the browser and recorded by the API with every button.

export const CONSENT_QUERY_KEY = ["cookie-consent"] as const;

interface ConsentContextValue {
  /** False until the browser's choice is read (the first paint has none). */
  ready: boolean;
  /** What the banner asks; `null` while the API has not said. */
  settings: CookieConsentSettings | null;
  /** The choice kept in this browser, valid or not. */
  kept: KeptConsent | null;
  /** The banner shows: no choice, another version, or an expired one. */
  asking: boolean;
  /** What is allowed right now; nothing optional until a valid choice. */
  allowed: KindChoices;
  /**
   * A button of the banner or of the preferences: kept and applied at
   * once, then recorded by the API.
   */
  decide: (
    action: CookieAction,
    source: CookieSource,
    ticked?: Partial<KindChoices>,
  ) => void;
  preferencesOpen: boolean;
  setPreferencesOpen: (open: boolean) => void;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);

const same = (a: KeptConsent | null, b: KeptConsent | null) =>
  JSON.stringify(a) === JSON.stringify(b);

export function ConsentProvider({
  initial,
  children,
}: {
  /** The settings the server read for this page; `null` when it could not. */
  initial: CookieConsentSettings | null;
  children: ReactNode;
}) {
  const locale = useLocale() as Locale;
  const client = useQueryClient();
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  // The moment the page was opened: a choice that expires while the page
  // stays open is asked again at the next page load.
  const [now] = useState(() => Date.now());

  const query = useQuery({
    queryKey: CONSENT_QUERY_KEY,
    queryFn: async () => consentSettingsOf(await api.getCookieConsent()),
    // The page's own copy shows at once and is asked again in the browser:
    // a page that was built some minutes ago may carry an older version.
    ...(initial && { initialData: initial, initialDataUpdatedAt: 0 }),
    staleTime: 5 * 60_000,
  });
  const settings = query.data ?? null;

  const kept = useSyncExternalStore(subscribeKept, readKept, () => null);
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  useEffect(() => {
    setLiveSettings(settings);
  }, [settings]);

  // Decisions are recorded one after the other, in the order of the
  // presses: the first answer carries the id the second one names.
  const sends = useRef<Promise<void>>(Promise.resolve());
  const record = useCallback(() => {
    sends.current = sends.current.then(async () => {
      const sent = readKept();
      if (!sent?.unsent) return;
      const { action, source } = sent.unsent;
      try {
        const { consent } = await api.recordCookieConsent({
          action,
          ...(action === "custom" && { choices: sent.choices }),
          ...(sent.consentId && { consentId: sent.consentId }),
          source,
          locale,
        });
        const recorded = recordedOf(consent);
        if (!recorded) return;
        const current = readKept();
        // Decided again while this one travelled: the newer choice stays
        // and takes the id; it is recorded by the call that follows.
        if (same(current, sent)) writeKept(recorded);
        else if (current?.unsent) {
          writeKept({ ...current, consentId: recorded.consentId });
        }
      } catch (error) {
        // Refused for good (the banner was switched off, or the API does
        // not take this choice): not sent again. Anything else is, at the
        // next page load; the choice is behaved by either way.
        if (
          isApiError(error) &&
          (error.status === 409 || error.status === 400)
        ) {
          const current = readKept();
          if (same(current, sent)) {
            const { unsent: _unsent, ...rest } = sent;
            writeKept(rest);
          }
          void client.invalidateQueries({ queryKey: CONSENT_QUERY_KEY });
        }
      }
    });
  }, [client, locale]);

  // A choice the API has not recorded yet (the call failed) is sent again.
  useEffect(() => {
    if (readKept()?.unsent) record();
  }, [record]);

  const decide = useCallback<ConsentContextValue["decide"]>(
    (action, source, ticked = {}) => {
      if (!settings?.enabled) return;
      writeKept(
        decisionOf(settings, readKept(), action, source, ticked, Date.now()),
      );
      record();
    },
    [settings, record],
  );

  const asking = mustAsk(settings, kept, now);
  // The script of the layout marked the page for the version the server
  // knew when it built the page. When the browser's newer answer asks
  // again (another version), the mark goes: it would hide the banner.
  useEffect(() => {
    if (ready && asking) delete document.documentElement.dataset.cookieConsent;
  }, [ready, asking]);

  const value = useMemo<ConsentContextValue>(
    () => ({
      ready,
      settings,
      kept,
      asking,
      allowed: ready ? allowedKinds(settings, kept, now) : NOTHING_ALLOWED,
      decide,
      preferencesOpen,
      setPreferencesOpen,
    }),
    [ready, settings, kept, asking, now, decide, preferencesOpen],
  );

  return (
    <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>
  );
}

export function useConsent(): ConsentContextValue {
  const context = useContext(ConsentContext);
  if (!context) throw new Error("useConsent needs a ConsentProvider above it.");
  return context;
}

import { cache } from "react";
import { REVALIDATE, TAGS, serverApi } from "@/lib/api/server";
import type { CookieConsentSettings } from "@/lib/api/types";
import { consentSettingsOf } from "./consent";

/**
 * What the cookie banner asks (doc 33), read for the page the server
 * sends: whether there is a banner, for which version of the settings, and
 * the kinds with their texts. Kept for the few minutes the API allows; the
 * browser reads it again at every page load.
 *
 * Part of the frame of every page, so it never takes one down: when the
 * call fails (an API from before 2026-12-26 has no such route), the page
 * has no banner, and nothing optional is on.
 */
export const getCookieConsent = cache(
  async (): Promise<CookieConsentSettings | null> => {
    try {
      return consentSettingsOf(
        await serverApi.getCookieConsent({
          next: { revalidate: REVALIDATE.consent, tags: [TAGS.consent] },
        }),
      );
    } catch {
      return null;
    }
  },
);

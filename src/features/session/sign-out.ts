"use client";

import { useLocale } from "next-intl";
import { useCallback, useState } from "react";
import { getPathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { setSessionHint } from "./session";

/**
 * Signing out: on this device, or (`everywhere`) on all devices (doc 1).
 * Afterwards the home page is loaded afresh, so nothing of the customer
 * stays in the browser's memory: no cached order, address or invoice.
 */
export function useSignOut({ everywhere = false } = {}) {
  const locale = useLocale() as Locale;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const signOut = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await (everywhere ? api.logoutAll() : api.logout());
      setSessionHint(false);
      // A full load, not a route change: it empties the memory, and the
      // account page cannot redirect to the sign-in page meanwhile.
      window.location.assign(getPathname({ href: "/", locale }));
    } catch (caught) {
      setError(caught);
      setBusy(false);
    }
  }, [everywhere, locale]);

  return { signOut, busy, error };
}

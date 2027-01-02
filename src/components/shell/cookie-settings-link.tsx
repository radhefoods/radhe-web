"use client";

import { useConsent } from "@/features/consent/consent-provider";
import { cn } from "@/lib/cn";

/**
 * "Cookie settings" in the footer (cookie-consent.md 4.5): opens the
 * preferences at any time, with the choice that is kept and the consent
 * ID. A button that reads as one of the footer's links: it opens a panel
 * and leads nowhere. While the API says the banner is switched off, or
 * has not said what it asks, there is nothing to choose and no link.
 */
export function CookieSettingsLink({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  const { settings, setPreferencesOpen } = useConsent();
  if (!settings?.enabled) return null;
  return (
    <button
      type="button"
      data-cookie-settings=""
      onClick={() => setPreferencesOpen(true)}
      className={cn(
        "hover:text-leaf-700 tap-pad rounded-xs underline decoration-current/40 underline-offset-4 transition-colors duration-150 hover:decoration-current",
        className,
      )}
    >
      {label}
    </button>
  );
}

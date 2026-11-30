"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/**
 * The head of an account page (owner, 2026-11-30: "Frosted Sidebar",
 * design 01 of the Glass System Lab): a pane of glass with the way the
 * customer came ("Account / Orders"), the title of the page and, where the
 * page has them, a line about it and something beside the title (a state,
 * a count of days).
 *
 * A page below one of the sections brings its own way back (`back`, "All
 * orders", "Back to the order") and shows that in place of the trail. So
 * does the order page of a guest, which stands outside the account.
 */
export function AccountHeading({
  title,
  section,
  back,
  intro,
  aside,
  children,
  className,
}: {
  title: ReactNode;
  /** The entry of the account's navigation the page belongs to, for the trail. */
  section?: string;
  /** A way back of the page's own, shown in place of the trail. */
  back?: ReactNode;
  intro?: ReactNode;
  /** Stands at the right of the title. */
  aside?: ReactNode;
  /** More lines under the title. */
  children?: ReactNode;
  className?: string;
}) {
  const t = useTranslations("account");
  return (
    <header
      className={cn(
        "glass flex flex-col gap-2.5 rounded-[1.75rem] px-5 py-5 sm:px-7 sm:py-6",
        className,
      )}
    >
      {back ??
        (section && (
          <nav aria-label={t("trail")}>
            <ol className="text-ink-muted flex flex-wrap gap-1.5 text-[0.84375rem]">
              <li>
                <Link
                  href="/account"
                  className="text-leaf-700 rounded-xs font-semibold hover:underline"
                >
                  {t("navLabel")}
                </Link>
              </li>
              <li
                aria-current="page"
                className="before:mr-1.5 before:opacity-50 before:content-['/']"
              >
                {section}
              </li>
            </ol>
          </nav>
        ))}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-ink text-[1.875rem] leading-[1.1]">
          {title}
        </h1>
        {aside}
      </div>
      {intro && <p className="text-ink-muted max-w-[70ch]">{intro}</p>}
      {children}
    </header>
  );
}

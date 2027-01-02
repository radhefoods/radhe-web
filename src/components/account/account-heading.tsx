"use client";

import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/**
 * The way back of a page below one of the account's sections ("All
 * orders", "Back to the order"): one quiet line above the title.
 */
export function BackLink({
  className,
  children,
  ...props
}: ComponentProps<typeof Link>) {
  return (
    <Link
      {...props}
      className={cn(
        "text-leaf-700 inline-flex min-h-11 w-fit items-center gap-1.5 rounded-xs text-sm font-semibold hover:underline hover:underline-offset-[3px]",
        className,
      )}
    >
      <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
      {children}
    </Link>
  );
}

/**
 * The head of an account page (owner, 2026-12-25: design A01 "Hairline
 * Sidebar" of the Account area lab). It stands on the page without a box:
 * the way the customer came ("Account / Orders"), the title of the page
 * with, where the page has it, something beside it (a state, a count of
 * days), and one line about the page.
 *
 * A page below one of the sections brings its own way back (`back`, a
 * `BackLink`) and shows that in place of the trail. So does the order page
 * of a guest, which stands outside the account.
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
  /** Stands beside the title. */
  aside?: ReactNode;
  /** More lines under the title. */
  children?: ReactNode;
  className?: string;
}) {
  const t = useTranslations("account");
  return (
    <header className={cn("grid justify-items-start gap-1", className)}>
      {back ??
        (section && (
          <nav aria-label={t("trail")}>
            <ol className="text-ink-muted flex flex-wrap gap-2 text-[0.8125rem]">
              <li>
                <Link
                  href="/account"
                  className="text-leaf-700 tap-pad rounded-xs font-semibold hover:underline hover:underline-offset-[3px]"
                >
                  {t("navLabel")}
                </Link>
              </li>
              <li
                aria-current="page"
                className="before:mr-2 before:content-['/']"
              >
                {section}
              </li>
            </ol>
          </nav>
        ))}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <h1 className="font-display text-ink text-[1.625rem] leading-[1.15] @[45rem]:text-[2rem]">
          {title}
        </h1>
        {aside}
      </div>
      {intro && <p className="text-ink-muted max-w-[44rem]">{intro}</p>}
      {children}
    </header>
  );
}

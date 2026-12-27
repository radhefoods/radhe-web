"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactNode } from "react";
import { Avatar } from "@/components/shell/account-menu";
import { ErrorAlert } from "@/components/ui/error-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useOverview } from "@/features/account/overview";
import { SESSION_QUERY_KEY, useSession } from "@/features/session/session";
import { useSignOut } from "@/features/session/sign-out";
import { useStockAlerts } from "@/features/stock-alerts/stock-alerts";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { parseReturnTo } from "@/lib/navigation/return-to";
import { smallCaps } from "./account-ui";

/**
 * The entries in their three groups, each with the count of the overview
 * it shows (doc 2), if any.
 */
const GROUPS = [
  {
    key: "shop",
    sections: [
      { href: "/account", key: "overview", count: null },
      { href: "/account/orders", key: "orders", count: "orders" },
      { href: "/account/invoices", key: "invoices", count: "invoices" },
      { href: "/account/reviews", key: "reviews", count: null },
      { href: "/account/reports", key: "reports", count: "openIssues" },
      { href: "/account/addresses", key: "addresses", count: "addresses" },
      { href: "/wishlist", key: "wishlist", count: "wishlistItems" },
    ],
  },
  {
    key: "rewards",
    sections: [
      { href: "/account/coins", key: "coins", count: null },
      { href: "/account/referrals", key: "referrals", count: null },
    ],
  },
  {
    key: "you",
    sections: [
      { href: "/account/profile", key: "profile", count: null },
      { href: "/account/notifications", key: "notifications", count: null },
    ],
  },
] as const satisfies readonly {
  key: string;
  sections: readonly { href: string; key: string; count: string | null }[];
}[];

/* An entry: a word in the strip of phones and tablets, a line of the
   sidebar from `lg`. The page that is open lies on a tint of leaf. */
const entry =
  "ease-glass flex min-h-11 items-center gap-2.5 rounded-sm px-2.5 text-[0.9375rem] font-semibold whitespace-nowrap transition-[background-color,color] duration-200 lg:w-full lg:px-3";
const resting = "text-ink-muted hover:bg-ink/5 hover:text-ink";

/**
 * The frame of the account pages (owner, 2026-12-25: design A01 "Hairline
 * Sidebar" of the Account area lab; until then "Frosted Sidebar", design 01
 * of the Glass System Lab). From `lg` a slim sidebar of plain words stays
 * in view beside the page, without a box, a hairline at its edge: who is
 * signed in, the pages of the account in three groups with the counts of
 * the overview, and "Sign out" at its foot. Below `lg` the same entries are
 * one strip under the header that scrolls sideways, and stays at the top of
 * a phone's screen while the page moves.
 *
 * The frame asks nobody to sign in: `AccountShell` does that for the pages
 * of the account. The wishlist page, which visitors have too, puts a
 * customer's lists into the frame itself.
 */
export function AccountFrame({ children }: { children: ReactNode }) {
  const t = useTranslations("account");
  const pathname = usePathname();
  const session = useSession({ force: true });
  // The counts beside the entries, as in the owner's reference (2026-11-01).
  const overview = useOverview().data;
  const counts = overview?.counts;
  // The coins page while the program is on or there is a balance to see
  // (REWARDS 8); an API without coins never shows it.
  const rewards = overview?.rewards;
  // "Notifications" while the shop offers "Notify me" (doc 26).
  const notifies = useStockAlerts().offered;
  const { signOut, busy, error: signOutError } = useSignOut();
  const customer = session.status === "customer" ? session.customer : null;
  const name = [customer?.firstName, customer?.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");

  const groups = GROUPS.map((group) => ({
    key: group.key,
    sections: group.sections.filter((section) =>
      section.key === "coins"
        ? rewards && (rewards.enabled || rewards.available > 0)
        : section.key !== "notifications" || notifies,
    ),
  })).filter((group) => group.sections.length > 0);

  // In the strip the open page may lie beyond the edge: bring it into view,
  // sideways only, so the page itself does not move.
  const strip = useRef<HTMLElement>(null);
  const shown = groups.reduce((sum, group) => sum + group.sections.length, 0);
  useEffect(() => {
    const scroller = strip.current;
    const open = scroller?.querySelector<HTMLElement>("[aria-current='page']");
    if (!scroller || !open || scroller.scrollWidth <= scroller.clientWidth) {
      return;
    }
    const left =
      open.offsetLeft - (scroller.clientWidth - open.offsetWidth) / 2;
    scroller.scrollTo({ left: Math.max(0, left) });
  }, [pathname, shown]);

  return (
    <div className="container-page grid gap-5 pb-10 sm:pb-12 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:items-start lg:gap-12 lg:pt-8 lg:pb-16">
      {/* What scrolls keeps a little room around its entries (the strip in
          the nav, the sidebar here), so the outline of a focused entry is
          not cut at its edge. */}
      <div className="bg-canvas/84 lg:top-header sticky top-0 z-5 -mx-4 min-w-0 scrollbar-thin shadow-[0_1px_0_var(--color-line)] backdrop-blur-[20px] backdrop-saturate-150 sm:-mx-6 md:max-lg:static lg:z-auto lg:mx-0 lg:-my-2 lg:-ml-2 lg:grid lg:max-h-[calc(100dvh-var(--spacing-header)-0.5rem)] lg:gap-[1.125rem] lg:overflow-y-auto lg:bg-transparent lg:py-2 lg:pr-6 lg:pl-2 lg:shadow-[1px_0_0_var(--color-line)] lg:backdrop-filter-none">
        {/* Who is signed in: the sidebar's head. */}
        {customer && (
          <div className="hidden min-w-0 items-center gap-3 px-3 lg:flex">
            <Avatar customer={customer} size="lg" />
            <p className="grid min-w-0 leading-[1.3]">
              {name && <span className="truncate font-bold">{name}</span>}
              <span className="text-ink-muted truncate text-[0.8125rem]">
                {customer.email}
              </span>
            </p>
          </div>
        )}
        <nav
          ref={strip}
          aria-label={t("navLabel")}
          className="no-scrollbar relative flex min-w-0 items-center gap-1 overflow-x-auto px-4 py-1.5 sm:px-6 lg:flex-col lg:items-stretch lg:gap-[1.125rem] lg:overflow-visible lg:p-0"
        >
          {groups.map((group) => (
            <div key={group.key} className="flex lg:grid">
              {/* The name of a group: for the sidebar only. */}
              <p
                id={`account-nav-${group.key}`}
                className={cn(smallCaps, "px-3 pb-1 max-lg:hidden")}
              >
                {t(`groups.${group.key}`)}
              </p>
              <ul
                aria-labelledby={`account-nav-${group.key}`}
                className="flex gap-0.5 lg:grid lg:gap-px"
              >
                {group.sections.map(({ href, key, count }) => {
                  const active =
                    href === "/account"
                      ? pathname === "/account"
                      : pathname.startsWith(href);
                  const number = count && counts ? counts[count] : 0;
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          entry,
                          active ? "bg-leaf-50 text-leaf-700" : resting,
                        )}
                      >
                        <span className="min-w-0 truncate">
                          {t(`nav.${key}`)}
                        </span>
                        {number > 0 && (
                          <span
                            className={cn(
                              "text-xs font-bold tabular-nums lg:ml-auto",
                              !active && "text-ink-subtle",
                            )}
                          >
                            {number}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {customer && (
            <button
              type="button"
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={() => void signOut()}
              className={cn(entry, resting, "shrink-0")}
            >
              {busy && <Spinner className="size-4" />}
              {t("signOut")}
            </button>
          )}
        </nav>
        {signOutError !== null && (
          <div className="px-4 pb-2 sm:px-6 lg:p-0">
            <ErrorAlert error={signOutError} />
          </div>
        )}
      </div>
      <div className="@container grid min-w-0 content-start gap-5 text-[0.9375rem]">
        {children}
      </div>
    </div>
  );
}

/**
 * The pages of the account in their frame. Everything in the account
 * belongs to one customer and is read in the browser, with the session
 * cookies; a visitor without a session is sent to sign in and comes back
 * to the same page.
 */
export function AccountShell({ children }: { children: ReactNode }) {
  const t = useTranslations("account");
  const client = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const session = useSession({ force: true });

  // The page to come back to: the address pattern, with the order number
  // filled in where the page has one.
  const orderNumber =
    typeof params.orderNumber === "string" ? params.orderNumber : null;
  const here = parseReturnTo(
    orderNumber ? `/account/orders/${orderNumber}` : pathname,
  );

  // "Not signed in" is an answer of the API. When it could not be asked
  // (network, server), the customer may well be signed in: the page says
  // so and offers to try again instead of sending them to the sign-in.
  const unknown = session.status === "guest" && Boolean(session.error);
  useEffect(() => {
    if (session.status === "guest" && !unknown) {
      router.replace({ pathname: "/sign-in", query: { returnTo: here } });
    }
  }, [session.status, unknown, router, here]);

  return (
    <AccountFrame>
      {/* A page of the account brings its own first-level heading once
          the customer is known (`AccountHeading`). Until then, and in the
          HTML the server sends, this one names the page, so it is never
          without one (accessibility audit of 2026-12-26). */}
      {session.status !== "customer" && (
        <h1 className="sr-only">{t("metaTitle")}</h1>
      )}
      {session.status === "customer" ? (
        children
      ) : unknown ? (
        <ErrorAlert
          error={session.error}
          title={t("loadError")}
          onRetry={() =>
            void client.resetQueries({ queryKey: SESSION_QUERY_KEY })
          }
        />
      ) : (
        <div className="grid gap-4" aria-hidden="true">
          <Skeleton className="h-9 w-56 rounded-sm" />
          <Skeleton className="h-16 rounded-sm" />
          <Skeleton className="h-16 rounded-sm" />
          <Skeleton className="h-16 rounded-sm" />
        </div>
      )}
    </AccountFrame>
  );
}

"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Coins,
  FileText,
  Gift,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  MessageSquareWarning,
  Package,
  Star,
  User,
  type LucideIcon,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Fragment, useEffect, type ReactNode } from "react";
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

/**
 * The entries in their three groups, each with its icon and the count of
 * the overview it shows (doc 2), if any.
 */
const GROUPS = [
  {
    key: "shop",
    sections: [
      { href: "/account", key: "overview", icon: LayoutDashboard, count: null },
      {
        href: "/account/orders",
        key: "orders",
        icon: Package,
        count: "orders",
      },
      {
        href: "/account/invoices",
        key: "invoices",
        icon: FileText,
        count: "invoices",
      },
      { href: "/account/reviews", key: "reviews", icon: Star, count: null },
      {
        href: "/account/reports",
        key: "reports",
        icon: MessageSquareWarning,
        count: "openIssues",
      },
      {
        href: "/account/addresses",
        key: "addresses",
        icon: MapPin,
        count: "addresses",
      },
      {
        href: "/wishlist",
        key: "wishlist",
        icon: Heart,
        count: "wishlistItems",
      },
    ],
  },
  {
    key: "rewards",
    sections: [
      { href: "/account/coins", key: "coins", icon: Coins, count: null },
      { href: "/account/referrals", key: "referrals", icon: Gift, count: null },
    ],
  },
  {
    key: "you",
    sections: [
      { href: "/account/profile", key: "profile", icon: User, count: null },
      {
        href: "/account/notifications",
        key: "notifications",
        icon: Bell,
        count: null,
      },
    ],
  },
] as const satisfies readonly {
  key: string;
  sections: readonly {
    href: string;
    key: string;
    icon: LucideIcon;
    count: string | null;
  }[];
}[];

/* An entry: a pill in the row of phones and tablets, a line of the sidebar
   from `lg`. The page that is open lies on white. */
const entry =
  "ease-glass flex min-h-10 w-full items-center gap-3 rounded-full px-4 text-[0.9375rem] font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-200 lg:min-h-[2.625rem] lg:rounded-[0.875rem] lg:px-3 lg:text-[0.90625rem]";

/**
 * The frame of the account pages (owner, 2026-11-30: "Frosted Sidebar",
 * design 01 of the Glass System Lab). From `lg` a sidebar of frosted glass
 * stays in view beside the page: who is signed in, the pages of the
 * account in three groups with their icons and the counts of the overview,
 * and "Sign out" at its foot. Below `lg` the same entries are one row of
 * pills that scrolls sideways.
 *
 * Everything in the account belongs to one customer and is read in the
 * browser, with the session cookies; a visitor without a session is sent
 * to sign in and comes back to the same page.
 */
export function AccountShell({ children }: { children: ReactNode }) {
  const t = useTranslations("account");
  const client = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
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
    <div className="container-page grid gap-[1.375rem] py-5 sm:py-6 lg:grid-cols-[18.25rem_minmax(0,1fr)] lg:items-start">
      <div className="lg:glass lg:top-header min-w-0 scrollbar-thin lg:sticky lg:grid lg:max-h-[calc(100dvh-9.5rem)] lg:gap-2.5 lg:overflow-y-auto lg:rounded-[1.75rem] lg:px-3 lg:pt-4 lg:pb-3">
        {/* Who is signed in: the sidebar's head. */}
        {customer && (
          <div className="border-ink/9 hidden items-center gap-3 border-b px-2 pt-1 pb-3.5 lg:flex">
            <Avatar customer={customer} size="lg" />
            <p className="grid min-w-0 leading-snug">
              {name && (
                <span className="truncate text-[0.96875rem] font-bold tracking-[-0.01em]">
                  {name}
                </span>
              )}
              <span className="text-ink-muted truncate text-[0.8125rem]">
                {customer.email}
              </span>
            </p>
          </div>
        )}
        <nav aria-label={t("navLabel")} className="min-w-0">
          <ul className="glass-soft no-scrollbar -mx-4 flex gap-1 overflow-x-auto rounded-full p-1 sm:mx-0 lg:grid lg:gap-0.5 lg:overflow-visible lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none lg:backdrop-filter-none">
            {groups.map((group) => (
              <Fragment key={group.key}>
                {/* The name of a group: for the sidebar only. */}
                <li className="text-ink-subtle px-3 pt-3.5 pb-1.5 text-[0.6875rem] font-bold tracking-[0.1em] uppercase first:pt-1 max-lg:hidden">
                  {t(`groups.${group.key}`)}
                </li>
                {group.sections.map(({ href, key, icon: Icon, count }) => {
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
                          active
                            ? "text-ink bg-white font-semibold shadow-[0_1px_2px_rgb(23_33_27/0.08),0_4px_12px_-4px_rgb(23_33_27/0.16)] lg:bg-white/86 lg:shadow-[inset_0_1px_0_rgb(255_255_255/0.85),0_0_0_1px_rgb(255_255_255/0.6),0_10px_20px_-16px_rgb(23_33_27/0.5)]"
                            : "text-ink-muted hover:text-ink hover:bg-white/60 lg:hover:bg-white/50",
                        )}
                      >
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            "size-[1.1875rem] shrink-0 max-lg:hidden",
                            active && "text-leaf-500",
                          )}
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {t(`nav.${key}`)}
                        </span>
                        {number > 0 && (
                          <span className="bg-ink/7 text-ink min-w-6 rounded-full px-[0.4375rem] py-px text-center text-xs font-bold tabular-nums">
                            {number}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </Fragment>
            ))}
            {customer && (
              <li className="lg:border-ink/9 lg:mt-2 lg:border-t lg:pt-2">
                <button
                  type="button"
                  disabled={busy}
                  aria-busy={busy || undefined}
                  onClick={() => void signOut()}
                  className={cn(entry, "text-red-800 hover:bg-red-50")}
                >
                  {busy ? (
                    <Spinner className="size-[1.1875rem] max-lg:hidden" />
                  ) : (
                    <LogOut
                      aria-hidden="true"
                      className="size-[1.1875rem] shrink-0 max-lg:hidden"
                    />
                  )}
                  {t("signOut")}
                </button>
              </li>
            )}
          </ul>
        </nav>
        {signOutError !== null && <ErrorAlert error={signOutError} />}
      </div>
      <div className="grid min-w-0 gap-[1.125rem]">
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
          <div className="space-y-4" aria-hidden="true">
            <Skeleton className="h-28 rounded-[1.75rem]" />
            <Skeleton className="h-40 rounded-2xl" />
            <Skeleton className="h-40 rounded-2xl" />
          </div>
        )}
      </div>
    </div>
  );
}

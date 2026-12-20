"use client";

import { Coins, FileText, Heart, MapPin, Package, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Avatar } from "@/components/shell/account-menu";
import { buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Skeleton } from "@/components/ui/skeleton";
import { useOverview } from "@/features/account/overview";
import { useSession } from "@/features/session/session";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { hasErrorCode } from "@/lib/api/errors";
import type { AccountOverview } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatMonthYear } from "@/lib/format/dates";
import { formatMoney } from "@/lib/format/money";
import { CopyLink } from "./copy-link";
import { AddressBlock, OrderCard } from "./order-bits";
import { NoOrders, useOrders } from "./order-list";

const sectionTitle = "font-display text-lg text-ink";
const pane =
  "glass-strong flex flex-col gap-3 rounded-[1.75rem] px-5 py-[1.375rem] sm:px-6";
const link =
  "text-leaf-700 self-start rounded-xs font-semibold underline underline-offset-4";

/**
 * One of the figures of the greeting: a count, what it counts, and a line
 * under it, all a link. The count is read first ("6 Orders, 2 on the
 * way") and drawn second, under its name.
 */
function Figure({
  href,
  icon,
  count,
  title,
  hint,
}: {
  href:
    | "/account/orders"
    | "/account/invoices"
    | "/wishlist"
    | "/account/addresses"
    | "/account/coins";
  icon: ReactNode;
  count: number;
  title: string;
  hint: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="ease-glass hold-pointer relative grid h-full grid-cols-[auto_minmax(0,1fr)] content-center items-center gap-x-3 gap-y-0.5 rounded-[1.125rem] bg-white/55 px-4 py-3.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.85),0_0_0_1px_rgb(255_255_255/0.6)] transition-[transform,translate,scale,background-color] duration-200 [--lift:0.125rem] hover:-translate-y-0.5 hover:bg-white/80"
      >
        <span
          aria-hidden="true"
          className="text-leaf-500 row-span-3 grid size-[2.625rem] place-items-center rounded-[0.8125rem] bg-white/80 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.6)]"
        >
          {icon}
        </span>
        <span className="font-display text-ink order-2 text-[1.375rem] leading-[1.1] tabular-nums">
          {count}
        </span>
        <span className="text-ink-muted order-1 text-[0.78125rem] font-semibold">
          {title}
        </span>
        <span className="text-ink-muted order-3 text-[0.78125rem] leading-snug">
          {hint}
        </span>
      </Link>
    </li>
  );
}

/**
 * The first page of the account (owner, 2026-11-30: "Frosted Sidebar",
 * design 01 of the Glass System Lab; the tiles and the greeting after the
 * owner's reference of 2026-11-01). A pane of glass with the greeting:
 * the customer's initials, "Namaste", the name, the address and "Member
 * since"; beside it the order that is on its way, when one is; under it
 * the figures (orders, invoices, wishlist, addresses) from
 * `GET /v1/store/me/overview` (doc 2), a fifth with the coins while the
 * program is on (REWARDS 8). Then two columns: the orders that wait for
 * their payment and the latest orders, and beside them the referral code
 * and the standard address. Signing out is in the sidebar. An API without
 * the overview still shows the greeting and the orders.
 */
export function AccountOverview() {
  const t = useTranslations("account");
  const locale = useLocale() as Locale;
  const { customer } = useSession({ force: true });
  const overviewQuery = useOverview();
  const overview: AccountOverview | null = overviewQuery.data ?? null;
  // The route may not exist on an older API: then only the figures are missing.
  const overviewMissing = hasErrorCode(overviewQuery.error, "NOT_FOUND");
  const query = useOrders();
  const orders = query.data?.pages[0]?.items ?? [];
  const toPay = orders.filter((order) => order.status === "pending_payment");
  // The newest order that has left the warehouse and has not arrived yet.
  const onItsWay = orders.find((order) => order.status === "dispatched");
  // The session's customer first: the profile page changes it at once,
  // while the overview is kept for a while.
  const person = customer ?? overview?.customer ?? null;
  const counts = overview?.counts;
  const icon = "size-5";

  return (
    <div className="grid gap-[1.125rem]">
      <section
        aria-labelledby="account-greeting"
        className="glass glass-sheen grid gap-[1.375rem] overflow-hidden rounded-[1.875rem] px-5 py-6 sm:px-[1.875rem] sm:py-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-[1.125rem]">
          <div className="flex min-w-0 items-center gap-4">
            {person && <Avatar customer={person} size="xl" />}
            <div className="min-w-0">
              <Eyebrow tone="leaf">{t("overview.eyebrow")}</Eyebrow>
              <h1
                id="account-greeting"
                className="font-display text-ink mt-1 text-[2rem] leading-[1.08]"
              >
                {person?.firstName
                  ? t("greeting", { name: person.firstName })
                  : t("greetingPlain")}
              </h1>
              {person && (
                <p className="text-ink-muted mt-1 text-sm break-words">
                  {person.email}
                  {person.phone && ` · ${person.phone}`}
                </p>
              )}
              {overview && (
                <p className="text-ink-subtle text-sm">
                  {t("overview.memberSince", {
                    date: formatMonthYear(overview.memberSince, locale),
                  })}
                </p>
              )}
            </div>
          </div>
          {onItsWay && (
            <p className="flex items-center gap-3.5 rounded-full bg-white/66 py-2.5 pr-2.5 pl-3 shadow-[inset_0_1px_0_rgb(255_255_255/0.85),0_0_0_1px_rgb(255_255_255/0.6),0_16px_30px_-22px_rgb(23_33_27/0.5)]">
              <span
                aria-hidden="true"
                className="bg-leaf-50 text-leaf-700 grid size-10 shrink-0 place-items-center rounded-full"
              >
                <Truck className={icon} />
              </span>
              <span className="text-[0.90625rem] leading-snug font-semibold">
                {t("overview.onItsWay", {
                  orderNumber: onItsWay.orderNumber,
                })}
              </span>
              <Link
                href={{
                  pathname: "/account/orders/[orderNumber]",
                  params: { orderNumber: onItsWay.orderNumber },
                }}
                className={buttonStyles({
                  size: "sm",
                  className: "min-h-10 px-4",
                })}
              >
                {t("overview.viewOrder")}
              </Link>
            </p>
          )}
        </div>

        {counts ? (
          <ul
            className={cn(
              "grid gap-3 sm:grid-cols-2",
              // Five figures do not fit one row of four: three and two that
              // fill their rows, then five in a row; in two columns the odd
              // one takes a row.
              overview?.rewards?.enabled
                ? "xl:grid-cols-6 2xl:grid-cols-5 xl:[&>li]:col-span-2 2xl:[&>li]:col-span-1 max-xl:sm:[&>li:last-child]:col-span-2 xl:[&>li:nth-child(n+4)]:col-span-3 2xl:[&>li:nth-child(n+4)]:col-span-1"
                : "xl:grid-cols-4",
            )}
          >
            <Figure
              href="/account/orders"
              icon={<Package className={icon} />}
              count={counts.orders}
              title={t("overview.orders")}
              hint={t("overview.ordersOpen", { count: counts.openOrders })}
            />
            <Figure
              href="/account/invoices"
              icon={<FileText className={icon} />}
              count={counts.invoices}
              title={t("overview.invoices")}
              hint={t("overview.invoicesHint")}
            />
            <Figure
              href="/wishlist"
              icon={<Heart className={icon} />}
              count={counts.wishlistItems}
              title={t("overview.wishlist")}
              hint={t("overview.wishlistLists", { count: counts.wishlists })}
            />
            <Figure
              href="/account/addresses"
              icon={<MapPin className={icon} />}
              count={counts.addresses}
              title={t("overview.addresses")}
              hint={t("overview.addressesHint")}
            />
            {overview?.rewards?.enabled && (
              <Figure
                href="/account/coins"
                icon={<Coins className={icon} />}
                count={overview.rewards.available}
                title={t("overview.coins")}
                hint={t("overview.coinsHint")}
              />
            )}
          </ul>
        ) : (
          overviewQuery.isPending &&
          !overviewMissing && (
            <div
              className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
              aria-hidden="true"
            >
              {[0, 1, 2, 3].map((tile) => (
                <Skeleton
                  key={tile}
                  className="h-[4.75rem] rounded-[1.125rem]"
                />
              ))}
            </div>
          )
        )}
      </section>

      {overviewQuery.error && !overview && !overviewMissing && (
        <ErrorAlert
          error={overviewQuery.error}
          title={t("loadError")}
          onRetry={() => void overviewQuery.refetch()}
        />
      )}

      <div
        className={cn(
          "grid items-start gap-[1.125rem]",
          overview && "xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]",
        )}
      >
        <div className="grid min-w-0 gap-[1.125rem]">
          {toPay.length > 0 && (
            <section
              aria-labelledby="account-to-pay"
              className="bg-wheat-100/90 ring-wheat-800/12 rounded-[1.75rem] px-5 py-[1.375rem] shadow-[inset_0_1px_0_rgb(255_255_255/0.7)] ring-1 sm:px-6"
            >
              <h2
                id="account-to-pay"
                className="text-wheat-800 text-lg font-bold"
              >
                {t("toPayTitle")}
              </h2>
              <ul className="mt-2 flex flex-col gap-1">
                {toPay.map((order) => (
                  <li key={order.orderNumber}>
                    <Link
                      href={{
                        pathname: "/account/orders/[orderNumber]",
                        params: { orderNumber: order.orderNumber },
                      }}
                      className="text-wheat-800 flex min-h-11 items-center rounded-xs font-semibold underline underline-offset-4"
                    >
                      {t("toPayItem", {
                        orderNumber: order.orderNumber,
                        amount: formatMoney(order.finalTotal, locale),
                      })}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section
            aria-labelledby="account-recent"
            className="flex flex-col gap-3.5"
          >
            {query.error && orders.length === 0 ? (
              <ErrorAlert
                error={query.error}
                title={t("loadError")}
                onRetry={() => void query.refetch()}
              />
            ) : query.isPending ? (
              <div className="space-y-3" aria-hidden="true">
                <Skeleton className="h-32 rounded-2xl" />
                <Skeleton className="h-32 rounded-2xl" />
              </div>
            ) : orders.length === 0 ? (
              <NoOrders />
            ) : (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 px-1">
                  <h2 id="account-recent" className={sectionTitle}>
                    {t("recentOrders")}
                  </h2>
                  <Link
                    href="/account/orders"
                    className="text-leaf-700 rounded-xs font-semibold underline underline-offset-4"
                  >
                    {t("allOrders")}
                  </Link>
                </div>
                <ul className="flex flex-col gap-3">
                  {orders.slice(0, 3).map((order) => (
                    <li key={order.orderNumber}>
                      <OrderCard order={order} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>

        {overview && (
          <div className="grid min-w-0 gap-[1.125rem]">
            <section aria-labelledby="account-referral" className={pane}>
              <h2 id="account-referral" className={sectionTitle}>
                {t("overview.referralTitle")}
              </h2>
              <p className="text-ink-muted text-sm">
                {t("overview.referralText")}
              </p>
              <p className="text-ink-subtle text-xs font-bold tracking-[0.1em] uppercase">
                {t("overview.referralCode")}
              </p>
              <p className="font-display text-ink -mt-2 text-2xl tracking-[0.14em]">
                {overview.referral.code}
              </p>
              <CopyLink
                id="account-referral-link"
                link={overview.referral.link}
                label={t("overview.referralLink")}
                copy={t("overview.copyLink")}
                copied={t("overview.copied")}
              />
              <p className="text-sm font-semibold">
                {t("overview.referralCounts", overview.referral.counts)}
              </p>
              <Link href="/account/referrals" className={link}>
                {t("overview.referralAll")}
              </Link>
              {overview.rewards?.enabled && (
                <p className="text-ink-subtle text-xs">
                  {t("overview.referralNote")}
                </p>
              )}
            </section>

            <section aria-labelledby="account-address" className={pane}>
              <h2 id="account-address" className={sectionTitle}>
                {t("overview.defaultAddress")}
              </h2>
              {overview.defaultAddress ? (
                <div className="text-[0.9375rem]">
                  {overview.defaultAddress.label && (
                    <p className="text-ink-subtle mb-1 text-xs font-bold tracking-[0.1em] uppercase">
                      {overview.defaultAddress.label}
                    </p>
                  )}
                  <AddressBlock address={overview.defaultAddress} />
                </div>
              ) : (
                <p className="text-ink-muted">{t("overview.noAddress")}</p>
              )}
              <Link href="/account/addresses" className={link}>
                {t("overview.manageAddresses")}
              </Link>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

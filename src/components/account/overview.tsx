"use client";

import { Clock, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Avatar } from "@/components/shell/account-menu";
import { buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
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
import { rows, RowsSkeleton, Section, smallCaps, textLink } from "./account-ui";
import { CopyLink } from "./copy-link";
import { AddressBlock } from "./order-addresses";
import { OrderRow } from "./order-bits";
import { NoOrders, useOrders } from "./order-list";

/** How many of the latest orders the overview lists. */
const LATEST = 4;

/**
 * One of the figures of the overview: a count, what it counts, and a line
 * under it, all a link. The count is read first ("6 Orders, 2 on the
 * way") and drawn second, under its name.
 */
function Figure({
  href,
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
  count: number;
  title: string;
  hint: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="ease-glass hover:bg-ink/5 grid h-full content-start rounded-sm px-2.5 py-3 transition-[background-color] duration-200"
      >
        <span className="text-ink order-2 text-[1.75rem] leading-[1.15] font-bold tracking-[-0.03em] tabular-nums">
          {count}
        </span>
        <span className="text-ink-muted order-1 text-[0.8125rem] font-semibold">
          {title}
        </span>
        <span className="text-ink-muted order-3 text-[0.8125rem]">{hint}</span>
      </Link>
    </li>
  );
}

/**
 * The first page of the account (owner, 2026-12-25: design A01 "Hairline
 * Sidebar" of the Account area lab; the figures and the greeting after the
 * owner's reference of 2026-11-01). Nothing here is a box but the note of
 * what waits for its payment: the greeting with the customer's initials,
 * "Namaste", the name, the address and "Member since"; the orders that
 * wait for their payment on a tint of wheat; the order that is on its way,
 * when one is; one strip of figures (orders, invoices, wishlist, addresses)
 * from `GET /v1/store/me/overview` (doc 2), a fifth with the coins while
 * the program is on (REWARDS 8). Then two columns: the latest orders as
 * rows, and beside them the standard address and the referral code.
 * Signing out is in the sidebar. An API without the overview still shows
 * the greeting and the orders.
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
  const coins = overview?.rewards?.enabled ? overview.rewards : null;

  return (
    <div className="grid gap-7">
      <section
        aria-labelledby="account-greeting"
        className="flex min-w-0 items-center gap-4"
      >
        {person && <Avatar customer={person} size="xl" />}
        <div className="min-w-0">
          <p className="text-leaf-700 text-xs font-bold tracking-[0.08em] uppercase">
            {t("overview.eyebrow")}
          </p>
          <h1
            id="account-greeting"
            className="font-display text-ink text-[1.75rem] leading-[1.15] tracking-[-0.03em] @[45rem]:text-[2.125rem]"
          >
            {person?.firstName
              ? t("greeting", { name: person.firstName })
              : t("greetingPlain")}
          </h1>
          <p className="text-ink-muted flex flex-wrap gap-x-4 text-sm [overflow-wrap:anywhere]">
            {person && <span>{person.email}</span>}
            {person?.phone && <span>{person.phone}</span>}
            {overview && (
              <span>
                {t("overview.memberSince", {
                  date: formatMonthYear(overview.memberSince, locale),
                })}
              </span>
            )}
          </p>
        </div>
      </section>

      {toPay.length > 0 && (
        <section
          aria-labelledby="account-to-pay"
          className="bg-wheat-100 text-wheat-800 ring-wheat-800/14 grid gap-1 rounded-md px-4 py-3.5 ring-1 ring-inset"
        >
          <h2 id="account-to-pay" className="flex items-center gap-2 font-bold">
            <Clock aria-hidden="true" className="size-[1.125rem] shrink-0" />
            {t("toPayTitle")}
          </h2>
          <ul className="grid justify-items-start">
            {toPay.map((order) => (
              <li key={order.orderNumber}>
                <Link
                  href={{
                    pathname: "/account/orders/[orderNumber]",
                    params: { orderNumber: order.orderNumber },
                  }}
                  className="flex min-h-11 items-center rounded-xs font-semibold underline decoration-1 underline-offset-[3px] hover:decoration-2"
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

      {onItsWay && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 font-semibold">
          <Truck
            aria-hidden="true"
            className="text-leaf-600 size-[1.125rem] shrink-0"
          />
          {t("overview.onItsWay", { orderNumber: onItsWay.orderNumber })}
          <Link
            href={{
              pathname: "/account/orders/[orderNumber]",
              params: { orderNumber: onItsWay.orderNumber },
            }}
            className={buttonStyles({
              variant: "outline",
              size: "sm",
              className: "px-4",
            })}
          >
            {t("overview.viewOrder")}
          </Link>
        </p>
      )}

      {counts ? (
        <ul
          className={cn(
            // A hairline between the figures once they stand in one line.
            "grid grid-cols-2 @[45rem]:[&>li+li]:shadow-[-1px_0_0_var(--color-line)]",
            coins ? "@[45rem]:grid-cols-5" : "@[45rem]:grid-cols-4",
          )}
        >
          <Figure
            href="/account/orders"
            count={counts.orders}
            title={t("overview.orders")}
            hint={t("overview.ordersOpen", { count: counts.openOrders })}
          />
          <Figure
            href="/account/invoices"
            count={counts.invoices}
            title={t("overview.invoices")}
            hint={t("overview.invoicesHint")}
          />
          <Figure
            href="/wishlist"
            count={counts.wishlistItems}
            title={t("overview.wishlist")}
            hint={t("overview.wishlistLists", { count: counts.wishlists })}
          />
          <Figure
            href="/account/addresses"
            count={counts.addresses}
            title={t("overview.addresses")}
            hint={t("overview.addressesHint")}
          />
          {coins && (
            <Figure
              href="/account/coins"
              count={coins.available}
              title={t("overview.coins")}
              hint={t("overview.coinsHint")}
            />
          )}
        </ul>
      ) : (
        overviewQuery.isPending &&
        !overviewMissing && (
          <div
            className="grid grid-cols-2 gap-2.5 @[45rem]:grid-cols-4"
            aria-hidden="true"
          >
            {[0, 1, 2, 3].map((figure) => (
              <Skeleton key={figure} className="h-[5.5rem] rounded-sm" />
            ))}
          </div>
        )
      )}

      {overviewQuery.error && !overview && !overviewMissing && (
        <ErrorAlert
          error={overviewQuery.error}
          title={t("loadError")}
          onRetry={() => void overviewQuery.refetch()}
        />
      )}

      <div
        className={cn(
          "grid items-start gap-7",
          overview &&
            "@[51.25rem]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] @[51.25rem]:gap-12",
        )}
      >
        {query.error && orders.length === 0 ? (
          <ErrorAlert
            error={query.error}
            title={t("loadError")}
            onRetry={() => void query.refetch()}
          />
        ) : query.isPending ? (
          <RowsSkeleton />
        ) : orders.length === 0 ? (
          <NoOrders />
        ) : (
          <Section
            title={t("recentOrders")}
            titleId="account-recent"
            action={
              <Link href="/account/orders" className={textLink}>
                {t("allOrders")}
              </Link>
            }
          >
            <ul className={cn(rows, "@container")}>
              {orders.slice(0, LATEST).map((order) => (
                <li key={order.orderNumber}>
                  <OrderRow order={order} />
                </li>
              ))}
            </ul>
          </Section>
        )}

        {overview && (
          <div className="grid min-w-0 content-start gap-7">
            <Section
              title={t("overview.defaultAddress")}
              titleId="account-address"
              className="justify-items-start"
            >
              {overview.defaultAddress ? (
                <div>
                  {overview.defaultAddress.label && (
                    <p className={smallCaps}>{overview.defaultAddress.label}</p>
                  )}
                  <AddressBlock address={overview.defaultAddress} />
                </div>
              ) : (
                <p className="text-ink-muted">{t("overview.noAddress")}</p>
              )}
              <Link href="/account/addresses" className={textLink}>
                {t("overview.manageAddresses")}
              </Link>
            </Section>

            <Section
              title={t("overview.referralTitle")}
              titleId="account-referral"
            >
              <p className="text-ink-muted">{t("overview.referralText")}</p>
              <div>
                <p className={smallCaps}>{t("overview.referralCode")}</p>
                <p className="text-ink text-lg font-bold tracking-[0.18em]">
                  {overview.referral.code}
                </p>
              </div>
              <CopyLink
                id="account-referral-link"
                link={overview.referral.link}
                label={t("overview.referralLink")}
                copy={t("overview.copyLink")}
                copied={t("overview.copied")}
              />
              <p className="text-ink-muted text-sm">
                {t("overview.referralCounts", overview.referral.counts)}
                {coins && <> · {t("overview.referralNote")}</>}
              </p>
              <Link
                href="/account/referrals"
                className={cn(textLink, "justify-self-start")}
              >
                {t("overview.referralAll")}
              </Link>
            </Section>
          </div>
        )}
      </div>
    </div>
  );
}

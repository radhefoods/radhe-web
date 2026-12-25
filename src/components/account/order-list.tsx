"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Button, buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { ordersQueryKey } from "@/features/orders/orders";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/browser";
import { cn } from "@/lib/cn";
import { AccountHeading } from "./account-heading";
import { EmptyNote, rows, RowsSkeleton } from "./account-ui";
import { OrderRow } from "./order-bits";

/** The orders of the customer, newest first, 25 at a time (doc 0.8). */
export function useOrders() {
  const locale = useLocale();
  return useInfiniteQuery({
    queryKey: ordersQueryKey(locale),
    queryFn: ({ pageParam }) =>
      api.listOrders({ limit: 25, cursor: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    staleTime: 0,
  });
}

/** What the account says before the first order, with the way to the range. */
export function NoOrders() {
  const t = useTranslations("account");
  return (
    <EmptyNote
      title={t("noOrdersTitle")}
      action={
        <Link href="/products" className={buttonStyles({ size: "sm" })}>
          {t("noOrdersCta")}
        </Link>
      }
    >
      {t("noOrdersText")}
    </EmptyNote>
  );
}

/**
 * Every order of the customer as rows between hairlines (owner, 2026-12-25:
 * design A01), older ones on request.
 */
export function OrderList() {
  const t = useTranslations("orders");
  const tAccount = useTranslations("account");
  const query = useOrders();
  const orders = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="grid gap-5">
      <AccountHeading title={t("title")} section={tAccount("nav.orders")} />
      {query.error && orders.length === 0 ? (
        <ErrorAlert
          error={query.error}
          title={tAccount("loadError")}
          onRetry={() => void query.refetch()}
        />
      ) : query.isPending ? (
        <RowsSkeleton />
      ) : orders.length === 0 ? (
        <NoOrders />
      ) : (
        <>
          <ul className={cn(rows, "@container")}>
            {orders.map((order) => (
              <li key={order.orderNumber}>
                <OrderRow order={order} heading="h2" />
              </li>
            ))}
          </ul>
          {query.isFetchNextPageError && <ErrorAlert error={query.error} />}
          {query.hasNextPage && (
            <Button
              variant="outline"
              size="sm"
              className="justify-self-center"
              loading={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {t("loadMore")}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

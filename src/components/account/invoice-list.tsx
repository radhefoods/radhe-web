"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { INVOICES_QUERY_KEY } from "@/features/orders/orders";
import { api } from "@/lib/api/browser";
import { AccountHeading } from "./account-heading";
import { EmptyNote, rows, RowsSkeleton } from "./account-ui";
import { DocumentRow } from "./order-bits";

/**
 * Every invoice and credit note of the customer, newest first, with its
 * PDF: rows between hairlines (owner, 2026-12-25: design A01).
 */
export function InvoiceList() {
  const t = useTranslations("documents");
  const tAccount = useTranslations("account");
  const query = useInfiniteQuery({
    queryKey: INVOICES_QUERY_KEY,
    queryFn: ({ pageParam }) =>
      api.listInvoices({ limit: 25, cursor: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    staleTime: 0,
  });
  const documents = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="grid gap-5">
      <AccountHeading title={t("title")} section={tAccount("nav.invoices")} />
      {query.error && documents.length === 0 ? (
        <ErrorAlert
          error={query.error}
          title={tAccount("loadError")}
          onRetry={() => void query.refetch()}
        />
      ) : query.isPending ? (
        <RowsSkeleton />
      ) : documents.length === 0 ? (
        <EmptyNote>{t("empty")}</EmptyNote>
      ) : (
        <>
          <ul className={rows}>
            {documents.map((document) => (
              <DocumentRow key={document.id} document={document} showOrder />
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

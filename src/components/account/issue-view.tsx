"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ErrorAlert } from "@/components/ui/error-alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ISSUE_STATUS_TONE,
  issueQueryKey,
  issuesQueryKey,
  orderIssuesQueryKey,
} from "@/features/issues/issues";
import { OVERVIEW_QUERY_KEY } from "@/features/account/overview";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { isRetryable } from "@/lib/api/errors";
import type { Issue } from "@/lib/api/types";
import { formatDate } from "@/lib/format/dates";
import { formatMoney } from "@/lib/format/money";
import { productTitle } from "@/lib/format/product-name";
import { AccountHeading, BackLink } from "./account-heading";
import { Block, RowsSkeleton, blockTitle, textLink } from "./account-ui";

/**
 * One problem report (doc 23): what was named, the problems, the text,
 * the photos of the submission (owner, 2026-11-02: none are added here
 * afterwards; one can still be taken off while Radhe Foods has not
 * decided), what was asked for, and the outcome. The status chip says
 * where it stands; the history of doc 23 is not shown (same brief).
 * "Take back" while nobody looked at it yet.
 *
 * Drawn after design A01 (owner, 2026-12-25): one column of blocks without
 * boxes, at most 46 rem wide, and what Radhe Foods wrote about the outcome
 * as a quote with a leaf line before it.
 */
export function IssueView({ issueNumber }: { issueNumber: string }) {
  const t = useTranslations("issues");
  const tAccount = useTranslations("account");
  const locale = useLocale() as Locale;
  const client = useQueryClient();
  const photosFailed = useSearchParams().get("photos") === "failed";
  const query = useQuery({
    queryKey: issueQueryKey(issueNumber, locale),
    queryFn: async () => (await api.getIssue(issueNumber)).issue,
    staleTime: 0,
    retry: (failures, error) => failures < 2 && isRetryable(error),
  });
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const issue = query.data;

  function store(next: Issue) {
    client.setQueryData(issueQueryKey(issueNumber, locale), next);
    void client.invalidateQueries({ queryKey: issuesQueryKey(locale) });
    void client.invalidateQueries({
      queryKey: orderIssuesQueryKey(next.orderNumber, locale),
    });
    void client.invalidateQueries({ queryKey: OVERVIEW_QUERY_KEY });
  }

  async function act(call: () => Promise<{ issue: Issue }>) {
    setBusy(true);
    setError(null);
    try {
      store((await call()).issue);
    } catch (caught) {
      setError(caught);
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <BackLink href="/account/reports">{t("backToReports")}</BackLink>
  );

  if (query.error && !issue) {
    return (
      <div className="grid gap-4">
        {back}
        <ErrorAlert
          error={query.error}
          title={tAccount("loadError")}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }
  if (!issue) {
    return (
      <div className="grid gap-5" aria-hidden="true">
        <Skeleton className="h-9 w-72 max-w-full rounded-sm" />
        <RowsSkeleton />
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <AccountHeading
        back={back}
        title={t("number", { issueNumber: issue.issueNumber })}
        aside={
          <Chip tone={ISSUE_STATUS_TONE[issue.status]}>
            {t(`status.${issue.status}`)}
          </Chip>
        }
      >
        <p className="text-ink-muted">
          {t("reportedOn", { date: formatDate(issue.reportedAt, locale) })}
          {" · "}
          <Link
            href={{
              pathname: "/account/orders/[orderNumber]",
              params: { orderNumber: issue.orderNumber },
            }}
            className={textLink}
          >
            {t("forOrder", { orderNumber: issue.orderNumber })}
          </Link>
        </p>
      </AccountHeading>

      <div className="grid max-w-[46rem] gap-6">
        {photosFailed && <Alert tone="warn">{t("photosFailed")}</Alert>}
        {/* The outcome leads: what was done, and what Radhe Foods wrote. */}
        {issue.resolution && (
          <section
            role="status"
            aria-labelledby="issue-resolution"
            className="grid min-w-0 content-start gap-2.5"
          >
            <h2 id="issue-resolution" className={blockTitle}>
              {t("resolutionTitle")}
            </h2>
            <p className="font-semibold">
              {t(`resolution.${issue.resolution.type}`)}
              {issue.resolution.amount > 0 && (
                <>
                  {" · "}
                  {t("credited", {
                    amount: formatMoney(issue.resolution.amount, locale),
                  })}
                </>
              )}
            </p>
            {issue.resolution.note && (
              <p className="py-0.5 pl-3.5 whitespace-pre-line shadow-[inset_2px_0_0_var(--color-leaf-600)]">
                {issue.resolution.note}
              </p>
            )}
          </section>
        )}
        {issue.status === "rejected" && (
          <Alert tone="warn" title={t("status.rejected")}>
            {issue.history.findLast((entry) => entry.status === "rejected")
              ?.note ?? null}
          </Alert>
        )}

        <Block title={t("itemsTitle")} titleId="issue-items">
          {issue.items.length === 0 ? (
            <p className="text-ink-muted">{t("summaryNone")}</p>
          ) : (
            <ul className="divide-line grid divide-y">
              {issue.items.map((item) => (
                <li
                  key={item.variantId}
                  className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-1 py-2 first:pt-0 last:pb-0"
                >
                  <span className="font-semibold">
                    {t("itemLine", {
                      quantity: item.quantity,
                      name: productTitle(item.name, item.packSize),
                    })}
                  </span>
                  <span className="text-ink-muted text-sm tabular-nums">
                    {formatMoney(item.quantity * item.unitPrice, locale)}
                    {item.refundedQuantity > 0 && (
                      <>
                        {" · "}
                        {t("refundedOf", {
                          refunded: item.refundedQuantity,
                          quantity: item.quantity,
                        })}
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block title={t("descriptionTitle")} titleId="issue-description">
          <ul className="flex flex-wrap gap-1.5">
            {issue.problems.map((problem) => (
              <li key={problem}>
                <Chip tone="mute" dot={false}>
                  {t(`problem.${problem}`)}
                </Chip>
              </li>
            ))}
          </ul>
          <p className="whitespace-pre-line">{issue.description}</p>
        </Block>

        {issue.images.length > 0 && (
          <Block title={t("photosTitle")} titleId="issue-photos">
            <ul className="flex flex-wrap gap-3">
              {issue.images.map((image, index) => (
                <li key={image.id} className="relative">
                  <a href={image.url} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={image.sizes.small.url}
                      alt={t("photoAlt", { index: index + 1 })}
                      className="ring-ink/8 size-24 rounded-sm object-cover ring-1"
                    />
                  </a>
                  {issue.canAddImages && (
                    <button
                      type="button"
                      aria-label={t("photoRemove", { index: index + 1 })}
                      disabled={busy}
                      onClick={() =>
                        void act(() =>
                          api.deleteIssueImage(issue.issueNumber, image.id),
                        )
                      }
                      className="bg-ink/70 hover:bg-ink absolute -top-2 -right-2 grid size-7 place-items-center rounded-full text-white transition-transform duration-150 active:scale-90"
                    >
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </Block>
        )}

        <Block title={t("wishTitle")} titleId="issue-wish">
          <p className="font-semibold">
            {t(`wish.${issue.preferredResolution}`)}
          </p>
        </Block>

        {error !== null && <ErrorAlert error={error} />}
        {issue.canCancel &&
          (confirming ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">
                {t("takeBackConfirm")}
              </span>
              <Button
                variant="outline-danger"
                size="sm"
                loading={busy}
                onClick={() =>
                  void act(() => api.cancelIssue(issue.issueNumber)).then(() =>
                    setConfirming(false),
                  )
                }
              >
                {t("takeBackYes")}
              </Button>
              <Button
                variant="quiet"
                size="sm"
                onClick={() => setConfirming(false)}
              >
                {t("keep")}
              </Button>
            </div>
          ) : (
            <div>
              <Button
                variant="outline-danger"
                size="sm"
                onClick={() => setConfirming(true)}
              >
                {t("takeBack")}
              </Button>
            </div>
          ))}
      </div>
    </div>
  );
}

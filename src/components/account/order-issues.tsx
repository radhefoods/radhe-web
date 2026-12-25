"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { buttonStyles } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import {
  ISSUE_STATUS_TONE,
  orderIssuesQueryKey,
} from "@/features/issues/issues";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { isRetryable } from "@/lib/api/errors";
import type { OrderDetail } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format/dates";
import { Block, rowLink, rows } from "./account-ui";

/**
 * On a delivered order (doc 23): the way to "Report a problem" while the
 * window is open, and the reports made before. Nothing on an API without
 * the route, and nothing while there is neither.
 *
 * A block of the order's page without a box (owner, 2026-12-25: design
 * A01): the reports are rows between hairlines, each the way to its report.
 */
export function OrderIssues({
  order,
  className,
}: {
  order: OrderDetail;
  className?: string;
}) {
  const t = useTranslations("issues");
  const locale = useLocale() as Locale;
  const query = useQuery({
    queryKey: orderIssuesQueryKey(order.orderNumber, locale),
    queryFn: () => api.getOrderIssues(order.orderNumber),
    retry: (failures, error) => failures < 2 && isRetryable(error),
  });
  const issues = query.data;
  if (!issues || (!issues.window.possible && issues.items.length === 0)) {
    return null;
  }
  return (
    <Block
      title={t("orderReportsTitle")}
      titleId="order-issues"
      className={className}
    >
      {issues.items.length > 0 && (
        <ul className={rows}>
          {issues.items.map((issue) => (
            <li key={issue.issueNumber}>
              <div
                className={cn(
                  rowLink,
                  "relative flex min-h-14 flex-wrap items-center gap-x-3.5 gap-y-1.5 py-2.5",
                )}
              >
                <div className="min-w-0 flex-1 basis-44 [overflow-wrap:anywhere]">
                  <Link
                    href={{
                      pathname: "/account/reports/[issueNumber]",
                      params: { issueNumber: issue.issueNumber },
                    }}
                    // The whole row is the link.
                    className="rounded-sm font-bold after:absolute after:inset-0 after:rounded-sm"
                  >
                    {t("number", { issueNumber: issue.issueNumber })}
                  </Link>
                  <p className="text-ink-muted text-sm">
                    {issue.problems.map((p) => t(`problem.${p}`)).join(", ")}
                    {" · "}
                    {formatDate(issue.reportedAt, locale)}
                  </p>
                </div>
                <Chip tone={ISSUE_STATUS_TONE[issue.status]}>
                  {t(`status.${issue.status}`)}
                </Chip>
                <ChevronRight
                  aria-hidden="true"
                  className="text-ink-subtle size-[1.125rem] shrink-0"
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      {issues.window.possible && (
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
          <Link
            href={{
              pathname: "/account/orders/[orderNumber]/report",
              params: { orderNumber: order.orderNumber },
            }}
            className={buttonStyles({ variant: "outline", size: "sm" })}
          >
            {t("reportButton")}
          </Link>
          {issues.window.until && (
            <p className="text-ink-muted text-sm">
              {t("reportUntil", {
                date: formatDate(issues.window.until, locale),
              })}
            </p>
          )}
        </div>
      )}
    </Block>
  );
}

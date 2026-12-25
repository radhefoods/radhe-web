"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Chip } from "@/components/ui/chip";
import { ErrorAlert } from "@/components/ui/error-alert";
import { ISSUE_STATUS_TONE, issuesQueryKey } from "@/features/issues/issues";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format/dates";
import { AccountHeading } from "./account-heading";
import { EmptyNote, rowLink, rows, RowsSkeleton } from "./account-ui";

/**
 * Every problem report of the customer, newest first (doc 23): rows
 * between hairlines, each the way to its report (owner, 2026-12-25: design
 * A01).
 */
export function IssuesList() {
  const t = useTranslations("issues");
  const tAccount = useTranslations("account");
  const locale = useLocale() as Locale;
  const query = useQuery({
    queryKey: issuesQueryKey(locale),
    queryFn: async () => (await api.listIssues()).items,
    staleTime: 0,
  });
  const issues = query.data;

  return (
    <div className="grid gap-5">
      <AccountHeading
        title={t("listTitle")}
        section={tAccount("nav.reports")}
        intro={t("listIntro")}
      />
      {query.error && !issues ? (
        <ErrorAlert
          error={query.error}
          title={tAccount("loadError")}
          onRetry={() => void query.refetch()}
        />
      ) : !issues ? (
        <RowsSkeleton />
      ) : issues.length === 0 ? (
        <EmptyNote>{t("empty")}</EmptyNote>
      ) : (
        <ul className={rows}>
          {issues.map((issue) => (
            <li key={issue.issueNumber}>
              <article
                className={cn(
                  rowLink,
                  "relative flex min-h-14 flex-wrap items-center gap-x-3.5 gap-y-1.5 py-3",
                )}
              >
                <div className="min-w-0 flex-1 basis-56 [overflow-wrap:anywhere]">
                  <h2 className="font-bold">
                    <Link
                      href={{
                        pathname: "/account/reports/[issueNumber]",
                        params: { issueNumber: issue.issueNumber },
                      }}
                      // The whole row is the link.
                      className="rounded-sm after:absolute after:inset-0 after:rounded-sm"
                    >
                      {t("number", { issueNumber: issue.issueNumber })}
                    </Link>
                  </h2>
                  <p className="text-ink-muted text-sm">
                    {t("forOrder", { orderNumber: issue.orderNumber })}
                    {" · "}
                    {t("reportedOn", {
                      date: formatDate(issue.reportedAt, locale),
                    })}
                  </p>
                  <p className="text-sm">
                    {issue.problems.map((p) => t(`problem.${p}`)).join(", ")}
                    {issue.items.length > 0 && (
                      <span className="text-ink-muted">
                        {" · "}
                        {t("itemCount", { count: issue.items.length })}
                      </span>
                    )}
                  </p>
                </div>
                <Chip tone={ISSUE_STATUS_TONE[issue.status]}>
                  {t(`status.${issue.status}`)}
                </Chip>
                <ChevronRight
                  aria-hidden="true"
                  className="text-ink-subtle size-[1.125rem] shrink-0 max-sm:hidden"
                />
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

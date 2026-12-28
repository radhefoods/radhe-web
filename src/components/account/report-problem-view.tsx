"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Clock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ErrorAlert } from "@/components/ui/error-alert";
import { controlStyles } from "@/components/ui/field";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ISSUE_PROBLEMS,
  ISSUE_STATUS_TONE,
  ISSUE_TEXT_MAX,
  ISSUE_TEXT_MIN,
  ISSUE_WISHES,
  daysLeft,
  issueQueryKey,
  issueValue,
  issuesQueryKey,
  orderIssuesQueryKey,
} from "@/features/issues/issues";
import { OVERVIEW_QUERY_KEY } from "@/features/account/overview";
import { orderQueryKey } from "@/features/orders/orders";
import { Link, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import type {
  Id,
  IssueProblem,
  IssueResolutionType,
  OrderItem,
} from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format/dates";
import { formatMoney } from "@/lib/format/money";
import {
  formatPackSize,
  formatProductName,
  productImageAlt,
  productTitle,
} from "@/lib/format/product-name";
import { AccountHeading, BackLink } from "./account-heading";
import {
  Block,
  RowsSkeleton,
  Thumb,
  rowLink,
  rows as hairlineRows,
  sectionTitle,
} from "./account-ui";
import { PhotoPicker } from "./photo-picker";

/** A numbered step: its number on the leaf tint, its question, a hint. */
function Step({
  number,
  title,
  hint,
  children,
}: {
  number: number;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`report-step-${number}`}
      className="grid min-w-0 gap-2.5"
    >
      <h2
        id={`report-step-${number}`}
        className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[1.0625rem] font-bold"
      >
        <span
          aria-hidden="true"
          className="bg-leaf-50 text-leaf-700 grid size-[1.625rem] shrink-0 place-items-center rounded-full text-[0.8125rem] tabular-nums"
        >
          {number}
        </span>
        {title}
        {hint && (
          <span className="text-ink-muted basis-full text-[0.9375rem] font-normal">
            {hint}
          </span>
        )}
      </h2>
      {children}
    </section>
  );
}

/**
 * "Report a problem" (doc 23): the days left to report, four numbered
 * steps (the items with how many units, the problems, the text with the
 * photos, the wish), a summary with the button beside them on wide
 * screens, and the reports made before. The report is created first, then
 * the photos go up; a failed upload still shows the report, with a note
 * that photos can be added there.
 *
 * Drawn after design A01 (owner, 2026-12-25): the steps stand on the page
 * without boxes, the items are rows between hairlines and a ticked one
 * lies on the leaf tint, a problem is a pill that takes one leaf border
 * when chosen, the wishes are plain rows, and the summary is the one pane
 * of glass of the page, because it stays in view while the form scrolls.
 */
export function ReportProblemView({ orderNumber }: { orderNumber: string }) {
  const t = useTranslations("issues");
  const tAccount = useTranslations("account");
  const tProduct = useTranslations("product");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const client = useQueryClient();
  const orderQuery = useQuery({
    queryKey: orderQueryKey(orderNumber, locale),
    queryFn: async () => (await api.getOrder(orderNumber)).order,
  });
  const issuesQuery = useQuery({
    queryKey: orderIssuesQueryKey(orderNumber, locale),
    queryFn: () => api.getOrderIssues(orderNumber),
    staleTime: 0,
  });

  const [quantities, setQuantities] = useState<Record<Id, number>>({});
  const [problems, setProblems] = useState<IssueProblem[]>([]);
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [wish, setWish] = useState<IssueResolutionType>("refund");
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // The moment the page opened: the days left are counted from it.
  const [now] = useState(() => Date.now());

  const order = orderQuery.data;
  const issues = issuesQuery.data;
  const orderHref = {
    pathname: "/account/orders/[orderNumber]" as const,
    params: { orderNumber },
  };
  const back = <BackLink href={orderHref}>{t("back")}</BackLink>;

  const loadError = orderQuery.error ?? issuesQuery.error;
  if (loadError && (!order || !issues)) {
    return (
      <div className="grid gap-4">
        {back}
        <ErrorAlert error={loadError} title={tAccount("loadError")} />
      </div>
    );
  }
  if (!order || !issues) {
    return (
      <div className="grid gap-5" aria-hidden="true">
        <Skeleton className="h-9 w-72 max-w-full rounded-sm" />
        <RowsSkeleton />
      </div>
    );
  }

  const rows = order.items
    .map((item) => ({
      item,
      available:
        issues.reportable.find((row) => row.variantId === item.variantId)
          ?.available ?? 0,
    }))
    .filter((row) => row.available > 0);
  const chosen = rows
    .filter((row) => (quantities[row.item.variantId] ?? 0) > 0)
    .map((row) => ({
      ...row,
      quantity: quantities[row.item.variantId],
    }));
  const value = issueValue(
    chosen.map(({ item, quantity }) => ({
      quantity,
      unitPrice: item.unitPrice,
    })),
  );
  const textOk = description.trim().length >= ISSUE_TEXT_MIN;
  const days = issues.window.until ? daysLeft(issues.window.until, now) : null;

  function setQuantity(item: OrderItem, quantity: number) {
    setQuantities((current) => ({ ...current, [item.variantId]: quantity }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setAttempted(true);
    if (problems.length === 0 || !textOk) return;
    setBusy(true);
    setError(null);
    let issueNumber: string;
    try {
      const { issue } = await api.createIssue(orderNumber, {
        ...(chosen.length > 0 && {
          items: chosen.map(({ item, quantity }) => ({
            variantId: item.variantId,
            quantity,
          })),
        }),
        problems,
        description: description.trim(),
        preferredResolution: wish,
        locale,
      });
      issueNumber = issue.issueNumber;
      client.setQueryData(issueQueryKey(issueNumber, locale), issue);
    } catch (caught) {
      setError(caught);
      setBusy(false);
      void issuesQuery.refetch();
      return;
    }
    // The report exists: the photos follow, and a failure of theirs is
    // said on the report's page rather than lost.
    let photosFailed = false;
    if (files.length > 0) {
      try {
        const { issue } = await api.uploadIssueImages(issueNumber, files);
        client.setQueryData(issueQueryKey(issueNumber, locale), issue);
      } catch {
        photosFailed = true;
      }
    }
    void client.invalidateQueries({
      queryKey: orderIssuesQueryKey(orderNumber, locale),
    });
    void client.invalidateQueries({ queryKey: issuesQueryKey(locale) });
    void client.invalidateQueries({ queryKey: OVERVIEW_QUERY_KEY });
    router.replace({
      pathname: "/account/reports/[issueNumber]",
      params: { issueNumber },
      ...(photosFailed && { query: { photos: "failed" } }),
    });
  }

  if (!issues.window.possible) {
    return (
      <div className="grid gap-4">
        <AccountHeading back={back} title={t("reportTitle")} />
        <Alert tone="info">
          {issues.window.until && Date.parse(issues.window.until) < now
            ? t("windowClosed")
            : t("notPossible")}
        </Alert>
      </div>
    );
  }

  return (
    <form method="post" onSubmit={submit} noValidate className="grid gap-5">
      <AccountHeading
        back={back}
        title={t("reportTitle")}
        intro={t("reportIntro")}
        aside={
          days !== null && (
            <Chip tone="leaf">
              <Clock aria-hidden="true" className="size-3.5" />
              {t("daysLeft", { days })}
            </Chip>
          )
        }
      />

      <div className="grid items-start gap-x-12 gap-y-8 @[56.25rem]:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 gap-8">
          <Step number={1} title={t("step1")} hint={t("step1Hint")}>
            <ul className={hairlineRows}>
              {rows.map(({ item, available }) => {
                const quantity = quantities[item.variantId] ?? 0;
                const active = quantity > 0;
                const name = productTitle(item.name, item.packSize);
                return (
                  <li
                    key={item.variantId}
                    className={cn(
                      "ease-glass flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 transition-[background-color,border-color,box-shadow] duration-200",
                      // Ticked: the row lies on the leaf tint, a little past
                      // its text, and covers the hairlines around it.
                      active &&
                        "bg-leaf-50 relative rounded-[4px] border-transparent shadow-[0_0_0_0.5rem_var(--color-leaf-50)]",
                    )}
                  >
                    <label className="flex min-h-11 min-w-0 flex-1 basis-44 cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        className="accent-leaf-600 size-5 shrink-0"
                        checked={active}
                        aria-label={name}
                        onChange={(event) =>
                          setQuantity(item, event.target.checked ? 1 : 0)
                        }
                      />
                      <Thumb src={item.imageUrl} alt={productImageAlt(item)} />
                      <span className="flex min-w-0 flex-col [overflow-wrap:anywhere]">
                        <span className="font-bold">
                          {formatProductName(item.name)}
                        </span>
                        <span className="text-ink-muted text-sm tabular-nums">
                          {formatPackSize(item.packSize)} ·{" "}
                          {formatMoney(item.unitPrice, locale)}
                        </span>
                      </span>
                    </label>
                    {/* On a phone the counter takes a line of its own. */}
                    <div className="flex w-full items-center justify-end gap-2 text-sm sm:w-auto">
                      {active ? (
                        <>
                          <span className="text-ink-muted">
                            {t("affected")}
                          </span>
                          <QuantityStepper
                            value={quantity}
                            min={1}
                            max={available}
                            removeAtMin={false}
                            look="field"
                            className="w-28"
                            onChange={(next) => setQuantity(item, next)}
                            labels={{
                              quantity: t("affectedNamed", { name }),
                              increase: tProduct("increase"),
                              decrease: tProduct("decrease"),
                              remove: tProduct("decrease"),
                            }}
                          />
                          <span className="text-ink-muted tabular-nums">
                            {t("of", { available })}
                          </span>
                        </>
                      ) : (
                        <span className="text-ink-muted tabular-nums">
                          {t("quantity", { count: available })}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Step>

          <Step number={2} title={t("step2")} hint={t("step2Hint")}>
            <ul className="flex flex-wrap gap-2">
              {ISSUE_PROBLEMS.map((problem) => {
                const active = problems.includes(problem);
                return (
                  <li key={problem}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setProblems((current) =>
                          active
                            ? current.filter((entry) => entry !== problem)
                            : [...current, problem],
                        )
                      }
                      className={cn(
                        "ease-glass inline-flex min-h-11 items-center rounded-full border-[1.5px] px-4 font-semibold transition-[background-color,border-color,color] duration-200",
                        // Chosen: one leaf border and the leaf tint, no ring.
                        active
                          ? "border-leaf-600 bg-leaf-50 text-leaf-700"
                          : "border-line-strong hover:bg-ink/5",
                      )}
                    >
                      {t(`problem.${problem}`)}
                    </button>
                  </li>
                );
              })}
            </ul>
            {attempted && problems.length === 0 && (
              <p role="alert" className="text-sm font-semibold text-red-800">
                {t("problemMissing")}
              </p>
            )}
          </Step>

          <Step number={3} title={t("step3")}>
            <div className="grid gap-3.5">
              <div className="grid gap-1.5">
                <label htmlFor="report-description" className="sr-only">
                  {t("step3")}
                </label>
                <textarea
                  id="report-description"
                  rows={4}
                  maxLength={ISSUE_TEXT_MAX}
                  value={description}
                  aria-invalid={attempted && !textOk ? true : undefined}
                  aria-describedby="report-description-hint"
                  onChange={(event) => setDescription(event.target.value)}
                  className={cn(controlStyles, "py-3")}
                />
                <p
                  id="report-description-hint"
                  className={cn(
                    "flex justify-between gap-4 text-[0.8125rem]",
                    attempted && !textOk
                      ? "font-semibold text-red-800"
                      : "text-ink-muted",
                  )}
                >
                  {attempted && !textOk ? (
                    <span role="alert">{t("descriptionTooShort")}</span>
                  ) : (
                    <span>{t("descriptionHint")}</span>
                  )}
                  <span className="shrink-0 tabular-nums">
                    {description.length} / {ISSUE_TEXT_MAX}
                  </span>
                </p>
              </div>
              <PhotoPicker
                id="report-photos"
                files={files}
                onChange={setFiles}
              />
            </div>
          </Step>

          <Step number={4} title={t("step4")}>
            <fieldset>
              <legend className="sr-only">{t("step4")}</legend>
              <ul className="grid gap-0.5">
                {ISSUE_WISHES.map((option) => (
                  <li key={option}>
                    <label className="flex min-h-11 cursor-pointer items-start gap-2.5 py-2.5">
                      <input
                        type="radio"
                        name="report-wish"
                        value={option}
                        checked={wish === option}
                        onChange={() => setWish(option)}
                        className="accent-leaf-600 mt-px size-5 shrink-0"
                      />
                      <span className="flex flex-col">
                        <span className="font-bold">{t(`wish.${option}`)}</span>
                        <span className="text-ink-muted text-sm">
                          {t(`wishHint.${option}`)}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          </Step>
        </div>

        <div className="@[56.25rem]:top-header grid min-w-0 gap-7 @[56.25rem]:sticky">
          <section
            aria-labelledby="report-summary"
            className="glass grid content-start gap-3 rounded-lg p-5"
          >
            <div>
              <h2 id="report-summary" className={sectionTitle}>
                {t("summaryTitle", { orderNumber })}
              </h2>
              {order.delivery.deliveredAt && (
                <p className="text-ink-muted text-sm">
                  {t("summaryDelivered", {
                    date: formatDate(order.delivery.deliveredAt, locale),
                    city: order.deliveryAddress.city,
                  })}
                </p>
              )}
            </div>
            <dl className="grid gap-2">
              <div>
                <dt className="text-ink-muted text-sm">{t("summaryItems")}</dt>
                <dd className="font-semibold [overflow-wrap:anywhere]">
                  {chosen.length === 0
                    ? t("summaryNone")
                    : chosen
                        .map(
                          ({ item, quantity }) =>
                            `${quantity} × ${formatProductName(item.name)}`,
                        )
                        .join(", ")}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted text-sm">
                  {t("summaryProblems")}
                </dt>
                <dd className="font-semibold">
                  {problems.length === 0
                    ? "–"
                    : problems.map((p) => t(`problem.${p}`)).join(", ")}
                </dd>
              </div>
              {chosen.length > 0 && (
                <div>
                  <dt className="text-ink-muted text-sm">
                    {t("summaryValue")}
                  </dt>
                  <dd className="font-semibold tabular-nums">
                    {formatMoney(value, locale)}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-ink-muted text-sm">{t("summaryWish")}</dt>
                <dd className="font-semibold">{t(`wish.${wish}`)}</dd>
              </div>
            </dl>
            {error !== null && <ErrorAlert error={error} />}
            <Button type="submit" block loading={busy}>
              {t("submit")}
              {!busy && <ArrowRight aria-hidden="true" className="size-4" />}
            </Button>
            <p className="text-ink-muted text-[0.8125rem]">{t("submitNote")}</p>
          </section>

          {issues.items.length > 0 && (
            <Block title={t("previous")} titleId="report-previous">
              <ul className={hairlineRows}>
                {issues.items.map((issue) => (
                  <li key={issue.issueNumber}>
                    <Link
                      href={{
                        pathname: "/account/reports/[issueNumber]",
                        params: { issueNumber: issue.issueNumber },
                      }}
                      className={cn(
                        rowLink,
                        "flex flex-wrap items-center justify-between gap-2 py-2.5",
                      )}
                    >
                      <span className="flex min-w-0 flex-col [overflow-wrap:anywhere]">
                        <span className="font-semibold">
                          {issue.issueNumber}
                        </span>
                        <span className="text-ink-muted text-sm">
                          {issue.problems
                            .map((p) => t(`problem.${p}`))
                            .join(", ")}
                          {" · "}
                          {formatDate(issue.reportedAt, locale)}
                        </span>
                      </span>
                      <Chip tone={ISSUE_STATUS_TONE[issue.status]}>
                        {t(`status.${issue.status}`)}
                      </Chip>
                    </Link>
                  </li>
                ))}
              </ul>
            </Block>
          )}
        </div>
      </div>
    </form>
  );
}

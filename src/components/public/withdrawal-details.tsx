"use client";

import { useLocale, useTranslations } from "next-intl";
import { Chip, type ChipTone } from "@/components/ui/chip";
import type { Locale } from "@/i18n/routing";
import type { Withdrawal, WithdrawalStatus } from "@/lib/api/types";
import { formatDate, formatDateTime, formatDay } from "@/lib/format/dates";

const TONE: Record<WithdrawalStatus, ChipTone> = {
  received: "wheat",
  accepted: "leaf",
  rejected: "red",
  completed: "green",
};

/**
 * One declaration of a withdrawal as the API answers it (doc 31): what
 * was declared and when, where it stands in words, and for a decided one
 * what follows. Shown on the status page behind the link of the emails
 * and, for each declaration of an order, on the page of that order.
 *
 * Every date, number and note is the API's; the page adds no deadline of
 * its own. A status is always said in words: the colour of its chip only
 * goes with them.
 *
 * @param declared whether to show what was declared (name, order, goods):
 *   the page of an order names its order already
 */
export function WithdrawalDetails({
  withdrawal,
  declared = true,
}: {
  withdrawal: Withdrawal;
  declared?: boolean;
}) {
  const t = useTranslations("withdrawalStatus");
  const locale = useLocale() as Locale;
  const {
    status,
    settlement,
    reason,
    note,
    returnDueOn,
    refundDueOn,
    decidedAt,
    completedAt,
  } = withdrawal;
  const accepted = status === "accepted" || status === "completed";
  const term = "text-ink-muted text-sm";

  return (
    <div className="grid min-w-0 gap-4" data-withdrawal={status}>
      <div className="grid justify-items-start gap-1.5">
        <Chip tone={TONE[status]}>{t(`status.${status}`)}</Chip>
        <p className={term}>
          {t("receivedOn", {
            date: formatDateTime(withdrawal.receivedAt, locale),
          })}
          {decidedAt && (
            <>
              {" · "}
              {t("decidedOn", { date: formatDate(decidedAt, locale) })}
            </>
          )}
          {completedAt && (
            <>
              {" · "}
              {t("completedOn", { date: formatDate(completedAt, locale) })}
            </>
          )}
        </p>
      </div>

      {declared && (
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
          <dt className={term}>{t("name")}</dt>
          <dd className="min-w-0 break-words">{withdrawal.name}</dd>
          <dt className={term}>{t("orderNumber")}</dt>
          <dd className="min-w-0 break-words">{withdrawal.orderNumber}</dd>
          <dt className={term}>{t("goods")}</dt>
          <dd className="min-w-0 break-words whitespace-pre-line">
            {withdrawal.items ?? t("wholeOrder")}
          </dd>
        </dl>
      )}
      {!declared && withdrawal.items && (
        <p className="min-w-0 break-words whitespace-pre-line">
          <span className={term}>{t("goods")}: </span>
          {withdrawal.items}
        </p>
      )}

      {accepted && (settlement || refundDueOn) && (
        <div className="grid gap-1">
          <p className="font-bold">{t("nextTitle")}</p>
          {settlement === "order_cancelled" && (
            <p>{t("settlement.order_cancelled")}</p>
          )}
          {settlement === "return" && (
            <p>
              {returnDueOn
                ? t("settlement.return", {
                    date: formatDay(returnDueOn, locale),
                  })
                : t("settlement.returnOpen")}
            </p>
          )}
          {settlement === "return" && withdrawal.return && (
            <p>
              {t("returnNumber", {
                returnNumber: withdrawal.return.returnNumber,
              })}
            </p>
          )}
          {settlement === "manual" && <p>{t("settlement.manual")}</p>}
          {refundDueOn && (
            <p>{t("refundBy", { date: formatDay(refundDueOn, locale) })}</p>
          )}
        </div>
      )}

      {status === "rejected" && reason && (
        <p>
          <span className="font-bold">{t("reasonTitle")}:</span>{" "}
          {t(`reason.${reason}`)}
        </p>
      )}

      {note && (
        <p className="py-0.5 pl-3.5 whitespace-pre-line shadow-[inset_2px_0_0_var(--color-leaf-600)]">
          <span className="font-bold">{t("note")}:</span> {note}
        </p>
      )}
    </div>
  );
}

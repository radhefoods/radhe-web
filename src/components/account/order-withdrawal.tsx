"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import { WithdrawalDetails } from "@/components/public/withdrawal-details";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { controlStyles } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { orderWithdrawalsQueryKey } from "@/features/orders/orders";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { useErrorText } from "@/lib/api/error-text";
import { isRetryable } from "@/lib/api/errors";
import type {
  IsoDateTime,
  LegalVersionRef,
  OrderDetail,
  OrderWithdrawals,
} from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDateTime, formatDay } from "@/lib/format/dates";
import { LEGAL_HREF, isLegalType } from "@/lib/legal/pages";
import { Block, textLink } from "./account-ui";

// --- The legal texts of an order ---------------------------------------------

/**
 * The legal pages that were removed and that an old order may still name
 * (store-api.md 40, 2027-01-01). The names they had on this page stay in
 * the texts for such an order; there is no page to link them to.
 */
const REMOVED_LEGAL_TYPES = ["shipping", "refund"] as const;
type RemovedLegalType = (typeof REMOVED_LEGAL_TYPES)[number];

const isRemoved = (type: string): type is RemovedLegalType =>
  (REMOVED_LEGAL_TYPES as readonly string[]).includes(type);

function LegalVersionList({
  label,
  versions,
}: {
  label: string;
  versions: LegalVersionRef[];
}) {
  const t = useTranslations("orders.legalTexts");
  if (versions.length === 0) return null;
  return (
    <div className="grid gap-0.5">
      <p className="text-ink-muted">{label}</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {versions.map(({ type, version }) => (
          <li key={type}>
            {isLegalType(type) ? (
              <Link
                href={{ pathname: LEGAL_HREF[type], query: { version } }}
                className={textLink}
              >
                {t(`names.${type}`)}
              </Link>
            ) : (
              // A page that was removed: its name, and nothing to open.
              isRemoved(type) && t(`names.${type}`)
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The legal texts an order was placed under (doc 9.2, `acceptedTerms`):
 * the two the customer accepted at the checkout, and the other pages in
 * the versions that were in force at that moment. Each is named by its
 * title alone (owner, 2026-12-28: no version numbers on the page) and
 * links to its legal page with `?version=N`, which shows the text as it
 * was on that day. An
 * order of before 2026-12-26 has no second list. A page that was removed
 * since (the shipping information, the refund policy; 2027-01-01) is
 * named as plain text, without a link: there is no page to show it. Any
 * other type this shop has neither a page nor a name for is left out, and
 * the page never fails on one.
 */
export function OrderLegalTexts({ order }: { order: OrderDetail }) {
  const t = useTranslations("orders.legalTexts");
  const known = (versions: LegalVersionRef[] | undefined) =>
    (versions ?? []).filter(({ type }) => isLegalType(type) || isRemoved(type));
  const accepted = known(order.acceptedTerms.documents);
  const applicable = known(order.acceptedTerms.applicable);
  if (accepted.length === 0 && applicable.length === 0) return null;
  return (
    <section
      aria-labelledby="order-legal-texts"
      className="grid gap-1.5 text-[0.8125rem]"
    >
      <h2 id="order-legal-texts" className="font-bold">
        {t("title")}
      </h2>
      <LegalVersionList label={t("accepted")} versions={accepted} />
      <LegalVersionList label={t("applicable")} versions={applicable} />
    </section>
  );
}

// --- Withdrawing from the contract -------------------------------------------

/**
 * The withdrawal from the contract of an order, for the signed-in
 * customer (doc 31): until when it can be declared, the button that
 * declares it after one more step, and the declarations of the order
 * with where they stand.
 *
 * The period is the API's (`period`), a help and no verdict: the button
 * stays after its end, because the shop decides whether a declaration
 * holds. It goes only for a cancelled order and while a declaration
 * waits for its answer or was accepted, as the API asks. The second step
 * sends `confirm: true` with the goods the customer may name; there is no
 * field for a reason.
 *
 * @param cancelled whether the order is cancelled, as the page knows it
 */
export function OrderWithdrawal({
  order,
  cancelled,
}: {
  order: OrderDetail;
  cancelled: boolean;
}) {
  const t = useTranslations("orders.withdrawal");
  const tCommon = useTranslations("common");
  const errorText = useErrorText();
  const locale = useLocale() as Locale;
  const client = useQueryClient();
  const { orderNumber } = order;
  const queryKey = orderWithdrawalsQueryKey(orderNumber);
  const query = useQuery({
    queryKey,
    queryFn: () => api.getOrderWithdrawals(orderNumber),
    retry: (failures, error) => failures < 2 && isRetryable(error),
  });

  const [open, setOpen] = useState(false);
  const [goods, setGoods] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  /** The moment the API received a declaration sent from this page. */
  const [receivedAt, setReceivedAt] = useState<IsoDateTime | null>(null);
  const receipt = useRef<HTMLDivElement>(null);

  async function declare(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const items = goods.trim();
      const answer = await api.withdrawFromOrder(orderNumber, {
        confirm: true,
        ...(items !== "" && { items }),
        locale,
      });
      client.setQueryData<OrderWithdrawals>(queryKey, {
        period: answer.period,
        items: answer.items,
      });
      setReceivedAt(answer.receivedAt);
      setGoods("");
      setOpen(false);
    } catch (caught) {
      setFailure(caught);
    } finally {
      setBusy(false);
    }
  }

  // The API could not be asked: the way to declare a withdrawal stays
  // open, by the page of the footer.
  if (query.isError) {
    return (
      <Block title={t("title")} titleId="order-withdrawal">
        <p>
          <Link href="/withdraw-from-contract" className={textLink}>
            {t("button")}
          </Link>
        </p>
      </Block>
    );
  }
  if (!query.data) return null;

  const { period, items } = query.data;
  const canDeclare =
    !cancelled &&
    !items.some(({ status }) => status === "received" || status === "accepted");
  const periodLine = !canDeclare
    ? null
    : period.running
      ? period.endsOn
        ? t("until", { date: formatDay(period.endsOn, locale) })
        : t("beforeDelivery")
      : period.endsOn
        ? t("ended", { date: formatDay(period.endsOn, locale) })
        : null;
  if (!canDeclare && items.length === 0 && receivedAt === null) return null;

  return (
    <Block title={t("title")} titleId="order-withdrawal">
      {/* The answer to the button: it takes the focus when the step
          closes, so it is read, and the keyboard goes on from it. */}
      {receivedAt !== null && (
        <div ref={receipt} tabIndex={-1} className="rounded-lg">
          <Alert tone="good">
            <p data-withdrawal-received>
              {t("received", { date: formatDateTime(receivedAt, locale) })}
            </p>
          </Alert>
        </div>
      )}
      {periodLine && <p>{periodLine}</p>}
      {canDeclare && (
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setFailure(null);
              setOpen(true);
            }}
          >
            {t("button")}
          </Button>
        </div>
      )}
      {items.length > 0 && (
        <div className="grid gap-2">
          <h3 className="text-ink-muted text-sm font-bold">
            {t("declarations")}
          </h3>
          <ul className="divide-line divide-y">
            {items.map((withdrawal) => (
              <li
                key={withdrawal.receivedAt}
                className="py-3 first:pt-0 last:pb-0"
              >
                <WithdrawalDetails withdrawal={withdrawal} declared={false} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!busy) setOpen(next);
        }}
        title={t("sheetTitle", { orderNumber })}
        closeLabel={tCommon("close")}
        // After a declaration the button is gone and its receipt takes
        // the focus; without one the focus goes back to the button.
        returnFocusTo={receipt}
      >
        <form method="post" onSubmit={declare} className="flex flex-col gap-5">
          <p className="text-ink-muted">{t("sheetText")}</p>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="order-withdrawal-goods"
              className="text-sm font-bold"
            >
              {t("goods")}
            </label>
            <textarea
              id="order-withdrawal-goods"
              rows={3}
              maxLength={2000}
              value={goods}
              onChange={(event) => setGoods(event.target.value)}
              aria-describedby="order-withdrawal-goods-hint"
              className={cn(controlStyles, "py-3")}
            />
            <p
              id="order-withdrawal-goods-hint"
              className="text-ink-muted text-sm"
            >
              {t("goodsHint")}
            </p>
          </div>
          {failure !== null && (
            <Alert tone="bad" title={t("notReceivedTitle")}>
              <p>{t("notReceivedText")}</p>
              <p>{errorText(failure)}</p>
            </Alert>
          )}
          <div className="flex flex-col gap-3">
            <Button type="submit" block loading={busy}>
              {t("confirm")}
            </Button>
            <Button
              variant="outline"
              block
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              {t("keep")}
            </Button>
          </div>
        </form>
      </Sheet>
    </Block>
  );
}

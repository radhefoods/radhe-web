"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, type FormEvent } from "react";
import { BillTotals } from "@/components/cart/bill-summary";
import { DiscountTag } from "@/components/cart/discount-tag";
import { Alert } from "@/components/ui/alert";
import { Button, buttonStyles } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ErrorAlert } from "@/components/ui/error-alert";
import { controlStyles } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { orderCalls, type OrderAccess } from "@/features/orders/order-access";
import {
  RETURN_STATUS_TONE,
  buildTimeline,
  orderDocumentsQueryKey,
  orderPaymentQueryKey,
  orderQueryKey,
  orderReturnsQueryKey,
  ordersQueryKey,
  type TimelineStep,
} from "@/features/orders/orders";
import { useSession } from "@/features/session/session";
import { Link, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { OVERVIEW_QUERY_KEY } from "@/features/account/overview";
import { hasErrorCode, isRetryable } from "@/lib/api/errors";
import type {
  CustomerCancellationReason,
  OrderDetail,
  ReturnRequest,
} from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format/dates";
import { formatMoney } from "@/lib/format/money";
import { formatWeight } from "@/lib/format/weight";
import { OrderAddresses } from "./order-addresses";
import { DocumentRow, OrderStatusChips } from "./order-bits";
import { OrderIssues } from "./order-issues";
import { OrderReview } from "./order-review";
import { OrderLegalTexts, OrderWithdrawal } from "./order-withdrawal";
import {
  formatPackSize,
  formatProductName,
  productImageAlt,
  productTitle,
} from "@/lib/format/product-name";
import {
  PaymentOutcome,
  PaymentPanel,
  usePaymentState,
  type PaymentReturn,
} from "./order-payment";
import { AccountHeading, BackLink } from "./account-heading";
import { Block, RowsSkeleton, Thumb, rows, sectionTitle } from "./account-ui";

/*
 * The page of one order (owner, 2026-12-25: design A01 "Hairline Sidebar"
 * of the Account area lab). Nothing of it stands in a box: every part is a
 * headline with what belongs to it, lists are rows between hairlines.
 *
 * With room (53.75 rem of the page's column, which is the container: the
 * frame of the account gives it, and the guest's page brings its own) the
 * parts stand in two columns: where the order is, what is in it, where it
 * goes and what can be done about it on the left; the payment, the bill,
 * the documents and the cancelling on the right, where they stay in view.
 * With less room they stand in one column in that order; a payment that
 * still waits comes first.
 */

/** A line the shop wrote: its answer to a return. */
const quote = "py-0.5 pl-3.5 shadow-[inset_2px_0_0_var(--color-leaf-600)]";

// --- Progress ----------------------------------------------------------------

function Timeline({
  order,
  deliveryEstimate,
}: {
  order: OrderDetail;
  deliveryEstimate: string | null;
}) {
  const t = useTranslations("orders");
  const locale = useLocale() as Locale;
  const steps = buildTimeline(order);

  const textOf = (step: TimelineStep): string | null => {
    const { delivery, cancellation } = order;
    switch (step.key) {
      case "payment":
        if (step.state === "done") return t("timeline.paymentDone");
        if (step.state === "problem") return t("timeline.paymentFailed");
        if (step.state === "current") return t("timeline.paymentWaiting");
        return order.status === "cancelled" ? t("timeline.paymentNone") : null;
      case "confirmed":
        return step.state === "current" ? t("timeline.confirmedText") : null;
      case "processing":
        return step.state === "current" ? t("timeline.processingText") : null;
      case "dispatched":
        return step.state === "todo" ? null : t(`method.${delivery.method}`);
      case "delivered":
        return step.state === "todo" && deliveryEstimate
          ? `${t("estimated")}: ${deliveryEstimate}`
          : null;
      case "cancelled":
        if (!cancellation) return null;
        if (
          cancellation.reason === "sold_out" ||
          cancellation.reason === "payment_not_completed"
        ) {
          return t(`cancelledReason.${cancellation.reason}`);
        }
        return t(`cancelledBy.${cancellation.by}`);
      default:
        return null;
    }
  };

  return (
    <ol className="grid">
      {steps.map((step, index) => {
        const last = index === steps.length - 1;
        const text = textOf(step);
        return (
          <li
            key={step.key}
            className="relative grid grid-cols-[1.375rem_minmax(0,1fr)] gap-3 pb-4 last:pb-0"
          >
            {/* The line to the next step: leaf once this one is done. */}
            {!last && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-[1.375rem] -bottom-0.5 left-2.5 w-0.5",
                  step.state === "done" ? "bg-leaf-600" : "bg-line-strong",
                )}
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                "relative grid size-[1.375rem] place-items-center rounded-full",
                step.state === "done" && "bg-leaf-600 text-white",
                // The current step: a leaf circle with a dot and a halo.
                step.state === "current" &&
                  "bg-canvas shadow-[inset_0_0_0_2px_var(--color-leaf-600),0_0_0_5px_var(--color-leaf-50)]",
                step.state === "todo" &&
                  "bg-canvas shadow-[inset_0_0_0_2px_var(--color-line-strong)]",
                step.state === "problem" && "bg-red-600 text-white",
              )}
            >
              {step.state === "done" && (
                <Check className="size-3.5" strokeWidth={3} />
              )}
              {step.state === "current" && (
                <span className="bg-leaf-600 size-2 rounded-full" />
              )}
              {step.state === "problem" && (
                <X className="size-3.5" strokeWidth={3} />
              )}
            </span>
            <div className="min-w-0">
              <p
                className={cn(
                  "leading-snug",
                  step.state === "todo"
                    ? "text-ink-muted font-semibold"
                    : "font-bold",
                  step.state === "problem" && "text-red-600",
                )}
                aria-current={step.state === "current" ? "step" : undefined}
              >
                {t(`timeline.${step.key}`)}
              </p>
              {step.at && (
                <p className="text-ink-muted text-sm">
                  {formatDate(step.at, locale)}
                </p>
              )}
              {text && <p className="text-ink-muted text-sm">{text}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// --- Cancelling --------------------------------------------------------------

const CANCEL_REASONS: CustomerCancellationReason[] = [
  "changed_mind",
  "ordered_by_mistake",
  "wrong_items",
  "delivery_too_late",
  "other",
];

function CancelOrder({
  order,
  access,
  onCancelled,
}: {
  order: OrderDetail;
  access: OrderAccess;
  onCancelled: (order: OrderDetail) => void;
}) {
  const t = useTranslations("orders.cancel");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [reason, setReason] =
    useState<CustomerCancellationReason>("changed_mind");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const paid = order.payment.paidAmount > 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await orderCalls(access).cancel(order.orderNumber, {
        reason,
        text: text.trim() || undefined,
      });
      setOpen(false);
      onCancelled(result.order);
    } catch (caught) {
      setError(caught);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      title={t("title", { orderNumber: order.orderNumber })}
      closeLabel={tCommon("close")}
      trigger={<Button variant="outline-danger">{t("button")}</Button>}
    >
      <form method="post" onSubmit={submit} className="flex flex-col gap-5">
        <p className="text-ink-muted">
          {paid ? t("introPaid") : t("introUnpaid")}
        </p>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-bold">{t("reason")}</legend>
          {CANCEL_REASONS.map((value) => (
            <label key={value} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="cancel-reason"
                className="accent-leaf-600 size-5"
                checked={reason === value}
                onChange={() => setReason(value)}
              />
              {t(`reasons.${value}`)}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cancel-text" className="text-sm font-bold">
            {t("text")}
          </label>
          <textarea
            id="cancel-text"
            rows={3}
            maxLength={1000}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className={cn(controlStyles, "py-3")}
          />
        </div>
        {error !== null && <ErrorAlert error={error} />}
        <div className="flex flex-col gap-3">
          <Button type="submit" variant="outline-danger" block loading={busy}>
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
  );
}

// --- Returns -----------------------------------------------------------------

/** One request to send products back: its state, its products, the answer. */
function ReturnEntry({
  request,
  onChanged,
}: {
  request: ReturnRequest;
  onChanged: () => void;
}) {
  const t = useTranslations("returns");
  const locale = useLocale() as Locale;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  return (
    <li className="grid justify-items-start gap-1 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="font-bold">
          {t("number", { returnNumber: request.returnNumber })}
        </p>
        <Chip tone={RETURN_STATUS_TONE[request.status]}>
          {t(`status.${request.status}`)}
        </Chip>
      </div>
      {/* Opened by the shop for an accepted withdrawal from the contract
          (doc 31), not asked for by the customer. */}
      {request.fromWithdrawal && <p>{t("forWithdrawal")}</p>}
      <p className="text-ink-muted text-sm">
        {t("requestedOn", { date: formatDate(request.requestedAt, locale) })}
      </p>
      <ul>
        {request.items.map((item) => (
          <li key={item.variantId}>
            {t("itemLine", {
              quantity: item.quantity,
              name: productTitle(item.name, item.packSize),
            })}
            <span className="text-ink-muted">
              {" · "}
              {t(`reason.${item.reason}`)}
              {item.approvedQuantity !== null &&
                item.approvedQuantity !== item.quantity && (
                  <>
                    {" · "}
                    {t("approvedOf", {
                      approved: item.approvedQuantity,
                      quantity: item.quantity,
                    })}
                  </>
                )}
            </span>
          </li>
        ))}
      </ul>
      {request.answer && (
        <p className={cn(quote, "mt-1")}>
          <span className="font-bold">{t("answer")}:</span> {request.answer}
        </p>
      )}
      {request.creditAmount !== null && (
        <p className="text-leaf-700 font-bold">
          {t("credit", { amount: formatMoney(request.creditAmount, locale) })}
        </p>
      )}
      {/* A return for a withdrawal has no "Withdraw the request": that
          would read as taking the withdrawal back (doc 12). */}
      {request.canCancel && !request.fromWithdrawal && (
        <Button
          variant="quiet"
          size="sm"
          // The word stands on the edge of the text above it.
          className="-ml-3"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await api.cancelReturn(request.returnNumber);
              onChanged();
            } catch (caught) {
              setError(caught);
            } finally {
              setBusy(false);
            }
          }}
        >
          {t("withdraw")}
        </Button>
      )}
      {error !== null && <ErrorAlert error={error} />}
    </li>
  );
}

// --- The page ----------------------------------------------------------------

/**
 * One order with everything a customer wants to know about it: where it
 * is, the payment, the documents, returns, and the bill as agreed and as
 * it finally is. After the payment page, this is where the customer lands.
 */
export function OrderDetailView({
  orderNumber,
  paymentReturn,
  payAtOnce,
  deliveryEstimate,
}: {
  orderNumber: string;
  /** Set when the customer comes back from the payment page. */
  paymentReturn: PaymentReturn;
  /** `?pay=1`: open the payment page straight away. */
  payAtOnce: boolean;
  /** `delivery.estimate` of the settings in the page's language, or `null`. */
  deliveryEstimate: string | null;
}) {
  const t = useTranslations("orders");
  const tAccount = useTranslations("account");
  const locale = useLocale() as Locale;
  const orderQuery = useQuery({
    queryKey: orderQueryKey(orderNumber, locale),
    queryFn: async () => (await api.getOrder(orderNumber)).order,
    staleTime: 0,
    // Network, 429, 502 to 504: asking again can help. An order that is
    // gone stays gone, and a refusal stays a refusal.
    retry: (failures, error) => failures < 2 && isRetryable(error),
  });
  const order = orderQuery.data;

  if (orderQuery.error && !order) {
    // An unpaid order that was cancelled is removed (doc 9): nothing to show.
    const gone = hasErrorCode(orderQuery.error, "ORDER_NOT_FOUND");
    return (
      <div className="space-y-4">
        {gone ? (
          <Alert tone="info" title={t("gone.title")}>
            {t("gone.text")}
          </Alert>
        ) : (
          <ErrorAlert
            error={orderQuery.error}
            title={tAccount("loadError")}
            onRetry={() => void orderQuery.refetch()}
          />
        )}
        <Link href="/account/orders" className={buttonStyles({ size: "sm" })}>
          {t("back")}
        </Link>
      </div>
    );
  }
  if (!order) {
    return (
      <div className="grid gap-5" aria-hidden="true">
        <Skeleton className="h-9 w-72 max-w-full rounded-sm" />
        <RowsSkeleton count={4} />
      </div>
    );
  }
  return (
    <OrderBody
      order={order}
      access={ACCOUNT}
      paymentReturn={paymentReturn}
      payAtOnce={payAtOnce}
      deliveryEstimate={deliveryEstimate}
      refetch={() => void orderQuery.refetch()}
    />
  );
}

const ACCOUNT: OrderAccess = { kind: "account" };

/**
 * The order itself, for the account page and for the guest order page
 * (doc 20): the same timeline, payment, items, bill, address and
 * documents; a guest has no returns and no account to go back to, and
 * sees instead the way to one.
 */
export function OrderBody({
  order,
  access,
  paymentReturn,
  payAtOnce,
  deliveryEstimate,
  refetch,
}: {
  order: OrderDetail;
  /** Whose order, and how it is read. */
  access: OrderAccess;
  paymentReturn: PaymentReturn;
  payAtOnce: boolean;
  deliveryEstimate: string | null;
  refetch: () => void;
}) {
  const t = useTranslations("orders");
  const tDocuments = useTranslations("documents");
  const tProduct = useTranslations("product");
  const tReturns = useTranslations("returns");
  const locale = useLocale() as Locale;
  const client = useQueryClient();
  const router = useRouter();
  const session = useSession();
  const [justCancelled, setJustCancelled] = useState(false);
  const { orderNumber } = order;
  const guest = access.kind === "guest";
  const calls = useMemo(() => orderCalls(access), [access]);

  const paymentState = usePaymentState(order, paymentReturn, access);
  const invoiced = Boolean(order.payment.invoice);
  const delivered = Boolean(order.delivery.deliveredAt);

  const documentsQuery = useQuery({
    queryKey: orderDocumentsQueryKey(orderNumber, calls.scope),
    queryFn: () => calls.listDocuments(orderNumber),
    enabled: invoiced,
  });
  // Returns are asked for with the session: nothing of them for a guest.
  const returnsQuery = useQuery({
    queryKey: orderReturnsQueryKey(orderNumber, locale),
    queryFn: () => api.getOrderReturns(orderNumber),
    enabled: delivered && !guest,
  });

  const changed =
    order.finalTotals.total !== order.totals.total ||
    order.adjustments.length > 0;
  // The code that made the delivery of this order free, to name it.
  const freeDeliveryCode =
    order.discount?.type === "free_delivery" ? order.discount.code : null;
  // The boxes the order was placed with, in one line
  // (doc/BOX_BASED_SHIPPING_WEB_INTEGRATION.md, 10); nothing for an order
  // that paid the flat fee. Every figure is the order's own.
  const shipping = order.shipping ?? null;
  const boxes = shipping && {
    count: shipping.requiredBoxes,
    weight: formatWeight(shipping.weight.total, locale),
    free: shipping.freeBoxes,
    paid: shipping.paidBoxes,
    perBox: formatMoney(shipping.feePerPaidBox, locale),
  };
  const boxesLine =
    !shipping || !boxes || shipping.requiredBoxes === 0
      ? null
      : shipping.freeByCode && freeDeliveryCode
        ? t("boxes.byCode", { ...boxes, code: freeDeliveryCode })
        : shipping.paidBoxes === 0
          ? t("boxes.allFree", boxes)
          : shipping.freeBoxes === 0
            ? t("boxes.allPaid", boxes)
            : t("boxes.mixed", boxes);
  const documents = documentsQuery.data ?? [];
  const returns = returnsQuery.data?.items ?? [];
  // The two columns of a wide page. In a narrow one their parts stand in
  // one column, one after the other (`contents`).
  const column =
    "contents @[53.75rem]:grid @[53.75rem]:min-w-0 @[53.75rem]:content-start @[53.75rem]:gap-7";

  return (
    <div className="grid min-w-0 gap-5">
      <AccountHeading
        back={
          guest ? (
            <BackLink href="/">{t("guest.backToShop")}</BackLink>
          ) : (
            <BackLink href="/account/orders">{t("back")}</BackLink>
          )
        }
        title={t("orderNumber", { orderNumber: order.orderNumber })}
        aside={
          <OrderStatusChips
            status={paymentState.status}
            paymentStatus={paymentState.payment.status}
          />
        }
        intro={t("placedOn", { date: formatDate(order.placedAt, locale) })}
      />

      <PaymentOutcome
        order={order}
        state={paymentState}
        paymentReturn={paymentReturn}
        payAtOnce={payAtOnce}
        email={guest ? null : (session.customer?.email ?? null)}
        access={access}
      />
      {justCancelled && <Alert tone="good">{t("cancel.done")}</Alert>}

      <div className="grid items-start gap-x-12 gap-y-7 @[53.75rem]:grid-cols-[minmax(0,1.25fr)_minmax(17rem,0.75fr)]">
        <div className={column}>
          <Block title={t("timeline.title")} titleId="order-progress">
            <Timeline order={order} deliveryEstimate={deliveryEstimate} />
            {(order.delivery.trackingUrl || order.delivery.trackingNumber) && (
              <p className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-sm">
                {order.delivery.trackingUrl && (
                  <a
                    href={order.delivery.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonStyles({ variant: "outline", size: "sm" })}
                  >
                    <ExternalLink aria-hidden="true" className="size-4" />
                    {t("track")}
                  </a>
                )}
                {order.delivery.trackingNumber && (
                  <span className="text-ink-muted">
                    {t("trackingNumber")}: {order.delivery.trackingNumber}
                  </span>
                )}
              </p>
            )}
          </Block>

          <Block title={t("itemsTitle")} titleId="order-items">
            <ul className="divide-line grid divide-y">
              {order.items.map((item) => (
                <li
                  key={item.variantId}
                  className="flex items-center gap-3 py-2"
                >
                  <Thumb src={item.imageUrl} alt={productImageAlt(item)} />
                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <p className="font-bold">{formatProductName(item.name)}</p>
                    <p className="text-ink-muted text-sm tabular-nums">
                      {formatPackSize(item.packSize)} · {item.quantity} ×{" "}
                      {formatMoney(item.unitPrice, locale)}
                      {/* A size that was reduced: the regular price next to it. */}
                      {item.regularUnitPrice !== null && (
                        <>
                          {" "}
                          <span className="sr-only">
                            {tProduct("regularPrice")}:
                          </span>
                          <s className="text-ink-subtle">
                            {formatMoney(item.regularUnitPrice, locale)}
                          </s>
                        </>
                      )}{" "}
                      {/* The code of the order where it reached the row,
                          as on the invoice. */}
                      <DiscountTag
                        code={order.discount?.code}
                        amount={item.discountAmount}
                      />
                    </p>
                    {delivered && item.deliveredQuantity !== item.quantity && (
                      <p className="text-wheat-800 text-sm font-semibold">
                        {t("deliveredQuantity", {
                          delivered: item.deliveredQuantity,
                          ordered: item.quantity,
                        })}
                      </p>
                    )}
                    {item.returnedQuantity > 0 && (
                      <p className="text-wheat-800 text-sm font-semibold">
                        {t("returnedQuantity", {
                          count: item.returnedQuantity,
                        })}
                      </p>
                    )}
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums">
                    {formatMoney(
                      delivered ? item.finalLineTotal : item.lineTotal,
                      locale,
                    )}
                  </p>
                </li>
              ))}
            </ul>
            {order.adjustments.length > 0 && (
              <div className="bg-wheat-100 text-wheat-800 grid gap-1 rounded-sm px-3.5 py-3 text-sm">
                <p className="font-bold">{t("adjustmentsTitle")}</p>
                <ul>
                  {order.adjustments.map((adjustment, index) => (
                    <li key={index}>
                      {t("adjustment", {
                        sku: adjustment.sku,
                        from: adjustment.to,
                        to: adjustment.from,
                      })}{" "}
                      ({t(`adjustmentReason.${adjustment.reason}`)})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Block>

          {/* Where the goods go, and who the invoice is made out to (doc
              32): side by side with room, and under them what belongs to
              the order as a whole. An order with one address says so
              instead of showing it twice. */}
          <div className="grid min-w-0 content-start gap-2.5">
            <OrderAddresses order={order} />
            {order.note && (
              <p>
                <span className="font-bold">{t("noteTitle")}:</span>{" "}
                {order.note}
              </p>
            )}
            <p className="text-ink-muted text-[0.8125rem]">
              {t("acceptedTerms", {
                date: formatDate(order.acceptedTerms.at, locale),
              })}
            </p>
            <OrderLegalTexts order={order} />
          </div>

          {!guest && (order.returns.possible || returns.length > 0) && (
            <Block title={tReturns("title")} titleId="order-returns">
              {returns.length > 0 && (
                <ul className="divide-line divide-y">
                  {returns.map((request) => (
                    <ReturnEntry
                      key={request.returnNumber}
                      request={request}
                      onChanged={() => {
                        void returnsQuery.refetch();
                        refetch();
                      }}
                    />
                  ))}
                </ul>
              )}
              {order.returns.possible && (
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
                  <Link
                    href={{
                      pathname: "/account/orders/[orderNumber]/return",
                      params: { orderNumber: order.orderNumber },
                    }}
                    className={buttonStyles({ variant: "outline", size: "sm" })}
                  >
                    {tReturns("request")}
                  </Link>
                  {order.returns.until && (
                    <p className="text-ink-muted text-sm">
                      {tReturns("possibleUntil", {
                        date: formatDate(order.returns.until, locale),
                      })}
                    </p>
                  )}
                </div>
              )}
            </Block>
          )}

          {/* Withdrawing from the contract is asked for with the session
              (doc 31); a guest declares it on the page of the footer. */}
          {!guest && (
            <OrderWithdrawal
              order={order}
              cancelled={paymentState.status === "cancelled"}
            />
          )}

          {!guest && delivered && <OrderIssues order={order} />}

          {/* The one review of a delivered order (doc ORDER_REVIEWS). */}
          {!guest && delivered && <OrderReview order={order} />}
        </div>

        <div
          className={cn(column, "@[53.75rem]:top-header @[53.75rem]:sticky")}
        >
          <PaymentPanel order={order} state={paymentState} access={access} />

          <Block title={t("billTitle")} titleId="order-bill">
            {changed && (
              <p className="text-ink-muted text-sm font-bold">
                {t("billFinal")}
              </p>
            )}
            <BillTotals
              totals={changed ? order.finalTotals : order.totals}
              discountCode={order.discount?.code ?? null}
              coins={order.rewards?.coins ?? null}
              freeDeliveryCode={freeDeliveryCode}
              regularDeliveryFee={shipping?.regularFee}
            />
            {boxesLine && (
              <p className="text-ink-muted text-[0.8125rem] tabular-nums">
                {boxesLine}
              </p>
            )}
            {changed && (
              <p className="text-ink-muted border-line flex justify-between gap-4 border-t pt-2.5 text-sm tabular-nums">
                <span>{t("billAgreed")}</span>
                <span>{formatMoney(order.totals.total, locale)}</span>
              </p>
            )}
          </Block>

          {documents.length > 0 && (
            <Block
              id="order-documents"
              title={tDocuments("title")}
              titleId="order-documents-title"
              className="scroll-mt-28"
            >
              <ul className={rows}>
                {documents.map((document) => (
                  <DocumentRow
                    key={document.id}
                    document={document}
                    pdfPath={calls.pdfPath(orderNumber, document.number)}
                  />
                ))}
              </ul>
            </Block>
          )}

          {order.canCancel && paymentState.status !== "cancelled" && (
            <div>
              <CancelOrder
                order={order}
                access={access}
                onCancelled={(cancelled) => {
                  void client.invalidateQueries({
                    queryKey: orderPaymentQueryKey(orderNumber, calls.scope),
                  });
                  if (!guest) {
                    void client.invalidateQueries({
                      queryKey: ordersQueryKey(locale),
                    });
                    // The account's count of orders.
                    void client.invalidateQueries({
                      queryKey: OVERVIEW_QUERY_KEY,
                    });
                  }
                  // An order given up unpaid is removed by the API (doc 9):
                  // the account goes to its list, which no longer has it.
                  if (!guest && cancelled.payment.paidAmount === 0) {
                    client.removeQueries({
                      queryKey: orderQueryKey(orderNumber, locale),
                    });
                    router.replace("/account/orders");
                    return;
                  }
                  client.setQueryData(
                    orderQueryKey(orderNumber, locale, calls.scope),
                    cancelled,
                  );
                  // A paid order gets its cancellation invoice in a step after
                  // the cancellation (backend invoices 1): the answer above is
                  // from before it, so the documents and the credited amount
                  // are asked for again.
                  if (cancelled.payment.paidAmount > 0) {
                    void client.invalidateQueries({
                      queryKey: orderDocumentsQueryKey(
                        orderNumber,
                        calls.scope,
                      ),
                    });
                    void client.invalidateQueries({
                      queryKey: orderQueryKey(orderNumber, locale, calls.scope),
                    });
                  }
                  setJustCancelled(true);
                }}
              />
            </div>
          )}
        </div>
      </div>

      {guest && (
        <section
          aria-labelledby="order-account"
          className="border-line flex flex-col gap-3 border-t pt-6 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <h2 id="order-account" className={sectionTitle}>
              {t("guest.accountTitle")}
            </h2>
            <p className="text-ink-muted mt-1 max-w-[44rem]">
              {t("guest.accountText")}
            </p>
          </div>
          <Link
            href="/sign-up"
            className={buttonStyles({
              variant: "outline",
              size: "sm",
              className: "shrink-0 self-start sm:self-auto",
            })}
          >
            {t("guest.accountCta")}
          </Link>
        </section>
      )}
    </div>
  );
}

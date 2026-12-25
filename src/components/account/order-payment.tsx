"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { orderCalls, type OrderAccess } from "@/features/orders/order-access";
import {
  orderDocumentsQueryKey,
  orderPaymentQueryKey,
  orderQueryKey,
  ordersQueryKey,
} from "@/features/orders/orders";
import { isSafePaymentUrl } from "@/features/orders/payment-url";
import { paidWith } from "@/features/payments/payment-methods";
import { usePaymentList } from "@/features/payments/payment-ways";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { ApiError, hasErrorCode } from "@/lib/api/errors";
import type { OrderDetail, OrderStatus, PaymentBlock } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format/dates";
import { formatMoney } from "@/lib/format/money";
import { Block, textLink } from "./account-ui";

// The payment of an order, and the way back from Stripe (doc 10). Stripe
// sends the customer to the order page with `?payment=success` or
// `?payment=cancelled`; the payment-failed email with `?pay=1`. The page asks
// `GET …/payment`, which asks Stripe about an open page first, so the answer
// is right the moment the customer comes back.

/** What the address of the order page says about the way back. */
export type PaymentReturn = "success" | "cancelled" | null;

const link = cn(textLink, "inline-flex items-center gap-1.5");

/** After `?payment=success`: asked every few seconds, then more slowly. */
const QUICK_MS = 3_000;
/** Quick checks before the page slows down: two minutes at three seconds. */
const QUICK_CHECKS = 40;
const SLOW_MS = 10_000;

/** Leaves the shop for the payment page; Stripe brings the customer back. */
function goToPaymentPage(url: string): void {
  if (!isSafePaymentUrl(url)) {
    throw new ApiError({
      status: 502,
      code: "PAYMENT_PROVIDER_ERROR",
      message: "The payment page has an address that is not accepted.",
    });
  }
  window.location.assign(url);
}

export interface PaymentState {
  /** The order status, as fresh as the API's last word. */
  status: OrderStatus;
  payment: PaymentBlock;
  /** The API is being asked right now. */
  checking: boolean;
  /** Asking again stopped: the payment is taking longer than usual. */
  slow: boolean;
  error: unknown;
  refetch: () => void;
}

/**
 * The freshest word on the payment. While the order waits for its payment,
 * or when the customer comes back from Stripe, the page asks `GET …/payment`;
 * a completed payment is then settled on the spot, an expired page is
 * forgotten. After `?payment=success` with a page still completing (PayPal
 * can take a moment) it asks again every few seconds. Whatever it finds, the
 * order on the page follows.
 */
export function usePaymentState(
  order: OrderDetail,
  paymentReturn: PaymentReturn,
  access: OrderAccess,
): PaymentState {
  const locale = useLocale();
  const client = useQueryClient();
  const calls = useMemo(() => orderCalls(access), [access]);
  // How often the API was asked on this page: the pace slows down after a while.
  const [checks, setChecks] = useState(0);
  const ask = paymentReturn !== null || order.status === "pending_payment";
  const query = useQuery({
    queryKey: orderPaymentQueryKey(order.orderNumber, calls.scope),
    queryFn: async () => {
      const answer = await calls.getPayment(order.orderNumber);
      setChecks((count) => count + 1);
      return answer;
    },
    enabled: ask,
    staleTime: 0,
    refetchInterval: (current) => {
      const answer = current.state.data;
      if (!answer || paymentReturn !== "success") return false;
      const completing =
        answer.status === "pending_payment" &&
        answer.payment.status !== "failed" &&
        answer.payment.checkout !== null;
      if (!completing) return false;
      return current.state.dataUpdateCount < QUICK_CHECKS ? QUICK_MS : SLOW_MS;
    },
  });
  const answer = query.data;

  useEffect(() => {
    if (!answer) return;
    if (
      answer.status !== order.status ||
      answer.payment.status !== order.paymentStatus
    ) {
      void client.invalidateQueries({
        queryKey: orderQueryKey(order.orderNumber, locale, calls.scope),
      });
      if (calls.scope === "account") {
        void client.invalidateQueries({ queryKey: ordersQueryKey(locale) });
      }
      void client.invalidateQueries({
        queryKey: orderDocumentsQueryKey(order.orderNumber, calls.scope),
      });
    }
  }, [
    answer,
    order.status,
    order.paymentStatus,
    order.orderNumber,
    client,
    locale,
    calls,
  ]);

  const { refetch: refetchQuery } = query;
  const refetch = useCallback(() => void refetchQuery(), [refetchQuery]);
  return {
    status: answer?.status ?? order.status,
    payment: answer?.payment ?? order.payment,
    checking: query.isFetching,
    slow: checks >= QUICK_CHECKS,
    error: query.error,
    refetch,
  };
}

/**
 * "Pay now": the open page of the order when there is one, else a new page
 * from `POST …/pay`. Only offered while `payment.canPayOnline`.
 */
function usePayNow(
  orderNumber: string,
  state: PaymentState,
  access: OrderAccess,
) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const openUrl = state.payment.checkout?.url ?? null;
  const { refetch } = state;
  const start = useCallback(async () => {
    setStarting(true);
    setError(null);
    try {
      const url = openUrl ?? (await orderCalls(access).pay(orderNumber)).url;
      goToPaymentPage(url);
    } catch (caught) {
      // Paid or cancelled meanwhile: the page shows the real state.
      if (hasErrorCode(caught, "ORDER_NOT_PAYABLE")) refetch();
      setError(caught);
      setStarting(false);
    }
  }, [openUrl, orderNumber, refetch, access]);
  return { start, starting, error };
}

function PayNowButton({
  orderNumber,
  state,
  pay,
}: {
  orderNumber: string;
  state: PaymentState;
  pay: ReturnType<typeof usePayNow>;
}) {
  const t = useTranslations("payment");
  const locale = useLocale() as Locale;
  // The ways of paying the API names now; without them the line names none.
  const methods = usePaymentList();
  if (!state.payment.canPayOnline) {
    return <Alert tone="info">{t("notConfigured")}</Alert>;
  }
  return (
    <>
      <Button
        variant="pay"
        size="lg"
        block
        loading={pay.starting}
        onClick={() => void pay.start()}
        aria-describedby={`pay-methods-${orderNumber}`}
      >
        {t("payNow", { amount: formatMoney(state.payment.amount, locale) })}
      </Button>
      <p
        id={`pay-methods-${orderNumber}`}
        className="text-ink-muted text-center text-sm"
      >
        {methods ? t("payMethods", { methods }) : t("payMethodsPlain")}
      </p>
      {pay.error !== null && <ErrorAlert error={pay.error} />}
    </>
  );
}

/**
 * What the customer must know first, at the top of the order page: the
 * outcome of the payment they come back from (10.4), a failed attempt, or an
 * order the API cancelled because a product sold out. With `?pay=1` the
 * payment page opens straight away.
 */
export function PaymentOutcome({
  order,
  state,
  paymentReturn,
  payAtOnce,
  email,
  access,
}: {
  order: OrderDetail;
  state: PaymentState;
  paymentReturn: PaymentReturn;
  /** `?pay=1` from the payment-failed email. */
  payAtOnce: boolean;
  email: string | null;
  access: OrderAccess;
}) {
  const t = useTranslations("payment");
  const pay = usePayNow(order.orderNumber, state, access);
  const { status, payment } = state;
  const waiting = status === "pending_payment";

  const started = useRef(false);
  useEffect(() => {
    if (payAtOnce && waiting && payment.canPayOnline && !started.current) {
      started.current = true;
      void pay.start();
    }
  }, [payAtOnce, waiting, payment.canPayOnline, pay]);

  if (pay.starting) return <Alert tone="info">{t("opening")}</Alert>;

  if (status === "cancelled" && order.cancellation?.reason === "sold_out") {
    return (
      <Alert tone="bad" title={t("soldOutTitle")}>
        <p>{t("soldOutText")}</p>
        <Link
          href="/cart"
          className={buttonStyles({
            variant: "outline",
            size: "sm",
            className: "mt-2",
          })}
        >
          {t("toCart")}
        </Link>
      </Alert>
    );
  }

  if (payment.status === "paid" && paymentReturn === "success") {
    return (
      <Alert tone="good" title={t("successTitle")}>
        {email ? t("successText", { email }) : t("successTextPlain")}
      </Alert>
    );
  }

  if (!waiting) return null;

  if (payment.status === "failed") {
    return (
      <Alert tone="warn" title={t("failedTitle")}>
        <p>{t("failedText")}</p>
        <div className="mt-2 max-w-sm">
          <PayNowButton
            orderNumber={order.orderNumber}
            state={state}
            pay={pay}
          />
        </div>
      </Alert>
    );
  }

  if (paymentReturn === "success" && payment.checkout !== null) {
    if (state.error && !state.checking) {
      return <ErrorAlert error={state.error} onRetry={state.refetch} />;
    }
    return state.slow ? (
      <Alert tone="info" title={t("pendingTitle")}>
        <p>{t("pendingText")}</p>
        <Button
          variant="outline"
          size="sm"
          className="mt-2"
          loading={state.checking}
          onClick={state.refetch}
        >
          {t("checkAgain")}
        </Button>
      </Alert>
    ) : (
      <Alert tone="info" title={t("confirmingTitle")}>
        {t("confirmingText")}
      </Alert>
    );
  }

  if (paymentReturn !== null) {
    // The page was left, or it expired and nothing came of it.
    return (
      <Alert tone="info" title={t("cancelledTitle")}>
        <p>{t("cancelledText")}</p>
        <div className="mt-2 max-w-sm">
          <PayNowButton
            orderNumber={order.orderNumber}
            state={state}
            pay={pay}
          />
        </div>
      </Alert>
    );
  }
  return null;
}

/**
 * The payment of the order page (owner, 2026-12-25: design A01): a block
 * without a box, with the status, the method, the documents and "Pay now".
 */
export function PaymentPanel({
  order,
  state,
  access,
}: {
  order: OrderDetail;
  state: PaymentState;
  access: OrderAccess;
}) {
  const t = useTranslations("payment");
  const locale = useLocale() as Locale;
  const pay = usePayNow(order.orderNumber, state, access);
  const { status, payment } = state;
  const waiting = status === "pending_payment";
  const paid = payment.status === "paid" || payment.status === "refunded";
  const paidBy = paidWith(payment);

  return (
    <Block
      title={t("title")}
      titleId="order-payment"
      // The one thing the customer has to do comes first where the page
      // has one column (under 53.75 rem of it).
      className={cn(waiting && "@max-[53.75rem]:order-first")}
    >
      {waiting && (
        <>
          <p className="flex flex-wrap items-baseline justify-between gap-3">
            <span className="bill-total">{t("amount")}</span>
            <span className="bill-total">
              {formatMoney(payment.amount, locale)}
            </span>
          </p>
          <p className="text-ink-muted">
            {payment.status === "failed" ? t("failedText") : t("waitingText")}
          </p>
          <PayNowButton
            orderNumber={order.orderNumber}
            state={state}
            pay={pay}
          />
        </>
      )}

      {paid && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
          <Check
            aria-hidden="true"
            className="text-leaf-600 size-4 shrink-0"
            strokeWidth={3}
          />
          {payment.paidAt &&
            t("paidOn", { date: formatDate(payment.paidAt, locale) })}
          {/* The wallet when the card came from one ("Apple Pay"), else
              the way of paying; one the shop has no word for, as the API
              wrote it (doc 10.1). */}
          {paidBy && (
            <span className="font-normal" data-paid-with="">
              <span aria-hidden="true" className="text-ink-subtle mr-2">
                ·
              </span>
              {"known" in paidBy ? t(`method.${paidBy.known}`) : paidBy.other}
            </span>
          )}
        </p>
      )}

      {status === "cancelled" && payment.paidAmount === 0 && (
        <p className="text-ink-muted">{t("nothingCharged")}</p>
      )}

      {payment.creditedAmount > 0 && (
        <p className="text-ink-muted text-sm">
          {t("credited", {
            amount: formatMoney(payment.creditedAmount, locale),
          })}
        </p>
      )}
      {payment.refundedAmount > 0 && (
        <p className="text-ink-muted text-sm">
          {t("refunded", {
            amount: formatMoney(payment.refundedAmount, locale),
          })}
        </p>
      )}
      {(payment.invoice || payment.receiptUrl) && (
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          {payment.invoice && (
            <a href="#order-documents" className={link}>
              {t("invoice", { number: payment.invoice.number })}
            </a>
          )}
          {payment.receiptUrl && (
            <a
              href={payment.receiptUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={link}
            >
              {t("receipt")}
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          )}
        </p>
      )}
    </Block>
  );
}

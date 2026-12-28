"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  CircleAlert,
  CircleCheck,
  Clock,
  CreditCard,
  SearchX,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { Spinner } from "@/components/ui/spinner";
import { forgetGuestCart } from "@/features/cart/cart";
import { cartExtras, forgetCartExtras } from "@/features/cart/cart-extras";
import {
  checkoutParams,
  completeView,
  failureSentence,
  firstTimePaid,
  isSettled,
  pollDelay,
  type FailureSentence,
} from "@/features/checkout/complete";
import { rememberNewsletterConfirmation } from "@/features/newsletter/marketing-consent";
import { isSafePaymentUrl } from "@/features/orders/payment-url";
import { Link, useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api/browser";
import { hasErrorCode } from "@/lib/api/errors";
import type { HostedCheckout, HostedCheckoutOrder } from "@/lib/api/types";
import { clearCheckoutKey } from "@/lib/checkout/order-attempt";
import { rememberGuestToken } from "@/lib/orders/guest-token";
import { cn } from "@/lib/cn";

/** What the page shows; `CheckoutComplete` decides it, `CheckoutResult` draws it. */
export type CheckoutShown =
  | { view: "confirming" }
  | { view: "completed"; order: HostedCheckoutOrder }
  | { view: "unpaid"; url: string | null }
  | { view: "failed"; reason: FailureSentence }
  | { view: "late" }
  | { view: "missing" }
  /** The API could not be asked at all. */
  | { view: "error"; error: unknown; onRetry: () => void };

const link =
  "text-leaf-700 hover:text-leaf-800 rounded-xs font-semibold underline underline-offset-4";

function Result({
  icon: Icon,
  tone = "leaf",
  title,
  children,
}: {
  icon?: LucideIcon;
  tone?: "leaf" | "wheat";
  title: string;
  children?: ReactNode;
}) {
  return (
    <div
      // The page turns by itself while it asks: a screen reader hears it.
      aria-live="polite"
      className="glass animate-rise flex flex-col items-center gap-4 rounded-2xl px-6 py-14 text-center sm:py-16"
    >
      <span
        className={cn(
          "grid size-[4.75rem] place-items-center rounded-full",
          tone === "leaf"
            ? "bg-leaf-50 text-leaf-700"
            : "bg-wheat-50 text-wheat-800",
        )}
      >
        {Icon ? (
          <Icon aria-hidden="true" className="size-8" />
        ) : (
          <Spinner className="size-7" />
        )}
      </span>
      <h1 className="font-display text-ink text-2xl sm:text-3xl">{title}</h1>
      {children}
    </div>
  );
}

/**
 * One state of the page the customer comes back to from Stripe's page
 * (store-api.md 37). The texts are the shop's; the number of the order,
 * the reason of a refusal and the address of the payment page are the
 * API's. The links to an order are made of the shop's own routes: the
 * order of an account in the account, the order of a guest with its token.
 */
export function CheckoutResult({ shown }: { shown: CheckoutShown }) {
  const t = useTranslations("checkout");
  const actions =
    "mt-1 flex flex-wrap items-center justify-center gap-x-5 gap-y-3";
  switch (shown.view) {
    case "confirming":
      return (
        <Result title={t("complete.confirmingTitle")}>
          <p className="text-ink-muted max-w-md">
            {t("complete.confirmingText")}
          </p>
        </Result>
      );
    case "completed": {
      const { order } = shown;
      return (
        <Result icon={CircleCheck} title={t("complete.thanksTitle")}>
          <p className="text-ink font-semibold">
            {t("complete.orderNumber", { orderNumber: order.orderNumber })}
          </p>
          <p className="text-ink-muted max-w-md">{t("complete.thanksText")}</p>
          <div className={actions}>
            {order.isGuest ? (
              // Without its token a guest's order does not open: the way
              // back to the shop stands in for the button then.
              order.token ? (
                <Link
                  href={{
                    pathname: "/guest/orders/[orderNumber]",
                    params: { orderNumber: order.orderNumber },
                    query: { token: order.token },
                  }}
                  className={buttonStyles()}
                >
                  {t("complete.toOrder")}
                </Link>
              ) : null
            ) : (
              <Link
                href={{
                  pathname: "/account/orders/[orderNumber]",
                  params: { orderNumber: order.orderNumber },
                }}
                className={buttonStyles()}
              >
                {t("complete.toOrder")}
              </Link>
            )}
            <Link href="/" className={link}>
              {t("continueShopping")}
            </Link>
          </div>
        </Result>
      );
    }
    case "unpaid":
      return (
        <Result
          icon={CreditCard}
          tone="wheat"
          title={t("complete.unpaidTitle")}
        >
          <div className={actions}>
            {shown.url && isSafePaymentUrl(shown.url) && (
              <a href={shown.url} className={buttonStyles()}>
                {t("complete.toPayment")}
              </a>
            )}
            <Link href="/cart" className={link}>
              {t("toCart")}
            </Link>
          </div>
        </Result>
      );
    case "failed":
      return (
        <Result
          icon={CircleAlert}
          tone="wheat"
          title={t("complete.failedTitle")}
        >
          <p className="text-ink font-semibold">{t("complete.notCharged")}</p>
          <p className="text-ink-muted max-w-md">
            {t(`complete.reason.${shown.reason}`)}
          </p>
          <div className={actions}>
            <Link href="/cart" className={buttonStyles()}>
              {t("toCart")}
            </Link>
          </div>
        </Result>
      );
    case "late":
      return (
        <Result icon={Clock} title={t("complete.lateTitle")}>
          <p className="text-ink-muted max-w-md">{t("complete.lateText")}</p>
          <div className={actions}>
            <Link href="/" className={buttonStyles()}>
              {t("continueShopping")}
            </Link>
          </div>
        </Result>
      );
    case "missing":
      return (
        <Result icon={SearchX} tone="wheat" title={t("complete.missingTitle")}>
          <div className={actions}>
            <Link href="/cart" className={buttonStyles()}>
              {t("toCart")}
            </Link>
            <Link href="/account/orders" className={link}>
              {t("toOrders")}
            </Link>
          </div>
        </Result>
      );
    case "error":
      return (
        <ErrorAlert
          error={shown.error}
          title={t("complete.loadError")}
          onRetry={shown.onRetry}
        />
      );
  }
}

const never = () => () => {};

/**
 * `/checkout/complete?checkout=…&token=…`, where Stripe sends the
 * customer after the payment (store-api.md 37). The order is made after
 * the payment, so the page asks how the checkout stands
 * (`GET …/checkout/sessions/{id}?token=`): every second for ten seconds,
 * then every three seconds, one minute in all, until the checkout is
 * settled. A reload asks again and shows the same result: the address
 * keeps what it carries.
 *
 * - paid and made: the thanks with the number of the order and the way to
 *   it. Once per checkout, the cart of the browser is emptied, everything
 *   the shop keeps of a signed-in customer is asked for again, and what
 *   was kept for the cart (the code, the proof of the address, the note,
 *   the box, the key of the attempt) is forgotten. A guest who ticked
 *   the box for news is told on the page of the order that an email asks
 *   to confirm the address;
 * - still open after ten seconds: not paid yet, with the way back to the
 *   payment page and to the cart;
 * - refused by the shop: nothing was charged, with the reason;
 * - closed unpaid (expired, replaced): on to the cart;
 * - unknown, or an address without its two values: said so;
 * - not there after the minute: an email follows; the cart stays.
 *
 * The token and the id go to the API alone. The shop has no analytics of
 * its own, so no purchase event is sent from here.
 */
export function CheckoutComplete() {
  const router = useRouter();
  const client = useQueryClient();
  // The address is the browser's to know: `null` on the server and for
  // the first paint, then what the address carries.
  const search = useSyncExternalStore(
    never,
    () => window.location.search,
    () => null,
  );
  const params = search === null ? null : checkoutParams(search);
  const checkoutId = params?.checkoutId ?? null;
  const token = params?.token ?? null;

  const [checkout, setCheckout] = useState<HostedCheckout | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [missing, setMissing] = useState(false);
  /** The last question failed (the network, the rate limit). */
  const [error, setError] = useState<unknown>(null);
  /** The minute is over, or the checkout is settled. */
  const [asking, setAsking] = useState(true);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (checkoutId === null || token === null) return;
    let stopped = false;
    let timer: number | undefined;
    const startedAt = Date.now();
    const ask = async () => {
      let settled = false;
      try {
        const answer = await api.getCheckout(checkoutId, token);
        if (stopped) return;
        setCheckout(answer.checkout);
        setError(null);
        settled = isSettled(answer.checkout.status);
      } catch (caught) {
        if (stopped) return;
        // An unknown checkout, a wrong token, or values the API does not
        // take for an id: there is nothing to wait for.
        if (
          hasErrorCode(caught, "CHECKOUT_NOT_FOUND") ||
          hasErrorCode(caught, "VALIDATION_FAILED") ||
          hasErrorCode(caught, "NOT_FOUND")
        ) {
          setMissing(true);
          setAsking(false);
          return;
        }
        setError(caught);
      }
      const now = Date.now() - startedAt;
      setElapsed(now);
      const delay = settled ? null : pollDelay(now);
      if (delay === null) {
        setAsking(false);
        return;
      }
      timer = window.setTimeout(() => void ask(), delay);
    };
    void ask();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [checkoutId, token, round]);

  const view = checkout ? completeView(checkout.status, elapsed) : null;
  const order = checkout?.order ?? null;

  // What follows a paid order, once per checkout.
  useEffect(() => {
    if (view !== "completed" || checkoutId === null) return;
    if (order?.isGuest && order.token) {
      rememberGuestToken(order.orderNumber, order.token);
    }
    if (!firstTimePaid(checkoutId)) return;
    // A guest who ticked the box for news gets the email that asks to
    // confirm the address (doc 29): the page of the order says so.
    if (order?.isGuest && cartExtras().news) {
      rememberNewsletterConfirmation(order.orderNumber);
    }
    forgetGuestCart();
    forgetCartExtras();
    clearCheckoutKey();
    // The cart of an account, its orders and its coins are other ones now.
    void client.invalidateQueries();
  }, [view, checkoutId, order, client]);

  // A page that closed unpaid: the cart is where it goes on.
  useEffect(() => {
    if (view === "cart") router.replace("/cart");
  }, [view, router]);

  if (search === null) return <CheckoutResult shown={{ view: "confirming" }} />;
  if (params === null || missing) {
    return <CheckoutResult shown={{ view: "missing" }} />;
  }
  if (!checkout) {
    // Never answered within the minute: said so, with a new try.
    return asking || error === null ? (
      <CheckoutResult shown={{ view: "confirming" }} />
    ) : (
      <CheckoutResult
        shown={{
          view: "error",
          error,
          onRetry: () => {
            setError(null);
            setAsking(true);
            setRound((n) => n + 1);
          },
        }}
      />
    );
  }
  switch (view) {
    case "completed":
      return order ? (
        <CheckoutResult shown={{ view: "completed", order }} />
      ) : (
        <CheckoutResult shown={{ view: "late" }} />
      );
    case "unpaid":
      return <CheckoutResult shown={{ view: "unpaid", url: checkout.url }} />;
    case "failed":
      return (
        <CheckoutResult
          shown={{
            view: "failed",
            reason: failureSentence(checkout.failure?.reason),
          }}
        />
      );
    case "late":
      return <CheckoutResult shown={{ view: "late" }} />;
    default:
      return <CheckoutResult shown={{ view: "confirming" }} />;
  }
}

"use client";

import { ChevronRight, Download, FileText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ErrorAlert } from "@/components/ui/error-alert";
import {
  ORDER_STATUS_TONE,
  PAYMENT_STATUS_TONE,
  showsPaymentChip,
} from "@/features/orders/orders";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { session } from "@/lib/api/browser";
import { invoicePdfPath } from "@/lib/api/store-api";
import type {
  InvoiceSummary,
  OrderAddress,
  OrderStatus,
  OrderSummary,
  PaymentStatus,
} from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format/dates";
import { formatMoney } from "@/lib/format/money";
import { rowLink, textLink, Thumbs } from "./account-ui";

// Small parts the account pages share.

export function OrderStatusChips({
  status,
  paymentStatus,
  className,
}: {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  className?: string;
}) {
  const t = useTranslations("orders");
  return (
    <span className={cn("flex flex-wrap gap-1.5", className)}>
      <Chip tone={ORDER_STATUS_TONE[status]}>{t(`status.${status}`)}</Chip>
      {showsPaymentChip(status, paymentStatus) && (
        <Chip tone={PAYMENT_STATUS_TONE[paymentStatus]}>
          {t(`paymentStatus.${paymentStatus}`)}
        </Chip>
      )}
    </span>
  );
}

/** An address as stored (optional fields `null`) or as on an order (absent). */
type AddressLike = Pick<
  OrderAddress,
  "firstName" | "lastName" | "street" | "houseNumber" | "postalCode" | "city"
> & {
  company?: string | null;
  additionalLine?: string | null;
  phone?: string | null;
};

export function AddressBlock({ address }: { address: AddressLike }) {
  return (
    <address className="flex flex-col not-italic">
      <span className="font-bold">
        {address.firstName} {address.lastName}
      </span>
      {address.company && <span>{address.company}</span>}
      <span>
        {address.street} {address.houseNumber}
      </span>
      {address.additionalLine && <span>{address.additionalLine}</span>}
      <span>
        {address.postalCode} {address.city}
      </span>
      {address.phone && <span>{address.phone}</span>}
    </address>
  );
}

/**
 * An order in a list (owner, 2026-12-25: design A01): one row between
 * hairlines, the whole of it the way to the order. In a narrow list the
 * pictures, the number with its date and count of items, and the total
 * stand in one line and the states under it; with room (43.75 rem of the
 * list, which is the container) everything is one line: pictures, number
 * and date, the states, the count of items, the total and an arrow. While
 * the order is on its way, the delivery method follows the date.
 * @param heading the level that follows the headline above the list
 */
export function OrderRow({
  order,
  heading: Heading = "h3",
}: {
  order: OrderSummary;
  heading?: "h2" | "h3";
}) {
  const t = useTranslations("orders");
  const locale = useLocale() as Locale;
  const pictures = order.preview.slice(0, 3).map((item) => item.imageUrl);
  return (
    <article
      className={cn(
        rowLink,
        "relative grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1.5 py-3 @[43.75rem]:grid-cols-[7.25rem_minmax(8rem,1fr)_minmax(0,auto)_5rem_5.5rem_1.125rem]",
      )}
    >
      <Thumbs pictures={pictures} />
      <div className="col-start-2 grid min-w-0 [overflow-wrap:anywhere]">
        <Heading className="font-bold">
          <Link
            href={{
              pathname: "/account/orders/[orderNumber]",
              params: { orderNumber: order.orderNumber },
            }}
            aria-label={t("viewNamed", { orderNumber: order.orderNumber })}
            // The whole row is the link.
            className="rounded-sm after:absolute after:inset-0 after:rounded-sm"
          >
            {t("orderNumber", { orderNumber: order.orderNumber })}
          </Link>
        </Heading>
        <p className="text-ink-muted text-sm">
          {t("placedOn", { date: formatDate(order.placedAt, locale) })}
          {/* The count has a column of its own where the row has room. */}
          <span className="@[43.75rem]:hidden">
            {" · "}
            {t("itemCount", { count: order.itemCount })}
          </span>
          {order.status === "dispatched" && (
            <>
              {" · "}
              {t(`method.${order.delivery.method}`)}
            </>
          )}
        </p>
      </div>
      <div className="col-span-full row-start-2 justify-self-start @[43.75rem]:col-span-1 @[43.75rem]:col-start-3 @[43.75rem]:row-start-1 @[43.75rem]:justify-self-end">
        <OrderStatusChips
          status={order.status}
          paymentStatus={order.paymentStatus}
          className="@[43.75rem]:justify-end"
        />
      </div>
      <p className="text-ink-muted hidden text-sm @[43.75rem]:col-start-4 @[43.75rem]:row-start-1 @[43.75rem]:block">
        {t("itemCount", { count: order.itemCount })}
      </p>
      <p className="bill-total col-start-3 row-start-1 text-right @[43.75rem]:col-start-5">
        {formatMoney(order.finalTotal, locale)}
      </p>
      <ChevronRight
        aria-hidden="true"
        className="text-ink-subtle hidden size-[1.125rem] @[43.75rem]:col-start-6 @[43.75rem]:row-start-1 @[43.75rem]:block"
      />
    </article>
  );
}

/** Fetches the PDF (with the session, or by a guest's token path) and hands it to the browser as a file. */
async function downloadPdf(number: string, path: string): Promise<void> {
  const response = await session.raw(path);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `${number}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * An invoice or a credit note in a list, with its PDF: one row between the
 * hairlines of its list (`<ul className={rows}>`), a sheet before it where
 * there is room. The credit note of a cancelled paid order is its
 * cancellation invoice, and is named as its PDF names it.
 */
export function DocumentRow({
  document: entry,
  showOrder = false,
  pdfPath = invoicePdfPath(entry.number),
}: {
  document: InvoiceSummary;
  /** Name the order, where documents of several orders are listed. */
  showOrder?: boolean;
  /** Where the PDF is: the session's path, or a guest order's with its token (doc 20). */
  pdfPath?: string;
}) {
  const t = useTranslations("documents");
  const locale = useLocale() as Locale;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const credit = entry.type === "credit_note";
  const title =
    credit && entry.creditReason === "cancellation"
      ? t("cancellationInvoice")
      : t(entry.type);

  return (
    <li className="@container grid gap-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-56 items-center gap-3.5">
          <FileText
            aria-hidden="true"
            className="text-ink-subtle hidden size-5 shrink-0 @[32.5rem]:block"
          />
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p className="font-bold">
              {title} {entry.number}
            </p>
            <p className="text-ink-muted text-sm">
              {t("issuedOn", { date: formatDate(entry.issuedAt, locale) })}
              {credit && entry.invoiceNumber && (
                <> · {t("forInvoice", { number: entry.invoiceNumber })}</>
              )}
              {credit && entry.creditReason && (
                <> · {t(`creditReason.${entry.creditReason}`)}</>
              )}
              {showOrder && (
                <>
                  {" · "}
                  <Link
                    href={{
                      pathname: "/account/orders/[orderNumber]",
                      params: { orderNumber: entry.orderNumber },
                    }}
                    className={textLink}
                  >
                    {t("order", { orderNumber: entry.orderNumber })}
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3.5">
          <p className="bill-total">
            {formatMoney(credit ? -entry.total : entry.total, locale)}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="px-4"
            loading={busy}
            aria-label={t("downloadNamed", { number: entry.number })}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await downloadPdf(entry.number, pdfPath);
              } catch (caught) {
                setError(caught);
              } finally {
                setBusy(false);
              }
            }}
          >
            {!busy && <Download aria-hidden="true" className="size-4" />}
            {t("download")}
          </Button>
        </div>
      </div>
      {error !== null && <ErrorAlert error={error} />}
    </li>
  );
}

import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import type { Cents } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format/money";

/**
 * The discount code on a product row, as the invoice and the emails draw
 * it (invoices.md 2, since 2026-12-26): a small pill with a green tint,
 * the code in bold capitals and beside it what it took off that row. On
 * the page of an order only: the summary of the checkout shows none
 * (owner, 2026-12-26) and the rows of the cart show none either (owner,
 * 2026-12-27); there the code stands once, in the rows of the bill.
 *
 * The amount is the row's share as the API states it
 * (`lines[].discountAmount`, `items[].discountAmount`): it is said here
 * and deducted in the bill, once. A row the code did not reach, and a
 * bill without a code, show nothing.
 *
 * @param code   the code of the bill or of the order; `null` without one
 * @param amount what the code takes off this row, in cents
 */
export function DiscountTag({
  code,
  amount,
  className,
}: {
  code: string | null | undefined;
  amount: Cents | null | undefined;
  className?: string;
}) {
  const t = useTranslations("cart");
  const locale = useLocale() as Locale;
  if (!code || !amount || amount <= 0) return null;
  return (
    <span
      data-discount-tag=""
      className={cn(
        "bg-leaf-50 text-leaf-800 inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 align-middle text-xs leading-4 font-medium tabular-nums",
        className,
      )}
    >
      <span className="sr-only">{t("discountTag")}: </span>
      <b className="min-w-0 truncate font-bold tracking-wide uppercase">
        {code}
      </b>
      <span className="whitespace-nowrap">−{formatMoney(amount, locale)}</span>
    </span>
  );
}

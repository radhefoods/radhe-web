import { Flame } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/cn";
import { formatDiscount } from "@/lib/format/money";

/**
 * The badge of a reduced price (owner, 2026-12-07: "Shimmer Deal", design
 * B20 of the Product Card Lab; a plain red pill with the percentage
 * before): a deep red pill with a flame, the word "Deal" and the discount
 * the API states for the pack size, and a band of light that crosses it
 * every few seconds (`deal-shimmer` in `globals.css`; still for a
 * customer who asked for less motion). On a product card and beside the
 * price of the product page, so an offer looks the same wherever it is.
 * On a narrow card the word gives way and the flame and the percentage
 * stay, so that the badge never reaches the heart beside it.
 */
export function DealBadge({
  percent,
  className,
}: {
  /** `pricing.discountPercent` of the pack size, as the API sent it. */
  percent: number;
  className?: string;
}) {
  const t = useTranslations("product");
  const locale = useLocale() as Locale;
  return (
    <span
      className={cn(
        "deal-shimmer relative inline-flex items-center gap-1 overflow-hidden rounded-full bg-linear-135 from-red-600 to-red-800 py-[0.3125rem] pr-2.5 pl-[0.4375rem] text-[0.6875rem] leading-none font-bold whitespace-nowrap text-white tabular-nums shadow-[0_6px_12px_-6px_rgb(154_47_20/0.8)]",
        className,
      )}
    >
      <Flame aria-hidden="true" className="size-3 shrink-0" strokeWidth={2.5} />
      {/* The German word is longer: it gives way on a wider card already. */}
      <span className="@max-[10.25rem]:hidden [&:lang(de)]:@max-[12.5rem]:hidden">
        {t("deal")}
      </span>
      {/* A space for those who hear or copy the badge; the gap is drawn. */}{" "}
      {formatDiscount(percent, locale)}
    </span>
  );
}

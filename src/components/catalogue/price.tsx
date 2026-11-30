import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import type { PriceView } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatBasePrice, formatMoney } from "@/lib/format/money";

/**
 * The price of a product on a card: what it costs, the crossed-out regular
 * price when reduced, and the price per kilogram, litre or piece, which
 * German law asks for next to every price. The price is set in the display
 * cut, like a headline: it is what the eye looks for on a card. (The
 * product page sets its own price line, `PackSizePrice`: the same figures,
 * larger, with the discount and "Tax included." beside them.)
 */
export function Price({
  pricing,
  className,
}: {
  pricing: PriceView;
  className?: string;
}) {
  const t = useTranslations("product");
  const locale = useLocale() as Locale;
  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
        {pricing.onSale && (
          <span className="sr-only">{t("currentPrice")}:</span>
        )}
        <span
          className={cn(
            "font-display text-xl leading-none",
            pricing.onSale && "text-red-600",
          )}
        >
          {formatMoney(pricing.price, locale)}
        </span>
        {pricing.onSale && (
          <>
            <span className="sr-only">{t("regularPrice")}:</span>
            <s className="text-ink-subtle text-[0.8125rem] font-medium">
              {formatMoney(pricing.regularPrice, locale)}
            </s>
          </>
        )}
      </p>
      <p className="text-ink-subtle text-xs tabular-nums">
        {formatBasePrice(pricing.basePrice, locale)}
      </p>
    </div>
  );
}

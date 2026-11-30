import { PackageCheck, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import type { Bill } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format/money";

/**
 * How much is missing for free delivery, with a bar; or that it is reached.
 * A tile of clear glass at the head of the summary with the amount in
 * bold and a leaf bar that glows on a faint track, the order value and
 * the free-delivery threshold under its ends (owner, 2026-11-24, after
 * the cart design "Liquid Glass" of the lab; the wheat panel of
 * 2026-10-19 before). Nothing when the shop has no free tier. This is the
 * flat fee's hint; a bill priced by the box shows `BoxShipping` instead.
 *
 * A file of its own, apart from the rows of the bill: the cart of the
 * header shows it too, and carries only the texts of the cart.
 */
export function FreeDeliveryProgress({
  delivery,
  subtotal,
  className,
}: {
  delivery: Bill["delivery"];
  subtotal: number;
  className?: string;
}) {
  const t = useTranslations("cart");
  const locale = useLocale() as Locale;
  const { freeFrom, missingForFree } = delivery;
  if (freeFrom === null || missingForFree === null || freeFrom <= 0)
    return null;
  const reached = missingForFree === 0;
  // Only how full the bar is; no amount is derived from this. Reached is
  // full, also where a free-delivery code reached it and not the goods.
  const percent = reached
    ? 100
    : Math.min(100, Math.round((subtotal / freeFrom) * 100));
  const Icon = reached ? PackageCheck : Truck;
  return (
    <div
      className={cn(
        "rounded-lg bg-white/55 p-3.5 shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgb(255_255_255/0.6)]",
        className,
      )}
    >
      <p
        className={cn(
          "flex items-start gap-2.5 text-[0.9375rem] leading-snug font-semibold",
          reached ? "text-leaf-700" : "text-ink",
        )}
      >
        <Icon
          aria-hidden="true"
          className={cn("mt-0.5 size-5 shrink-0", !reached && "text-wheat-800")}
        />
        <span>
          {reached
            ? t("freeReached")
            : t.rich("freeMissing", {
                amount: formatMoney(missingForFree, locale),
                strong: (chunks) => (
                  <strong className="font-display text-[1.0625rem]">
                    {chunks}
                  </strong>
                ),
              })}
        </span>
      </p>
      <div
        className="bg-leaf-700/10 mt-2.5 h-3 overflow-hidden rounded-full"
        aria-hidden="true"
      >
        <div
          className="from-leaf-300 to-leaf-600 ease-glass h-full rounded-full bg-linear-to-r shadow-[0_0_14px_rgb(21_122_75/0.55)] transition-[width] duration-700"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p
        aria-hidden="true"
        className="text-ink-muted mt-1.5 flex justify-between text-xs font-semibold tabular-nums"
      >
        <span>{formatMoney(subtotal, locale)}</span>
        <span>
          {t("freeFromLabel", { amount: formatMoney(freeFrom, locale) })}
        </span>
      </p>
    </div>
  );
}

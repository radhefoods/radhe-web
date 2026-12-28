import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

/**
 * The mark of a bestseller: a pill of deep leaf green with a line of
 * light along its upper edge and the word in white, without an icon
 * (owner, 2026-12-28: the small medal before the word is gone). It heads
 * the marks in the upper left corner of the picture of a product card;
 * the badge of an offer (`DealBadge`) and "only N left" stand under it.
 * Of the height and the weight of the badge of an offer, and still: only
 * an offer moves.
 *
 * Whether a card carries it is not decided here: the card of a section of
 * the admin's homepage is told so by its section (`bestsellerTag` of the
 * API, `marksBestsellers`), and no other card has it.
 */
export function BestsellerTag({ className }: { className?: string }) {
  const t = useTranslations("product");
  return (
    <span
      data-bestseller
      className={cn(
        "from-leaf-700 to-leaf-900 inline-flex items-center rounded-full bg-linear-135 px-2.5 py-[0.3125rem] text-[0.75rem] leading-none font-bold whitespace-nowrap text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.24),0_6px_12px_-6px_rgb(11_74_49/0.75)]",
        // Beside it stands the heart: on the narrow cards of a row on a
        // phone the pill is set a little smaller, so the two keep a gap.
        "@max-[8.25rem]:px-1.5 @max-[8.25rem]:text-[0.6875rem] @max-[7.25rem]:text-[0.625rem] @max-[7.25rem]:tracking-tight",
        className,
      )}
    >
      {t("badge.bestseller")}
    </span>
  );
}

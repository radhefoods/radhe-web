import { Award } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

/**
 * The mark of a bestseller (owner, 2026-12-27): a pill of deep leaf green
 * with a line of light along its upper edge, a small medal in wheat and
 * the word in white, on the picture of a product card. Of the size and
 * the weight of the badge of an offer (`DealBadge`), which it can stand
 * beside, and still: only an offer moves. Its word is text, so a screen
 * reader says it.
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
        "from-leaf-700 to-leaf-900 inline-flex items-center gap-1 rounded-full bg-linear-135 py-[0.3125rem] pr-2.5 pl-[0.4375rem] text-[0.75rem] leading-none font-bold whitespace-nowrap text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.24),0_6px_12px_-6px_rgb(11_74_49/0.75)]",
        className,
      )}
    >
      <Award
        aria-hidden="true"
        className="text-wheat-400 size-3 shrink-0"
        strokeWidth={2.5}
      />
      {t("badge.bestseller")}
    </span>
  );
}

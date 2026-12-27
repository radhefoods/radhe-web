"use client";

import { Award } from "lucide-react";
import { useTranslations } from "next-intl";
import { useIsBestseller } from "@/features/catalogue/bestsellers";
import type { Id } from "@/lib/api/types";
import { cn } from "@/lib/cn";

/**
 * The tag of a bestseller (owner, 2026-12-27): a pill of deep leaf green
 * with a line of light along its upper edge, a small medal in wheat and
 * the word in white. The same pill wherever a product is shown: in the
 * lower left corner of the picture of a card (the upper corners are the
 * offer's and the heart's), and over the name on the product page. Of the
 * size and the weight of the badge of an offer (`DealBadge`), which it can
 * stand beside, and still: only an offer moves.
 *
 * It shows for the products of the admin's live "Bestsellers" sections
 * (`BestsellersProvider`) and for no other, so it comes and goes with
 * that section; a product that is not one renders nothing.
 */
export function BestsellerTag({
  productId,
  className,
}: {
  /** The product, not the pack size: every size of a bestseller carries it. */
  productId: Id;
  className?: string;
}) {
  const t = useTranslations("product");
  if (!useIsBestseller(productId)) return null;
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

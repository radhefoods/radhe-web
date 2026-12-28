import { BadgeCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import type { Review } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { RatingStars } from "./rating-stars";

/**
 * One published review of a delivered order (ORDER_REVIEWS 4): the stars,
 * the "Verified order" mark, the words and the name of the author, and
 * nothing else. Since 2026-12-28 a public review shows no date and no
 * answer of Radhe Foods (owner): the API sends neither. The customer's
 * own reviews, in the account and on the order, still show both. A
 * frosted card like the other cards of the shop. `clamp` keeps a long
 * text to a few lines where the card is a teaser (the home page).
 */
export async function ReviewCard({
  review,
  locale,
  clamp = false,
  className,
}: {
  review: Review;
  locale: Locale;
  clamp?: boolean;
  className?: string;
}) {
  const t = await getTranslations("reviews");
  return (
    <article
      aria-label={t("reviewBy", { name: review.authorName })}
      className={cn(
        "glass-strong flex flex-col gap-3 rounded-2xl p-5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <RatingStars
          average={review.rating}
          label={t("stars", { count: review.rating })}
          size="md"
        />
        <span className="text-leaf-700 flex items-center gap-1 text-[0.75rem] font-bold tracking-[0.1em] uppercase">
          <BadgeCheck aria-hidden="true" className="size-4" />
          {t("verified")}
        </span>
      </div>
      <p
        // The customer's own words, in the language they were written in.
        lang={review.locale !== locale ? review.locale : undefined}
        className={cn(
          "text-[0.9375rem] leading-relaxed whitespace-pre-line",
          clamp && "line-clamp-5",
        )}
      >
        {review.text}
      </p>
      <p className="text-ink mt-auto text-sm font-semibold">
        {review.authorName}
      </p>
    </article>
  );
}

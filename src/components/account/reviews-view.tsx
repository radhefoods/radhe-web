"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { RatingStars } from "@/components/reviews/rating-stars";
import { buttonStyles } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ErrorAlert } from "@/components/ui/error-alert";
import {
  MY_REVIEWS_QUERY_KEY,
  REVIEWABLE_QUERY_KEY,
  REVIEW_STATUS_TONE,
} from "@/features/reviews/reviews";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import type { MyReview, OrderSummary } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format/dates";
import { AccountHeading } from "./account-heading";
import {
  row,
  rows,
  RowsSkeleton,
  Section,
  textLink,
  Thumbs,
} from "./account-ui";

/** The link to an order, as the rows name it. */
function OrderLink({ orderNumber }: { orderNumber: string }) {
  const t = useTranslations("reviews");
  return (
    <Link
      href={{
        pathname: "/account/orders/[orderNumber]",
        params: { orderNumber },
      }}
      className={cn(textLink, "font-bold")}
    >
      {t("orderNumber", { orderNumber })}
    </Link>
  );
}

/**
 * A delivered order without a review, as one row: its pictures, the order
 * with its date, and the way to the form. Where the row is too narrow for
 * all three, the button stands under the order.
 */
function ReviewableOrder({ order }: { order: OrderSummary }) {
  const t = useTranslations("reviews");
  const locale = useLocale() as Locale;
  return (
    <li className={cn(row, "flex-wrap gap-y-2.5")}>
      <Thumbs
        pictures={order.preview.slice(0, 3).map((item) => item.imageUrl)}
      />
      <div className="flex min-w-36 flex-1 flex-col">
        <p>
          <OrderLink orderNumber={order.orderNumber} />
        </p>
        <p className="text-ink-muted text-sm">
          {order.delivery.deliveredAt &&
            t("deliveredOn", {
              date: formatDate(order.delivery.deliveredAt, locale),
            })}
          {" · "}
          {t("itemCount", { count: order.itemCount })}
        </p>
      </div>
      <Link
        href={{
          pathname: "/account/orders/[orderNumber]",
          params: { orderNumber: order.orderNumber },
        }}
        className={buttonStyles({ size: "sm", className: "shrink-0" })}
      >
        {t("write")}
      </Link>
    </li>
  );
}

/**
 * One of the customer's reviews: the order, the stars with the status, the
 * words, the note of a review that was not published, and the answer of
 * Radhe Foods as a quote behind a leaf line.
 */
function WrittenReview({ review }: { review: MyReview }) {
  const t = useTranslations("reviews");
  const locale = useLocale() as Locale;
  return (
    <li className="grid justify-items-start gap-1.5 py-3.5">
      <p>
        <OrderLink orderNumber={review.orderNumber} />
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <RatingStars
          average={review.rating}
          label={t("stars", { count: review.rating })}
        />
        <Chip tone={REVIEW_STATUS_TONE[review.status]}>
          {t(`status.${review.status}`)}
        </Chip>
      </div>
      <p className="max-w-[44rem] whitespace-pre-line">{review.text}</p>
      <p className="text-ink-muted text-[0.8125rem]">
        {t("writtenOn", { date: formatDate(review.writtenAt, locale) })}
      </p>
      {review.status === "rejected" && review.rejectionNote && (
        <p className="text-sm font-semibold text-red-800">
          {t("rejectionNote", { note: review.rejectionNote })}
        </p>
      )}
      {review.reply && (
        <div className="mt-1 max-w-[44rem] py-0.5 pl-3.5 shadow-[inset_2px_0_0_var(--color-leaf-600)]">
          <p className="text-[0.8125rem] font-bold">{t("reply")}</p>
          <p className="whitespace-pre-line">{review.reply.text}</p>
        </div>
      )}
    </li>
  );
}

/**
 * The reviews page of the account (ORDER_REVIEWS 4): the delivered orders
 * that wait for a review, each leading to its order page where the form
 * is, and the reviews written so far with their status (waiting for
 * approval, published, not published with the note) and the answer of
 * Radhe Foods. Written once: nothing to edit or delete.
 *
 * Two sections on the page, without boxes (owner, 2026-12-25: design A01):
 * the orders as rows between hairlines, the reviews one under the other
 * with a hairline above each.
 */
export function ReviewsView() {
  const t = useTranslations("reviews");
  const tAccount = useTranslations("account");
  const reviewable = useQuery({
    queryKey: REVIEWABLE_QUERY_KEY,
    queryFn: async () => (await api.listReviewable()).items,
    staleTime: 0,
  });
  const mine = useQuery({
    queryKey: MY_REVIEWS_QUERY_KEY,
    queryFn: async () => (await api.listMyReviews()).items,
    staleTime: 0,
  });
  const loadError = reviewable.error ?? mine.error;
  const orders = reviewable.data;
  const written = mine.data;

  return (
    <div className="grid gap-5">
      <AccountHeading
        title={t("title")}
        section={tAccount("nav.reviews")}
        intro={t("pageIntro")}
      />

      {loadError && (!orders || !written) ? (
        <ErrorAlert
          error={loadError}
          title={tAccount("loadError")}
          onRetry={() => {
            void reviewable.refetch();
            void mine.refetch();
          }}
        />
      ) : !orders || !written ? (
        <RowsSkeleton count={2} />
      ) : (
        <div className="grid gap-7">
          <Section title={t("reviewable")} titleId="reviews-open">
            {orders.length === 0 ? (
              <p className="text-ink-muted">{t("nothingToReview")}</p>
            ) : (
              <ul className={rows}>
                {orders.map((order) => (
                  <ReviewableOrder key={order.orderNumber} order={order} />
                ))}
              </ul>
            )}
          </Section>

          <Section title={t("mine")} titleId="reviews-mine">
            {written.length === 0 ? (
              <p className="text-ink-muted">{t("noneYet")}</p>
            ) : (
              <ul className="border-line divide-line divide-y border-t">
                {written.map((review) => (
                  <WrittenReview key={review.id} review={review} />
                ))}
              </ul>
            )}
          </Section>
        </div>
      )}
    </div>
  );
}

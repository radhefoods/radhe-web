import { useTranslations } from "next-intl";
import { fewLeft, orderingReason } from "@/features/catalogue/availability";
import { IntentLink } from "./intent-link";
import type { ProductSummary } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import {
  brandOf,
  formatPackSize,
  formatProductName,
  productTitle,
} from "@/lib/format/product-name";
import { AddToCart } from "./add-to-cart";
import { BestsellerTag } from "./bestseller-tag";
import { cardSlot } from "./card-slot";
import { DealBadge } from "./deal-badge";
import { NotifyMeBell } from "./notify-me";
import { Price } from "./price";
import { ProductImage } from "./product-image";
import { WishlistButton } from "./wishlist-button";

const badge =
  "rounded-full px-2 py-1 text-[0.75rem] leading-none font-bold tabular-nums shadow-[0_1px_2px_rgb(23_33_27/0.12)]";

/**
 * A product in a list, as the one pack size the API shows it as (doc 7).
 * A solid white card with soft corners that lifts under the pointer
 * (2026-10-31: no glass here, so the picture, the name and the price stay
 * crisp), and the same way while the keyboard is on one of its links or
 * buttons; a press changes neither, so nothing moves under a finger. The
 * lifted card throws a soft fall close under itself (`--shadow-lift`;
 * owner, 2026-12-25: the wider one before it was cut by the row and read
 * as a box). The lift glides (the transition names `translate`, which is
 * what the lift sets) and the card stays under a pointer that rests on
 * its lower edge (`hold-pointer`): until 2026-12-20 it jumped, and shook
 * there. The picture on white, as the packshots are shot (owner,
 * 2026-10-23); in its top left corner the badge of a reduced price
 * (`DealBadge`: a deep red pill with a flame and the discount, crossed by
 * a band of light; owner, 2026-12-07) and "only N left", in its top right
 * corner the heart of the wishlist (doc 16), in its bottom left corner
 * the mark of a bestseller (`BestsellerTag`) when the section the card
 * stands in says so (`bestseller`; owner, 2026-12-28: the API's
 * `bestsellerTag` of a homepage section, and nothing else); under the
 * tile the brand as a
 * small tracked line (owner, 2026-10-19; nothing when the admin left
 * none), the name with the size (the size in a quieter tone), then the
 * last row: the price with the regular price crossed out when reduced and
 * the price per unit, and at its end the round trolley that adds the size
 * (owner, 2026-12-07: "Trolley Roll"), where the stepper unfolds in its
 * place, both at the end of one slot, so that the price keeps its width
 * and its place whichever is shown (owner, 2026-10-29). The slot is the
 * room the price leaves in the row. A card narrower than 14 rem (phones,
 * the home page's rows on small tablets) has no room for both side by
 * side: there the price has a line of its own and the slot stands under
 * it, at the right; the card decides by its own width (a container
 * query), as it stands in grids and rows of every width. Nothing else
 * (owner, 2026-10-16): the other sizes are chosen on the product page.
 * The name keeps two lines whether it needs them or not, so the prices
 * and the buttons of a row line up (owner, 2026-10-18). A size that
 * cannot be ordered shows its picture greyed and a quiet pill on the
 * tile, and no add button; while the shop offers "Notify me" (doc 26),
 * the pill of that stands in the button's place (owner, 2026-11-30:
 * "Notify Pill", with its words). On the tap of the add button leaves
 * burst from it (`leaf-burst.ts`).
 */
export function ProductCard({
  product,
  headingLevel = "h3",
  // The page is at most 84 rem wide: beyond it a card stays as it is.
  imageSizes = "(min-width: 1344px) 268px, (min-width: 1024px) 22vw, (min-width: 768px) 30vw, 46vw",
  priority = false,
  bestseller = false,
}: {
  product: ProductSummary;
  headingLevel?: "h2" | "h3";
  imageSizes?: string;
  /**
   * Load the picture at once: the first cards of a page. `"eager"` where
   * another picture heads the page (the home page's hero): at once, but
   * not ahead of that one.
   */
  priority?: boolean | "eager";
  /**
   * The card carries the mark of a bestseller: the section of the admin's
   * homepage it stands in is marked by the API (`bestsellerTag`). The
   * mark is the section's, so no list of the shop sets it.
   */
  bestseller?: boolean;
}) {
  const t = useTranslations("product");
  const href = {
    pathname: "/products/[slug]" as const,
    params: { slug: product.slug },
  };
  const title = productTitle(product.name, product.packSize);
  const brand = brandOf(product.brand);
  const unorderable = orderingReason(product.ordering) !== null;
  const onSale = product.pricing.onSale && !unorderable;
  const left = fewLeft(product.ordering);
  const Heading = headingLevel;

  return (
    <article className="group surface hover:shadow-lift has-[:focus-visible]:shadow-lift ease-glass hold-pointer @container relative flex h-full flex-col rounded-xl p-2 transition-[box-shadow,transform,translate,scale] duration-300 hover:-translate-y-1 has-[:focus-visible]:-translate-y-1">
      <div className="relative">
        <IntentLink
          href={href}
          tabIndex={-1}
          aria-hidden="true"
          className="relative block aspect-square overflow-hidden rounded-lg bg-white p-3"
        >
          <ProductImage
            image={product.image}
            alt=""
            sizes={imageSizes}
            priority={priority}
            fallbackLabel={t("noPicture")}
            className={cn(
              "ease-glass transition-transform duration-500 motion-safe:group-hover:scale-[1.05]",
              unorderable &&
                "opacity-40 grayscale group-has-[[data-back-again]]:opacity-100 group-has-[[data-back-again]]:grayscale-0",
            )}
          />
          {(onSale || left !== null) && (
            <span className="absolute top-2 left-2 flex flex-col items-start gap-1">
              {onSale && (
                <DealBadge percent={product.pricing.discountPercent} />
              )}
              {left !== null && (
                <span className={cn(badge, "bg-wheat-100 text-wheat-800")}>
                  {t("badge.fewLeft", { count: left })}
                </span>
              )}
            </span>
          )}
        </IntentLink>
        <WishlistButton
          productId={product.id}
          name={title}
          className="absolute top-2 right-2"
        />
        {/* The mark of a bestseller, in a corner the others leave free:
            the lower left one, and on a size that cannot be ordered the
            upper left one, since the pill of that size has the lower edge
            and such a card shows neither an offer nor "only N left" up
            there. It covers no other mark, and a tap on it is a tap on
            the picture under it. Outside the picture's link, which is
            hidden from screen readers, so its word is read. */}
        {bestseller && (
          <BestsellerTag
            className={cn(
              "pointer-events-none absolute left-2",
              unorderable ? "top-2" : "bottom-2",
            )}
          />
        )}
        {/* The pill of a size that cannot be ordered, on the greyed
            picture. Both go when "Notify me" learns that the size can be
            ordered again (`data-back-again`, see `notify-me.tsx`). */}
        {unorderable && (
          <div className="absolute right-2 bottom-2 max-w-[calc(100%-1rem)] group-has-[[data-back-again]]:hidden">
            <AddToCart
              variantId={product.variantId}
              name={title}
              ordering={product.ordering}
              size="sm"
              look="card"
            />
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 px-1.5 pt-3 pb-2 sm:px-2">
        {brand && (
          <p className="flex items-center justify-between gap-2 leading-4">
            <span className="text-ink-subtle truncate text-[0.75rem] font-bold tracking-[0.1em] uppercase">
              {brand}
            </span>
          </p>
        )}
        <Heading className="line-clamp-2 min-h-10 text-[0.9375rem] leading-5 font-semibold">
          <IntentLink
            href={href}
            className="hover:text-leaf-700 rounded-xs underline-offset-2 hover:underline"
          >
            {formatProductName(product.name)}{" "}
            <span className="text-ink-muted font-medium whitespace-nowrap">
              ({formatPackSize(product.packSize)})
            </span>
          </IntentLink>
        </Heading>
        {/* The badge on the picture, for those who do not see the picture:
            the picture's link is hidden from screen readers. */}
        {left !== null && (
          <span className="sr-only">{t("badge.fewLeft", { count: left })}</span>
        )}
        {/* The last row: the price, and after it a slot for the add
            button and for the stepper that unfolds in its place, both at
            its right end. The price is as wide as its figures and gives
            way only when the row is too narrow for it and the stepper (the
            slot is never narrower than the stepper); the slot has the rest
            of the row whatever stands in it, so the price neither moves
            nor wraps differently when the stepper opens (owner,
            2026-10-29: the card must look the same before and after). On
            a card narrower than 14 rem the slot moves under the price as a
            row of its own. */}
        <div
          className={cn(
            "mt-auto flex flex-col gap-2 pt-1 @min-[14rem]:flex-row @min-[14rem]:items-end @min-[14rem]:justify-between @min-[14rem]:gap-1.5",
            // The pill of "Notify me" is wider than the add button: where it
            // has no room beside the price, it takes a row of its own.
            unorderable && "@min-[14rem]:flex-wrap",
          )}
        >
          <Price pricing={product.pricing} className="min-w-0" />
          {unorderable ? (
            // The pill of "Notify me" (doc 26) in the add button's place; no
            // slot at all while the shop does not offer the emails.
            <NotifyMeBell variantId={product.variantId} name={title} />
          ) : (
            <div className={cardSlot}>
              <AddToCart
                variantId={product.variantId}
                name={title}
                ordering={product.ordering}
                size="sm"
                look="card"
              />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

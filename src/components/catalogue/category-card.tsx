import { ArrowRight } from "lucide-react";
import { CategoryPicture } from "./category-picture";
import { IntentLink } from "./intent-link";
import type { ApiImage, CategoryEntry } from "@/lib/api/types";
import { cn } from "@/lib/cn";

/**
 * The card around a picture tile and its name: one link, lifting on hover
 * and steady under a pointer that rests on its lower edge (`hold-pointer`).
 */
export const tileCardStyles =
  "group surface hover:shadow-lift ease-glass hold-pointer relative flex h-full flex-col rounded-xl p-2 transition-[box-shadow,transform,translate,scale] duration-300 hover:-translate-y-1";

/** The arrow in the corner of the tile; it turns leaf while the card is hovered. */
export function TileArrow() {
  return (
    <span
      aria-hidden="true"
      className="glass-soft text-leaf-700 ease-glass group-hover:leaf-gradient group-hover:shadow-leaf absolute right-2 bottom-2 grid size-9 place-items-center rounded-full transition-[background-color,color,box-shadow,transform,translate,scale] duration-200 group-hover:scale-105 group-hover:text-white"
    >
      <ArrowRight className="size-4" strokeWidth={2.5} />
    </span>
  );
}

/**
 * A category as one card that is one link (owner, 2026-10-19, the tiles
 * under a product page; since 2026-10-24 also "Popular categories" on the
 * home page; the page of all categories had them until 2026-12-13 and
 * shows `CategoryDirectory` since). The picture of the category fills a
 * mist tile, cropped; while the admin has given the category none, the
 * picture of its first product stands in on white (`standIn`), and without
 * either the Radhe mark is ghosted on the tile (`CategoryPicture`). Under
 * the tile the name, the tagline and how many products the category holds;
 * an arrow in the corner of the tile turns leaf on hover, the picture grows
 * a little and the card lifts. `BrandCard` is the same card for a brand.
 *
 * @param sizes how wide the tile is shown, as for `<img sizes>`
 * @param countLabel "12 products", in the visitor's language
 * @param eager the picture loads at once: it is among the first of the page
 */
export function CategoryCard({
  category,
  standIn = null,
  sizes,
  countLabel,
  eager = false,
  className,
}: {
  category: CategoryEntry;
  standIn?: ApiImage | null;
  sizes: string;
  countLabel: string;
  eager?: boolean;
  className?: string;
}) {
  return (
    <IntentLink
      href={{
        pathname: "/category/[slug]",
        params: { slug: category.slug },
      }}
      className={cn(tileCardStyles, className)}
    >
      <CategoryPicture
        category={category}
        standIn={standIn}
        sizes={sizes}
        eager={eager}
        className="aspect-[4/3] rounded-lg"
      >
        <TileArrow />
      </CategoryPicture>
      <span className="flex flex-1 flex-col gap-0.5 px-2 pt-3 pb-2">
        <span className="font-display text-ink text-[1.0625rem] leading-tight">
          {category.name}
        </span>
        {category.tagline && (
          <span className="text-ink-muted text-[0.8125rem] leading-snug">
            {category.tagline}
          </span>
        )}
        <span className="text-ink-subtle mt-auto pt-1 text-xs font-semibold tabular-nums">
          {countLabel}
        </span>
      </span>
    </IntentLink>
  );
}

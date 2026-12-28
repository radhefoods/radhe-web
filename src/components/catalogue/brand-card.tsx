import { TileArrow, tileCardStyles } from "./category-card";
import { PictureTile } from "./category-picture";
import { IntentLink } from "./intent-link";
import { brandLink } from "@/features/catalogue/homepage";
import type { HomepageBrand } from "@/lib/api/types";
import { cn } from "@/lib/cn";

/**
 * A brand as a card in the look of the category card (a brands section of
 * the admin's homepage, doc 30): the tile with its arrow, and under it the
 * name. A brand is a text on a product and has no logo, so the API sends
 * the picture of one of its products, a packshot that stands whole on
 * white; without one the Radhe mark is ghosted on the tile. The card is
 * one link to the product list filtered by the brand.
 *
 * @param sizes how wide the tile is shown, as for `<img sizes>`
 * @param eager the picture loads at once: it is among the first of the page
 */
export function BrandCard({
  brand,
  sizes,
  eager = false,
  className,
}: {
  brand: HomepageBrand;
  sizes: string;
  eager?: boolean;
  className?: string;
}) {
  return (
    <IntentLink
      href={brandLink(brand.name)}
      className={cn(tileCardStyles, className)}
    >
      <PictureTile
        picture={brand.image}
        alt={brand.name}
        packshot
        sizes={sizes}
        eager={eager}
        className="aspect-[4/3] rounded-lg"
      >
        <TileArrow />
      </PictureTile>
      <span className="flex flex-1 flex-col px-2 pt-3 pb-2">
        <span className="font-display text-ink text-[1.0625rem] leading-tight">
          {brand.name}
        </span>
      </span>
    </IntentLink>
  );
}

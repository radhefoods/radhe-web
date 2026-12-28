import type { ReactNode } from "react";
import { CategoryIcon } from "./category-icon";
import { categoryIconKey } from "@/features/catalogue/category-icon";
import type { ApiImage, CategoryEntry } from "@/lib/api/types";
import { cn } from "@/lib/cn";

/** A picture of the API in its three ready-made widths. */
type Picture = Pick<ApiImage, "sizes">;

/**
 * The picture tile of a card that stands for a group of products (a
 * category, a brand): the picture in the API's ready-made sizes, either
 * filling a mist tile, cropped, or as a packshot whole on white
 * (`packshot`); without a picture the Radhe mark, ghosted, unless the
 * caller brings its own `placeholder`. The picture grows a little while
 * the pointer is on the `group` around it.
 *
 * The tile takes its size, its proportions and its corners from
 * `className`; what is laid over the picture (an arrow) comes as children.
 *
 * The picture says what it shows (`alt`; owner, 2026-12-28), and the tile
 * is not read aloud: the card names the group right under it, and a
 * screen reader would say the name twice.
 *
 * @param alt what the picture stands for: the category, the brand
 * @param sizes how wide the tile is shown, as for `<img sizes>`
 * @param eager the picture loads at once: it is among the first of the page
 */
export function PictureTile({
  picture,
  alt,
  packshot = false,
  sizes,
  eager = false,
  placeholder,
  className,
  children,
}: {
  picture: Picture | null;
  alt: string;
  packshot?: boolean;
  sizes: string;
  eager?: boolean;
  placeholder?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative block overflow-hidden",
        // A product picture is a packshot on white; a picture of its own
        // and the mark stand on mist.
        picture && packshot ? "bg-white" : "bg-mist",
        className,
      )}
    >
      {picture ? (
        // The API's ready-made sizes, as for the product pictures.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={picture.sizes.medium.url}
          srcSet={`${picture.sizes.small.url} ${picture.sizes.small.width}w, ${picture.sizes.medium.url} ${picture.sizes.medium.width}w, ${picture.sizes.large.url} ${picture.sizes.large.width}w`}
          sizes={sizes}
          width={picture.sizes.medium.width}
          height={picture.sizes.medium.height}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className={cn(
            "ease-glass size-full transition-transform duration-500 motion-safe:group-hover:scale-[1.05]",
            packshot ? "object-contain p-3" : "object-cover",
          )}
        />
      ) : (
        (placeholder ?? (
          <span className="grid size-full place-items-center bg-[radial-gradient(closest-side,rgb(255_255_255_/_0.75),transparent)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/radhe-logo-240.webp"
              srcSet="/brand/radhe-logo-160.webp 160w, /brand/radhe-logo-240.webp 240w"
              sizes="120px"
              width={240}
              height={144}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              className="w-[44%] max-w-30 opacity-25"
            />
          </span>
        ))
      )}
      {children}
    </span>
  );
}

/**
 * The picture tile of a category, wherever a category is shown as a card:
 * the picture the admin gave it fills a mist tile, cropped; while it has
 * none, the picture of its first product stands in on white (`standIn`: a
 * packshot, owner 2026-10-23); and without either the tile shows what
 * `fallback` says: the Radhe mark, ghosted (the cards of a row), or the
 * icon of the category in a medallion of glass on a wash of leaf (the
 * page of all categories, where most tiles would otherwise be the same
 * mark).
 *
 * @param sizes how wide the tile is shown, as for `<img sizes>`
 */
export function CategoryPicture({
  category,
  standIn = null,
  sizes,
  fallback = "mark",
  eager = false,
  className,
  children,
}: {
  category: CategoryEntry;
  standIn?: ApiImage | null;
  sizes: string;
  fallback?: "mark" | "icon";
  eager?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const image = category.image;
  return (
    <PictureTile
      picture={image ?? standIn}
      // The admin's words for the picture of the category; else, and for
      // the product that stands in, the name of the category.
      alt={image?.alt?.trim() || category.name}
      packshot={!image}
      sizes={sizes}
      eager={eager}
      placeholder={
        fallback === "icon" ? (
          // The icon in a medallion of glass, lit from above, on a wash of
          // leaf: a tile of its own kind, not a missing picture.
          <span className="from-leaf-50 via-mist to-leaf-100/80 grid size-full place-items-center bg-linear-to-br">
            <span className="ease-glass text-leaf-700 grid aspect-square h-[50%] place-items-center rounded-full bg-white/70 shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgb(255_255_255/0.7),0_16px_30px_-18px_rgb(21_122_75/0.6)] transition-transform duration-500 motion-safe:group-hover:scale-110">
              <CategoryIcon
                name={categoryIconKey(category)}
                className="size-[46%]"
              />
            </span>
          </span>
        ) : undefined
      }
      className={className}
    >
      {children}
    </PictureTile>
  );
}

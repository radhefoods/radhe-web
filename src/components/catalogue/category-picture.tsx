import type { ReactNode } from "react";
import { CategoryIcon } from "./category-icon";
import { categoryIconKey } from "@/features/catalogue/category-icon";
import type { ApiImage, Category } from "@/lib/api/types";
import { cn } from "@/lib/cn";

/**
 * The picture tile of a category, wherever a category is shown as a card:
 * the picture the admin gave it fills a mist tile, cropped; while it has
 * none, the picture of its first product stands in on white (`standIn`: a
 * packshot, owner 2026-10-23); and without either the tile shows what
 * `fallback` says: the Radhe mark, ghosted (the cards of a row), or the
 * icon of the category on a wash of leaf (the page of all categories,
 * where most tiles would otherwise be the same mark). The picture grows a
 * little while the pointer is on the `group` around it.
 *
 * The tile takes its size, its proportions and its corners from
 * `className`; what is laid over the picture (an arrow) comes as children.
 *
 * @param sizes how wide the tile is shown, as for `<img sizes>`
 */
export function CategoryPicture({
  category,
  standIn = null,
  sizes,
  fallback = "mark",
  className,
  children,
}: {
  category: Category;
  standIn?: ApiImage | null;
  sizes: string;
  fallback?: "mark" | "icon";
  className?: string;
  children?: ReactNode;
}) {
  const image = category.image;
  const picture = image ?? standIn;
  return (
    <span
      className={cn(
        "relative block overflow-hidden",
        // A product picture is a packshot on white; the category's own
        // picture and the mark stand on mist.
        !image && standIn ? "bg-white" : "bg-mist",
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
          alt=""
          loading="lazy"
          decoding="async"
          className={cn(
            "ease-glass size-full transition-transform duration-500 motion-safe:group-hover:scale-[1.05]",
            image ? "object-cover" : "object-contain p-3",
          )}
        />
      ) : fallback === "icon" ? (
        <span className="from-leaf-50 to-mist text-leaf-700 grid size-full place-items-center bg-linear-to-br">
          <CategoryIcon
            name={categoryIconKey(category)}
            className="ease-glass size-[40%] transition-transform duration-500 motion-safe:group-hover:scale-110"
          />
        </span>
      ) : (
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
      )}
      {children}
    </span>
  );
}

"use client";

import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import type { ApiImage, PackSize } from "@/lib/api/types";
import { srcSetOf } from "@/lib/catalogue/pictures";
import { cn } from "@/lib/cn";
import { ownImageAlt, productImageAlt } from "@/lib/format/product-name";
import { ProductImage } from "./product-image";

/**
 * How wide the large picture is shown. The page is at most 84 rem wide:
 * beyond it the picture stays as it is, and a share of the window would
 * ask for the 1600 px file. Since the card is one surface (2026-12-20) a
 * single picture is up to 556 px wide there; the value stays 500 px, so
 * that a screen of one and a half pixels per pixel keeps the 800 px file,
 * which it shows 4 % enlarged, instead of fetching the 1600 px file.
 */
const GALLERY_SIZES =
  "(min-width: 1344px) 500px, (min-width: 1024px) 38vw, (min-width: 768px) 44vw, 88vw";

/** The same picture enlarged: twice as wide, so the large file is used. */
const ZOOM_SIZES = "(min-width: 1344px) 1000px, 76vw";

/** How long a browser without `requestIdleCallback` is given to settle. */
const SETTLE_MS = 2000;

/** The pictures on their way, held so that no fetch is dropped half way. */
const underway = new Set<HTMLImageElement>();

/**
 * Fetches pictures the gallery may show next, once the page has loaded
 * and the browser is idle, at low priority and with the `srcset` and the
 * `sizes` of the large picture, so that the browser keeps exactly the file
 * it will show. Nothing on a connection that asks to save data.
 */
export function usePicturesAhead(images: ApiImage[]): void {
  useEffect(() => {
    if (images.length === 0) return;
    const connection = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (connection?.saveData || connection?.effectiveType?.endsWith("2g")) {
      return;
    }

    let idle: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fetchAll = () => {
      for (const image of images) {
        const picture = new Image();
        const done = () => underway.delete(picture);
        picture.onload = done;
        picture.onerror = done;
        underway.add(picture);
        picture.decoding = "async";
        picture.fetchPriority = "low";
        picture.sizes = GALLERY_SIZES;
        picture.srcset = srcSetOf(image);
        picture.src = image.sizes.medium.url;
      }
    };
    const whenIdle = () => {
      if (typeof window.requestIdleCallback === "function") {
        idle = window.requestIdleCallback(fetchAll, { timeout: 2 * SETTLE_MS });
      } else {
        timer = setTimeout(fetchAll, SETTLE_MS);
      }
    };
    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });

    return () => {
      window.removeEventListener("load", whenIdle);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      clearTimeout(timer);
    };
  }, [images]);
}

/** A round arrow on the large picture: the picture before, the next one. */
const arrow =
  "text-ink ease-glass absolute top-1/2 z-2 grid size-[2.625rem] -translate-y-1/2 place-items-center rounded-full bg-white/92 shadow-[0_0_0_1px_rgb(23_33_27/0.09),0_8px_16px_-8px_rgb(23_33_27/0.35)] transition-transform duration-200 hover:scale-108 active:scale-95";

/**
 * The pictures of one pack size of a product (owner, 2026-10-19; per pack
 * size since 2026-11-11, doc VARIANT_IMAGES), since 2026-11-30 in a box
 * of their own that stays in view while the product information scrolls
 * (the page sets that; not on a phone). The box is one white card (owner,
 * 2026-12-20: no frame inside a frame; white since 2026-10-23, as the
 * packshots are shot): the large picture lies on the card itself and
 * reaches its edges, so nothing is drawn around it a second time, and the
 * thumbnails are tiles with an outline beside it, on the left from `lg`
 * and in a row under it below that, the chosen one ringed in leaf. With
 * several pictures the tile carries two round arrows and says which
 * picture of how many it shows ("01 / 04"). Where there is a pointer that
 * hovers, the picture can be enlarged in place: a click on it or on "Zoom"
 * doubles it around the pointer and fetches the large file, the pointer
 * moves it, and a second click, Escape or leaving the tile lets go.
 *
 * The first picture is the page's main picture and loads at once; the tile
 * carries `data-gallery-tile` for the tests. A size without a picture shows the
 * Radhe mark and no thumbnails, never the picture of another size.
 *
 * Every picture says what it shows (`alt`; owner, 2026-12-28): the words
 * the admin wrote for it, else the product with its size, and from the
 * second picture on which one of how many it is, so that no two pictures
 * of a page are described alike.
 */
export function ProductGallery({
  sizeId,
  product,
  images,
  fallbackLabel,
  className,
}: {
  /** The pack size the pictures belong to. */
  sizeId: string;
  /** What the pictures show: the product with the chosen size. */
  product: { name: string; packSize: PackSize; brand: string | null };
  /** Its gallery, main picture first; empty when it has no picture. */
  images: ApiImage[];
  /** The caption under the mark when the size has no picture. */
  fallbackLabel: string;
  className?: string;
}) {
  const t = useTranslations("product");
  // The chosen picture is kept with the size it belongs to. Another size
  // starts at its own first picture, and so does this one when the
  // customer comes back to it: the choice is dropped with the size.
  const [chosen, setChosen] = useState({ sizeId, index: 0, zoomed: false });
  if (chosen.sizeId !== sizeId) {
    setChosen({ sizeId, index: 0, zoomed: false });
  }
  const index = chosen.sizeId === sizeId ? chosen.index : 0;
  const zoomed = chosen.sizeId === sizeId && chosen.zoomed;
  const count = images.length;
  const shown = images[index] ?? images[0] ?? null;
  const name = productImageAlt(product);
  const altOf = (image: ApiImage, position: number) =>
    ownImageAlt(image.alt, product) ??
    (position === 0
      ? name
      : t("gallery.alt", { name, index: position + 1, count }));
  const show = (position: number) =>
    setChosen({ sizeId, index: (position + count) % count, zoomed: false });
  const zoom = (next: boolean) => setChosen({ sizeId, index, zoomed: next });

  /** Where the pointer is on the tile: the point the picture grows around. */
  const aim = (event: PointerEvent<HTMLDivElement> | MouseEvent) => {
    const tile = event.currentTarget as HTMLElement;
    const box = tile.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 100;
    const y = ((event.clientY - box.top) / box.height) * 100;
    tile.style.setProperty("--zx", `${Math.max(0, Math.min(100, x))}%`);
    tile.style.setProperty("--zy", `${Math.max(0, Math.min(100, y))}%`);
  };

  return (
    // One surface, the white card of the product cards (`surface`): it
    // clips the picture at its own corners, and the picture's tile has
    // neither an outline nor corners of its own.
    <div
      className={cn(
        "surface grid overflow-hidden rounded-[1.625rem] md:rounded-[1.75rem] lg:rounded-[2.125rem]",
        count > 1 && "lg:grid-cols-[6.75rem_minmax(0,1fr)]",
        className,
      )}
    >
      <div
        data-gallery-tile=""
        data-zoomed={zoomed || undefined}
        className={cn(
          "group/pic relative aspect-square overflow-hidden p-5 sm:p-6 lg:p-8",
          count > 1 && "lg:col-start-2 lg:row-start-1",
          shown &&
            (zoomed
              ? "[@media(hover:hover)]:cursor-zoom-out"
              : "[@media(hover:hover)]:cursor-zoom-in"),
        )}
        onPointerMove={zoomed ? aim : undefined}
        onPointerLeave={zoomed ? () => zoom(false) : undefined}
        onKeyDown={
          zoomed
            ? (event: KeyboardEvent) => {
                if (event.key === "Escape") zoom(false);
              }
            : undefined
        }
        onClick={(event) => {
          // The picture itself, with a mouse: a finger zooms with two.
          if (!shown || (event.target as HTMLElement).closest("button")) {
            return;
          }
          if (!window.matchMedia("(hover: hover)").matches) return;
          aim(event);
          zoom(!zoomed);
        }}
      >
        <ProductImage
          key={shown?.id ?? "none"}
          image={shown}
          alt={shown ? altOf(shown, images[index] ? index : 0) : ""}
          sizes={zoomed ? ZOOM_SIZES : GALLERY_SIZES}
          priority={shown !== null && shown === images[0]}
          fallbackLabel={fallbackLabel}
          className="ease-glass origin-[var(--zx,50%)_var(--zy,50%)] transition-transform duration-300 group-data-zoomed/pic:scale-200"
        />
        {count > 1 && (
          <>
            <button
              type="button"
              aria-label={t("gallery.previous")}
              onClick={() => show(index - 1)}
              className={cn(arrow, "left-3")}
            >
              <ChevronLeft
                aria-hidden="true"
                className="size-5"
                strokeWidth={2.25}
              />
            </button>
            <button
              type="button"
              aria-label={t("gallery.next")}
              onClick={() => show(index + 1)}
              className={cn(arrow, "right-3")}
            >
              <ChevronRight
                aria-hidden="true"
                className="size-5"
                strokeWidth={2.25}
              />
            </button>
            <span
              aria-hidden="true"
              className="text-ink-subtle absolute bottom-3.5 left-4 z-2 text-[0.78125rem] tracking-[0.04em] tabular-nums"
            >
              <b className="text-ink font-bold">
                {String(index + 1).padStart(2, "0")}
              </b>{" "}
              / {String(count).padStart(2, "0")}
            </span>
          </>
        )}
        {shown && (
          <button
            type="button"
            aria-pressed={zoomed}
            onClick={() => zoom(!zoomed)}
            className="text-ink-muted hover:text-ink absolute right-3 bottom-3 z-2 hidden min-h-8 items-center gap-1.5 rounded-full bg-white/86 px-2.5 text-xs font-semibold shadow-[0_0_0_1px_rgb(23_33_27/0.09)] backdrop-blur-sm transition-colors duration-200 [@media(hover:hover)]:inline-flex"
          >
            {zoomed ? (
              <ZoomOut
                aria-hidden="true"
                className="size-[0.9375rem]"
                strokeWidth={2.25}
              />
            ) : (
              <ZoomIn
                aria-hidden="true"
                className="size-[0.9375rem]"
                strokeWidth={2.25}
              />
            )}
            {t("gallery.zoom")}
          </button>
        )}
      </div>

      {count > 1 && (
        // Beside the picture the strip is as tall as the picture and
        // scrolls inside: many pictures never stretch the box. It keeps
        // the distance to the card's edge that the picture gave up, and a
        // gap to the picture, which is cut at its tile when enlarged.
        <div className="relative mx-3 mb-3 md:mx-3.5 md:mb-3.5 lg:col-start-1 lg:row-start-1 lg:my-5 lg:mr-3 lg:ml-5">
          <ul
            aria-label={t("gallery.label")}
            className="no-scrollbar flex gap-2.5 overflow-x-auto p-0.5 lg:absolute lg:inset-0 lg:flex-col lg:overflow-x-visible lg:overflow-y-auto"
          >
            {images.map((image, position) => {
              const current = image === shown;
              return (
                <li key={image.id} className="shrink-0">
                  <button
                    type="button"
                    aria-label={t("gallery.picture", {
                      index: position + 1,
                      count,
                    })}
                    aria-pressed={current}
                    onClick={() => show(position)}
                    className={cn(
                      "ease-glass block size-[3.625rem] overflow-hidden rounded-[0.875rem] bg-white p-1.5 transition-[box-shadow,opacity,transform,translate,scale] duration-200 active:scale-95 lg:size-auto lg:w-full",
                      current
                        ? "shadow-[0_0_0_2px_var(--color-leaf-600)]"
                        : "opacity-75 shadow-[0_0_0_1px_rgb(23_33_27/0.09)] hover:-translate-y-0.5 hover:opacity-100",
                    )}
                  >
                    <span className="block aspect-square">
                      {/* Not read aloud: the button has its own name. */}
                      <ProductImage
                        image={image}
                        alt={altOf(image, position)}
                        sizes="76px"
                        fallbackLabel=""
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

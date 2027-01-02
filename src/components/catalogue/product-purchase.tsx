"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Info, ShoppingCart, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";
import { LocaleAlternates } from "@/components/shell/locale-switcher";
import { buttonStyles } from "@/components/ui/button";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { useCart } from "@/features/cart/cart";
import { leafBurst } from "@/features/cart/leaf-burst";
import {
  cappedByLimit,
  fewLeft,
  orderingReason,
} from "@/features/catalogue/availability";
import { bestValueOf } from "@/features/catalogue/best-value";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import type {
  ApiImage,
  Cents,
  Id,
  Ordering,
  ProductDetail,
  ProductVariant,
} from "@/lib/api/types";
import { clampToOrdering } from "@/lib/cart/guest-cart";
import {
  currentGalleryOf,
  mainPicturesOfOtherSizes,
  packSizesOf,
} from "@/lib/catalogue/pictures";
import { cn } from "@/lib/cn";
import { formatBasePrice, formatMoney } from "@/lib/format/money";
import {
  formatPackSize,
  formatProductName,
  productTitle,
} from "@/lib/format/product-name";
import { productPageTitle } from "@/lib/seo/title";
import { AddToCart } from "./add-to-cart";
import { DealBadge } from "./deal-badge";
import { useNotifyControl } from "./notify-me";
import { NotifyMeBarButton, NotifyMePanel } from "./notify-me-panel";
import { ProductGallery, usePicturesAhead } from "./product-gallery";
import { WishlistButton } from "./wishlist-button";

// The product page is one page for every pack size of a product (doc 7). The
// server renders it for the size its address names; choosing another size
// changes the headline, the pictures, the price, the stock, the item number
// and the address in place, without a request: every size came with the
// page. The parts below are the ones that follow the chosen size.

interface Selection {
  product: ProductDetail;
  /** The sizes to choose from, smallest first. */
  variants: ProductVariant[];
  /** The size the page shows right now. */
  variant: ProductVariant;
  /** Whether the size can be ordered: asked again when the page opens. */
  ordering: Ordering | null;
  /** The same for any of the sizes, for the picker. */
  orderingOf: (variant: ProductVariant) => Ordering | null;
  /** The pictures of the size the page shows, as the API has them now. */
  pictures: ApiImage[];
  /** Shows a size; with an address, the browser's address follows. */
  select: (variant: ProductVariant, href?: string) => void;
}

const SelectionContext = createContext<Selection | null>(null);

function useSelection(): Selection {
  const value = useContext(SelectionContext);
  if (!value) {
    throw new Error("This part of the product page needs <PackSizes> above.");
  }
  return value;
}

/** The block of "Notify me" on the page: the bar of the phone leads to it. */
const NOTIFY_PANEL_ID = "notify-me";

/** How long the spoken "Added" stays for screen readers. */
const ANNOUNCED_FOR_MS = 1500;

const productHref = (slug: string) => ({
  pathname: "/products/[slug]" as const,
  params: { slug },
});

/** The last part of an address: the slug of the size it names. */
function slugOfPath(pathname: string): string {
  return decodeURIComponent(pathname.split("/").filter(Boolean).at(-1) ?? "");
}

/**
 * Holds the chosen pack size for the parts of the product page below it.
 * The page itself is cached, so what must be current is asked for again,
 * once for all sizes: whether and how much of each size can be ordered
 * (nothing is reserved before a payment, so the stock can change at any
 * moment), and the pictures (owner, 2026-11-11). The address of a picture
 * ends with the picture: when the admin replaces or removes one, the API
 * deletes its file, and the page of the last five minutes names a file
 * that is gone, or none where there is one now. The name, the texts and
 * the prices stay those of the page.
 */
export function PackSizes({
  product,
  children,
}: {
  product: ProductDetail;
  children: ReactNode;
}) {
  const locale = useLocale() as Locale;
  const variants = useMemo(() => packSizesOf(product), [product]);
  const [variantId, setVariantId] = useState(product.variantId);
  const variant = variants.find((v) => v.id === variantId) ?? variants[0];

  const fresh = useQuery({
    queryKey: ["product-ordering", product.id, locale],
    queryFn: async () => (await api.getProduct(product.slug)).product,
    staleTime: 30_000,
  });
  const freshVariants = fresh.data?.variants;
  const orderingOf = useCallback(
    (size: ProductVariant) =>
      freshVariants?.find((v) => v.id === size.id)?.ordering ?? size.ordering,
    [freshVariants],
  );
  const ordering = orderingOf(variant);
  const freshProduct = fresh.data;
  const pictures = useMemo(
    () => currentGalleryOf(product, variant, freshProduct),
    [product, variant, freshProduct],
  );

  const select = useCallback((next: ProductVariant, href?: string) => {
    setVariantId(next.id);
    if (href) window.history.pushState(null, "", href);
  }, []);

  // The tab's title names the chosen size; the rest of it (the shop)
  // stays. The title in the page is the one of the address the server
  // rendered, and the router writes it again whenever the address changes
  // (a change of size is one): so the title is watched, and put right
  // whenever it names another size of this product.
  const wantedTitle = productPageTitle(product, variant.packSize);
  useEffect(() => {
    const titles = variants.map((size) =>
      productPageTitle(product, size.packSize),
    );
    const apply = () => {
      const current = document.title;
      if (current.includes(wantedTitle)) return;
      const other = titles.find((title) => current.includes(title));
      if (other) document.title = current.replace(other, wantedTitle);
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [product, variants, wantedTitle]);

  // Back and forward move between the addresses of the sizes.
  useEffect(() => {
    const onPopState = () => {
      const slug = slugOfPath(window.location.pathname);
      const match = variants.find((v) => v.slug === slug);
      if (match) select(match);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [variants, select]);

  const value = useMemo<Selection>(
    () => ({
      product,
      variants,
      variant,
      ordering,
      orderingOf,
      pictures,
      select,
    }),
    [product, variants, variant, ordering, orderingOf, pictures, select],
  );

  // The language switch keeps the size. The API answers to the slug of
  // either language, and the page then moves to its own address.
  const alternates =
    variant.id === product.variantId
      ? { en: productHref(product.slugs.en), de: productHref(product.slugs.de) }
      : { en: productHref(variant.slug), de: productHref(variant.slug) };

  return (
    <SelectionContext.Provider value={value}>
      <LocaleAlternates hrefs={alternates} />
      {children}
    </SelectionContext.Provider>
  );
}

/**
 * The pictures of the chosen size (doc VARIANT_IMAGES): its own gallery,
 * which starts at its main picture whenever the size changes, by a click
 * in the picker as by the browser's back and forward; the mark of the
 * shop for a size without a picture, never the picture of another size.
 * They are the pictures the API has now (`pictures`): those of the page
 * until the fresh answer is there, which changes nothing on the screen
 * unless the admin changed a picture since the page was rendered.
 * The main pictures of the other sizes are fetched once the page is idle,
 * so that a change of size shows its picture at once.
 */
export function PackSizeGallery({
  fallbackLabel,
  className,
}: {
  /** The caption under the mark when the chosen size has no picture. */
  fallbackLabel: string;
  className?: string;
}) {
  const { product, variant, pictures } = useSelection();
  const ahead = useMemo(() => mainPicturesOfOtherSizes(product), [product]);
  usePicturesAhead(ahead);
  return (
    <ProductGallery
      sizeId={variant.id}
      product={{
        name: product.name,
        packSize: variant.packSize,
        brand: product.brand,
      }}
      images={pictures}
      fallbackLabel={fallbackLabel}
      className={className}
    />
  );
}

/**
 * The headline: the name of the product, and the chosen size after it in
 * a quieter tone, as the cards write it (owner, 2026-11-30).
 */
export function PackSizeHeadline({ className }: { className?: string }) {
  const { product, variant } = useSelection();
  return (
    <h1 className={className}>
      {formatProductName(product.name)}{" "}
      <span className="text-ink-subtle font-medium whitespace-nowrap">
        ({formatPackSize(variant.packSize)})
      </span>
    </h1>
  );
}

/**
 * The price of the chosen size: what it costs, large; when reduced, the
 * regular price crossed out and the badge of the cards (`DealBadge`); and beside
 * them the note ("Tax included.", owner, 2026-11-30). The price per
 * kilogram, litre or piece stands in every capsule of the size picker
 * right below; a product that comes in one size has no picker, so its
 * price per unit stands here, before the note.
 *
 * Under it, where the API says so, the reference price of German price
 * law (§ 11 PAngV, 2026-12-14): the lowest price of the 30 days before an
 * automatic discount began (`pricing.lowestPriorPrice`), shown when it is
 * below the crossed-out regular price. It is the chosen size's, like the
 * price; the shop compares the two figures and works out neither.
 */
export function PackSizePrice({
  note,
  className,
}: {
  note?: ReactNode;
  className?: string;
}) {
  const t = useTranslations("product");
  const locale = useLocale() as Locale;
  const { variant, variants } = useSelection();
  const { pricing } = variant;
  const alone = variants.length < 2;
  const prior = pricing.lowestPriorPrice ?? null;
  const line = (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-2 tabular-nums">
      {pricing.onSale && <span className="sr-only">{t("currentPrice")}:</span>}
      <span
        // Mounted afresh with the size, so the new price ticks in.
        key={variant.id}
        className={cn(
          "font-display animate-tick text-[2.125rem] leading-none",
          pricing.onSale && "text-red-600",
        )}
      >
        {formatMoney(pricing.price, locale)}
      </span>
      {pricing.onSale && (
        <>
          <span className="sr-only">{t("regularPrice")}:</span>
          <s className="text-ink-subtle text-[1.0625rem] font-medium">
            {formatMoney(pricing.regularPrice, locale)}
          </s>
          <DealBadge
            percent={pricing.discountPercent}
            className="self-center"
          />
        </>
      )}
      {(alone || note) && (
        <span className="text-ink-muted text-[0.84375rem]">
          {alone && formatBasePrice(pricing.basePrice, locale)}
          {alone && note && " · "}
          {note}
        </span>
      )}
    </p>
  );
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {line}
      {prior !== null && prior < pricing.regularPrice && (
        <p className="text-ink-muted text-[0.84375rem] tabular-nums">
          {t("lowestPriorPrice", { price: formatMoney(prior, locale) })}
        </p>
      )}
    </div>
  );
}

/** The item number of the chosen size, for the details table. */
export function PackSizeSku() {
  const { variant } = useSelection();
  return <>{variant.sku}</>;
}

/**
 * The sizes to choose from, as one row of capsules on a recessed track
 * (owner, 2026-11-30, after the product page design of the lab): each
 * capsule names the size and its price per kilogram, litre or piece
 * (owner, 2026-10-23: the price per unit is what compares the sizes; the
 * price of the pack stands above, large, for the chosen one), so the
 * customer compares without switching (owner, 2026-10-22). The chosen one
 * is the white thumb of the track, which slides to it; a size that cannot
 * be ordered has its name struck through and says why in the price's
 * place. Each capsule is a link to the size's own address, so it can be
 * opened in a new tab or found by a crawler; a plain click switches the
 * page in place instead. A track with few sizes is only as wide as they
 * need; one with many scrolls sideways inside. Nothing is shown when the
 * product comes in one size only.
 */
export function PackSizePicker({ className }: { className?: string }) {
  const t = useTranslations("product");
  const locale = useLocale() as Locale;
  const { variants, variant, select, orderingOf } = useSelection();
  if (variants.length < 2) return null;
  const chosenAt = Math.max(
    0,
    variants.findIndex((size) => size.id === variant.id),
  );
  return (
    // The margin and the padding keep the thumb's shadow from being cut.
    <div className={cn("no-scrollbar -m-1.5 overflow-x-auto p-1.5", className)}>
      <div
        style={{ "--sizes": variants.length } as CSSProperties}
        className="bg-ink/6 relative w-[max(100%,calc(var(--sizes)*5.5rem))] rounded-full p-1 shadow-[inset_0_1px_2px_rgb(23_33_27/0.08)] sm:w-[max(min(100%,calc(var(--sizes)*7rem)),calc(var(--sizes)*5.5rem))]"
      >
        <span
          aria-hidden="true"
          style={{ transform: `translateX(${chosenAt * 100}%)` }}
          className="ease-glass absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/var(--sizes))] rounded-full bg-white shadow-[0_1px_2px_rgb(23_33_27/0.14),0_6px_14px_-6px_rgb(23_33_27/0.3)] transition-transform duration-[420ms]"
        />
        <ul
          aria-label={t("packSize")}
          style={{
            gridTemplateColumns: `repeat(${variants.length}, minmax(0, 1fr))`,
          }}
          className="relative grid"
        >
          {variants.map((size) => {
            const chosen = size.id === variant.id;
            const reason = orderingReason(orderingOf(size));
            return (
              <li key={size.id} className="grid min-w-0">
                <Link
                  href={productHref(size.slug)}
                  prefetch={false}
                  aria-current={chosen ? "page" : undefined}
                  onClick={(event) => {
                    // A modifier or another button means "in a new tab".
                    if (
                      event.button !== 0 ||
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey
                    ) {
                      return;
                    }
                    event.preventDefault();
                    select(size, event.currentTarget.href);
                  }}
                  className="grid min-h-14 place-items-center content-center gap-0.5 rounded-full px-1.5 py-[0.4375rem] text-center transition-colors duration-200"
                >
                  <span
                    className={cn(
                      "text-[0.90625rem] leading-[1.15] font-semibold",
                      reason
                        ? "text-ink-subtle line-through decoration-[1.5px]"
                        : chosen
                          ? "text-ink"
                          : "text-ink-muted",
                    )}
                  >
                    {formatPackSize(size.packSize)}
                  </span>
                  <span
                    className={cn(
                      "text-xs leading-tight tabular-nums",
                      reason
                        ? "text-ink-subtle font-medium text-balance"
                        : size.pricing.onSale
                          ? "font-semibold text-red-600"
                          : "text-ink-muted font-medium",
                    )}
                  >
                    {reason
                      ? t(`reason.${reason}`)
                      : formatBasePrice(size.pricing.basePrice, locale)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/**
 * One line under the sizes, about the chosen one: its stock ("In stock",
 * or "Only N left" in wheat, from the fresh ordering the page asks for),
 * "Best value" when no other size that can be ordered costs less per unit, and the delivery
 * estimate of the settings behind a truck (owner, 2026-10-22). Nothing
 * when the size cannot be ordered: the buying row says why.
 */
export function PackSizeNote({
  deliveryEstimate,
  className,
}: {
  /** `delivery.estimate` of the settings in the page's language, or `null`. */
  deliveryEstimate: string | null;
  className?: string;
}) {
  const t = useTranslations("product");
  const { variants, variant, ordering, orderingOf } = useSelection();
  // Among the sizes that can be ordered now: a size that is sold out is
  // no offer, however little it would cost.
  const best = useMemo(
    () =>
      bestValueOf(
        variants.filter((size) => orderingReason(orderingOf(size)) === null),
      ),
    [variants, orderingOf],
  );
  if (orderingReason(ordering) !== null) return null;
  const left = fewLeft(ordering);
  return (
    <ul
      className={cn(
        "flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[0.84375rem] leading-snug",
        className,
      )}
    >
      <li
        className={cn(
          "font-semibold",
          left !== null ? "text-wheat-800" : "text-leaf-700",
        )}
      >
        {left !== null ? t("badge.fewLeft", { count: left }) : t("inStock")}
      </li>
      {best === variant.id && (
        <li className="text-leaf-700 font-semibold">{t("bestValue")}</li>
      )}
      {deliveryEstimate && (
        <li className="text-ink-muted flex items-center gap-1.5 font-medium">
          <Truck aria-hidden="true" className="text-leaf-700 size-4 shrink-0" />
          <span>{deliveryEstimate}</span>
        </li>
      )}
    </ul>
  );
}

/** The heart of the wishlist for the chosen size (doc 16), at the end of the buying row since 2026-11-30. */
function PackSizeWishlist() {
  const { product, variant } = useSelection();
  return (
    <WishlistButton
      productId={product.id}
      variantId={variant.id}
      name={productTitle(product.name, variant.packSize)}
      look="row"
    />
  );
}

/**
 * The number and the button of the buying row (owner, 2026-11-30, after
 * the product page design of the lab). The look is the design's; what the
 * two do is the shop's: the number is how many of this size the customer
 * takes, and once the size is in the cart it is the cart's own number,
 * changed at once and removed at the minimum, as on a card. Before that it
 * is chosen here and the button puts that many into the cart, saying what
 * they cost together (the price of the page times the number; the bill of
 * the cart stays the API's). In the cart, the button's place says so and
 * leads to the cart. The button shortens in a narrow row: no icon, no
 * amount, and in German the shorter word.
 */
function BuyControls({
  variantId,
  name,
  ordering,
  price,
}: {
  variantId: Id;
  name: string;
  ordering: Ordering | null;
  price: Cents;
}) {
  const t = useTranslations("product");
  const locale = useLocale() as Locale;
  const cart = useCart();
  const inCart = cart.quantityOf(variantId);
  const min = ordering?.minQuantity ?? 1;
  const max = ordering?.canOrder ? ordering.maxQuantity : null;
  // How many to add, while the size is not in the cart yet; kept inside
  // what can be ordered right now.
  const [chosen, setChosen] = useState(min);
  const wanted = clampToOrdering(chosen, ordering);
  // The link took the button's place just now: it rises once.
  const [justAdded, setJustAdded] = useState(false);
  // "Added", spoken once per tap: the button the reader was on is gone.
  const [announced, setAnnounced] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const add = (event: MouseEvent<HTMLButtonElement>) => {
    cart.setQuantity(variantId, wanted);
    setJustAdded(true);
    leafBurst(event.currentTarget);
    setAnnounced(t("added"));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAnnounced(""), ANNOUNCED_FOR_MS);
  };
  const labels = {
    quantity: t("quantityNamed", { name }),
    increase: t("increase"),
    decrease: t("decrease"),
    remove: t("remove"),
  };
  // Narrower at the sides in a narrow row, so that the words keep whole.
  const pill =
    "min-h-[3.375rem] min-w-0 flex-1 px-3 @min-[22rem]/buy:px-4 @min-[27rem]/buy:px-6";

  return (
    <>
      {inCart > 0 ? (
        <QuantityStepper
          value={inCart}
          min={min}
          max={max}
          size="lg"
          look="field"
          className="w-auto shrink-0"
          onChange={(next) => {
            cart.setQuantity(variantId, next);
            // Taken out again: the next choice starts at the minimum.
            if (next === 0) {
              setChosen(min);
              setJustAdded(false);
            }
          }}
          labels={labels}
        />
      ) : (
        <QuantityStepper
          value={wanted}
          min={min}
          max={max}
          size="lg"
          look="field"
          removeAtMin={false}
          className="w-auto shrink-0"
          onChange={setChosen}
          labels={labels}
        />
      )}
      {inCart > 0 ? (
        <Link
          href="/cart"
          aria-label={t("inCartNamed", { name })}
          className={cn(
            "bg-leaf-50/90 text-leaf-800 hover:bg-leaf-100 ease-glass inline-flex items-center justify-center gap-2 rounded-full text-[0.9375rem] leading-tight font-bold whitespace-nowrap shadow-[inset_0_0_0_1.5px_rgb(21_122_75/0.22)] transition-[background-color,transform,translate,scale] duration-200 active:scale-[0.98] @min-[22rem]/buy:text-base",
            pill,
            justAdded && "animate-rise",
          )}
        >
          <Check
            aria-hidden="true"
            className="hidden size-[1.1875rem] shrink-0 @min-[27rem]/buy:block"
            strokeWidth={2.75}
          />
          <span className="truncate">{t("inCart")}</span>
          <ArrowRight
            aria-hidden="true"
            className="hidden size-[1.125rem] shrink-0 @min-[22rem]/buy:block"
            strokeWidth={2.25}
          />
        </Link>
      ) : (
        <button
          type="button"
          aria-label={t("addNamed", { name })}
          onClick={add}
          className={cn(
            buttonStyles({ size: "lg" }),
            pill,
            "text-base font-bold whitespace-nowrap @min-[27rem]/buy:text-[1.03125rem]",
          )}
        >
          <ShoppingCart
            aria-hidden="true"
            className="hidden size-[1.1875rem] shrink-0 @min-[27rem]/buy:block"
            strokeWidth={2.25}
          />
          {/* The whole word where the row has room for it. */}
          <span className="hidden @min-[22rem]/buy:inline">
            {t("addToCart")}
          </span>
          <span className="@min-[22rem]/buy:hidden">{t("addCompact")}</span>
          <span
            aria-hidden="true"
            className="hidden tabular-nums before:mr-2.5 before:opacity-60 before:content-['·'] @min-[32rem]/buy:inline"
          >
            {formatMoney(price * wanted, locale)}
          </span>
        </button>
      )}
      {/* Always in the tree, so that the change of its text is read out. */}
      <span role="status" className="sr-only">
        {announced}
      </span>
    </>
  );
}

/**
 * The buying part of the page (owner, 2026-11-30, after the product page
 * design of the lab): one row with the number, the add-to-cart button and
 * the heart of the wishlist at its end (`BuyControls`); under it the
 * limits of the chosen size, and on phones the add-to-cart control fixed
 * above the tab bar. When the size cannot be ordered, a quiet pill in the
 * row says so instead of the number and the button, and while the shop
 * offers it, "Notify me" stands under the row (doc 26) and, on phones, in
 * the pill's place in the bar. The stock and the delivery estimate stand
 * above, with the sizes (`PackSizeNote`).
 */
export function ProductPurchase({ className }: { className?: string }) {
  const t = useTranslations("product");
  const locale = useLocale() as Locale;
  const { product, variant, ordering } = useSelection();
  const name = productTitle(product.name, variant.packSize);
  const canOrder = orderingReason(ordering) === null;
  // "Notify me" for the chosen size; each size keeps what was said about it.
  const notify = useNotifyControl(variant.id, "page");
  const notifies = !canOrder && notify.offered;

  // The limits of the chosen size, under the row.
  const hints: string[] = [];
  if (canOrder && ordering) {
    if (cappedByLimit(ordering)) {
      hints.push(t("maxPerOrder", { count: ordering.maxQuantity }));
    }
    if (ordering.minQuantity > 1) {
      hints.push(t("minPerOrder", { count: ordering.minQuantity }));
    }
  }

  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      <div className="@container/buy flex flex-wrap items-stretch gap-2.5">
        {canOrder ? (
          // Each size has its own number: another size starts afresh.
          <BuyControls
            key={variant.id}
            variantId={variant.id}
            name={name}
            ordering={ordering}
            price={variant.pricing.price}
          />
        ) : (
          <AddToCart
            variantId={variant.id}
            name={name}
            ordering={ordering}
            className="min-h-[3.375rem] min-w-0 flex-1 text-[0.9375rem]"
          />
        )}
        <PackSizeWishlist />
      </div>

      {notifies && (
        <NotifyMePanel control={notify} name={name} id={NOTIFY_PANEL_ID} />
      )}

      {hints.length > 0 && (
        <ul className="text-ink-muted flex flex-col gap-1 text-[0.84375rem]">
          {hints.map((hint) => (
            <li key={hint} className="flex items-center gap-2">
              <Info
                aria-hidden="true"
                className="text-leaf-700 size-4 shrink-0"
              />
              {hint}
            </li>
          ))}
        </ul>
      )}

      {/* On phones the same control stays in reach above the tab bar. */}
      <div
        // Named for what must stand clear of it (the chat button).
        data-foot-bar=""
        className="glass-strong shadow-float fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-30 flex items-center gap-3 rounded-t-2xl px-4 py-2.5 md:hidden"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="font-display text-lg tabular-nums">
            {formatMoney(variant.pricing.price, locale)}
          </p>
        </div>
        {/* "Notify me" while there is something to ask. Once the customer
            waits, or the visitor's form or its answer is in the page, the
            bar says why the size cannot be ordered, as it does without. */}
        {notifies &&
        !notify.waiting &&
        !notify.local.form &&
        !notify.local.asked ? (
          <NotifyMeBarButton
            control={notify}
            name={name}
            panelId={NOTIFY_PANEL_ID}
            // As wide as its words, on one line: "Benachrichtigen Sie
            // mich" broke in two inside a button of a fixed width and
            // made the bar a line higher. The name beside it gives way
            // (it is cut with an ellipsis); on the narrowest phones the
            // button keeps its old width and may break.
            className="min-w-40 shrink-0 whitespace-nowrap max-[22.5rem]:w-44 max-[22.5rem]:min-w-0 max-[22.5rem]:whitespace-normal"
          />
        ) : (
          <AddToCart
            variantId={variant.id}
            name={name}
            ordering={ordering}
            size="sm"
            className="w-40 shrink-0"
          />
        )}
      </div>
    </div>
  );
}

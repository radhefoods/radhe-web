"use client";

import { ShoppingBag, Trash2, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { usePaymentList } from "@/features/payments/payment-ways";
import { ProductImage } from "@/components/catalogue/product-image";
import { Alert } from "@/components/ui/alert";
import { Button, buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { Skeleton } from "@/components/ui/skeleton";
import { useCart } from "@/features/cart/cart";
import { freeDeliveryCodeOf } from "@/features/cart/shipping";
import { useBill } from "@/features/cart/use-bill";
import { withoutCancelledCheckout } from "@/features/checkout/cancelled";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { BillLine } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDiscount, formatMoney } from "@/lib/format/money";
import { CartCheckout } from "./cart-checkout";
import { FreeDeliveryProgress } from "./free-delivery-progress";
import { BoxShipping } from "./box-shipping";
import {
  brandOf,
  formatPackSize,
  formatProductName,
  productImageAlt,
  productTitle,
} from "@/lib/format/product-name";

/**
 * One pack size in the cart, a row of the one glass panel (owner,
 * 2026-11-24, after the cart design "Liquid Glass" of the lab): the
 * picture on white with a soft green fall; the brand, the name with the
 * size in a quieter tone, and the price per pack set like a price of the
 * catalogue (red when reduced, with the regular price struck through and
 * the saving as a small red badge, no word around it); then the stepper
 * and, at the end, the way to take the line out. Nothing else (owner,
 * 2026-12-25): until then the row also said what the line comes to and
 * carried the heart of the wishlist; what the cart comes to stands in the
 * summary beside the list, and the heart on the product's card and page.
 *
 * From `sm` the list is the grid and every row a subgrid of it
 * (`grid-cols-subgrid`), so the steppers of all rows stand under each
 * other whatever the names take. On phones the texts have the first row
 * beside the picture, and the stepper and the bin share the second, one
 * at either end. A line the API objects to carries its message and a
 * one-tap fix.
 */
function CartLine({ line, updating }: { line: BillLine; updating: boolean }) {
  const t = useTranslations("cart");
  const tProduct = useTranslations("product");
  const locale = useLocale() as Locale;
  const cart = useCart();
  const { product, ordering, issue } = line;
  // The number the customer chose shows at once; prices follow from the API.
  const quantity = cart.quantityOf(line.variantId);
  const name = product
    ? productTitle(product.name, product.packSize)
    : tProduct("reason.product_unavailable");
  const brand = brandOf(product?.brand);
  // The line's price is what the customer pays per pack; next to it the
  // regular price when the size is reduced.
  const reduced =
    product !== null && line.unitPrice < product.pricing.regularPrice;
  const min = ordering?.minQuantity ?? 1;
  // The stock and the product's limit, whichever is lower (doc 7.1).
  const max = ordering?.maxQuantity ?? null;
  const href = product && {
    pathname: "/products/[slug]" as const,
    params: { slug: product.slug },
  };

  return (
    <li className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 py-3.5 sm:col-span-full sm:grid-cols-subgrid sm:gap-x-4">
      {/* The picture says what it shows, and is not read aloud: the name
          of the product stands right beside it. */}
      <div
        aria-hidden="true"
        className={cn(
          "row-span-2 aspect-square self-start overflow-hidden rounded-md bg-white p-1 shadow-[0_0_0_1px_rgb(23_33_27/0.06),0_10px_20px_-14px_rgb(15_92_56/0.5)] sm:row-span-1 sm:self-center",
          issue && "opacity-60",
        )}
      >
        <ProductImage
          image={product?.image ?? null}
          alt={product ? productImageAlt(product) : ""}
          sizes="80px"
          fallbackLabel=""
        />
      </div>

      <div className="col-span-2 flex min-w-0 flex-col gap-0.5 self-center sm:col-span-1">
        {brand && (
          <p className="text-ink-subtle truncate text-[0.75rem] leading-4 font-bold tracking-[0.1em] uppercase">
            {brand}
          </p>
        )}
        <p className="text-[0.96875rem] leading-snug font-bold">
          {href && product ? (
            <>
              <Link
                href={href}
                className="hover:text-leaf-700 tap-pad rounded-xs underline-offset-2 hover:underline"
              >
                {formatProductName(product.name)}
              </Link>{" "}
              <span className="text-ink-muted font-medium whitespace-nowrap">
                ({formatPackSize(product.packSize)})
              </span>
            </>
          ) : (
            name
          )}
        </p>
        {product && (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
            {reduced && (
              <span className="sr-only">{tProduct("currentPrice")}: </span>
            )}
            <span
              className={cn(
                "font-display text-[0.96875rem] leading-none",
                reduced && "text-red-600",
              )}
            >
              {formatMoney(line.unitPrice, locale)}
            </span>
            {reduced && (
              <>
                <span className="sr-only">{tProduct("regularPrice")}:</span>
                <s className="text-ink-subtle text-sm leading-none">
                  {formatMoney(product.pricing.regularPrice, locale)}
                </s>
                {product.pricing.discountPercent > 0 && (
                  <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[0.75rem] leading-none font-bold text-red-800">
                    {formatDiscount(product.pricing.discountPercent, locale)}
                  </span>
                )}
              </>
            )}
          </p>
        )}
      </div>

      {/* The stepper: a pill of clear glass. A line whose product is gone
          has none; its place in the grid stays empty. */}
      {product && issue !== "product_not_found" ? (
        <QuantityStepper
          value={quantity}
          min={1}
          max={max}
          removeAtMin={false}
          size="sm"
          look="outline"
          className={cn(
            "w-28 transition-opacity duration-200",
            updating && "opacity-70",
          )}
          onChange={(next) => cart.setQuantity(line.variantId, next)}
          labels={{
            quantity: tProduct("quantityNamed", { name }),
            increase: tProduct("increase"),
            decrease: tProduct("decrease"),
            remove: tProduct("remove"),
          }}
        />
      ) : (
        <span aria-hidden="true" />
      )}

      <button
        type="button"
        aria-label={t("removeNamed", { name })}
        onClick={() => cart.setQuantity(line.variantId, 0)}
        className="text-ink-muted ease-glass -mr-1.5 grid size-9 shrink-0 place-items-center justify-self-end rounded-full transition-[background-color,color,transform,translate,scale] duration-200 hover:bg-red-50 hover:text-red-600 active:scale-90"
      >
        <Trash2 aria-hidden="true" className="size-[18px]" />
      </button>

      {issue && (
        <div className="col-span-full flex flex-wrap items-center gap-x-4 gap-y-2 rounded-sm bg-red-50/90 px-3.5 py-2.5 text-sm font-semibold text-red-800 ring-1 ring-red-600/15">
          <p className="min-w-0 flex-1">
            {t(`issue.${issue}`, { min, max: max ?? 0 })}
          </p>
          {issue === "quantity_below_minimum" && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => cart.setQuantity(line.variantId, min)}
            >
              {t("setTo", { count: min })}
            </Button>
          )}
          {issue === "quantity_above_maximum" && max !== null && max > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => cart.setQuantity(line.variantId, max)}
            >
              {t("setTo", { count: max })}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * The two columns of the page, shared with the placeholder: from `lg` the
 * list and, beside it, the summary; below, the summary follows the list.
 */
const columns =
  "grid items-start gap-x-7 gap-y-[1.125rem] lg:grid-cols-[minmax(0,1fr)_23.75rem]";

function CartSkeleton({ boxes }: { boxes: boolean }) {
  return (
    <div className={columns} aria-hidden="true">
      <div className="glass space-y-4 rounded-2xl p-5">
        {[0, 1].map((row) => (
          <div key={row} className="flex gap-4">
            <Skeleton className="size-[4.75rem] rounded-md" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-7 w-28" />
            </div>
          </div>
        ))}
      </div>
      {/* With the boxes of the order the summary is taller: the page
          should not jump when the bill arrives. */}
      <Skeleton className={cn("rounded-2xl", boxes ? "h-[26.5rem]" : "h-80")} />
    </div>
  );
}

/**
 * How much is in the cart, beside the title of the page: the products and
 * the packs. Nothing for an empty cart, and nothing until the cart of
 * this browser is known.
 */
export function CartCount({ className }: { className?: string }) {
  const t = useTranslations("cart");
  const cart = useCart();
  if (!cart.ready || cart.items.length === 0) return null;
  return (
    <p
      key={cart.units}
      className={cn(
        "text-ink-muted animate-tick text-[0.9375rem] tabular-nums",
        className,
      )}
    >
      {t("products", { count: cart.items.length })} ·{" "}
      {t("barItems", { count: cart.units })}
    </p>
  );
}

/**
 * Whether the customer just came back from Stripe's page without paying
 * (`?checkout=cancelled`, store-api.md 37). Read once, in the browser,
 * and taken out of the address, so that a reload or a copied link does
 * not say it again.
 */
function useCancelledCheckout(): boolean {
  const [cancelled, setCancelled] = useState(false);
  // Found once: the effect may run again (a remount) after the parameter
  // has left the address.
  const found = useRef(false);
  useEffect(() => {
    const address = withoutCancelledCheckout(window.location.href);
    if (address !== null) {
      found.current = true;
      try {
        window.history.replaceState(window.history.state, "", address);
      } catch {
        // The address stays; the notice is still shown once per load.
      }
    }
    if (!found.current) return;
    const timer = window.setTimeout(() => setCancelled(true), 0);
    return () => window.clearTimeout(timer);
  }, []);
  return cancelled;
}

/**
 * The cart page (owner, 2026-11-24, after the cart design "Liquid Glass"
 * of the lab): the products with their quantities as the rows of one
 * frosted panel, and beside it the bill from the API in a frosted summary
 * that stays in view, with the way to the payment page, which follows the
 * bill's `canOrder`. On phones the total and a button that leads down to
 * that way float as a glass pill above the tab bar. Nothing is
 * suggested on this page (owner, 2026-11-25: the row of popular products
 * that stood under the list is gone).
 *
 * Under the flat fee the summary opens with the hint on free delivery.
 * Where the API prices the delivery by the box (`bill.shipping`,
 * doc/BOX_BASED_SHIPPING_WEB_INTEGRATION.md 7, 2026-11-20), the boxes of
 * the order are a row of pills inside the summary, under the button
 * (`BoxShipping`).
 *
 * The order is placed and paid on the checkout page of the shop
 * (store-api.md 38, 2026-12-30; on Stripe's page from 2026-12-28 until
 * then). The bill with the coins, and the way to the checkout page,
 * stand in the summary (`CartCheckout`); the discount code (owner,
 * 2027-01-02), the note and the box for marketing emails are asked on
 * the checkout page. An address
 * with `?checkout=cancelled` (a customer who turned back on Stripe's page,
 * store-api.md 37) still says once that nothing was charged and takes the
 * parameter out of the address.
 */
export function CartView({
  deliveryEstimate = null,
  boxBased = false,
}: {
  /** `delivery.estimate` of the settings in the page's language, or `null`. */
  deliveryEstimate?: string | null;
  /** `shipping.boxBased` of the settings: only sizes the placeholder. */
  boxBased?: boolean;
}) {
  const t = useTranslations("cart");
  const tProduct = useTranslations("product");
  const locale = useLocale() as Locale;
  const cart = useCart();
  const { bill, loading, updating, error, refetch, replace } = useBill();
  const cancelled = useCancelledCheckout();
  // The ways of paying the API names now; without them the note names none.
  const methods = usePaymentList();
  // On a phone: the way on is on the screen or above it, so the pill goes.
  const atWayOn = useWayOnReached(
    Boolean(bill) && !loading && !(cart.ready && cart.items.length === 0),
  );

  // Before "empty": a stored cart that could not be read has no lines to
  // show, which is not the same as a cart without products.
  if (error && !bill) {
    return (
      <ErrorAlert error={error} title={t("loadError")} onRetry={refetch} />
    );
  }

  if (cart.ready && cart.items.length === 0) {
    return (
      <div className="grid gap-5">
        <div className="glass animate-rise flex flex-col items-center gap-4 rounded-2xl px-6 py-16 text-center">
          <span className="bg-leaf-50 text-leaf-700 grid size-[4.75rem] place-items-center rounded-full">
            <ShoppingBag aria-hidden="true" className="size-8" />
          </span>
          <h2 className="font-display text-ink text-2xl">{t("emptyTitle")}</h2>
          <p className="text-ink-muted max-w-md">{t("emptyText")}</p>
          <Link href="/products" className={buttonStyles()}>
            {t("emptyCta")}
          </Link>
        </div>
      </div>
    );
  }

  if (loading || !bill) return <CartSkeleton boxes={boxBased} />;

  // Lines the customer just removed disappear at once.
  const lines = bill.lines.filter(
    (line) => cart.quantityOf(line.variantId) > 0,
  );
  const hasIssues = lines.some((line) => line.issue !== null);
  // Delivery by the box; `null` (or absent, from an older API): the flat fee.
  const shipping = bill.shipping ?? null;
  const freeDeliveryCode = freeDeliveryCodeOf(bill);
  const canGo = bill.canOrder && !updating;

  return (
    <div className={columns}>
      <div className="grid min-w-0 gap-[1.125rem] lg:col-start-1">
        {cancelled && <Alert tone="info">{t("notCharged")}</Alert>}
        {cart.problem &&
          (cart.problem === "cart_full" ? (
            <Alert tone="warn">{tProduct("cartFull")}</Alert>
          ) : (
            <ErrorAlert error={cart.problem} />
          ))}
        {/* From `sm` the list is the grid of the rows: the picture, the
            texts in the room that is left, then the stepper and the bin,
            each as wide as the widest of its kind. The row sets the same
            gap as the list, or the browser would widen the tracks by the
            difference. */}
        <ul
          aria-label={t("title")}
          className="glass animate-rise divide-y divide-white/70 rounded-2xl px-3.5 py-1 sm:grid sm:grid-cols-[4.75rem_minmax(0,1fr)_auto_auto] sm:gap-x-4 sm:px-[1.375rem] sm:py-2"
        >
          {lines.map((line) => (
            <CartLine key={line.variantId} line={line} updating={updating} />
          ))}
        </ul>
      </div>

      <aside
        aria-label={t("summary")}
        className="lg:top-header flex min-w-0 flex-col gap-3.5 lg:sticky lg:col-start-2"
      >
        <div className="glass-strong animate-rise flex flex-col gap-4 rounded-2xl p-[1.125rem] [animation-delay:60ms] sm:p-6">
          <h2 className="font-display text-ink text-xl">{t("summary")}</h2>

          {!shipping && (
            <FreeDeliveryProgress
              delivery={bill.delivery}
              subtotal={bill.totals.subtotal - bill.totals.discount}
            />
          )}

          {/* How long a delivery takes, as the checkout page said it
              until 2026-12-28: the cart is the last page of the shop
              before the order now. */}
          {deliveryEstimate && (
            <p className="flex items-center gap-2.5 text-sm">
              <Truck
                aria-hidden="true"
                className="text-leaf-700 size-5 shrink-0"
              />
              <span>
                <span className="font-bold">{t("deliveryEstimate")}:</span>{" "}
                {deliveryEstimate}
              </span>
            </p>
          )}

          {/* The bill, the coins and the way to the checkout page
              (store-api.md 38). */}
          <CartCheckout
            bill={bill}
            updating={updating}
            hasIssues={hasIssues}
            refetch={refetch}
            replace={replace}
          />
          {/* The boxes of the order, under the button (owner, 2026-11-30:
              "Box Pills"). They belong to the bill on the screen: while a
              change is on its way they dim with the totals and keep the
              last figures. */}
          {shipping && shipping.requiredBoxes > 0 && (
            <BoxShipping
              shipping={shipping}
              code={freeDeliveryCode}
              className={cn(
                "transition-opacity duration-200",
                updating && "opacity-50",
              )}
            />
          )}
          <p className="text-ink-muted text-center text-[0.8125rem] leading-snug">
            {methods ? t("payNote", { methods }) : t("payNotePlain")}
          </p>

          <Link
            href="/products"
            className="text-leaf-700 hover:text-leaf-800 tap-pad self-center rounded-xs font-semibold underline underline-offset-4"
          >
            {t("continue")}
          </Link>
        </div>
      </aside>

      {/* On phones the total stays in reach, with a button that leads
          down to the way on (the coins and the choices of a visitor
          stand there): a pill of glass that floats above the tab bar.
          It goes once the way on is on the screen or above it: it would
          say the total a second time beside the button it leads to, and
          lie over the foot of the page. */}
      {!atWayOn && (
        <div
          // Named for what must stand clear of it (the chat button).
          data-foot-bar=""
          className="glass-strong shadow-float fixed inset-x-2.5 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 flex items-center gap-3.5 rounded-full py-2 pr-2 pl-5 md:hidden"
        >
          <p className="flex min-w-0 flex-1 flex-col leading-tight">
            <span className="text-ink-muted text-[0.8125rem]">
              {t("total")}
            </span>
            <span
              className={cn(
                "bill-total transition-opacity duration-200",
                updating && "opacity-50",
              )}
            >
              {formatMoney(bill.totals.total, locale)}
            </span>
          </p>
          {canGo ? (
            <a href="#cart-way-on" className={buttonStyles({ size: "sm" })}>
              {t("barGo")}
            </a>
          ) : (
            <Button size="sm" disabled>
              {t("barGo")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** The tab bar and the pill above it: what covers the foot of a phone. */
const FOOT_OF_A_PHONE = 136;

/**
 * Whether the way on of the summary (`#cart-way-on`) is reached: it
 * shows above the bars at the foot of the screen, or the page is
 * scrolled past it. Taken as reached until the page is measured, so
 * that the pill does not show for a frame on a cart whose buttons are
 * on the screen from the start; on a longer cart it comes a frame
 * later. Measured as the page moves, once a frame: a jump of the page
 * (the pill's own link, "back to top") crosses no threshold an observer
 * would report.
 *
 * @param present the summary is on the page (it comes with the bill)
 */
function useWayOnReached(present: boolean): boolean {
  const [reached, setReached] = useState<boolean | null>(null);
  useEffect(() => {
    if (!present) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const target = document.getElementById("cart-way-on");
      if (!target) return;
      setReached(
        target.getBoundingClientRect().top <
          window.innerHeight - FOOT_OF_A_PHONE,
      );
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [present]);
  return present && reached !== false;
}

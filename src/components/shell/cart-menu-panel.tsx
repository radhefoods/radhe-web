"use client";

import { ShoppingBasket, Trash2, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { FreeDeliveryProgress } from "@/components/cart/free-delivery-progress";
import { ProductImage } from "@/components/catalogue/product-image";
import { buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { useCart } from "@/features/cart/cart";
import { useBill } from "@/features/cart/use-bill";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { BillLine } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format/money";
import {
  formatPackSize,
  formatProductName,
  productTitle,
} from "@/lib/format/product-name";

/** One pack size: picture, name, "size · 2 × price", its sum, and the way out. */
function Line({
  line,
  updating,
  onNavigate,
}: {
  line: BillLine;
  updating: boolean;
  onNavigate: () => void;
}) {
  const t = useTranslations("cart");
  const tProduct = useTranslations("product");
  const locale = useLocale() as Locale;
  const cart = useCart();
  const { product } = line;
  const name = product
    ? productTitle(product.name, product.packSize)
    : tProduct("reason.product_unavailable");
  // The number the customer chose shows at once; the sums follow the API.
  const quantity = cart.quantityOf(line.variantId) || line.quantity;

  return (
    <li className="grid grid-cols-[3.375rem_minmax(0,1fr)_auto_1.875rem] items-center gap-3">
      <span
        className={cn(
          "block aspect-square overflow-hidden rounded-sm bg-white p-0.5 shadow-[inset_0_0_0_1px_rgb(23_33_27/0.08)]",
          line.issue && "opacity-60",
        )}
      >
        <ProductImage
          image={product?.image ?? null}
          alt=""
          sizes="54px"
          fallbackLabel=""
        />
      </span>
      <span className="grid min-w-0 leading-snug">
        {product ? (
          <Link
            href={{
              pathname: "/products/[slug]",
              params: { slug: product.slug },
            }}
            onClick={onNavigate}
            className="hover:text-leaf-700 truncate rounded-xs text-sm font-semibold"
          >
            {formatProductName(product.name)}{" "}
            <span className="text-ink-muted font-medium">
              ({formatPackSize(product.packSize)})
            </span>
          </Link>
        ) : (
          <span className="truncate text-sm font-semibold">{name}</span>
        )}
        <span className="text-ink-muted truncate text-[0.8125rem] tabular-nums">
          {quantity} × {formatMoney(line.unitPrice, locale)}
        </span>
        {line.issue && (
          <span className="text-[0.78125rem] font-semibold text-red-800">
            {t(`issue.${line.issue}`, {
              min: line.ordering?.minQuantity ?? 1,
              max: line.ordering?.maxQuantity ?? 0,
            })}
          </span>
        )}
      </span>
      <span
        className={cn(
          "font-bold tabular-nums transition-opacity duration-200",
          updating && "opacity-60",
        )}
      >
        <span className="sr-only">{t("lineTotal")}: </span>
        {formatMoney(line.lineTotal, locale)}
      </span>
      <button
        type="button"
        aria-label={t("removeNamed", { name })}
        onClick={() => cart.setQuantity(line.variantId, 0)}
        className="text-ink-muted ease-glass grid size-[1.875rem] place-items-center rounded-full transition-[background-color,color,transform] duration-200 hover:bg-red-50 hover:text-red-800 active:scale-90"
      >
        <Trash2 aria-hidden="true" className="size-4" />
      </button>
    </li>
  );
}

/**
 * The cart at a glance, under the cart of the header: its lines with the
 * API's prices and sums, what is missing for free delivery (the flat fee's
 * hint; a bill priced by the box tells that on the cart page), the
 * delivery and the total, and the ways on. Every amount is the bill's
 * (`useBill`); nothing is added up here. A cart the API objects to leads
 * to the cart page, where the marked lines can be sorted out.
 */
export function CartMenuPanel({ onClose }: { onClose: () => void }) {
  const t = useTranslations("cart");
  const tCommon = useTranslations("common");
  const locale = useLocale() as Locale;
  const cart = useCart();
  const { bill, loading, updating, error, refetch } = useBill();
  // A customer's stored cart that could not be read has no lines to show,
  // and is not an empty cart: the error is said first, as on the cart page.
  const unread = Boolean(error) && !bill;
  const empty = !unread && cart.ready && cart.items.length === 0;

  const head = (
    <div className="flex items-baseline gap-2.5">
      <p className="text-[1.0625rem] font-bold tracking-[-0.01em]">
        {t("title")}
      </p>
      <p className="text-ink-muted flex-1 text-[0.8125rem]">
        {t("barItems", { count: cart.ready ? cart.units : 0 })}
      </p>
      <button
        type="button"
        aria-label={tCommon("close")}
        onClick={onClose}
        className="text-ink-muted hover:bg-ink/7 hover:text-ink -my-1.5 -mr-1.5 grid size-[2.125rem] place-items-center self-center rounded-full transition-colors duration-150"
      >
        <X aria-hidden="true" className="size-[1.125rem]" />
      </button>
    </div>
  );

  if (empty) {
    return (
      <div className="grid gap-3.5">
        {head}
        <div className="grid justify-items-center gap-1.5 px-1.5 pt-4 pb-1.5 text-center">
          <ShoppingBasket
            aria-hidden="true"
            strokeWidth={1.5}
            className="text-leaf-400 mb-1 size-10"
          />
          <p className="text-base font-bold">{t("emptyTitle")}</p>
          <p className="text-ink-muted mb-2 text-[0.84375rem]">
            {t("emptyText")}
          </p>
          <Link
            href="/products"
            onClick={onClose}
            className={buttonStyles({ size: "sm" })}
          >
            {t("emptyCta")}
          </Link>
        </div>
      </div>
    );
  }

  if (unread) {
    return (
      <div className="grid gap-3.5">
        {head}
        <ErrorAlert error={error} title={t("loadError")} onRetry={refetch} />
        <Link
          href="/cart"
          onClick={onClose}
          className={buttonStyles({ variant: "secondary", size: "sm" })}
        >
          {t("barView")}
        </Link>
      </div>
    );
  }

  if (loading || !bill) {
    return (
      <div className="grid gap-3.5">
        {head}
        <div className="grid gap-2.5" aria-hidden="true">
          <Skeleton className="h-[3.375rem]" />
          <Skeleton className="h-[3.375rem]" />
          <Skeleton className="h-12 rounded-full" />
        </div>
      </div>
    );
  }

  const free = bill.totals.deliveryFee === 0;
  return (
    <div className="grid gap-3.5">
      {head}
      <ul className="-mr-1.5 grid max-h-[min(19rem,40dvh)] scrollbar-thin gap-2.5 overflow-y-auto overscroll-contain pr-1.5">
        {bill.lines.map((line) => (
          <Line
            key={line.variantId}
            line={line}
            updating={updating}
            onNavigate={onClose}
          />
        ))}
      </ul>

      {!bill.shipping && (
        <FreeDeliveryProgress
          delivery={bill.delivery}
          subtotal={bill.totals.subtotal - bill.totals.discount}
        />
      )}

      <dl className="grid gap-1 tabular-nums">
        <div className="text-ink-muted flex items-baseline justify-between text-[0.84375rem]">
          <dt>{t("delivery")}</dt>
          <dd className={cn("font-semibold", free && "text-leaf-700")}>
            {free
              ? t("deliveryFree")
              : formatMoney(bill.totals.deliveryFee, locale)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between">
          <dt className="text-[0.9375rem]">
            {t("total")}{" "}
            <span className="text-ink-muted text-[0.78125rem]">
              {t("totalNote")}
            </span>
          </dt>
          <dd
            className={cn(
              "font-display text-[1.1875rem] transition-opacity duration-200",
              updating && "opacity-60",
            )}
          >
            {formatMoney(bill.totals.total, locale)}
          </dd>
        </div>
      </dl>

      <div className="grid grid-cols-2 gap-2">
        <Link
          href="/cart"
          onClick={onClose}
          className={buttonStyles({
            variant: bill.canOrder ? "secondary" : "primary",
            size: "sm",
            className: cn("px-3", !bill.canOrder && "col-span-2"),
          })}
        >
          {t("barView")}
        </Link>
        {bill.canOrder && (
          <Link
            href="/checkout"
            onClick={onClose}
            className={buttonStyles({ size: "sm", className: "px-3" })}
          >
            {t("checkout")}
          </Link>
        )}
      </div>
    </div>
  );
}

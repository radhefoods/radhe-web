"use client";

import { useQueryClient } from "@tanstack/react-query";
import { PackageX } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { AddToCart } from "@/components/catalogue/add-to-cart";
import { IntentLink } from "@/components/catalogue/intent-link";
import { ProductImage } from "@/components/catalogue/product-image";
import { Button, buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { orderingReason } from "@/features/catalogue/availability";
import { forgetStockAlert } from "@/features/stock-alerts/list-cache";
import { useMyStockAlerts } from "@/features/stock-alerts/stock-alerts";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { hasErrorCode } from "@/lib/api/errors";
import type { OwnStockAlert, PriceView, ProductSummary } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format/dates";
import { formatBasePrice, formatMoney } from "@/lib/format/money";
import {
  brandOf,
  formatPackSize,
  formatProductName,
  productImageAlt,
  productTitle,
} from "@/lib/format/product-name";
import { AccountHeading } from "./account-heading";
import { EmptyNote, smallCaps } from "./account-ui";

/**
 * The products stand as the wishlist's do: two to a line, then three, four
 * and five as the page's column grows.
 */
const GRID =
  "grid grid-cols-2 gap-x-4 gap-y-2 @[40rem]:grid-cols-3 @[52rem]:grid-cols-4 @[62rem]:grid-cols-5";

/**
 * One product: its four parts (picture, name, price, the request) each
 * share a row with those of its neighbours, so the prices of a line of
 * products stand at one height, whatever the length of a name and whether
 * or not "We'll email you" found room beside the price.
 */
const ENTRY = "row-span-4 grid min-w-0 grid-rows-subgrid pb-4";

/** The square a product's picture stands on: white, as everywhere in the shop. */
const tile = "block aspect-square overflow-hidden rounded-md";

/**
 * The price of the size a customer waits for: the figure in bold at the
 * size of the text around it, the regular price crossed out when reduced,
 * and under it the price per kilogram, litre or piece, which German law
 * asks for next to every price. The same figures as on a product card
 * (`Price`), set as quietly as the rest of the account.
 */
function PriceLine({ pricing }: { pricing: PriceView }) {
  const t = useTranslations("product");
  const locale = useLocale() as Locale;
  return (
    <div className="flex min-w-0 flex-col">
      <p className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
        {pricing.onSale && (
          <span className="sr-only">{t("currentPrice")}:</span>
        )}
        <b
          className={cn(
            "font-bold",
            pricing.onSale ? "text-red-600" : "text-ink",
          )}
        >
          {formatMoney(pricing.price, locale)}
        </b>
        {pricing.onSale && (
          <>
            <span className="sr-only">{t("regularPrice")}:</span>
            <s className="text-ink-subtle text-[0.8125rem] font-medium">
              {formatMoney(pricing.regularPrice, locale)}
            </s>
          </>
        )}
      </p>
      <p className="text-ink-subtle text-xs tabular-nums">
        {formatBasePrice(pricing.basePrice, locale)}
      </p>
    </div>
  );
}

/**
 * The pack size a customer waits for: the picture on a white square, the
 * brand, the name with the size (the way to its page), and one line with
 * the price and, at its end, the words "We'll email you".
 *
 * Those words are plain text on the line of the price (owner, 2026-12-25):
 * no capsule, no background, no border. They stand on the price's
 * baseline, and under the price where a narrow column has no room for both
 * side by side. A size that can be ordered again while the request is
 * still open has the shop's add button there instead, as the product card
 * that stood here before had.
 */
function WaitedFor({
  product,
  priority,
}: {
  product: ProductSummary;
  priority: boolean;
}) {
  const t = useTranslations("product");
  const tAlerts = useTranslations("stockAlerts");
  const href = {
    pathname: "/products/[slug]" as const,
    params: { slug: product.slug },
  };
  const title = productTitle(product.name, product.packSize);
  const brand = brandOf(product.brand);
  const orderable = orderingReason(product.ordering) === null;

  return (
    <>
      <IntentLink
        href={href}
        tabIndex={-1}
        aria-hidden="true"
        className={cn(
          tile,
          "bg-white p-[8%] shadow-[0_0_0_1px_rgb(23_33_27/0.07)]",
        )}
      >
        <ProductImage
          image={product.image}
          alt={productImageAlt(product)}
          // A column is some 10 to 16 rem wide, whatever the screen.
          sizes="(min-width: 640px) 256px, 46vw"
          priority={priority}
          fallbackLabel={t("noPicture")}
        />
      </IntentLink>
      <div className="flex min-w-0 flex-col [overflow-wrap:anywhere]">
        {brand && <p className={smallCaps}>{brand}</p>}
        <h2 className="leading-[1.3] font-semibold">
          <IntentLink
            href={href}
            className="hover:text-leaf-700 rounded-xs underline-offset-2 hover:underline"
          >
            {formatProductName(product.name)}{" "}
            <span className="text-ink-muted font-medium whitespace-nowrap">
              ({formatPackSize(product.packSize)})
            </span>
          </IntentLink>
        </h2>
      </div>
      <div
        className={cn(
          "flex flex-wrap justify-between gap-x-3 gap-y-1 self-start",
          orderable ? "items-center" : "items-baseline",
        )}
      >
        <PriceLine pricing={product.pricing} />
        {orderable ? (
          // As wide as the stepper that unfolds in the button's place, so
          // the price stays where it is.
          <div className="flex h-10 min-w-20 shrink-0 items-center justify-end sm:min-w-21">
            <AddToCart
              variantId={product.variantId}
              name={title}
              ordering={product.ordering}
              size="sm"
              look="card"
            />
          </div>
        ) : (
          <p className="text-ink-muted text-[0.8125rem] font-medium">
            {tAlerts("waitingShort")}
          </p>
        )}
      </div>
    </>
  );
}

/**
 * One request: the pack size as the account shows a product (`WaitedFor`),
 * or a quiet tile for one that left the shop, and under it since when the
 * customer waits and "Cancel".
 */
function Request({
  alert,
  priority,
}: {
  alert: OwnStockAlert;
  priority: boolean;
}) {
  const t = useTranslations("account");
  const tAlerts = useTranslations("stockAlerts");
  const locale = useLocale() as Locale;
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { product } = alert;
  const name = product
    ? productTitle(product.name, product.packSize)
    : t("notifications.gone");

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      await api.cancelMyStockAlert(alert.id);
      await forgetStockAlert(client, locale, alert.id);
    } catch (caught) {
      // Taken back elsewhere meanwhile: it is gone either way.
      if (hasErrorCode(caught, "STOCK_ALERT_NOT_FOUND")) {
        await forgetStockAlert(client, locale, alert.id);
      } else {
        setError(caught);
        setBusy(false);
      }
    }
  }

  return (
    <li className={ENTRY}>
      {product ? (
        <WaitedFor product={product} priority={priority} />
      ) : (
        <>
          <div
            aria-hidden="true"
            className={cn(
              tile,
              "bg-mist text-ink-subtle grid place-items-center",
            )}
          >
            <PackageX className="size-7" />
          </div>
          <div className="flex min-w-0 flex-col [overflow-wrap:anywhere]">
            <h2 className="leading-[1.3] font-semibold">
              {t("notifications.gone")}
            </h2>
            <p className="text-ink-muted text-sm">
              {t("notifications.goneText")}
            </p>
          </div>
        </>
      )}
      {/* The date and the quiet word share a line where the column has
          the room; the word's own room at its sides is drawn back, so that
          it stands flush with the picture when it has a line of its own. */}
      <div className="row-start-4 grid min-w-0 content-start gap-2">
        <div className="-ml-3 flex flex-wrap items-center gap-x-1 text-[0.8125rem]">
          <p className="text-ink-muted pl-3">
            {t("notifications.since", {
              date: formatDate(alert.requestedAt, locale),
            })}
          </p>
          <Button
            variant="quiet"
            size="sm"
            loading={busy}
            aria-label={t("notifications.cancelNamed", { name })}
            onClick={() => void cancel()}
            className="text-[0.8125rem]"
          >
            {tAlerts("cancel")}
          </Button>
        </div>
        {error !== null && <ErrorAlert error={error} />}
      </div>
    </li>
  );
}

/**
 * "Notifications" in the account (doc 26): the pack sizes the customer
 * waits for, newest first, each to be taken back. A request ends by
 * itself when its email went out, so the list holds what is still open.
 *
 * A grid of products that stand on the page (owner, 2026-12-25: design
 * A01): nothing around a product, only its picture on white.
 */
export function NotificationsView() {
  const t = useTranslations("account");
  // The list is the customer's whether or not the emails are offered now.
  const alerts = useMyStockAlerts({ always: true });

  return (
    <div className="grid gap-5">
      <AccountHeading
        title={t("notifications.title")}
        section={t("nav.notifications")}
        intro={t("notifications.intro")}
      />

      {alerts.error && !alerts.data ? (
        <ErrorAlert
          error={alerts.error}
          title={t("notifications.loadError")}
          onRetry={() => void alerts.refetch()}
        />
      ) : !alerts.data ? (
        <div className={GRID} aria-hidden="true">
          {[0, 1, 2].map((place) => (
            <Skeleton key={place} className="aspect-square rounded-md" />
          ))}
        </div>
      ) : alerts.data.length === 0 ? (
        <EmptyNote
          action={
            <Link href="/products" className={buttonStyles({ size: "sm" })}>
              {t("notifications.emptyCta")}
            </Link>
          }
        >
          {t("notifications.empty")}
        </EmptyNote>
      ) : (
        <ul className={GRID}>
          {alerts.data.map((alert, index) => (
            <Request key={alert.id} alert={alert} priority={index < 4} />
          ))}
        </ul>
      )}
    </div>
  );
}

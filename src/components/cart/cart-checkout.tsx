"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/alert";
import { Button, buttonStyles } from "@/components/ui/button";
import { useCart } from "@/features/cart/cart";
import { Link } from "@/i18n/navigation";
import type { Bill } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { CartBill } from "./cart-bill";

/**
 * The summary of the cart and its way on (store-api.md 38, 2026-12-30):
 * the order is placed and paid on the checkout page of the shop
 * (`/checkout`), which asks for the email address, the addresses and the
 * payment. Here stand, from top to bottom:
 *
 * - the bill of the API and, for a customer, the coins under its total
 *   (`CartBill`; owner, 2026-12-28), so that the customer sees what the
 *   order comes to before going on. The checkout page shows the same
 *   bill. A discount code is typed, applied and removed on the checkout
 *   page alone (owner, 2027-01-02; the cart had the field from 2026-12-28
 *   until then): the cart has no field for one, and a code that is kept
 *   with the cart still has its row in the bill here;
 * - the way on: one link for a customer; for a visitor the sign-in (which
 *   comes back to the cart) or the same way as a guest. No sentence
 *   stands under them (owner, 2026-12-30). The way on does not place an
 *   order and does not say so.
 *
 * The note for Radhe and the box for marketing emails stood here from
 * 2026-12-28 until the checkout page came back: they belong to placing
 * the order and are asked there. Nothing is started here: the checkout
 * page asks the API for its checkout when it opens.
 */
export function CartCheckout({
  bill,
  updating,
  hasIssues,
  refetch,
  replace,
}: {
  bill: Bill;
  /** The bill on screen is not the latest yet. */
  updating: boolean;
  /** A line of the cart carries an issue. */
  hasIssues: boolean;
  refetch: () => void;
  /** A bill the API answered to a change of the code or the coins. */
  replace: (bill: Bill) => void;
}) {
  const t = useTranslations("checkout");
  const tCart = useTranslations("cart");
  const cart = useCart();
  const isCustomer = cart.mode === "customer";
  const canGo = bill.canOrder && !updating;

  const way = "min-h-14 text-[1.03125rem] font-bold";
  const arrow = (
    <ArrowRight
      aria-hidden="true"
      className="ease-glass size-[1.125rem] transition-transform duration-200 group-hover:translate-x-1"
      strokeWidth={2.25}
    />
  );
  return (
    <>
      <CartBill
        bill={bill}
        updating={updating}
        refetch={refetch}
        replace={replace}
      />

      <div className="flex flex-col gap-4 empty:hidden">
        {hasIssues && <Alert tone="warn">{tCart("fixIssues")}</Alert>}
      </div>

      {/* The way on leads to the checkout page; it does not place the
          order and does not say so. While the cart cannot be ordered it
          is a button that leads nowhere. Nothing stands under the
          buttons (owner, 2026-12-30). */}
      <div id="cart-way-on" className="flex scroll-mt-28 flex-col gap-3">
        {isCustomer ? (
          canGo ? (
            <Link
              href="/checkout"
              className={buttonStyles({
                size: "lg",
                block: true,
                className: cn("group", way),
              })}
            >
              {t("way.pay")}
              {arrow}
            </Link>
          ) : (
            <Button size="lg" block disabled className={way}>
              {t("way.pay")}
            </Button>
          )
        ) : (
          <>
            <Link
              href={{ pathname: "/sign-in", query: { returnTo: "/cart" } }}
              className={buttonStyles({
                size: "lg",
                block: true,
                className: way,
              })}
            >
              {t("way.signIn")}
            </Link>
            {canGo ? (
              <Link
                href="/checkout"
                className={buttonStyles({
                  variant: "secondary",
                  size: "lg",
                  block: true,
                  className: way,
                })}
              >
                {t("way.guest")}
              </Link>
            ) : (
              <Button
                variant="secondary"
                size="lg"
                block
                disabled
                className={way}
              >
                {t("way.guest")}
              </Button>
            )}
          </>
        )}
      </div>
    </>
  );
}

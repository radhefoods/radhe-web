"use client";

import { Coins } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { useCart } from "@/features/cart/cart";
import { updateCartExtras, useCartExtras } from "@/features/cart/cart-extras";
import { cartKeyToShare } from "@/features/cart/cart-key-share";
import { freeDeliveryCodeOf, lostFreeBoxes } from "@/features/cart/shipping";
import { cartStamp, waitsForMinimum } from "@/features/cart/waiting-code";
import { waitsForEmail } from "@/features/checkout/start";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { ApiError } from "@/lib/api/errors";
import type { Bill } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format/money";
import { BillTotals } from "./bill-summary";
import { DiscountCode } from "./discount-code";
import { RedeemCoins } from "./redeem-coins";

/**
 * A `DISCOUNT_NOT_APPLICABLE` as the API would answer it, from a preview
 * that says so; the bill's text for the reason goes along in the language
 * the bill was asked for.
 */
function refusedDiscount(bill: Bill, locale: Locale): ApiError | null {
  if (!bill.discount || bill.discount.applied) return null;
  return new ApiError({
    status: 400,
    code: "DISCOUNT_NOT_APPLICABLE",
    message: "This discount code cannot be applied.",
    details: {
      code: bill.discount.code,
      reason: bill.discount.reason,
      ...(bill.discount.message && {
        messages: { [locale]: bill.discount.message },
      }),
    },
  });
}

/**
 * The bill of a cart with what changes it, in the summary of the cart and
 * in the summary of the checkout page (store-api.md 38), from top to
 * bottom:
 *
 * - on the checkout page alone (`withCode`; owner, 2027-01-02): the
 *   discount code (9.6), above the first row of the bill and so right
 *   under the lines of the order. The cart has no field for a code: a code
 *   is typed, applied and removed on the checkout page. (From 2026-12-28
 *   until then the code stood under the total, on both pages.)
 * - the bill of the API (`BillTotals`): nothing is computed here. A code
 *   that is kept with the cart has its row in both places. On the
 *   checkout page alone (`withTax`; owner, 2027-01-02) the line under
 *   the total says the tax of the bill as an amount (`totals.vatTotal`);
 *   in the cart it reads "Tax included.";
 * - what the order will bring in coins, and no more (owner, 2026-12-30);
 * - under the total (owner, 2026-12-28), for a customer, the coins (24);
 * - `children`: what a page adds under them (the note of the checkout
 *   page).
 *
 * The bill the code or the coins answer replaces the one on the page, so
 * the rows and the total change at once.
 *
 * A visitor's code and the address confirmed for it are kept with the cart
 * for the tab (`cart-extras`); the code of an account is kept by the API.
 * Either is priced with every bill, in the cart too.
 */
export function CartBill({
  bill,
  updating,
  refetch,
  replace,
  onChange,
  withCode = false,
  withTax = false,
  children,
}: {
  bill: Bill;
  /** The bill on screen is not the latest yet. */
  updating: boolean;
  refetch: () => void;
  /** A bill the API answered to a change of the code or the coins. */
  replace: (bill: Bill) => void;
  /** The code or the coins changed the bill. */
  onChange?: () => void;
  /** The field of the discount code stands above the bill (the checkout page). */
  withCode?: boolean;
  /** Under the total: the tax of the bill as an amount (the checkout page). */
  withTax?: boolean;
  children?: ReactNode;
}) {
  const t = useTranslations("checkout");
  const tCart = useTranslations("cart");
  const tShipping = useTranslations("shipping");
  const locale = useLocale() as Locale;
  const cart = useCart();
  const extras = useCartExtras();
  const isCustomer = cart.mode === "customer";

  // A code typed as a visitor is the visitor's: the code of an account is
  // kept by the API with its cart. After a sign-in it is forgotten, so it
  // does not come back with a sign-out in the same tab.
  const staleGuestCode = isCustomer && extras.discountCode !== null;
  useEffect(() => {
    if (staleGuestCode) updateCartExtras({ discountCode: null });
  }, [staleGuestCode]);

  /** Free boxes a code or coins cost (BOX_BASED_SHIPPING 9), said above the bill. */
  const [boxesLostByCode, setBoxesLostByCode] = useState(0);
  const [boxesLostByCoins, setBoxesLostByCoins] = useState(0);

  const shipping = bill.shipping ?? null;
  const freeDeliveryCode = freeDeliveryCodeOf(bill);
  const missingForBox =
    shipping && shipping.paidBoxes > 0 ? shipping.missingForNextFreeBox : null;
  const lostByCode =
    bill.discount?.applied && missingForBox !== null ? boxesLostByCode : 0;
  const lostByCoins =
    bill.rewards?.applied && missingForBox !== null ? boxesLostByCoins : 0;

  const guestItems = () => [...cart.items];

  // A visitor prices a code with the preview (doc 20): a bill whose code
  // does not apply is refused the way the account's cart would refuse it.
  // A code that waits for the visitor's address or its confirmation is
  // kept: the bill says what is missing, and the field shows the step.
  // So is a code whose minimum the cart does not reach (2026-12-29): it
  // travels with every pricing, each bill says the amount of the moment,
  // and the code applies by itself once the cart is large enough.
  async function applyGuestCode(code: string): Promise<Bill> {
    const next = await api.previewCart(guestItems(), {
      discountCode: code,
      cartKey: cartKeyToShare(),
    });
    const refused = refusedDiscount(next, locale);
    if (
      refused &&
      !waitsForEmail(next.discount?.reason) &&
      !waitsForMinimum(next.discount)
    ) {
      throw refused;
    }
    updateCartExtras({
      discountCode: next.discount?.code ?? code,
      email: "",
      emailToken: null,
    });
    return next;
  }
  async function removeGuestCode(): Promise<Bill> {
    updateCartExtras({ discountCode: null });
    return api.previewCart(guestItems(), { cartKey: cartKeyToShare() });
  }

  return (
    <>
      {/* The discount code (doc 9.6), above the bill: the bill it answers
          replaces the one on the page, so the row and the total change
          at once. */}
      {withCode && (
        <div className="border-ink/8 border-t pt-4">
          <DiscountCode
            // A code that waits is the page's state: none after a sign-out.
            key={isCustomer ? "customer" : "visitor"}
            collapsed
            discount={bill.discount}
            // What a free-delivery code saves; the API says it under the box rules.
            deliverySaving={shipping?.freeByCode ? shipping.regularFee : 0}
            onBill={(next) => {
              onChange?.();
              // A code is taken off the goods before the boxes are counted:
              // it can cost a free box, and its removal gives it back.
              setBoxesLostByCode(lostFreeBoxes(bill, next));
              replace(next);
            }}
            apply={isCustomer ? undefined : applyGuestCode}
            remove={isCustomer ? undefined : removeGuestCode}
            // A code under its minimum waits (2026-12-29). A customer's is
            // sent again when the cart changed and its bill is there; a
            // visitor's is kept with the cart and priced with every bill.
            follow={
              isCustomer ? (updating ? null : cartStamp(bill)) : undefined
            }
            onStale={refetch}
            heldByCart={
              isCustomer
                ? undefined
                : { forget: () => updateCartExtras({ discountCode: null }) }
            }
            askEmail={
              isCustomer
                ? undefined
                : {
                    onEmail: (email) =>
                      updateCartExtras({ email, emailToken: null }),
                    pending: updating,
                  }
            }
            confirmEmail={
              isCustomer
                ? undefined
                : {
                    email: extras.email,
                    onConfirmed: (proof) => {
                      onChange?.();
                      if (proof.email === extras.email) {
                        updateCartExtras({ emailToken: proof.token });
                      }
                    },
                    pending: updating,
                  }
            }
          />
        </div>
      )}
      <div
        className={cn(
          "border-ink/8 border-t pt-4 transition-opacity duration-200",
          updating && "opacity-50",
        )}
        aria-busy={updating}
      >
        {(lostByCode > 0 || lostByCoins > 0) && missingForBox !== null && (
          <div className="mb-4 flex flex-col gap-3">
            {lostByCode > 0 && (
              <Alert tone="info">
                {tShipping("lostByCode", {
                  count: lostByCode,
                  amount: formatMoney(missingForBox, locale),
                })}
              </Alert>
            )}
            {lostByCoins > 0 && (
              <Alert tone="info">
                {tShipping("lostByCoins", {
                  count: lostByCoins,
                  amount: formatMoney(missingForBox, locale),
                })}
              </Alert>
            )}
          </div>
        )}
        <BillTotals
          totals={bill.totals}
          discountCode={bill.discount?.applied ? bill.discount.code : null}
          coins={bill.rewards?.applied ? bill.rewards.coins : null}
          boxes={shipping}
          freeDeliveryCode={freeDeliveryCode}
          regularDeliveryFee={shipping?.regularFee}
          withTax={withTax}
        />
        {/* What the order will bring, and no more (owner, 2026-12-30):
            when those coins can be redeemed is said in the rules of the
            coins, not here. */}
        {(bill.rewards?.earn ?? 0) > 0 && (
          <p className="text-leaf-700 mt-3 flex items-center gap-2 text-sm font-semibold">
            <Coins aria-hidden="true" className="size-4 shrink-0" />
            {t("rewards.earn", { coins: bill.rewards!.earn })}
          </p>
        )}
      </div>
      <p className="sr-only" role="status">
        {updating ? tCart("updating") : ""}
      </p>

      {/* Under the total (owner, 2026-12-28): the coins (REWARDS 8), for
          customers, and what the page adds. The bill the coins answer
          replaces the one on the page the same way. Without either (a
          visitor's cart, a customer without coins to speak of) the block
          and its line are left out. */}
      <div className="border-ink/8 flex flex-col gap-3.5 border-t pt-4 empty:hidden">
        {isCustomer && (
          <RedeemCoins
            rewards={bill.rewards}
            onBill={(next) => {
              onChange?.();
              // Coins come off the goods too, and can cost a free box.
              setBoxesLostByCoins(lostFreeBoxes(bill, next));
              replace(next);
            }}
          />
        )}
        {children}
      </div>
    </>
  );
}

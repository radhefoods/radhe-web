import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import type { BillShipping, Cents, Totals } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format/money";

/**
 * The bill in numbers, the same rows as the invoice and the emails (doc
 * 8.1 and 9.2, since 2026-12-26): the goods at their regular prices
 * ("Subtotal", `regularSubtotal`), what reduced prices take off ("Product
 * discount", `productDiscount`, only when above zero), what the discount
 * code takes off (named by the code, doc 9.6), what the redeemed coins
 * take off (named by their count, REWARDS 8), the delivery, and the
 * total with "Tax included." under it; no VAT lines. Every amount is a
 * field of the API's `totals`: nothing is worked out here. (From
 * 2026-10-28 until then the shop summed the saving of the reduced prices
 * itself.) An API from before 2026-12-26 sends neither of the two new
 * fields: the bill then begins with its `subtotal`, the goods at the
 * prices they are sold at, and has no row for the reduced prices; it adds
 * up all the same.
 * The total and its word are as large as the rows above them and bold
 * (`bill-total`; owner, 2026-12-25: the total was the one big number of
 * the panel from 2026-10-19 until then).
 *
 * Delivery by the box (doc/BOX_BASED_SHIPPING_WEB_INTEGRATION.md 7 and 9,
 * 2026-11-20): an order of several boxes says under the delivery how many
 * of them are free ("2 boxes: 1 free, 1 chargeable"), and a free-delivery code
 * is named there, with what the delivery would have cost struck through;
 * such a code takes nothing off the goods and has no row of its own.
 * Without `boxes` and without such a code the row is the one of before.
 *
 * In the summary of the checkout page (`withTax`; owner, 2027-01-02) the
 * line under the total says how much tax the total holds: "Including
 * €0.49 in taxes" · "Inkl. 0,49 € MwSt.". The amount is `totals.vatTotal`
 * of the API: the VAT of every rate together, on the goods after every
 * discount and on the delivery. It comes with each bill, so it follows
 * whatever changes the bill. Everywhere else, and for totals that do not
 * carry the field, the line stays "Tax included.".
 */
export function BillTotals({
  totals,
  discountCode = null,
  coins = null,
  boxes = null,
  freeDeliveryCode = null,
  regularDeliveryFee = 0,
  withTax = false,
  className,
}: {
  totals: Totals;
  /** Names the code's row; the row shows while `totals.discount` is above zero. */
  discountCode?: string | null;
  /** Names the coins' row; the row shows while `totals.rewards` is above zero. */
  coins?: number | null;
  /** The boxes of the bill (`bill.shipping`); `null` under the flat fee. */
  boxes?: Pick<
    BillShipping,
    "requiredBoxes" | "freeBoxes" | "paidBoxes" | "feePerPaidBox"
  > | null;
  /** The applied code that makes the delivery free, to name it. */
  freeDeliveryCode?: string | null;
  /** With that code: what the delivery would have cost; `0` when not known. */
  regularDeliveryFee?: Cents;
  /** Under the total: the tax the total holds, as an amount (the checkout page). */
  withTax?: boolean;
  className?: string;
}) {
  const t = useTranslations("cart");
  const tShipping = useTranslations("shipping");
  const locale = useLocale() as Locale;
  const row = "flex items-baseline justify-between gap-4";
  const saving = "text-leaf-700 font-semibold";
  const productDiscount = totals.productDiscount ?? 0;
  // Free with a code: the code is named, and the fee it saves is shown.
  const byCode = freeDeliveryCode !== null && totals.deliveryFee === 0;
  const count = boxes?.requiredBoxes ?? 0;
  const deliveryNote = byCode
    ? count > 1
      ? tShipping("summaryWithCode", { count, code: freeDeliveryCode })
      : tShipping("withCode", { code: freeDeliveryCode })
    : boxes === null || count < 2
      ? null
      : boxes.paidBoxes === 0
        ? tShipping("summaryAllFree", { count })
        : boxes.freeBoxes === 0
          ? tShipping("summaryNoneFree", {
              count,
              perBox: formatMoney(boxes.feePerPaidBox, locale),
            })
          : tShipping("summary", {
              count,
              free: boxes.freeBoxes,
              paid: boxes.paidBoxes,
            });
  return (
    <dl className={cn("flex flex-col gap-2.5 tabular-nums", className)}>
      <div className={row}>
        <dt className="text-ink-muted">{t("subtotal")}</dt>
        <dd className="font-semibold">
          {formatMoney(totals.regularSubtotal ?? totals.subtotal, locale)}
        </dd>
      </div>
      {productDiscount > 0 && (
        <div className={row}>
          <dt className="text-ink-muted">{t("productDiscount")}</dt>
          <dd className={saving}>−{formatMoney(productDiscount, locale)}</dd>
        </div>
      )}
      {totals.discount > 0 && (
        <div className={row}>
          <dt className="text-ink-muted">
            {t("discountCode", { code: discountCode ?? "" })}
          </dt>
          <dd className={saving}>−{formatMoney(totals.discount, locale)}</dd>
        </div>
      )}
      {(totals.rewards ?? 0) > 0 && (
        <div className={row}>
          <dt className="text-ink-muted">
            {t("coinsRedeemed", { coins: coins ?? 0 })}
          </dt>
          <dd className={saving}>
            −{formatMoney(totals.rewards ?? 0, locale)}
          </dd>
        </div>
      )}
      <div className={cn(row, deliveryNote && "flex-wrap gap-y-0.5")}>
        <dt className="text-ink-muted">{t("delivery")}</dt>
        <dd
          className={cn(
            "font-semibold",
            totals.deliveryFee === 0 && "text-leaf-700 font-bold",
          )}
        >
          {byCode && regularDeliveryFee > 0 && (
            <>
              <span className="sr-only">{tShipping("regularFee")}: </span>
              <s className="text-ink-subtle font-normal">
                {formatMoney(regularDeliveryFee, locale)}
              </s>{" "}
            </>
          )}
          {totals.deliveryFee === 0
            ? t("deliveryFree")
            : formatMoney(totals.deliveryFee, locale)}
        </dd>
        {deliveryNote && (
          <dd className="text-ink-muted basis-full text-sm">{deliveryNote}</dd>
        )}
      </div>
      <div className={cn(row, "border-ink/8 mt-1 border-t pt-3.5")}>
        <dt className="flex flex-col">
          <span className="bill-total">{t("total")}</span>
          <span className="text-ink-muted text-sm">
            {withTax && Number.isSafeInteger(totals.vatTotal)
              ? t("totalTax", { amount: formatMoney(totals.vatTotal, locale) })
              : t("totalNote")}
          </span>
        </dt>
        <dd className="bill-total">
          {/* Mounted afresh when the total changes, so it drops into place. */}
          <span key={totals.total} className="animate-tick inline-block">
            {formatMoney(totals.total, locale)}
          </span>
        </dd>
      </div>
    </dl>
  );
}

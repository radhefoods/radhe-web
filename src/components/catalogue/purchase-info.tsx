import { ArrowRight, ShieldCheck, Truck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { deliveryPromiseOf } from "@/features/catalogue/delivery-promise";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import {
  paymentList,
  productPageWays,
} from "@/features/payments/payment-methods";
import type { PaymentWay, ShopSettings } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format/money";
import { formatWeight } from "@/lib/format/weight";
import { PaymentMarks } from "./payment-marks";

function Row({
  icon,
  title,
  text,
  children,
}: {
  icon: ReactNode;
  title: string;
  text?: string | null;
  children?: ReactNode;
}) {
  return (
    <li className="flex items-start gap-3 py-4 sm:gap-3.5 sm:py-[1.125rem]">
      <span
        aria-hidden="true"
        className="bg-leaf-50 text-leaf-700 grid size-11 shrink-0 place-items-center rounded-full shadow-[inset_0_1px_0_rgb(255_255_255/0.8),inset_0_0_0_1px_rgb(15_92_56/0.07)]"
      >
        {icon}
      </span>
      {/* A container: the marks of the payment row stand three to a
          line or all in one, by the room this column has. */}
      <div className="@container flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-ink text-[0.96875rem] leading-[1.35] font-semibold tracking-[-0.01em]">
          {title}
        </p>
        {text && (
          <p className="text-ink-muted text-sm leading-[1.35]">{text}</p>
        )}
        {children}
      </div>
    </li>
  );
}

/**
 * Delivery and payment at the point of decision (owner, 2026-10-19), since
 * 2026-11-02 one frosted container under the button with the two promises
 * one above the other (owner's brief of that day): free delivery across
 * Germany with the order value it is free from, and the secure payment at
 * checkout with the ways of paying the API names now (doc 10.6), as a
 * sentence and as marks (none of either when the list is empty; without
 * Klarna and Link since 2026-12-29, owner: `productPageWays`); the way to the full
 * page as a row along its foot. Since 2026-11-30 it is the "Shop Card" of
 * the product page design the owner chose: a white glass card with round
 * leaf medallions, the marks as pills, and the link on a tinted foot with
 * a round arrow that moves under the pointer. (How long delivery takes
 * stands with the stock under the sizes, and the return policy on the
 * full page, at the owner's ask of 2026-10-22.) Every number comes from
 * `GET /v1/store/settings`: without a free-delivery threshold the row
 * falls back to "Delivery across Germany" with the fee per order, so
 * nothing is promised that the API does not say. The promise is one short
 * line, "Free delivery from €49.00", under the box rules too (owner,
 * 2026-12-20; "Free from €49.00 per box (up to 25 kg)" from 2026-11-20
 * until then): what a box holds and what a further box costs is on the
 * page the foot of the card leads to, and in the cart. A fee without a
 * free threshold still says "per box (up to … kg)" where the shop prices
 * delivery by the box, because it is one box's.
 */
export async function PurchaseInfo({
  settings,
  paymentWays,
  locale,
  className,
}: {
  settings: ShopSettings | null;
  paymentWays: readonly PaymentWay[];
  locale: Locale;
  className?: string;
}) {
  const [t, tHome, tCommon] = await Promise.all([
    getTranslations("product.info"),
    getTranslations("home"),
    getTranslations("common"),
  ]);
  // Klarna and Link are not shown here (owner, 2026-12-29); every other
  // place of the shop, and the payment page itself, keep them.
  const ways = productPageWays(paymentWays);
  const methods = paymentList(ways, locale, tCommon("listOr"));
  const tiers = settings?.deliveryFee.tiers ?? [];
  // The fee of the lowest tier: what an order pays until a cheaper tier.
  const fee =
    tiers.find((tier) => tier.minOrderValue === 0)?.fee ??
    tiers[0]?.fee ??
    null;
  const { freeFrom, boxCapacity } = deliveryPromiseOf(settings);
  const free = freeFrom !== null || fee === 0;
  const deliveryTitle = free ? t("deliveryFree") : tHome("trustDelivery");
  // Under the box rules: what one box holds, for a fee "per box (up to
  // 25 kg)". The promise of free delivery is one short line in every case.
  const perBox =
    boxCapacity === null ? null : formatWeight(boxCapacity, locale);
  const deliveryText =
    freeFrom !== null && freeFrom > 0
      ? t("freeFrom", { amount: formatMoney(freeFrom, locale) })
      : fee !== null && fee > 0
        ? perBox === null
          ? t("fee", { fee: formatMoney(fee, locale) })
          : t("feeBox", { fee: formatMoney(fee, locale), weight: perBox })
        : null;
  const icon = "size-5";

  return (
    <section
      aria-labelledby="purchase-info"
      className={cn(
        "overflow-hidden rounded-[1.75rem] bg-white/72 shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgb(23_33_27/0.06),0_22px_38px_-30px_rgb(23_33_27/0.45)]",
        className,
      )}
    >
      <h2 id="purchase-info" className="sr-only">
        {t("title")}
      </h2>
      <ul className="divide-ink/9 divide-y px-4 sm:px-5">
        <Row
          icon={<Truck className={icon} />}
          title={deliveryTitle}
          text={deliveryText}
        />
        <Row
          icon={<ShieldCheck className={icon} />}
          title={tHome("trustPay")}
          text={methods ? t("paymentText", { methods }) : t("paymentTextPlain")}
        >
          <PaymentMarks
            ways={ways}
            locale={locale}
            label={t("paymentMethods")}
            look="pill"
            className="mt-2.5"
          />
        </Row>
      </ul>
      <Link
        href="/delivery-and-payment"
        className="group/more border-ink/9 text-leaf-700 hover:text-leaf-800 flex items-center justify-between gap-3 border-t bg-white/50 py-2.5 pr-3 pl-4 text-[0.9375rem] leading-snug font-semibold transition-colors duration-200 sm:pl-5"
      >
        <span className="min-w-0">{t("more")}</span>
        <span
          aria-hidden="true"
          className="bg-leaf-50 text-leaf-700 ease-glass group-hover/more:bg-leaf-100 grid size-10 shrink-0 place-items-center rounded-full transition-[transform,translate,scale,background-color] duration-200 group-hover/more:translate-x-[3px]"
        >
          <ArrowRight className="size-[18px]" strokeWidth={2.25} />
        </span>
      </Link>
    </section>
  );
}

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CheckoutComplete } from "@/components/checkout/checkout-complete";
import { AreaMessages } from "@/i18n/area-messages";
import { localeOf } from "@/i18n/locale";

type Props = PageProps<"/[locale]/checkout/complete">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await localeOf(params);
  const t = await getTranslations("checkout");
  return {
    title: t("complete.metaTitle"),
    // The page belongs to one payment and its address carries a key.
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

/**
 * `/checkout/complete?checkout=…&token=…`, where Stripe sends the
 * customer after the payment (store-api.md 37). The path is fixed by the
 * API and the same in both languages. The page never reads the two values
 * on the server: the browser reads them from the address and asks the API
 * how the checkout stands (`CheckoutComplete`), again and again while the
 * order is being made.
 */
export default async function CheckoutCompletePage({ params }: Props) {
  await localeOf(params);
  return (
    <div className="container-page max-w-2xl py-8 sm:py-12">
      <AreaMessages area="checkout">
        <CheckoutComplete />
      </AreaMessages>
    </div>
  );
}

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CartCount, CartView } from "@/components/cart/cart-view";
import { getSettings } from "@/features/catalogue/data";
import {
  marketingConsentLabel,
  marketingConsentText,
} from "@/features/newsletter/marketing-consent";
import { AreaMessages } from "@/i18n/area-messages";
import { localeOf } from "@/i18n/locale";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/cart">): Promise<Metadata> {
  await localeOf(params);
  const t = await getTranslations("cart");
  // The cart belongs to one visitor: nothing for a search engine.
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

export default async function CartPage({
  params,
}: PageProps<"/[locale]/cart">) {
  const locale = await localeOf(params);
  // The settings the layout reads anyway: how long a delivery takes,
  // whether delivery is priced by the box (which only sizes the placeholder
  // of the summary: the bill itself says it), and the words and the switch
  // of the box for news by email (doc 29).
  const [t, settings] = await Promise.all([
    getTranslations("cart"),
    getSettings(),
  ]);
  return (
    <div className="container-page space-y-5 py-6 sm:py-8">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="font-display text-ink text-3xl sm:text-4xl">
          {t("title")}
        </h1>
        <CartCount />
      </div>
      {/* The texts of the boxes of a bill and of the way to the payment
          page travel with this page, not with every page of the shop. */}
      <AreaMessages area="cart">
        <CartView
          deliveryEstimate={settings?.delivery.estimate[locale] ?? null}
          boxBased={settings?.shipping?.boxBased ?? false}
          newsLabel={marketingConsentLabel(settings, locale)}
          newsText={marketingConsentText(settings, locale)}
          newsOffered={settings?.newsletter?.enabled !== false}
        />
      </AreaMessages>
    </div>
  );
}

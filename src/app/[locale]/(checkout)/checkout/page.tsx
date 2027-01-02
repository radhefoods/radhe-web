import { ChevronLeft, Lock } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CheckoutView } from "@/components/checkout/checkout-view";
import { textAction, textActionLabel } from "@/components/ui/text-action";
import { getSettings } from "@/features/catalogue/data";
import { marketingConsentText } from "@/features/newsletter/marketing-consent";
import { localeOf } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

type Props = PageProps<"/[locale]/checkout">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await localeOf(params);
  const t = await getTranslations("checkout.page");
  return {
    title: t("metaTitle"),
    // The page belongs to one visitor: nothing for a search engine.
    robots: { index: false, follow: false },
    // Stripe.js works inside this page: no address of it goes elsewhere.
    referrer: "no-referrer",
  };
}

/**
 * `/en/checkout` and `/de/kasse`: the checkout page of the shop
 * (store-api.md 38, 2026-12-30). The order is placed and paid here; nobody
 * is sent to a page at Stripe. From 2026-12-28 until then the two
 * addresses led to the cart, which started Stripe's page.
 *
 * The page reads nothing of the customer on the server: the cart, the
 * bill, the form and the checkout are the browser's (`CheckoutView`). The
 * settings give how long a delivery takes and the words of the box for
 * marketing emails.
 */
export default async function CheckoutPage({ params }: Props) {
  const locale = await localeOf(params);
  const [t, settings] = await Promise.all([
    getTranslations("checkout.page"),
    getSettings(),
  ]);
  return (
    // As wide as the header above it (`container-page`, 84 rem; owner,
    // 2027-01-02): the summary ends where the header's icons end. The
    // page was 72.5 rem wide until then, with empty room beside it.
    <div className="container-page pt-5 sm:pt-7">
      {/* Above the columns: the way back to the cart, the title, and the
          word that this is the secure checkout. */}
      <div className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 sm:mb-9">
        <div className="flex flex-col">
          <Link
            href="/cart"
            className={cn(textAction, "-ml-1 min-h-9 gap-0.5 pr-1 text-sm")}
          >
            <ChevronLeft
              aria-hidden="true"
              className="size-5 shrink-0 transition-[transform,translate,scale] duration-200 ease-[var(--ease-glass)] group-hover/action:-translate-x-0.5"
            />
            <span className={textActionLabel}>{t("back")}</span>
          </Link>
          <h1 className="font-display text-ink text-3xl sm:text-4xl">
            {t("title")}
          </h1>
        </div>
        <p className="text-leaf-700 flex items-center gap-1.5 pb-1.5 text-[0.8125rem] font-semibold">
          <Lock aria-hidden="true" className="size-4" strokeWidth={2.25} />
          {t("secure")}
        </p>
      </div>
      <CheckoutView
        deliveryEstimate={settings?.delivery.estimate[locale] ?? null}
        boxBased={settings?.shipping?.boxBased ?? false}
        // The optional box for marketing emails (doc 29): its words are
        // the API's, and it is not shown while the shop takes no sign-ups.
        newsText={marketingConsentText(settings, locale)}
        newsOffered={settings?.newsletter?.enabled !== false}
      />
    </div>
  );
}

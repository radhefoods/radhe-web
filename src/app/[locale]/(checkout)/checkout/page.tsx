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
  const t = await getTranslations("checkout");
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

export default async function CheckoutPage({ params }: Props) {
  const locale = await localeOf(params);
  const [t, settings] = await Promise.all([
    getTranslations("checkout"),
    getSettings(),
  ]);
  return (
    // The page's title is for screen readers and the tab. Above the two
    // columns stand the way back to the cart and the word that this is the
    // secure checkout, which the checkout's own header said until the
    // page took the header of the shop (owner, 2026-11-30).
    <div className="mx-auto w-full max-w-[72.5rem] px-3 pt-4 sm:px-6 sm:pt-5">
      <h1 className="sr-only">{t("title")}</h1>
      <div className="mb-4 flex items-center justify-between gap-3">
        {/* Words and an arrow, without a pill around them (owner,
            2026-12-25). The arrow stands at the edge of the column: the
            link is moved left by the air the icon has in its own box. */}
        <Link
          href="/cart"
          className={cn(textAction, "-ml-1 gap-0.5 pr-1 text-sm")}
        >
          <ChevronLeft
            aria-hidden="true"
            className="size-5 shrink-0 transition-[transform,translate,scale] duration-200 ease-[var(--ease-glass)] group-hover/action:-translate-x-0.5"
          />
          <span className={textActionLabel}>{t("back")}</span>
        </Link>
        <p className="text-leaf-700 flex items-center gap-1.5 text-[0.8125rem] font-semibold">
          <Lock aria-hidden="true" className="size-4" strokeWidth={2.25} />
          {t("secure")}
        </p>
      </div>
      <CheckoutView
        deliveryEstimate={settings?.delivery.estimate[locale] ?? null}
        boxBased={settings?.shipping?.boxBased ?? false}
        // The optional box "news and offers by email" (doc 29): its words
        // are the API's, and it is not shown while the shop takes no
        // sign-ups.
        newsText={marketingConsentText(settings, locale)}
        newsOffered={settings?.newsletter?.enabled !== false}
      />
    </div>
  );
}

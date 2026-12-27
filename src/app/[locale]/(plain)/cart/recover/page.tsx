import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CartRecoverView } from "@/components/public/cart-recover-view";
import { localeOf } from "@/i18n/locale";

type Props = PageProps<"/[locale]/cart/recover">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await localeOf(params);
  const t = await getTranslations("cartRecover");
  return {
    title: t("metaTitle"),
    robots: { index: false, follow: false },
    // The address carries the token of the email: it goes to no other site.
    referrer: "no-referrer",
  };
}

/**
 * `/cart/recover?token=…`, the page behind the button "Back to my cart"
 * of a reminder email (store-api.md 35). The path is fixed by the email
 * and the same in both languages; the proxy adds the customer's language
 * and keeps the query. The page itself never reads the token on the
 * server: the browser reads it from the address, asks the API with it and
 * takes it out of the address again (`CartRecoverView`).
 */
export default async function CartRecoverPage({ params }: Props) {
  await localeOf(params);
  const t = await getTranslations("cartRecover");
  return (
    <div className="container-page max-w-xl space-y-6 py-10 sm:py-14">
      <h1 className="font-display text-ink text-3xl sm:text-4xl">
        {t("title")}
      </h1>
      <CartRecoverView />
    </div>
  );
}

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NewsletterConfirmView } from "@/components/public/newsletter-confirm-view";
import { getSettings } from "@/features/catalogue/data";
import { marketingConsentText } from "@/features/newsletter/marketing-consent";
import { localeOf } from "@/i18n/locale";

type Props = PageProps<"/[locale]/newsletter/confirm">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await localeOf(params);
  const t = await getTranslations("newsletterConfirm");
  return {
    title: t("metaTitle"),
    robots: { index: false, follow: false },
    // The address carries the token of the email: it goes to no other site.
    referrer: "no-referrer",
  };
}

/**
 * `/newsletter/confirm?token=…`, the page behind the link of the email
 * that asks to confirm a newsletter sign-up (doc 29). The path is fixed by
 * the email and the same in both languages; the proxy adds the customer's
 * language and keeps the query. Opening the page changes nothing: the
 * address is subscribed by its button. Above the button stand the words
 * the press agrees to, the API's (`marketingConsent.text` of the
 * settings): the shop has no sentence of its own that says what the
 * emails are, so it cannot fall behind the words the yes is recorded with
 * (version 2 names reminders of a cart, doc 35).
 */
export default async function NewsletterConfirmPage({
  params,
  searchParams,
}: Props) {
  const locale = await localeOf(params);
  const [t, settings] = await Promise.all([
    getTranslations("newsletterConfirm"),
    getSettings(),
  ]);
  const raw = (await searchParams).token;
  const token = typeof raw === "string" && raw.trim() ? raw.trim() : null;
  return (
    <div className="container-page max-w-xl space-y-6 py-10 sm:py-14">
      <h1 className="font-display text-ink text-3xl sm:text-4xl">
        {t("title")}
      </h1>
      <NewsletterConfirmView
        token={token}
        words={marketingConsentText(settings, locale)}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NewsletterConfirmView } from "@/components/public/newsletter-confirm-view";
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
 * address is subscribed by its button.
 */
export default async function NewsletterConfirmPage({
  params,
  searchParams,
}: Props) {
  await localeOf(params);
  const t = await getTranslations("newsletterConfirm");
  const raw = (await searchParams).token;
  const token = typeof raw === "string" && raw.trim() ? raw.trim() : null;
  return (
    <div className="container-page max-w-xl space-y-6 py-10 sm:py-14">
      <h1 className="font-display text-ink text-3xl sm:text-4xl">
        {t("title")}
      </h1>
      <NewsletterConfirmView token={token} />
    </div>
  );
}

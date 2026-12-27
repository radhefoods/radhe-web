import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { WithdrawalStatusView } from "@/components/public/withdrawal-status-view";
import { localeOf } from "@/i18n/locale";

type Props = PageProps<"/[locale]/withdrawal/status">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await localeOf(params);
  const t = await getTranslations("withdrawalStatus");
  return {
    title: t("metaTitle"),
    robots: { index: false, follow: false },
    // The address carries the token of the email: it goes to no other site.
    referrer: "no-referrer",
  };
}

/**
 * `/withdrawal/status?token=…`, the page behind the link of the emails
 * about a withdrawal from a contract (doc 31): how far the declaration
 * is. The path is fixed by the emails and the same in both languages; the
 * proxy adds the customer's language and keeps the query.
 */
export default async function WithdrawalStatusPage({
  params,
  searchParams,
}: Props) {
  await localeOf(params);
  const t = await getTranslations("withdrawalStatus");
  const raw = (await searchParams).token;
  const token = typeof raw === "string" && raw.trim() ? raw.trim() : null;
  return (
    <div className="container-page max-w-2xl space-y-6 py-10 sm:py-14">
      <h1 className="font-display text-ink text-3xl sm:text-4xl">
        {t("title")}
      </h1>
      <WithdrawalStatusView token={token} />
    </div>
  );
}

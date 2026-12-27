import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProfileView } from "@/components/account/profile-view";
import { getSettings } from "@/features/catalogue/data";
import { marketingConsentText } from "@/features/newsletter/marketing-consent";
import { localeOf } from "@/i18n/locale";

type Props = PageProps<"/[locale]/account/profile">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await localeOf(params);
  const t = await getTranslations("profile");
  return { title: t("metaTitle") };
}

export default async function Page({ params }: Props) {
  const locale = await localeOf(params);
  // The words beside the switch for news are the API's (doc 29).
  const settings = await getSettings();
  return <ProfileView newsText={marketingConsentText(settings, locale)} />;
}

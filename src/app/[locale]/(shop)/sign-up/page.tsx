import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthPage } from "@/components/auth/auth-page";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { getSettings } from "@/features/catalogue/data";
import {
  marketingConsentLabel,
  marketingConsentText,
} from "@/features/newsletter/marketing-consent";
import { AreaMessages } from "@/i18n/area-messages";
import { localeOf } from "@/i18n/locale";
import {
  DEFAULT_RETURN_TARGET,
  parseReturnTo,
} from "@/lib/navigation/return-to";
import { isReferralCode } from "@/lib/referral/referral-code";

type Props = PageProps<"/[locale]/sign-up">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await localeOf(params);
  const t = await getTranslations("auth");
  return {
    title: t("signUpMetaTitle"),
    robots: { index: false, follow: false },
  };
}

export default async function SignUpPage({ params, searchParams }: Props) {
  const locale = await localeOf(params);
  const [t, settings] = await Promise.all([
    getTranslations("auth"),
    getSettings(),
  ]);
  const query = await searchParams;
  // The same way back as the sign-in page: the cart, an order, the account.
  const returnTo = parseReturnTo(query.returnTo);
  // A referral link may lead here directly (doc 21): `/sign-up?ref=<code>`.
  const linkCode = isReferralCode(query.ref) ? query.ref.toUpperCase() : null;

  return (
    <AuthPage
      side="up"
      title={t("signUpTitle")}
      intro={returnTo === "/cart" ? t("signUpCheckoutNote") : t("signUpIntro")}
      // The way to "Sign in" keeps the page the customer wanted.
      switchHref={
        returnTo === DEFAULT_RETURN_TARGET
          ? "/sign-in"
          : { pathname: "/sign-in", query: { returnTo } }
      }
    >
      <AreaMessages area="signIn">
        <SignUpForm
          returnTo={returnTo}
          linkCode={linkCode}
          newsLabel={marketingConsentLabel(settings, locale)}
          newsText={marketingConsentText(settings, locale)}
        />
      </AreaMessages>
    </AuthPage>
  );
}

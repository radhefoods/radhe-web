import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ComponentProps, ReactNode } from "react";
import { WithdrawForm } from "@/components/legal/withdraw-form";
import { Alert } from "@/components/ui/alert";
import { getSettings } from "@/features/catalogue/data";
import { footerContact } from "@/features/footer/contact";
import { AreaMessages } from "@/i18n/area-messages";
import { localeOf } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { legalTitle } from "@/lib/legal/pages";
import { alternates, pageUrl, sameHref } from "@/lib/seo/alternates";
import { JsonLd, breadcrumbJsonLd } from "@/lib/seo/json-ld";

type Props = PageProps<"/[locale]/withdraw-from-contract">;
type Href = ComponentProps<typeof Link>["href"];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations("withdraw");
  return {
    // A legal page: it names the business as its texts do.
    title: legalTitle(t("title")),
    description: t("metaDescription"),
    alternates: alternates(locale, sameHref("/withdraw-from-contract")),
  };
}

const TEXT_LINK =
  "text-leaf-700 rounded-xs font-bold underline underline-offset-4";

/**
 * "Withdraw from a contract" (owner, 2026-12-24): the page the footer's
 * link of that name leads to, apart from the text of the right of
 * withdrawal (`/legal/withdrawal`), which says when and how a purchase can
 * be withdrawn from. Here the customer does it: the form writes the
 * declaration out and hands it to their email program, addressed to the
 * shop's address of the settings.
 *
 * One column in the middle of the page (owner, 2026-12-24, evening): the
 * title with what the page is for, the form on its card, and under it one
 * line about the letter, which is a withdrawal too, with the link to the
 * postal address. The cards of the "other ways" that stood beside the
 * form left with that brief.
 */
export default async function WithdrawPage({ params }: Props) {
  const locale = await localeOf(params);
  const [t, tNav, settings] = await Promise.all([
    getTranslations("withdraw"),
    getTranslations("nav"),
    getSettings(),
  ]);
  const { email } = footerContact(settings, locale);
  const link = (href: Href) =>
    function TextLink(chunks: ReactNode) {
      return (
        <Link href={href} className={TEXT_LINK}>
          {chunks}
        </Link>
      );
    };
  return (
    <article className="container-page py-6 sm:py-10">
      <JsonLd
        data={breadcrumbJsonLd(locale, tNav("home"), [], {
          name: t("title"),
          url: pageUrl("/withdraw-from-contract", locale),
        })}
      />
      <div className="mx-auto grid max-w-[40rem] gap-6 sm:gap-8">
        <header className="space-y-3 text-center">
          <h1 className="font-display text-ink text-3xl sm:text-4xl">
            {t("title")}
          </h1>
          <p className="text-ink-muted text-lg text-pretty">{t("intro")}</p>
          <p className="text-ink-muted text-pretty">
            {t.rich("conditions", { link: link("/legal/withdrawal") })}
          </p>
        </header>

        <section
          aria-labelledby="withdraw-form-title"
          className="glass-strong space-y-5 rounded-3xl p-5 sm:p-8"
        >
          <h2
            id="withdraw-form-title"
            className="font-display text-ink text-2xl"
          >
            {t("formTitle")}
          </h2>
          {email ? (
            <AreaMessages area="withdraw">
              <WithdrawForm to={email} />
            </AreaMessages>
          ) : (
            <Alert tone="info">
              <p>{t.rich("noEmail", { link: link("/legal/imprint") })}</p>
            </Alert>
          )}
        </section>

        <p className="text-ink-muted text-center text-[0.9375rem] text-pretty">
          {t.rich("letterNote", { link: link("/legal/imprint") })}
        </p>
      </div>
    </article>
  );
}

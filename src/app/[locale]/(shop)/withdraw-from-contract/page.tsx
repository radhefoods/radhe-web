import { FileText, Mailbox, UserRound, type LucideIcon } from "lucide-react";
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
import { alternates, pageUrl, sameHref } from "@/lib/seo/alternates";
import { JsonLd, breadcrumbJsonLd } from "@/lib/seo/json-ld";

type Props = PageProps<"/[locale]/withdraw-from-contract">;
type Href = ComponentProps<typeof Link>["href"];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations("withdraw");
  return {
    title: t("title"),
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
 * shop's address of the settings. Beside it stand the other ways: the
 * return request of the account, and a letter.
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
  const ways: {
    icon: LucideIcon;
    title: string;
    text: string;
    href: Href;
    link: string;
  }[] = [
    {
      icon: UserRound,
      title: t("accountTitle"),
      text: t("accountText"),
      href: "/account/orders",
      link: t("accountLink"),
    },
    {
      icon: Mailbox,
      title: t("postTitle"),
      text: t("postText"),
      href: "/legal/imprint",
      link: t("postLink"),
    },
    {
      icon: FileText,
      title: t("nextTitle"),
      text: t("nextText"),
      href: "/legal/withdrawal",
      link: t("nextLink"),
    },
  ];

  return (
    <article className="container-page space-y-8 py-6 sm:py-10">
      <JsonLd
        data={breadcrumbJsonLd(locale, tNav("home"), [], {
          name: t("title"),
          url: pageUrl("/withdraw-from-contract", locale),
        })}
      />
      <header className="max-w-3xl space-y-3">
        <h1 className="font-display text-ink text-3xl sm:text-4xl">
          {t("title")}
        </h1>
        <p className="text-ink-muted text-lg">{t("intro")}</p>
        <p className="text-ink-muted">
          {t.rich("conditions", { link: link("/legal/withdrawal") })}
        </p>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-6">
        <section
          aria-labelledby="withdraw-form-title"
          className="glass-strong space-y-5 rounded-3xl p-6 sm:p-8"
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

        <section aria-labelledby="withdraw-other" className="space-y-4">
          <h2 id="withdraw-other" className="font-display text-ink text-2xl">
            {t("otherTitle")}
          </h2>
          <ul className="grid gap-3">
            {ways.map(({ icon: Icon, title, text, href, link: label }) => (
              <li key={title} className="glass flex gap-4 rounded-2xl p-5">
                <Icon
                  aria-hidden="true"
                  className="text-leaf-600 mt-0.5 size-6 shrink-0"
                />
                <div className="grid min-w-0 gap-1.5">
                  <h3 className="font-display text-ink text-lg">{title}</h3>
                  <p className="text-ink-muted text-[0.9375rem]">{text}</p>
                  <Link
                    href={href}
                    className={`${TEXT_LINK} justify-self-start`}
                  >
                    {label}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </article>
  );
}

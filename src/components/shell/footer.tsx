import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ComponentProps, ReactNode } from "react";
import { PaymentMarks } from "@/components/catalogue/payment-marks";
import { Link } from "@/i18n/navigation";
import type { Category, LegalType } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { LEGAL_HREF, footerLegalPages } from "@/lib/legal/pages";
import { BackToTop } from "./back-to-top";
import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";

type Href = ComponentProps<typeof Link>["href"];

const LEGAL_PAGE_HREF = { ...LEGAL_HREF, cookies: "/legal/cookies" } as const;

/** How many parent categories the footer names; the rest is one link away. */
const CATEGORIES = 12;

function Column({
  title,
  links,
  wide = false,
}: {
  title: string;
  links: { href: Href; label: ReactNode; key: string }[];
  /** From `lg` the links run in two columns. */
  wide?: boolean;
}) {
  return (
    <nav aria-label={title} className="min-w-0">
      <h2 className="text-ink-subtle mb-2 text-xs font-bold tracking-[0.1em] uppercase">
        {title}
      </h2>
      <ul className={cn(wide ? "gap-x-[1.625rem] lg:columns-2" : "grid")}>
        {links.map((link) => (
          <li key={link.key} className="break-inside-avoid">
            <Link
              href={link.href}
              className="text-ink-muted hover:text-ink inline-flex min-h-9 items-center rounded-xs text-[0.90625rem] font-medium underline decoration-transparent underline-offset-[5px] transition-[color,text-decoration-color] duration-200 hover:decoration-current"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * The foot of every shop page (owner, 2026-11-30: "Frosted Columns",
 * design 01 of the Glass System Lab): one pane of frosted glass with a
 * reflection across it. At its head the news of the shop: what they are,
 * and the way to the profile, where a customer switches them on and off
 * (the design had a form here; the shop keeps that choice in the account
 * and has no sign-up for visitors). Under a hairline five columns: the
 * logo with the line about the shop, the range, help, the legal pages
 * German law wants within reach of every page, and the first categories
 * of the catalogue in the admin's order. At its foot the small print, the
 * payment methods, the language and the way back to the top.
 *
 * The design also showed a contact block and social profiles: the shop
 * publishes neither, so they are left out.
 *
 * @param publishedLegal the legal pages the admin has published
 *                       (`GET /v1/store/legal`), `null` when the API did
 *                       not answer: a page that would answer 404 gets no
 *                       link (`footerLegalPages`)
 */
export async function Footer({
  categories,
  publishedLegal,
}: {
  categories: Category[];
  publishedLegal: readonly LegalType[] | null;
}) {
  const [t, tNav, tHome, tProduct] = await Promise.all([
    getTranslations("footer"),
    getTranslations("nav"),
    getTranslations("home"),
    getTranslations("product"),
  ]);
  // A category without products leads to an empty page: left out, as in
  // the row of the same name on the home page.
  const stocked = categories.filter((category) => category.productCount > 0);

  return (
    <footer className="mt-16 pb-40 md:pb-[1.625rem]">
      <div className="container-page">
        <div className="glass glass-sheen grid gap-6 rounded-[2.25rem] px-5 pt-7 pb-5 sm:px-8 lg:px-10 lg:pt-8">
          {/* No landmark of its own: the profile page has a section of
              the same name, and two regions of one name cannot be told
              apart in a screen reader's list. */}
          <div className="border-ink/9 grid gap-x-11 gap-y-4 border-b pb-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div>
              <h2 className="font-display text-ink text-2xl">
                {t("newsTitle")}
              </h2>
              <p className="text-ink-muted mt-1.5 max-w-[60ch] text-[0.90625rem]">
                {t("newsText")}
              </p>
            </div>
            <div className="grid gap-1.5 lg:justify-items-end">
              <Link
                href="/account/profile"
                className="group/news bg-leaf-600 hover:bg-leaf-700 ease-glass inline-flex h-[3.125rem] items-center justify-center gap-2 justify-self-start rounded-full px-[1.375rem] font-semibold whitespace-nowrap text-white transition-[background-color,transform] duration-200 active:scale-[0.97] lg:justify-self-end"
              >
                {t("newsCta")}
                <ArrowRight
                  aria-hidden="true"
                  strokeWidth={2.25}
                  className="ease-glass size-4 transition-transform duration-200 group-hover/news:translate-x-[3px]"
                />
              </Link>
              <p className="text-ink-subtle text-[0.78125rem]">
                {t("newsHint")}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-[1.625rem] gap-y-8 lg:grid-cols-[1.3fr_0.8fr_1fr_1.05fr_1.75fr]">
            <div className="col-span-2 grid content-start justify-items-start gap-3.5 lg:col-span-1">
              <Logo className="h-11" />
              <p className="text-ink-muted max-w-[36ch] text-[0.9375rem]">
                {t("about")}
              </p>
            </div>
            <Column
              title={t("shop")}
              links={[
                { key: "all", href: "/products", label: tNav("allProducts") },
                {
                  key: "categories",
                  href: "/categories",
                  label: tNav("allCategories"),
                },
                { key: "blog", href: "/blog", label: t("blog") },
              ]}
            />
            <Column
              title={t("help")}
              links={[
                {
                  key: "how",
                  href: "/how-it-works",
                  label: t("howItWorks"),
                },
                {
                  key: "delivery",
                  href: "/delivery-and-payment",
                  label: t("delivery"),
                },
                { key: "faq", href: "/faq", label: t("faq") },
                { key: "account", href: "/account", label: t("account") },
              ]}
            />
            <Column
              title={t("legal")}
              links={footerLegalPages(publishedLegal).map((page) => ({
                key: page,
                href: LEGAL_PAGE_HREF[page],
                label: t(page),
              }))}
            />
            {stocked.length > 0 && (
              <Column
                wide
                title={tHome("categoriesTitle")}
                links={stocked.slice(0, CATEGORIES).map((category) => ({
                  key: category.id,
                  href: {
                    pathname: "/category/[slug]" as const,
                    params: { slug: category.slug },
                  },
                  label: category.name,
                }))}
              />
            )}
          </div>

          <div className="border-ink/9 flex flex-wrap items-center gap-x-[1.375rem] gap-y-3 border-t pt-4">
            <p className="text-ink-subtle flex flex-wrap gap-x-4 gap-y-0.5 text-[0.84375rem]">
              <span className="text-ink-muted font-semibold">
                {t("rights", { year: new Date().getFullYear() })}
              </span>
              <span>{t("priceNote")}</span>
            </p>
            <span aria-hidden="true" className="flex-1" />
            <PaymentMarks label={tProduct("info.paymentMethods")} />
            <LocaleSwitcher landmark={false} />
            <BackToTop label={t("toTop")} />
          </div>
        </div>
      </div>
    </footer>
  );
}

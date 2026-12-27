import { Mail, Phone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import {
  type ComponentProps,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
} from "react";
import { PaymentMarks } from "@/components/catalogue/payment-marks";
import { hasContactRows, type FooterContact } from "@/features/footer/contact";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { LegalType, PaymentWay } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { FOOTER_LEGAL_HREF, footerLegalPages } from "@/lib/legal/pages";
import { CookieSettingsLink } from "./cookie-settings-link";
import { BackToTop } from "./back-to-top";
import { CopyButton } from "./copy-button";
import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";
import { NewsletterBand } from "./newsletter-band";
import { SocialLinks } from "./social-links";

type Href = ComponentProps<typeof Link>["href"];

const HEADING =
  "text-ink-subtle mb-2 text-xs font-bold tracking-[0.1em] uppercase";

/** A link of a column: 36 px high under a finger, 32 px from `md`. */
const FOOTER_LINK =
  "text-ink-muted hover:text-ink inline-flex min-h-9 items-center rounded-xs text-[0.90625rem] font-medium underline decoration-transparent underline-offset-[5px] transition-[color,text-decoration-color] duration-200 hover:decoration-current md:min-h-8";

function Column({
  title,
  links,
  split = false,
}: {
  title: string;
  links: { href: Href; label: ReactNode; key: string }[];
  /**
   * The links run in two columns, each as wide as its longest link: the
   * longest list in one column would make the footer as tall as its ten
   * links and leave the room beside it empty, and two equal columns are
   * too narrow for a long German name ("Gesetzliche Gewährleistung"),
   * which breaks only where even that is too wide (a phone of 360 px).
   * Below `md` the list stands across the footer.
   */
  split?: boolean;
}) {
  return (
    <nav
      aria-label={title}
      className={cn("min-w-0", split && "col-span-2 md:col-span-1")}
    >
      <h2 className={HEADING}>{title}</h2>
      <ul
        className={cn(
          "grid",
          split &&
            "auto-cols-[minmax(0,auto)] grid-flow-col grid-rows-[repeat(var(--rows),auto)] justify-start gap-x-4 md:gap-x-[1.625rem]",
        )}
        style={
          split
            ? ({ "--rows": Math.ceil(links.length / 2) } as CSSProperties)
            : undefined
        }
      >
        {links.map((link) => (
          <li key={link.key} className="break-inside-avoid">
            <Link href={link.href} className={FOOTER_LINK}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * One way to reach the shop under "Support" (owner, 2026-12-24): a small
 * label, under it the icon with the detail itself (a link the device can
 * act on) and, right behind it, a button that copies it, and under that
 * what there is to say about it in a line or two.
 */
function ContactBlock({
  icon: Icon,
  id,
  label,
  text,
  href,
  copy,
  notes,
}: {
  icon: ComponentType<{ className?: string; "aria-hidden"?: "true" }>;
  id: string;
  label: string;
  text: string;
  /** `mailto:` or `tel:`; without one the text stands plain. */
  href?: string;
  copy: { label: string; copied: string };
  /** The lines under the detail, in their order; an empty one is left out. */
  notes: readonly (string | null)[];
}) {
  const shown = "text-ink text-[0.9375rem] font-semibold wrap-anywhere";
  return (
    <li className="grid min-w-0 content-start">
      <span className="text-ink-subtle text-xs font-semibold">{label}</span>
      <span className="flex min-w-0 items-center gap-2.5">
        <Icon
          aria-hidden="true"
          className="text-leaf-600 size-[1.125rem] shrink-0"
        />
        {href ? (
          <a
            id={id}
            href={href}
            className={cn(
              shown,
              "rounded-xs underline decoration-transparent underline-offset-[5px] transition-[text-decoration-color] duration-200 hover:decoration-current",
            )}
          >
            {text}
          </a>
        ) : (
          <span id={id} className={cn(shown, "select-all")}>
            {text}
          </span>
        )}
        <CopyButton
          text={text}
          textId={id}
          label={copy.label}
          copied={copy.copied}
        />
      </span>
      {notes.map(
        (note) =>
          note && (
            <span
              key={note}
              className="text-ink-muted text-[0.8125rem] leading-[1.45]"
            >
              {note}
            </span>
          ),
      )}
    </li>
  );
}

/**
 * The foot of every shop page (owner, 2026-12-25: "Soft Horizon", F01 of
 * the Footer lab): no pane around it. The canvas of the page runs into a
 * field of leaf that is as wide as the window (`footer-horizon`), and the
 * footer stands on it, as wide as the page's content. Until that day it
 * was one pane of frosted glass ("Frosted Columns", 2026-11-30), which the
 * owner did not want: "I do not like the existing large outer box
 * surrounding the footer." At its head the news of the shop: what they
 * are, and a field that subscribes an email address to them
 * (`NewsletterBand`; owner, 2026-12-18). Under it five columns (owner,
 * 2026-12-24), of which "Legal" sets its links in two columns of its own:
 * the logo with the line about the shop and the profiles of the shop, the
 * range, "About us", the legal pages German law wants within reach of
 * every page, and "Support": the email address and the phone number of
 * the hotline with its times. The range is the products and the
 * categories; "About us & FAQ" holds the page about the shop, the FAQ,
 * the reviews, the blog and the account, in that order (owner,
 * 2026-12-24, evening). The opening hours as a row of their own and the
 * postal address left the footer that day; the address is on the page
 * "About us" and in the legal notice. At its foot, over the one hairline
 * of the footer, the small print with "Cookie settings" (it opens the
 * preferences of the cookie banner; doc 33, since 2026-12-26), the payment
 * methods, the language and the way back to the top.
 *
 * The profiles show one round button each (`SocialLinks`): under the
 * line about the shop from `xl`, beside the logo below it.
 *
 * The contact details and the profiles are the admin's (footer.md, since
 * 2026-12-20): they come with the settings and the shop holds no value of
 * its own. A detail the answer does not hold has no block, and without a
 * profile there is no row of buttons.
 *
 * @param contact        what the settings say about the company
 *                       (`footerContact`): the details of "Support" and
 *                       the profiles
 * @param publishedLegal the legal pages the admin has published
 *                       (`GET /v1/store/legal`), `null` when the API did
 *                       not answer: a page that would answer 404 gets no
 *                       link (`footerLegalPages`)
 * @param newsletter     whether the band of the news stands at the head
 *                       (`newsletterOffered`): always, unless the API says
 *                       it takes no sign-ups (`newsletter.enabled: false`
 *                       of the settings). Then the footer begins with its
 *                       columns
 * @param paymentWays    the ways of paying the API names now
 *                       (`getPaymentWays`): their marks stand in the last
 *                       row, and none when the list is empty
 */
export async function Footer({
  contact,
  publishedLegal,
  newsletter,
  newsletterWords,
  paymentWays,
  locale,
}: {
  contact: FooterContact;
  publishedLegal: readonly LegalType[] | null;
  newsletter: boolean;
  /** `marketingConsent.text` of the settings in this language, or `null`. */
  newsletterWords: string | null;
  paymentWays: readonly PaymentWay[];
  locale: Locale;
}) {
  const [t, tNav, tProduct] = await Promise.all([
    getTranslations("footer"),
    getTranslations("nav"),
    getTranslations("product"),
  ]);
  const copied = t("copied");
  const legalPages = footerLegalPages(publishedLegal);

  return (
    // The ground is the footer's own and as wide as the window. Its head
    // is the room in which the canvas turns to leaf (104 px, 72 px on a
    // phone), so the margin above it is small. The room at its foot is
    // for the tab bar and the bars above it on a phone.
    <footer className="footer-horizon mt-10 pt-[4.5rem] pb-40 [--horizon:6.5rem] md:mt-14 md:pt-[6.5rem] md:pb-7 md:[--horizon:9.375rem]">
      {/* One column that is as wide as the page's content and no wider: a
          row that is too long for a phone then wraps or shrinks inside it
          and cannot widen the footer. */}
      <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-9">
        {newsletter && (
          <NewsletterBand
            privacy={legalPages.includes("privacy")}
            words={newsletterWords}
          />
        )}

        {/* From `xl` five columns. "Legal" is the widest: its ten links
            stand in two columns, so the footer is five links tall. */}
        <div className="grid grid-cols-2 gap-x-[1.625rem] gap-y-8 md:grid-cols-[minmax(0,0.7fr)_minmax(0,0.9fr)_minmax(0,2fr)] xl:grid-cols-[1.4fr_0.65fr_0.8fr_1.9fr_1.5fr]">
          {/* Below `xl` the block spans the footer, and from `sm` the
              profiles stand at its right end in the line of the logo: a
              row of their own would make the footer taller. On a phone
              five of them do not fit beside the logo and stand under
              the text. From `xl` the block is a column with room under
              its text, and they stand there. */}
          <div className="col-span-2 grid grid-cols-[auto_minmax(0,1fr)] content-start items-center gap-3.5 md:col-span-3 xl:col-span-1 xl:grid-cols-1 xl:justify-items-start">
            <Logo className="h-11" />
            <p className="text-ink-muted col-span-full max-w-[36ch] text-[0.9375rem]">
              {t("about")}
            </p>
            <SocialLinks
              links={contact.social}
              className="max-sm:col-span-full sm:max-xl:col-start-2 sm:max-xl:row-start-1 sm:max-xl:justify-self-end"
            />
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
            ]}
          />
          {/* The owner's five, in the owner's order (2026-12-24,
              evening). Each page has this one link in the footer. */}
          <Column
            title={t("aboutUs")}
            links={[
              { key: "about", href: "/about-us", label: t("aboutLink") },
              { key: "faq", href: "/faq", label: t("faq") },
              { key: "reviews", href: "/reviews", label: t("reviews") },
              { key: "blog", href: "/blog", label: t("blog") },
              { key: "account", href: "/account", label: t("account") },
            ]}
          />
          <Column
            split
            title={t("legal")}
            links={legalPages.map((page) => ({
              key: page,
              href: FOOTER_LEGAL_HREF[page],
              label: t(page),
            }))}
          />
          {/* "Support": how to reach the shop. Without a stated detail
              there is nothing to say under the heading, and the column
              is left out. */}
          {hasContactRows(contact) && (
            <div className="col-span-2 min-w-0 md:col-span-3 xl:col-span-1">
              <h2 className={HEADING}>{t("support")}</h2>
              <ul className="grid gap-3.5 md:max-xl:grid-cols-2 md:max-xl:gap-x-[1.625rem]">
                {contact.email && (
                  <ContactBlock
                    icon={Mail}
                    id="footer-email"
                    label={t("email")}
                    text={contact.email}
                    href={`mailto:${contact.email}`}
                    copy={{ label: t("copyEmail"), copied }}
                    notes={[t("emailNote")]}
                  />
                )}
                {contact.phone && (
                  <ContactBlock
                    icon={Phone}
                    id="footer-phone"
                    label={t("phone")}
                    text={contact.phone.text}
                    href={
                      contact.phone.dial
                        ? `tel:${contact.phone.dial}`
                        : undefined
                    }
                    copy={{ label: t("copyPhone"), copied }}
                    // When the hotline answers, as the admin words it.
                    notes={[t("phoneNote"), contact.hours]}
                  />
                )}
              </ul>
            </div>
          )}
        </div>

        <div className="border-ink/10 flex flex-wrap items-center gap-x-[1.375rem] gap-y-3 border-t pt-4">
          <p className="text-ink-subtle flex flex-wrap gap-x-4 gap-y-0.5 text-[0.84375rem]">
            <span className="text-ink-muted font-semibold">
              {t("rights", { year: new Date().getFullYear() })}
            </span>
            <span>{t("priceNote")}</span>
            {/* Opens the cookie settings (doc 33); none while the banner
                is switched off. */}
            <CookieSettingsLink label={t("cookieSettings")} />
          </p>
          <span aria-hidden="true" className="flex-1" />
          <PaymentMarks
            ways={paymentWays}
            locale={locale}
            label={tProduct("info.paymentMethods")}
          />
          <LocaleSwitcher landmark={false} />
          <BackToTop label={t("toTop")} />
        </div>
      </div>
    </footer>
  );
}

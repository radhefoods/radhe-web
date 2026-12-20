import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import {
  Fragment,
  type ComponentProps,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
} from "react";
import { PaymentMarks } from "@/components/catalogue/payment-marks";
import { hasContactRows, type FooterContact } from "@/features/footer/contact";
import { Link } from "@/i18n/navigation";
import type { LegalType } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { LEGAL_HREF, footerLegalPages } from "@/lib/legal/pages";
import { BackToTop } from "./back-to-top";
import { CopyButton } from "./copy-button";
import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";
import { NewsletterBand } from "./newsletter-band";
import { SocialLinks } from "./social-links";

type Href = ComponentProps<typeof Link>["href"];

const LEGAL_PAGE_HREF = { ...LEGAL_HREF, cookies: "/legal/cookies" } as const;

const HEADING =
  "text-ink-subtle mb-2 text-xs font-bold tracking-[0.1em] uppercase";

function Column({
  title,
  links,
  split = false,
}: {
  title: string;
  links: { href: Href; label: ReactNode; key: string }[];
  /**
   * Below `md` the list stands across the pane and its links run in two
   * columns, each as wide as its longest link: the longest list beside
   * nothing would leave half a phone empty, and two equal columns are too
   * narrow for a long German word ("Versandinformationen").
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
            "max-md:grid-flow-col max-md:grid-rows-[repeat(var(--rows),auto)] max-md:justify-start max-md:gap-x-[1.625rem]",
        )}
        style={
          split
            ? ({ "--rows": Math.ceil(links.length / 2) } as CSSProperties)
            : undefined
        }
      >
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
 * One way to reach the shop: its icon, a small label, the detail itself
 * (a link where the device can act on it) and, where it is worth taking
 * along, a button that copies it.
 */
function ContactRow({
  icon: Icon,
  id,
  label,
  text,
  parts,
  href,
  copy,
}: {
  icon: ComponentType<{ className?: string; "aria-hidden"?: "true" }>;
  id: string;
  label: string;
  text: string;
  /**
   * The same text in the pieces it may break between (the lines of an
   * address): a narrow column then breaks after a comma, not inside a
   * street name.
   */
  parts?: readonly string[];
  /** `mailto:` or `tel:`; without one the text stands plain. */
  href?: string;
  copy?: { label: string; copied: string };
}) {
  const shown = "text-ink text-[0.90625rem] font-semibold wrap-anywhere";
  return (
    <li className="flex min-w-0 items-center gap-3">
      <Icon
        aria-hidden="true"
        className="text-leaf-600 size-[1.125rem] shrink-0"
      />
      <span className="grid min-w-0 leading-[1.35]">
        <span className="text-ink-subtle text-xs">{label}</span>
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
          <span id={id} className={cn(shown, copy && "select-all")}>
            {parts
              ? parts.map((part, index) => (
                  // Two lines of an address can read the same.
                  <Fragment key={`${index}-${part}`}>
                    {index > 0 && " "}
                    <span className="inline-block">
                      {part}
                      {index < parts.length - 1 && ","}
                    </span>
                  </Fragment>
                ))
              : text}
          </span>
        )}
      </span>
      {copy && (
        <CopyButton
          text={text}
          textId={id}
          label={copy.label}
          copied={copy.copied}
        />
      )}
    </li>
  );
}

/**
 * The foot of every shop page (owner, 2026-11-30: "Frosted Columns",
 * design 01 of the Glass System Lab): one pane of frosted glass with a
 * reflection across it. At its head the news of the shop: what they are,
 * and a field that subscribes an email address to them (`NewsletterBand`;
 * owner, 2026-12-18). Under a hairline five columns: the
 * logo with the line about the shop and the profiles of the shop, the
 * range, help, the legal pages German law wants within reach of every
 * page, and "Help and contact" (owner, 2026-12-18: the email address, the
 * phone number, the opening hours and the postal address). At its foot
 * the small print, the payment methods, the language and the way back to
 * the top.
 *
 * The profiles show one round button each (`SocialLinks`): under the
 * line about the shop from `xl`, beside the logo below it.
 *
 * The contact details and the profiles are the admin's (footer.md, since
 * 2026-12-20): they come with the settings and the shop holds no value of
 * its own. A detail the answer does not hold has no row, the column goes
 * with its last row, and without a profile there is no row of buttons.
 *
 * @param contact        what the settings say about the company
 *                       (`footerContact`): the details of "Help and
 *                       contact" and the profiles
 * @param publishedLegal the legal pages the admin has published
 *                       (`GET /v1/store/legal`), `null` when the API did
 *                       not answer: a page that would answer 404 gets no
 *                       link (`footerLegalPages`)
 * @param newsletter     whether the band of the news stands at the head
 *                       (`newsletterOffered`): always, unless the API says
 *                       it takes no sign-ups (`newsletter.enabled: false`
 *                       of the settings). Then the pane begins with its
 *                       columns
 */
export async function Footer({
  contact,
  publishedLegal,
  newsletter,
}: {
  contact: FooterContact;
  publishedLegal: readonly LegalType[] | null;
  newsletter: boolean;
}) {
  const [t, tNav, tProduct] = await Promise.all([
    getTranslations("footer"),
    getTranslations("nav"),
    getTranslations("product"),
  ]);
  // The country is the shop's text: it reads differently in each language.
  const addressParts =
    contact.address.length > 0 ? [...contact.address, t("country")] : [];
  const address = addressParts.join(", ");
  const copied = t("copied");
  const legalPages = footerLegalPages(publishedLegal);

  return (
    <footer className="mt-16 pb-40 md:pb-[1.625rem]">
      <div className="container-page">
        <div className="glass glass-sheen grid gap-6 rounded-[2.25rem] px-5 pt-7 pb-5 sm:px-8 lg:px-10 lg:pt-8">
          {newsletter && (
            <NewsletterBand privacy={legalPages.includes("privacy")} />
          )}

          <div className="grid grid-cols-2 gap-x-[1.625rem] gap-y-8 md:grid-cols-3 xl:grid-cols-[1.3fr_0.8fr_1fr_1.05fr_1.75fr]">
            {/* Below `xl` the block spans the pane, and the profiles stand
                at its right end in the line of the logo: a row of their
                own would make the footer taller. From `xl` it is a column
                with room under its text, and they stand there. */}
            <div className="col-span-2 grid grid-cols-[auto_minmax(0,1fr)] content-start items-center gap-3.5 md:col-span-3 xl:col-span-1 xl:grid-cols-1 xl:justify-items-start">
              <Logo className="h-11" />
              <p className="text-ink-muted col-span-full max-w-[36ch] text-[0.9375rem]">
                {t("about")}
              </p>
              <SocialLinks
                links={contact.social}
                className="max-xl:col-start-2 max-xl:row-start-1 max-xl:justify-self-end"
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
              split
              title={t("legal")}
              links={legalPages.map((page) => ({
                key: page,
                href: LEGAL_PAGE_HREF[page],
                label: t(page),
              }))}
            />
            {hasContactRows(contact) && (
              <div className="col-span-2 min-w-0 md:col-span-3 xl:col-span-1">
                <h2 className={HEADING}>{t("contact")}</h2>
                <ul className="grid gap-2.5 md:max-xl:grid-cols-2 md:max-xl:gap-x-[1.625rem]">
                  {contact.email && (
                    <ContactRow
                      icon={Mail}
                      id="footer-email"
                      label={t("email")}
                      text={contact.email}
                      href={`mailto:${contact.email}`}
                      copy={{ label: t("copyEmail"), copied }}
                    />
                  )}
                  {contact.phone && (
                    <ContactRow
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
                    />
                  )}
                  {contact.hours && (
                    <ContactRow
                      icon={Clock}
                      id="footer-hours"
                      label={t("hours")}
                      text={contact.hours}
                    />
                  )}
                  {addressParts.length > 0 && (
                    <ContactRow
                      icon={MapPin}
                      id="footer-address"
                      label={t("address")}
                      text={address}
                      parts={addressParts}
                      copy={{ label: t("copyAddress"), copied }}
                    />
                  )}
                </ul>
              </div>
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

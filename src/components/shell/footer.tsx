import { ArrowRight, Clock, Mail, MapPin, Phone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import {
  Fragment,
  type ComponentProps,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
} from "react";
import { PaymentMarks } from "@/components/catalogue/payment-marks";
import { CONTACT, SOCIAL_PROFILES, type SocialNetwork } from "@/config/contact";
import { Link } from "@/i18n/navigation";
import type { LegalType } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { LEGAL_HREF, footerLegalPages } from "@/lib/legal/pages";
import { BackToTop } from "./back-to-top";
import { CopyButton } from "./copy-button";
import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";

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

/** A profile is named by its network: a brand name reads the same in both languages. */
const SOCIAL_NAME: Record<SocialNetwork, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  youtube: "YouTube",
  whatsapp: "WhatsApp",
};

/** The marks of the networks, drawn in the line of the other icons. */
function SocialIcon({ network }: { network: SocialNetwork }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[1.1875rem]"
    >
      {network === "instagram" && (
        <>
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <path d="M17.5 6.5h.01" />
        </>
      )}
      {network === "facebook" && (
        <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
      )}
      {network === "youtube" && (
        <>
          <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
          <path d="m10 15 5-3-5-3z" />
        </>
      )}
      {network === "whatsapp" && (
        <path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719" />
      )}
    </svg>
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
                  <Fragment key={part}>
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
 * and the way to the profile, where a customer switches them on and off
 * (the design had a form here; the shop keeps that choice in the account
 * and has no sign-up for visitors). Under a hairline five columns: the
 * logo with the line about the shop and the profiles of the shop, the
 * range, help, the legal pages German law wants within reach of every
 * page, and "Help and contact" (owner, 2026-12-18: the email address, the
 * phone number, the opening hours and the postal address of
 * `src/config/contact.ts`). At its foot the small print, the payment
 * methods, the language and the way back to the top.
 *
 * The profiles show one round button each (`SOCIAL_PROFILES`); the row is
 * left out while the list is empty.
 *
 * @param publishedLegal the legal pages the admin has published
 *                       (`GET /v1/store/legal`), `null` when the API did
 *                       not answer: a page that would answer 404 gets no
 *                       link (`footerLegalPages`)
 */
export async function Footer({
  publishedLegal,
}: {
  publishedLegal: readonly LegalType[] | null;
}) {
  const [t, tNav, tProduct] = await Promise.all([
    getTranslations("footer"),
    getTranslations("nav"),
    getTranslations("product"),
  ]);
  const addressParts = [...CONTACT.address, t("country")];
  const address = addressParts.join(", ");
  const copied = t("copied");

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

          <div className="grid grid-cols-2 gap-x-[1.625rem] gap-y-8 md:grid-cols-3 xl:grid-cols-[1.3fr_0.8fr_1fr_1.05fr_1.75fr]">
            <div className="col-span-2 grid content-start justify-items-start gap-3.5 md:col-span-3 xl:col-span-1">
              <Logo className="h-11" />
              <p className="text-ink-muted max-w-[36ch] text-[0.9375rem]">
                {t("about")}
              </p>
              {SOCIAL_PROFILES.length > 0 && (
                <ul aria-label={t("social")} className="flex flex-wrap gap-2">
                  {SOCIAL_PROFILES.map((profile) => (
                    <li key={profile.network}>
                      <a
                        href={profile.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={SOCIAL_NAME[profile.network]}
                        className="ease-glass hover:text-leaf-600 grid size-[2.625rem] place-items-center rounded-full bg-white/55 shadow-[inset_0_1px_0_rgb(255_255_255/0.85),0_0_0_1px_rgb(255_255_255/0.6)] transition-[background-color,color,transform] duration-200 hover:-translate-y-[3px] hover:bg-white/95"
                      >
                        <SocialIcon network={profile.network} />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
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
              links={footerLegalPages(publishedLegal).map((page) => ({
                key: page,
                href: LEGAL_PAGE_HREF[page],
                label: t(page),
              }))}
            />
            <div className="col-span-2 min-w-0 md:col-span-3 xl:col-span-1">
              <h2 className={HEADING}>{t("contact")}</h2>
              <ul className="grid gap-2.5 md:max-xl:grid-cols-2 md:max-xl:gap-x-[1.625rem]">
                <ContactRow
                  icon={Mail}
                  id="footer-email"
                  label={t("email")}
                  text={CONTACT.email}
                  href={`mailto:${CONTACT.email}`}
                  copy={{ label: t("copyEmail"), copied }}
                />
                <ContactRow
                  icon={Phone}
                  id="footer-phone"
                  label={t("phone")}
                  text={CONTACT.phone.display}
                  href={`tel:${CONTACT.phone.dial}`}
                  copy={{ label: t("copyPhone"), copied }}
                />
                <ContactRow
                  icon={Clock}
                  id="footer-hours"
                  label={t("hours")}
                  text={t("hoursValue")}
                />
                <ContactRow
                  icon={MapPin}
                  id="footer-address"
                  label={t("address")}
                  text={address}
                  parts={addressParts}
                  copy={{ label: t("copyAddress"), copied }}
                />
              </ul>
            </div>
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

import {
  BadgeEuro,
  Clock,
  Headset,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sprout,
  Target,
  Truck,
  Undo2,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ComponentProps, ReactNode } from "react";
import { buttonStyles } from "@/components/ui/button";
import { getSettings } from "@/features/catalogue/data";
import { getPaymentWays } from "@/features/payments/data";
import { paymentList } from "@/features/payments/payment-methods";
import { deliveryPromiseOf } from "@/features/catalogue/delivery-promise";
import { footerContact } from "@/features/footer/contact";
import { localeOf } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/format/money";
import { LEGAL_HREF } from "@/lib/legal/pages";
import { alternates, pageUrl, sameHref } from "@/lib/seo/alternates";
import {
  JsonLd,
  aboutPageJsonLd,
  breadcrumbJsonLd,
  faqPageJsonLd,
} from "@/lib/seo/json-ld";

type Props = PageProps<"/[locale]/about-us">;
type Href = ComponentProps<typeof Link>["href"];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations("about");
  return {
    title: t("title"),
    description: t("metaDescription"),
    alternates: alternates(locale, sameHref("/about-us")),
  };
}

/** The small tile with an icon that heads a card, as at the checkout. */
function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span
      aria-hidden="true"
      className="to-leaf-50 text-leaf-700 grid size-11 shrink-0 place-items-center rounded-[0.875rem] bg-linear-[160deg] from-white shadow-[0_0_0_1px_rgb(23_33_27/0.05),0_6px_12px_-6px_rgb(21_122_75/0.4)]"
    >
      <Icon className="size-[1.375rem]" />
    </span>
  );
}

const TEXT_LINK =
  "text-leaf-700 rounded-xs font-bold underline underline-offset-4";

/** One way to reach the shop: its icon, what it is, and the detail. */
function ContactRow({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    // A group of a description list holds its term and its detail and
    // nothing else: the icon is part of the term, set before both lines.
    <div className="relative grid min-w-0 py-3.5 pl-8 leading-snug first:pt-0 last:pb-0">
      <dt className="text-ink-subtle text-xs font-semibold">
        <Icon
          aria-hidden="true"
          className="text-leaf-600 absolute top-4 left-0 size-5 [div:first-child>dt>&]:top-0.5"
        />
        {label}
      </dt>
      <dd className="text-ink font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}

/**
 * "About us" (owner, 2026-12-24): what Radhe Foods is, what it is for and
 * what it promises its customers, for visitors and for the search and
 * answer engines that describe the shop. The words are the shop's texts;
 * every figure and every way to reach the shop is the admin's, read with
 * the settings (the delivery time, the amount that frees delivery, the
 * days for a return, the contact details and the profiles), and a part
 * whose value is missing is left out.
 */
export default async function AboutPage({ params }: Props) {
  const locale = await localeOf(params);
  const [t, tNav, tSite, tCommon, settings, paymentWays] = await Promise.all([
    getTranslations("about"),
    getTranslations("nav"),
    getTranslations("site"),
    getTranslations("common"),
    getSettings(),
    getPaymentWays(),
  ]);
  // The ways of paying the API names now (doc 10.6); without them the
  // two sentences about paying name none.
  const methods = paymentList(paymentWays, locale, tCommon("listOr"));
  const contact = footerContact(settings, locale);
  const estimate = settings?.delivery.estimate[locale] ?? null;
  const { freeFrom } = deliveryPromiseOf(settings);
  const returnDays = settings?.returns.windowDays ?? 0;

  const values = [
    { icon: Sprout, title: t("value1Title"), text: t("value1Text") },
    { icon: Warehouse, title: t("value2Title"), text: t("value2Text") },
    { icon: BadgeEuro, title: t("value3Title"), text: t("value3Text") },
    {
      icon: ShieldCheck,
      title: t("value4Title"),
      text: methods ? t("value4Text", { methods }) : t("value4TextPlain"),
    },
  ];
  const delivery = [
    t("deliveryText"),
    estimate && t("deliveryEstimate", { estimate }),
    freeFrom !== null &&
      t("deliveryFree", { amount: formatMoney(freeFrom, locale) }),
  ]
    .filter(Boolean)
    .join(" ");
  const promises: {
    icon: LucideIcon;
    title: string;
    text: string;
    href: Href;
    link: string;
  }[] = [
    {
      icon: Truck,
      title: t("deliveryTitle"),
      text: delivery,
      href: "/delivery-and-payment",
      link: t("deliveryLink"),
    },
    {
      icon: Undo2,
      title: t("returnsTitle"),
      text:
        returnDays > 0
          ? t("returnsText", { days: returnDays })
          : t("returnsOff"),
      href: LEGAL_HREF.guarantee,
      link: t("returnsLink"),
    },
    {
      icon: Headset,
      title: t("serviceTitle"),
      text: t("serviceText"),
      href: "/faq",
      link: t("serviceLink"),
    },
  ];
  const faq = [
    { question: t("q1"), answer: t("a1") },
    {
      question: t("q2"),
      answer: [t("a2"), estimate && t("deliveryEstimate", { estimate })]
        .filter(Boolean)
        .join(" "),
    },
    {
      question: t("q3"),
      answer: methods ? t("a3", { methods }) : t("a3Plain"),
    },
    { question: t("q4"), answer: t("a4") },
  ];
  const address =
    contact.address.length > 0 ? [...contact.address, t("country")] : [];
  const reachable =
    contact.email !== null ||
    contact.phone !== null ||
    contact.hours !== null ||
    address.length > 0;

  return (
    <article className="container-page space-y-10 py-6 sm:space-y-14 sm:py-10">
      <JsonLd
        data={[
          aboutPageJsonLd(
            locale,
            { name: t("title"), description: t("metaDescription") },
            {
              description: tSite("tagline"),
              email: contact.email,
              telephone: contact.phone?.dial ?? null,
              sameAs: contact.social.map(({ url }) => url),
            },
          ),
          breadcrumbJsonLd(locale, tNav("home"), [], {
            name: t("title"),
            url: pageUrl("/about-us", locale),
          }),
          faqPageJsonLd(faq),
        ]}
      />

      <header className="glass-strong glass-sheen animate-rise rounded-[2.25rem] px-6 py-10 sm:px-10 sm:py-14 lg:px-14 lg:py-16">
        <p className="bg-leaf-50 text-leaf-800 inline-flex rounded-full px-3 py-1 text-xs font-bold tracking-[0.08em] uppercase">
          {t("eyebrow")}
        </p>
        <h1 className="font-display text-ink mt-4 max-w-[24ch] text-3xl text-balance sm:text-4xl lg:text-5xl lg:leading-[1.08]">
          {t("heading")}
        </h1>
        <p className="text-ink-muted mt-4 max-w-2xl text-lg">{t("intro")}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/products" className={buttonStyles({ size: "lg" })}>
            {t("browse")}
          </Link>
          <Link
            href="/categories"
            className={buttonStyles({ size: "lg", variant: "secondary" })}
          >
            {t("categories")}
          </Link>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="about-story"
          className="glass space-y-4 rounded-3xl p-6 sm:p-8"
        >
          <h2
            id="about-story"
            className="font-display text-ink text-2xl sm:text-3xl"
          >
            {t("storyTitle")}
          </h2>
          <p className="max-w-prose">{t("story1")}</p>
          <p className="text-ink-muted max-w-prose">{t("story2")}</p>
          <Link href="/how-it-works" className={TEXT_LINK}>
            {t("howLink")}
          </Link>
        </section>
        <section
          aria-labelledby="about-mission"
          className="glass-leaf flex flex-col gap-4 rounded-3xl p-6 sm:p-8"
        >
          <IconTile icon={Target} />
          <h2
            id="about-mission"
            className="font-display text-ink text-2xl sm:text-3xl"
          >
            {t("missionTitle")}
          </h2>
          <p className="text-ink text-lg leading-relaxed">{t("mission")}</p>
        </section>
      </div>

      <section aria-labelledby="about-values" className="space-y-5">
        <h2
          id="about-values"
          className="font-display text-ink text-2xl sm:text-3xl"
        >
          {t("valuesTitle")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {values.map(({ icon, title, text }) => (
            <li
              key={title}
              className="glass flex flex-col gap-3 rounded-2xl p-6"
            >
              <IconTile icon={icon} />
              <h3 className="font-display text-ink text-xl">{title}</h3>
              <p className="text-ink-muted text-[0.9375rem]">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="about-promise" className="space-y-5">
        <h2
          id="about-promise"
          className="font-display text-ink text-2xl sm:text-3xl"
        >
          {t("promiseTitle")}
        </h2>
        <ul className="grid gap-3 sm:gap-4 md:grid-cols-3">
          {promises.map(({ icon, title, text, href, link }) => (
            <li
              key={title}
              className="glass-strong flex flex-col gap-3 rounded-2xl p-6"
            >
              <IconTile icon={icon} />
              <h3 className="font-display text-ink text-xl">{title}</h3>
              <p className="text-ink-muted text-[0.9375rem]">{text}</p>
              <Link href={href} className={`${TEXT_LINK} mt-auto self-start`}>
                {link}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        {reachable && (
          <section
            aria-labelledby="about-contact"
            className="glass-strong space-y-5 rounded-3xl p-6 sm:p-8"
          >
            <h2
              id="about-contact"
              className="font-display text-ink text-2xl sm:text-3xl"
            >
              {t("contactTitle")}
            </h2>
            <dl className="divide-ink/8 divide-y">
              {contact.email && (
                <ContactRow icon={Mail} label={t("email")}>
                  <a
                    href={`mailto:${contact.email}`}
                    className="tap-pad rounded-xs underline decoration-transparent underline-offset-[5px] transition-[text-decoration-color] duration-200 hover:decoration-current"
                  >
                    {contact.email}
                  </a>
                </ContactRow>
              )}
              {contact.phone && (
                <ContactRow icon={Phone} label={t("phone")}>
                  {contact.phone.dial ? (
                    <a
                      href={`tel:${contact.phone.dial}`}
                      className="tap-pad rounded-xs underline decoration-transparent underline-offset-[5px] transition-[text-decoration-color] duration-200 hover:decoration-current"
                    >
                      {contact.phone.text}
                    </a>
                  ) : (
                    contact.phone.text
                  )}
                </ContactRow>
              )}
              {contact.hours && (
                <ContactRow icon={Clock} label={t("hours")}>
                  {contact.hours}
                </ContactRow>
              )}
              {address.length > 0 && (
                <ContactRow icon={MapPin} label={t("address")}>
                  <address className="not-italic">
                    {address.map((line, index) => (
                      // Two lines of an address can read the same.
                      <span key={`${index}-${line}`} className="block">
                        {line}
                      </span>
                    ))}
                  </address>
                </ContactRow>
              )}
            </dl>
          </section>
        )}
        <section
          aria-labelledby="about-faq"
          className={reachable ? "space-y-4" : "space-y-4 lg:col-span-2"}
        >
          <h2
            id="about-faq"
            className="font-display text-ink text-2xl sm:text-3xl"
          >
            {t("faqTitle")}
          </h2>
          <dl className="glass-strong divide-ink/8 divide-y rounded-3xl px-5 sm:px-6">
            {faq.map(({ question, answer }) => (
              <div key={question} className="py-5">
                <dt className="font-display text-lg">{question}</dt>
                <dd className="text-ink-muted mt-1.5 max-w-prose">{answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </article>
  );
}

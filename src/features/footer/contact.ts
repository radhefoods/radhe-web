import type { Locale } from "@/i18n/routing";
import type { ShopSettings, SocialNetwork } from "@/lib/api/types";

// What the footer says about the company: how to reach it, when, where,
// and its profiles on other sites. All of it is the admin's, kept in the
// panel and read with the settings (`footer` of `GET /v1/store/settings`,
// footer.md 4). The shop holds no value of its own: what the answer does
// not hold is not shown, and settings that could not be read show no
// contact rows and no profiles rather than old values.

/** The sites the shop draws a mark for, by the name the API gives them. */
export const SOCIAL_NETWORKS: readonly SocialNetwork[] = [
  "instagram",
  "facebook",
  "x",
  "reddit",
  // Drawn since 2026-12-24; it shows once the API answers a profile of
  // this name.
  "youtube",
];

export interface FooterContact {
  /** The email address; `null`: no row. */
  email: string | null;
  /**
   * The phone number as it is printed, and what a `tel:` link dials
   * (`null` where the text holds no digit: it then stands plain).
   * `null`: no row.
   */
  phone: { text: string; dial: string | null } | null;
  /**
   * The opening days and hours in the page's language: in the footer the
   * times of the hotline, under the phone number. `null`: none stated.
   */
  hours: string | null;
  /**
   * The name of the company and the lines of its address, without the
   * country (a page adds it from its texts). Not in the footer since
   * 2026-12-24; the page "About us" shows it. Empty: none stated.
   */
  address: string[];
  /** The profiles to show, in the order answered. Empty: no buttons. */
  social: { network: SocialNetwork; url: string }[];
}

/** A text that says something, without the spaces around it; else `null`. */
function said(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text === "" ? null : text;
}

/**
 * What a `tel:` link dials for a number as it is printed: its digits, and
 * the `+` it begins with. "+49 155 12345678" dials `+4915512345678`,
 * "(0631) 123-45" dials `063112345`. `null` without a digit.
 */
export function dialNumber(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits === "") return null;
  return (phone.trim().startsWith("+") ? "+" : "") + digits;
}

/** A text of the settings in the page's language; English stands in. */
function inLanguage(value: unknown, locale: Locale): string | null {
  if (typeof value !== "object" || value === null) return null;
  const texts = value as Partial<Record<Locale, unknown>>;
  return said(texts[locale]) ?? said(texts.en);
}

/**
 * The contact details and profiles of the footer, from the settings. A
 * value that is `null`, empty or missing leaves its row out:
 *
 * - the opening times are the days and the hours of the page's language,
 *   joined by ", "; one of the two alone stands alone;
 * - the address is the company's name and its address lines; without a
 *   line there is no row, the name alone is no address;
 * - a profile shows when the shop has a mark for its site and its address
 *   is an `https://` address (the API answers no other; a second guard),
 *   each site once, in the order answered.
 */
export function footerContact(
  settings: ShopSettings | null | undefined,
  locale: Locale,
): FooterContact {
  const footer = settings?.footer;
  const company = footer?.company;

  const phone = said(company?.phone);
  const lines = (
    Array.isArray(company?.addressLines) ? company.addressLines : []
  )
    .map(said)
    .filter((line): line is string => line !== null);
  const name = said(company?.name);

  const social: FooterContact["social"] = [];
  for (const link of Array.isArray(footer?.socialLinks)
    ? footer.socialLinks
    : []) {
    const network = SOCIAL_NETWORKS.find((known) => known === link?.network);
    const url = said(link?.url);
    if (!network || !url || !/^https:\/\//i.test(url)) continue;
    if (social.some((shown) => shown.network === network)) continue;
    social.push({ network, url });
  }

  return {
    email: said(company?.email),
    phone: phone ? { text: phone, dial: dialNumber(phone) } : null,
    hours:
      [
        inLanguage(footer?.openingDays, locale),
        inLanguage(footer?.openingHours, locale),
      ]
        .filter((part) => part !== null)
        .join(", ") || null,
    address: lines.length > 0 ? [...(name ? [name] : []), ...lines] : [],
    social,
  };
}

/**
 * Whether the footer has a way to reach the shop under "Support": the
 * email address or the phone number. The opening times stand under the
 * number and the address is not in the footer, so neither makes a column.
 */
export function hasContactRows(contact: FooterContact): boolean {
  return contact.email !== null || contact.phone !== null;
}

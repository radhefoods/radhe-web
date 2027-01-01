import type { Metadata } from "next";
import type { LegalType } from "@/lib/api/types";

// The legal pages of the shop. All seven are written and published by
// the admin in the panel and come from the API (doc 6,
// `doc/LEGAL_PAGES.md`): the imprint, the terms, the privacy policy, the
// right of withdrawal, since 2026-12-26 the legal guarantee and the
// accessibility statement, and since 2027-01-01 the cookie policy. The
// shop holds no legal text of its own: until 2027-01-01 five pages had a
// file of the shop (`content/legal`) that stood in while nothing was
// published, and the cookie page was such a file always. A page without
// a published text answers "not found". The shipping information and the
// refund policy were pages
// of the API until 2027-01-01 (owner: German law asks for neither as a
// page of its own, and no text was ever published for either); their old
// addresses are redirected (`next.config.ts`).

/**
 * The page of each legal text. The addresses are the API's default ones
 * (`/legal/terms`, `/rechtliches/agb`, see `src/i18n/routing.ts`). The
 * admin can change an address in the panel; the shop asks the API by type,
 * so its pages keep working, under the addresses fixed here.
 */
export const LEGAL_HREF = {
  imprint: "/legal/imprint",
  terms: "/legal/terms",
  privacy: "/legal/privacy",
  withdrawal: "/legal/withdrawal",
  // The shop's own addresses of these two: the admin's are not used.
  guarantee: "/legal/guarantee",
  accessibility: "/legal/accessibility",
  cookies: "/legal/cookies",
} as const satisfies Record<LegalType, string>;

/**
 * The legal page that is a page of the shop itself, whatever the admin
 * has published: since 2026-12-24 the page that withdraws from a
 * contract. (The cookie page was one too, a file of the shop, until
 * 2027-01-01.)
 */
export const SHOP_LEGAL_HREF = {
  withdraw: "/withdraw-from-contract",
} as const;

export type ShopLegalPage = keyof typeof SHOP_LEGAL_HREF;

/** A legal page of the footer: one of the API's seven, or the shop's. */
export type FooterLegalPage = LegalType | ShopLegalPage;

/** Where each legal page of the footer is. */
export const FOOTER_LEGAL_HREF = { ...LEGAL_HREF, ...SHOP_LEGAL_HREF } as const;

/** The legal column of the footer, in its order. */
const FOOTER_ORDER: readonly FooterLegalPage[] = [
  "terms",
  "withdrawal",
  // Right under the text that explains the right it exercises.
  "withdraw",
  "guarantee",
  "privacy",
  "cookies",
  "accessibility",
  "imprint",
];

/**
 * What the footer links of the API's pages when the API did not answer:
 * all of them, as it did then before 2027-01-01. The footer must never
 * take a page down because one call failed.
 */
const WITHOUT_AN_ANSWER = Object.keys(LEGAL_HREF) as LegalType[];

/**
 * The legal pages the footer links, in its order. A page of the API is
 * linked when it is published: an unpublished one answers 404 and gets no
 * link. That holds for all seven since 2027-01-01; until then five of
 * them had a file of the shop and were always linked. The page of the
 * shop itself (`SHOP_LEGAL_HREF`) is always linked.
 *
 * @param published the types `GET /v1/store/legal` answered, or `null`
 *                  when the API did not answer: the footer then shows
 *                  every page
 */
export function footerLegalPages(
  published: readonly LegalType[] | null,
): FooterLegalPage[] {
  const linked = new Set<FooterLegalPage>([
    ...(Object.keys(SHOP_LEGAL_HREF) as ShopLegalPage[]),
    ...(published ?? WITHOUT_AN_ANSWER),
  ]);
  return FOOTER_ORDER.filter((page) => linked.has(page));
}

/**
 * The name the business carries in its legal texts and on its legal pages
 * (owner, 2026-12-25: the shop is "Radhe" to its customers everywhere
 * else, and nothing legal changes).
 */
export const LEGAL_NAME = "Radhe Foods";

/**
 * Whether the shop has a page for a type the API names. An order may name
 * one it has none for: a page that was removed (`shipping`, `refund`) or
 * one that is new to the shop.
 */
export function isLegalType(type: string): type is LegalType {
  return Object.hasOwn(LEGAL_HREF, type);
}

/**
 * `?version=N` of a legal page: an earlier published version, linked from
 * an order as "the text as it was". Anything that is no whole number from
 * 1 is no version, and the page shows the text that applies now.
 */
export function legalVersionOf(value: unknown): number | null {
  if (typeof value !== "string" || !/^[1-9]\d{0,5}$/.test(value)) return null;
  return Number(value);
}

/**
 * A text that begins with a title of its own (`# Terms and Conditions`):
 * that title and the rest. The page shows one first-level heading, so a
 * text that brings its own takes the place of the page's (accessibility
 * audit of 2026-12-26: the terms and the privacy policy had two). `null`
 * when the text begins with anything else, or when its first heading is
 * more than plain words (a link, a picture): the page keeps its title
 * then, and the headings of the text step down one level.
 */
export function ownTitle(
  markdown: string,
): { title: string; rest: string } | null {
  const text = markdown.replace(/^\uFEFF/, "").replace(/^\s+/, "");
  const match = /^#[ \t]+([^\n]+?)[ \t]*#*[ \t]*(?:\n|$)/.exec(text);
  if (!match) return null;
  // Emphasis around the words is dropped; any other markup stays a text.
  const title = match[1].replace(/(\*\*|__|\*|_|`)/g, "").trim();
  if (title === "" || /[[\]<>!\\]/.test(title)) return null;
  return { title, rest: text.slice(match[0].length) };
}

/**
 * The title of a legal page for the browser tab and the search result,
 * whole: these pages do not take the pattern of the layout, which appends
 * the shop's name of today. A title the admin wrote with the business's
 * name in it ("AGB | Radhe Foods") stands as it is; any other gets that
 * name appended, and never twice.
 */
export function legalTitle(
  title: string,
  name: string = LEGAL_NAME,
): NonNullable<Metadata["title"]> {
  return {
    absolute: title.toLowerCase().includes(name.toLowerCase())
      ? title
      : `${title} | ${name}`,
  };
}

import type { Locale } from "@/i18n/routing";
import type { PaymentBlock, PaymentWay } from "@/lib/api/types";

// The ways of paying, as the shop shows and names them (doc 10.6). Which
// of them are offered is decided in the Stripe account; the API answers
// exactly those (`GET /v1/store/payment-methods`), and every mark and
// every sentence about ways of paying is made here from that answer. The
// shop holds no list of its own: without an answer there is no mark and
// no list.

/**
 * A mark of the repository: the official artwork of the brand, as the
 * brand hands it out, unchanged (`public/payment-marks/`, where each file
 * comes from is in docs/design-system/icons-and-images.md).
 */
interface MarkFile {
  src: string;
  /** The size of the artwork, for the room the picture takes while it loads. */
  width: number;
  height: number;
  /**
   * How large the mark stands in its chip. Marks whose file holds the
   * clear space the brand asks for fill the chip (`bleed`); the others
   * keep their distance from its rim.
   */
  size: string;
  bleed?: boolean;
}

const file = (name: string) => `/payment-marks/${name}.svg`;

/** The marks of the ways of paying that have one of their own, by `id`. */
const METHOD_MARKS: Record<string, MarkFile> = {
  apple_pay: {
    src: file("apple-pay"),
    width: 165.52,
    height: 105.97,
    size: "h-5 w-auto",
  },
  paypal: {
    src: file("paypal"),
    width: 170,
    height: 48,
    size: "h-[0.9375rem] w-auto",
  },
  klarna: {
    src: file("klarna"),
    width: 1448,
    height: 609,
    size: "h-[1.125rem] w-auto",
  },
  google_pay: {
    src: file("google-pay"),
    width: 1094,
    height: 742,
    // The file holds far more room than Google asks for (half the height
    // of the "G"): the chip cuts a little of it, so that the mark stands
    // as large as its neighbours.
    size: "h-10 w-auto",
    bleed: true,
  },
  // Stripe's wallet (since 2026-12-26): its round symbol.
  link: {
    src: file("link"),
    width: 24,
    height: 24,
    size: "h-5 w-auto",
  },
};

/**
 * The marks of the card networks, by the name the API gives them in
 * `brands`, each with the name of the network: a mark's own name, the
 * same in both languages, not a way of paying of the shop's.
 */
const BRAND_MARKS: Record<string, MarkFile & { name: string }> = {
  visa: {
    name: "Visa",
    src: file("visa"),
    width: 295.2,
    height: 144,
    size: "h-auto w-12",
    bleed: true,
  },
  mastercard: {
    name: "Mastercard",
    src: file("mastercard"),
    width: 152.4,
    height: 108,
    size: "h-8 w-auto",
    bleed: true,
  },
  amex: {
    name: "American Express",
    src: file("amex"),
    width: 45,
    height: 45,
    size: "h-[1.125rem] w-auto",
  },
};

export interface PaymentMark extends MarkFile {
  key: string;
  /** The text alternative: the name of the way of paying, or of the network. */
  alt: string;
}

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "";

/**
 * The ways of paying of an answer, as far as they can be shown: an entry
 * without an id or without a name in both languages is left out, and so is
 * an id that comes a second time. Anything that is not the answer of 10.6
 * gives an empty list.
 */
export function paymentWaysOf(answer: unknown): PaymentWay[] {
  const methods = (answer as { methods?: unknown } | null)?.methods;
  if (!Array.isArray(methods)) return [];
  const seen = new Set<string>();
  const ways: PaymentWay[] = [];
  for (const entry of methods as Partial<PaymentWay>[]) {
    if (!entry || !isText(entry.id) || seen.has(entry.id)) continue;
    if (!isText(entry.name?.en) || !isText(entry.name?.de)) continue;
    seen.add(entry.id);
    ways.push({
      id: entry.id,
      name: { en: entry.name.en.trim(), de: entry.name.de.trim() },
      kind: isText(entry.kind) ? entry.kind : "redirect",
      ...(Array.isArray(entry.brands) && {
        brands: entry.brands.filter(isText),
      }),
    });
  }
  return ways;
}

/**
 * The ways of paying the product page does not show in "Secure payment
 * at checkout" (owner, 2026-12-29): Klarna and Link. They are left out
 * there alone, of the sentence and of the marks; the payment page of
 * Stripe, the footer and every other place name what the API names.
 */
const NOT_ON_THE_PRODUCT_PAGE: readonly string[] = ["klarna", "link"];

/**
 * The ways of paying of the answer the product page shows, in the order
 * of the answer. Nothing is added: what the API does not name is not
 * shown here either.
 */
export function productPageWays(ways: readonly PaymentWay[]): PaymentWay[] {
  return ways.filter((way) => !NOT_ON_THE_PRODUCT_PAGE.includes(way.id));
}

/**
 * The marks to show, in the order of the answer: for cards the marks of
 * their networks, for every other way its own. A way or a network without
 * a mark in the repository is left out.
 */
export function paymentMarks(
  ways: readonly PaymentWay[],
  locale: Locale,
): PaymentMark[] {
  const marks: PaymentMark[] = [];
  for (const way of ways) {
    if (way.kind === "card" || way.id === "card") {
      for (const brand of way.brands ?? []) {
        const mark = BRAND_MARKS[brand];
        if (mark && !marks.some(({ key }) => key === brand)) {
          const { name, ...rest } = mark;
          marks.push({ key: brand, alt: name, ...rest });
        }
      }
      continue;
    }
    const mark = METHOD_MARKS[way.id];
    if (mark) marks.push({ key: way.id, alt: way.name[locale], ...mark });
  }
  return marks;
}

/** The names of the ways of paying, as the API writes them: for a list. */
export function paymentNames(
  ways: readonly PaymentWay[],
  locale: Locale,
): string[] {
  return ways.map((way) => way.name[locale]);
}

/**
 * The ways of paying as the part of a sentence: "credit or debit card,
 * Apple Pay, PayPal, Klarna or Google Pay". `null` without a way of
 * paying, so that the sentence can do without the list.
 *
 * Inside an English sentence the name of the cards begins small ("Credit
 * or debit card" is a common noun; the others are the names of brands). A
 * German noun keeps its capital.
 *
 * @param or the word between the last two: "or", "oder"
 */
export function paymentList(
  ways: readonly PaymentWay[],
  locale: Locale,
  or: string,
): string | null {
  const names = ways.map((way) => {
    const name = way.name[locale];
    return locale === "en" && way.kind === "card"
      ? name.charAt(0).toLowerCase() + name.slice(1)
      : name;
  });
  if (names.length === 0) return null;
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} ${or} ${names[names.length - 1]}`;
}

/** The ways of paying a paid order can name in the words of the shop. */
export const PAID_WITH = [
  "card",
  "paypal",
  "klarna",
  "apple_pay",
  "google_pay",
  "link",
] as const;
export type PaidWith = (typeof PAID_WITH)[number];

const isPaidWith = (value: string): value is PaidWith =>
  (PAID_WITH as readonly string[]).includes(value);

/**
 * What a paid order was paid with (doc 10.1): the wallet when a card
 * payment came from one ("Apple Pay"), else the way of paying. `known` is
 * the key of the shop's word for it; a value the shop has no word for is
 * shown as the API wrote it (`other`). `null` while nothing is known.
 */
export function paidWith(
  payment: Pick<PaymentBlock, "method" | "wallet">,
): { known: PaidWith } | { other: string } | null {
  const { wallet, method } = payment;
  if (isText(wallet) && isPaidWith(wallet) && wallet !== method) {
    return { known: wallet };
  }
  if (!isText(method)) return null;
  return isPaidWith(method) ? { known: method } : { other: method };
}

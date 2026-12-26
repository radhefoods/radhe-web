import { describe, expect, it } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import type { PaymentWay } from "@/lib/api/types";
import { paymentList } from "./payment-methods";

// The texts of the shop name no way of paying by themselves: a sentence
// that lists ways of paying takes the list as `{methods}`, made from the
// API's answer (doc 10.6), and has a twin without the list for the time
// the API could not be asked.

const MESSAGES = { en, de } as const;

/** Every text of a language, by its path: "cart.payNote". */
function textsOf(value: unknown, prefix = ""): [string, string][] {
  if (typeof value === "string") return [[prefix, value]];
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) =>
    textsOf(child, prefix ? `${prefix}.${key}` : key),
  );
}

/** The sentences that take the list of the ways of paying. */
const WITH_LIST = [
  "product.info.paymentText",
  "home.step2Text",
  "cart.payNote",
  "payment.payMethods",
  "help.howItWorks.a2",
  "about.value4Text",
  "about.a3",
];

/** The words of the shop for what a paid order was paid with (doc 10.1). */
const PAID_WITH = /^payment\.method\./;

/** A way of paying, a card network, or a word for cards, by name. */
const NAMED =
  /paypal|klarna|apple\s?pay|google\s?pay|visa\b|mastercard|american express|amex|\bcredit card|\bdebit card|kreditkarte|debitkarte|\bby card\b|\bcard or\b|\banother card\b|\bkarte oder\b|\bmit karte\b|\banderen karte\b/i;

/** Words of the shop's own about paying later, on invoice or in instalments. */
const PAY_LATER =
  /pay later|paid later|buy now,? pay|instal?lments?|\bon invoice\b|später (be)?zahl|später wird|ratenzahlung|\bin raten\b|auf rechnung|rechnungskauf/i;

const WAYS: Record<string, PaymentWay> = {
  card: {
    id: "card",
    name: { en: "Credit or debit card", de: "Kredit- oder Debitkarte" },
    kind: "card",
    brands: ["visa", "mastercard", "amex"],
  },
  apple_pay: {
    id: "apple_pay",
    name: { en: "Apple Pay", de: "Apple Pay" },
    kind: "wallet",
  },
  paypal: {
    id: "paypal",
    name: { en: "PayPal", de: "PayPal" },
    kind: "redirect",
  },
  klarna: {
    id: "klarna",
    name: { en: "Klarna", de: "Klarna" },
    kind: "redirect",
  },
  google_pay: {
    id: "google_pay",
    name: { en: "Google Pay", de: "Google Pay" },
    kind: "wallet",
  },
};

describe.each(["en", "de"] as const)("the texts in %s", (locale) => {
  const texts = new Map(textsOf(MESSAGES[locale]));
  const or = texts.get("common.listOr")!;

  it("name no way of paying by themselves", () => {
    const named = [...texts]
      .filter(([path]) => !PAID_WITH.test(path))
      .filter(([, text]) => NAMED.test(text))
      .map(([path]) => path);
    expect(named).toEqual([]);
  });

  it("say nothing of their own about paying later or in instalments", () => {
    const later = [...texts]
      .filter(([, text]) => PAY_LATER.test(text))
      .map(([path]) => path);
    expect(later).toEqual([]);
  });

  it("take the list of the ways of paying where a sentence lists them", () => {
    const taking = [...texts]
      .filter(([, text]) => text.includes("{methods}"))
      .map(([path]) => path)
      .sort();
    expect(taking).toEqual([...WITH_LIST].sort());
  });

  it("have a sentence without the list for every sentence with it", () => {
    for (const path of WITH_LIST) {
      const plain = texts.get(`${path}Plain`);
      expect(plain, `${path}Plain`).toBeTruthy();
      expect(plain).not.toContain("{methods}");
    }
  });

  it("with cards and PayPal alone, no sentence names another way of paying", () => {
    const list = paymentList([WAYS.card, WAYS.paypal], locale, or)!;
    for (const path of WITH_LIST) {
      const sentence = texts.get(path)!.replace("{methods}", list);
      expect(sentence).toContain("PayPal");
      expect(sentence).not.toMatch(/apple pay|google pay|klarna/i);
    }
  });

  it("makes the sentence of the brief from the whole answer", () => {
    const list = paymentList(Object.values(WAYS), locale, or)!;
    expect(list).toBe(
      locale === "en"
        ? "credit or debit card, Apple Pay, PayPal, Klarna or Google Pay"
        : "Kredit- oder Debitkarte, Apple Pay, PayPal, Klarna oder Google Pay",
    );
    expect(texts.get("cart.payNote")!.replace("{methods}", list)).toBe(
      locale === "en"
        ? "You pay in the next step, by credit or debit card, Apple Pay, PayPal, Klarna or Google Pay."
        : "Sie zahlen im nächsten Schritt, mit Kredit- oder Debitkarte, Apple Pay, PayPal, Klarna oder Google Pay.",
    );
  });

  it("has a word for every way a paid order can name", () => {
    for (const key of [
      "card",
      "paypal",
      "klarna",
      "apple_pay",
      "google_pay",
      "link",
    ]) {
      expect(texts.get(`payment.method.${key}`), key).toBeTruthy();
    }
  });
});

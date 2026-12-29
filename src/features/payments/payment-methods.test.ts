import { describe, expect, it } from "vitest";
import type { PaymentWay } from "@/lib/api/types";
import {
  paidWith,
  paymentList,
  paymentMarks,
  paymentNames,
  paymentWaysOf,
  productPageWays,
} from "./payment-methods";

/** The answer of doc 10.6 with every way of paying switched on. */
const ALL: PaymentWay[] = [
  {
    id: "card",
    name: { en: "Credit or debit card", de: "Kredit- oder Debitkarte" },
    kind: "card",
    brands: ["visa", "mastercard", "amex"],
  },
  {
    id: "apple_pay",
    name: { en: "Apple Pay", de: "Apple Pay" },
    kind: "wallet",
  },
  { id: "paypal", name: { en: "PayPal", de: "PayPal" }, kind: "redirect" },
  { id: "klarna", name: { en: "Klarna", de: "Klarna" }, kind: "redirect" },
  {
    id: "google_pay",
    name: { en: "Google Pay", de: "Google Pay" },
    kind: "wallet",
  },
];
const way = (id: string) => ALL.find((entry) => entry.id === id)!;
const CARD_AND_PAYPAL = [way("card"), way("paypal")];

describe("paymentWaysOf", () => {
  it("takes the answer as it is", () => {
    expect(paymentWaysOf({ methods: ALL })).toEqual(ALL);
  });

  it("gives nothing for anything that is not the answer", () => {
    for (const answer of [null, undefined, "", [], {}, { methods: "card" }]) {
      expect(paymentWaysOf(answer)).toEqual([]);
    }
  });

  it("leaves out an entry without an id or a name, and an id that comes twice", () => {
    const ways = paymentWaysOf({
      methods: [
        null,
        { name: { en: "No id", de: "Ohne Kennung" } },
        { id: "sepa", name: { en: "SEPA" } },
        way("paypal"),
        { ...way("paypal"), name: { en: "PayPal again", de: "Noch einmal" } },
        { id: "ideal", name: { en: " iDEAL ", de: "iDEAL" } },
      ],
    });
    expect(ways.map(({ id }) => id)).toEqual(["paypal", "ideal"]);
    // An entry without a kind is one the customer confirms elsewhere.
    expect(ways[1]).toEqual({
      id: "ideal",
      name: { en: "iDEAL", de: "iDEAL" },
      kind: "redirect",
    });
  });
});

describe("paymentMarks", () => {
  it("shows the networks of the cards, then each other way, in the order of the answer", () => {
    expect(paymentMarks(ALL, "en").map(({ key }) => key)).toEqual([
      "visa",
      "mastercard",
      "amex",
      "apple_pay",
      "paypal",
      "klarna",
      "google_pay",
    ]);
    const reversed = [...ALL].reverse();
    expect(paymentMarks(reversed, "en").map(({ key }) => key)).toEqual([
      "google_pay",
      "klarna",
      "paypal",
      "apple_pay",
      "visa",
      "mastercard",
      "amex",
    ]);
  });

  it("names a mark after the way of paying in the language of the page", () => {
    const sofort: PaymentWay = {
      ...way("paypal"),
      name: { en: "PayPal account", de: "PayPal-Konto" },
    };
    expect(paymentMarks([sofort], "en")[0].alt).toBe("PayPal account");
    expect(paymentMarks([sofort], "de")[0].alt).toBe("PayPal-Konto");
    expect(paymentMarks(ALL, "de").map(({ alt }) => alt)).toEqual([
      "Visa",
      "Mastercard",
      "American Express",
      "Apple Pay",
      "PayPal",
      "Klarna",
      "Google Pay",
    ]);
  });

  it("shows only what the answer holds", () => {
    expect(paymentMarks(CARD_AND_PAYPAL, "en").map(({ key }) => key)).toEqual([
      "visa",
      "mastercard",
      "amex",
      "paypal",
    ]);
    expect(paymentMarks([], "en")).toEqual([]);
  });

  it("leaves out a way and a network without a mark in the repository", () => {
    const ways: PaymentWay[] = [
      { ...way("card"), brands: ["visa", "jcb", "visa"] },
      { id: "ideal", name: { en: "iDEAL", de: "iDEAL" }, kind: "redirect" },
      way("klarna"),
    ];
    expect(paymentMarks(ways, "en").map(({ key }) => key)).toEqual([
      "visa",
      "klarna",
    ]);
    // Cards without networks have no mark of their own.
    expect(paymentMarks([{ ...way("card"), brands: undefined }], "en")).toEqual(
      [],
    );
  });

  it("points every mark at an SVG file of the shop", () => {
    for (const mark of paymentMarks(ALL, "en")) {
      expect(mark.src).toMatch(/^\/payment-marks\/[a-z-]+\.svg$/);
      expect(mark.width).toBeGreaterThan(0);
      expect(mark.height).toBeGreaterThan(0);
    }
  });
});

describe("paymentList", () => {
  it("makes the list of the sentence from the names of the answer", () => {
    expect(paymentList(ALL, "en", "or")).toBe(
      "credit or debit card, Apple Pay, PayPal, Klarna or Google Pay",
    );
    expect(paymentList(ALL, "de", "oder")).toBe(
      "Kredit- oder Debitkarte, Apple Pay, PayPal, Klarna oder Google Pay",
    );
  });

  it("is shorter by itself with fewer entries", () => {
    expect(paymentList(CARD_AND_PAYPAL, "en", "or")).toBe(
      "credit or debit card or PayPal",
    );
    expect(paymentList(CARD_AND_PAYPAL, "de", "oder")).toBe(
      "Kredit- oder Debitkarte oder PayPal",
    );
    expect(paymentList([way("card")], "en", "or")).toBe("credit or debit card");
    expect(paymentList([way("paypal")], "en", "or")).toBe("PayPal");
  });

  it("keeps the names of brands as they are written", () => {
    expect(paymentList([way("paypal"), way("klarna")], "en", "or")).toBe(
      "PayPal or Klarna",
    );
  });

  it("is null without a way of paying", () => {
    expect(paymentList([], "en", "or")).toBeNull();
  });
});

describe("productPageWays", () => {
  // The answer of the live API of 2026-12-29, in its order.
  const LINK: PaymentWay = {
    id: "link",
    name: { en: "Link", de: "Link" },
    kind: "wallet",
  };
  const LIVE = [
    way("card"),
    way("apple_pay"),
    way("klarna"),
    way("google_pay"),
    way("paypal"),
    LINK,
  ];

  it("leaves Klarna and Link out, and keeps the order of the answer", () => {
    expect(productPageWays(LIVE).map(({ id }) => id)).toEqual([
      "card",
      "apple_pay",
      "google_pay",
      "paypal",
    ]);
  });

  it("gives the product page its marks and its sentence without the two", () => {
    const ways = productPageWays(LIVE);
    expect(paymentMarks(ways, "en").map(({ alt }) => alt)).toEqual([
      "Visa",
      "Mastercard",
      "American Express",
      "Apple Pay",
      "Google Pay",
      "PayPal",
    ]);
    expect(paymentList(ways, "en", "or")).toBe(
      "credit or debit card, Apple Pay, Google Pay or PayPal",
    );
    expect(paymentList(ways, "de", "oder")).toBe(
      "Kredit- oder Debitkarte, Apple Pay, Google Pay oder PayPal",
    );
  });

  it("adds nothing: a way the API does not name is not shown", () => {
    expect(productPageWays(CARD_AND_PAYPAL)).toEqual(CARD_AND_PAYPAL);
    expect(productPageWays([way("klarna"), LINK])).toEqual([]);
    expect(productPageWays([])).toEqual([]);
  });

  it("changes nothing of the answer the other places read", () => {
    const answer = [...LIVE];
    productPageWays(answer);
    expect(answer).toEqual(LIVE);
    expect(paymentNames(LIVE, "en")).toContain("Klarna");
    expect(paymentNames(LIVE, "en")).toContain("Link");
  });
});

describe("paymentNames", () => {
  it("lists the names as the API writes them", () => {
    expect(paymentNames(CARD_AND_PAYPAL, "en")).toEqual([
      "Credit or debit card",
      "PayPal",
    ]);
    expect(paymentNames(CARD_AND_PAYPAL, "de")).toEqual([
      "Kredit- oder Debitkarte",
      "PayPal",
    ]);
  });
});

describe("paidWith", () => {
  it("names the wallet a card payment came from", () => {
    expect(paidWith({ method: "card", wallet: "apple_pay" })).toEqual({
      known: "apple_pay",
    });
    expect(paidWith({ method: "card", wallet: "google_pay" })).toEqual({
      known: "google_pay",
    });
  });

  it("names the way of paying without a wallet", () => {
    expect(paidWith({ method: "card", wallet: null })).toEqual({
      known: "card",
    });
    expect(paidWith({ method: "paypal", wallet: null })).toEqual({
      known: "paypal",
    });
    expect(paidWith({ method: "klarna" })).toEqual({ known: "klarna" });
  });

  it("shows a way of paying it has no word for as it is", () => {
    expect(paidWith({ method: "sepa_debit", wallet: null })).toEqual({
      other: "sepa_debit",
    });
  });

  it("falls back to the way of paying for a wallet it has no word for", () => {
    expect(paidWith({ method: "card", wallet: "samsung_pay" })).toEqual({
      known: "card",
    });
  });

  it("is null while the order is not paid", () => {
    expect(paidWith({ method: null, wallet: null })).toBeNull();
    expect(paidWith({ method: null })).toBeNull();
  });
});

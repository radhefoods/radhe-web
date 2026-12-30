import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import type { RewardsProgram } from "@/lib/api/types";
import { RewardsRules } from "./rewards-rules";

// The rules of the coins in words (reference/backend/rewards.md 8, the
// rules of 2026-12-30): the reward of an order from `earning.order
// .percent`, credited with the payment and redeemable `pendingDays` later;
// what a coin is worth from `redemption.centsPerCoin`; how long coins are
// valid from `expiry.validityDays`. Every number is the program's.

/** The program as the API's own example has it. */
const PROGRAM: RewardsProgram = {
  enabled: true,
  earning: {
    order: { coinsPerEuro: 1, percent: 100, pendingDays: 15 },
    welcome: 100,
    referral: { inviter: 100, invitee: null },
    review: 25,
    campaign: null,
  },
  redemption: {
    centsPerCoin: 1,
    percentPerCoin: null,
    minCoins: null,
    minRedeemValue: null,
    minOrderValue: null,
    maxCoinsPerOrder: null,
    maxDiscount: 500,
    combinableWithDiscountCodes: true,
  },
  expiry: { validityDays: 365 },
};

/** The lines of the two lists, in order, as plain text. */
function lines(program: RewardsProgram, locale: "en" | "de" = "en"): string[] {
  const messages = locale === "en" ? en : de;
  const markup = renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{ rewards: messages.rewards }}
    >
      <RewardsRules program={program} />
    </NextIntlClientProvider>,
  );
  return [...markup.matchAll(/<li>(.*?)<\/li>/g)].map(([, text]) =>
    text.replaceAll("\u00a0", " ").replaceAll("&#x27;", "'"),
  );
}

describe("RewardsRules", () => {
  it("says the rules of 2026-12-30 in English", () => {
    expect(lines(PROGRAM)).toEqual([
      "100 coins for every €100.00 you pay for an order, delivery included.",
      "The coins of an order are credited with its payment and can be redeemed 15 days later.",
      "100 coins for creating your account.",
      "100 coins when a friend's first order is delivered.",
      "25 coins for a published review.",
      "100 coins = €1.00.",
      "At most €5.00 per order.",
      "Can be combined with a discount code.",
      "Coins are valid for 365 days from the day they are credited.",
    ]);
  });

  it("says them in German", () => {
    expect(lines(PROGRAM, "de")).toEqual([
      "100 Coins je 100,00 €, die Sie für eine Bestellung bezahlen, Versand inklusive.",
      "Die Coins einer Bestellung werden mit der Zahlung gutgeschrieben und sind 15 Tage später einlösbar.",
      "100 Coins für die Erstellung Ihres Kontos.",
      "100 Coins, wenn die erste Bestellung eines eingeladenen Freundes geliefert wird.",
      "25 Coins für eine veröffentlichte Bewertung.",
      "100 Coins = 1,00 €.",
      "Höchstens 5,00 € pro Bestellung.",
      "Mit einem Rabattcode kombinierbar.",
      "Coins sind 365 Tage ab dem Tag ihrer Gutschrift gültig.",
    ]);
  });

  it("takes the reward, the days and the value of a coin from the program", () => {
    const text = lines({
      ...PROGRAM,
      earning: {
        ...PROGRAM.earning,
        // A reward of 50 %: 50 coins for a payment of 100 euros.
        order: { coinsPerEuro: 0.5, percent: 50, pendingDays: 1 },
      },
      redemption: { ...PROGRAM.redemption!, centsPerCoin: 2 },
      expiry: { validityDays: 1 },
    });
    expect(text[0]).toBe(
      "50 coins for every €100.00 you pay for an order, delivery included.",
    );
    expect(text[1]).toBe(
      "The coins of an order are credited with its payment and can be redeemed 1 day later.",
    );
    expect(text).toContain("100 coins = €2.00.");
    expect(text.at(-1)).toBe(
      "Coins are valid for 1 day from the day they are credited.",
    );
    // A reward of 1 %: one coin.
    expect(
      lines({
        ...PROGRAM,
        earning: {
          ...PROGRAM.earning,
          order: { coinsPerEuro: 0.01, percent: 1, pendingDays: 0 },
        },
      }).slice(0, 2),
    ).toEqual([
      "1 coin for every €100.00 you pay for an order, delivery included.",
      "The coins of an order are credited with its payment and can be redeemed at once.",
    ]);
  });

  it("leaves out what is switched off", () => {
    const text = lines({
      ...PROGRAM,
      earning: { ...PROGRAM.earning, order: null },
      expiry: null,
    });
    expect(text.join(" ")).not.toContain("you pay for an order");
    expect(text.join(" ")).not.toContain("credited with its payment");
    expect(text.join(" ")).not.toContain("valid for");
    expect(lines({ ...PROGRAM, redemption: null })).toContain(
      "Coins cannot be redeemed at the moment.",
    );
  });

  it("says nothing of a percentage of the goods, of the delivery or of months without activity", () => {
    for (const locale of ["en", "de"] as const) {
      const text = lines(PROGRAM, locale).join(" ");
      expect(text).not.toMatch(/%/);
      expect(text).not.toMatch(/off the goods|Warenwert/);
      expect(text).not.toMatch(/order is delivered\.$|bei der Lieferung/);
      expect(text).not.toMatch(/month|Monat/);
    }
  });
});

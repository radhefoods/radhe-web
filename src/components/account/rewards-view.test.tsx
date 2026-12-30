import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import type { MyRewards, RewardTransaction } from "@/lib/api/types";
import { RewardsView } from "./rewards-view";

// The coins page of the account with the rules of 2026-12-30
// (reference/backend/rewards.md 5 and 8), as the server sends it: the
// coins that can be redeemed with their value, the pending ones with
// theirs and the day the next can be redeemed, the coins by credit with
// their dates, the coins that expire next, and the dates on the rows of
// the history. Every figure and date is the API's.

const state = vi.hoisted(() => ({
  mine: undefined as unknown,
  history: [] as unknown[],
}));

vi.mock("@/lib/api/browser", () => ({ api: {} }));
vi.mock("@/features/account/rewards", () => ({
  useMyRewards: () => ({ data: state.mine, error: null }),
}));
vi.mock("@tanstack/react-query", () => ({
  useInfiniteQuery: () => ({
    data: { pages: [{ items: state.history }] },
    error: null,
    isPending: false,
    hasNextPage: false,
  }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
  }: {
    href: string | { pathname: string; params?: Record<string, string> };
    children: ReactNode;
  }) => (
    <a
      href={
        typeof href === "string"
          ? href
          : href.pathname.replace(
              "[orderNumber]",
              href.params?.orderNumber ?? "",
            )
      }
    >
      {children}
    </a>
  ),
}));

/** The account of the API's own example (rewards.md 5). */
const MINE: MyRewards = {
  account: {
    available: 41,
    availableAmount: 41,
    balance: 41,
    pending: 22,
    pendingAmount: 22,
    reserved: 0,
    earnedTotal: 122,
    redeemedTotal: 59,
    lastActivityAt: "2026-12-30T10:15:00.000Z",
    nextAvailableAt: "2027-01-14T10:15:00.000Z",
    expiresAt: "2027-11-02T09:00:00.000Z",
    expiringCoins: 41,
    coins: [
      {
        id: "6772a",
        type: "order",
        orderNumber: "RF-1084",
        coins: 22,
        amount: 22,
        creditedAt: "2026-12-30T10:15:00.000Z",
        availableAt: "2027-01-14T10:15:00.000Z",
        expiresAt: "2027-12-30T10:15:00.000Z",
        state: "pending",
      },
      {
        id: "6741b",
        type: "welcome",
        orderNumber: null,
        coins: 41,
        amount: 41,
        creditedAt: "2026-11-02T09:00:00.000Z",
        availableAt: null,
        expiresAt: "2027-11-02T09:00:00.000Z",
        state: "available",
      },
    ],
  },
  canRedeem: true,
  reason: null,
  program: {
    enabled: true,
    earning: {
      order: { coinsPerEuro: 1, percent: 100, pendingDays: 15 },
      welcome: 100,
      referral: { inviter: null, invitee: null },
      review: null,
      campaign: null,
    },
    redemption: {
      centsPerCoin: 1,
      percentPerCoin: null,
      minCoins: null,
      minRedeemValue: null,
      minOrderValue: null,
      maxCoinsPerOrder: null,
      maxDiscount: null,
      combinableWithDiscountCodes: true,
    },
    expiry: { validityDays: 365 },
  },
};

const row = (fields: Partial<RewardTransaction>): RewardTransaction => ({
  id: "66fc01",
  type: "order",
  coins: 22,
  state: "done",
  orderNumber: "RF-1084",
  reference: null,
  reason: null,
  availableAt: null,
  expiresAt: null,
  pending: false,
  at: "2026-12-30T10:15:00.000Z",
  ...fields,
});

/** The page as plain text: tags out, non-breaking spaces as spaces. */
function page(locale: "en" | "de" = "en"): string {
  const messages = locale === "en" ? en : de;
  const markup = renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{ rewards: messages.rewards, account: messages.account }}
    >
      <RewardsView />
    </NextIntlClientProvider>,
  );
  return markup
    .replace(/<[^>]+>/g, " ")
    .replaceAll("\u00a0", " ")
    .replaceAll("&#x27;", "'")
    .replace(/\s+/g, " ");
}

/** The text of one section, by the id of its headline. */
function section(id: string, locale: "en" | "de" = "en"): string {
  const messages = locale === "en" ? en : de;
  const markup = renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{ rewards: messages.rewards, account: messages.account }}
    >
      <RewardsView />
    </NextIntlClientProvider>,
  );
  const found = markup.match(
    new RegExp(`<section aria-labelledby="${id}".*?</section>`),
  );
  return (found?.[0] ?? "")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("\u00a0", " ")
    .replace(/\s+/g, " ")
    .trim();
}

beforeEach(() => {
  state.mine = structuredClone(MINE);
  state.history = [];
});

describe("the coins page", () => {
  it("shows the coins that can be redeemed and the pending ones, each with its value", () => {
    const text = section("rewards-balance");
    expect(text).toContain("Available coins 41 coins worth €0.41");
    expect(text).toContain("Pending coins 22 (€0.22)");
    expect(text).toContain("The next can be redeemed from 14 January 2027.");
    expect(text).toContain("Earned in all 122");
    expect(text).toContain("Redeemed in all 59");
    const german = section("rewards-balance", "de");
    expect(german).toContain("Verfügbare Coins 41 Coins im Wert von 0,41 €");
    expect(german).toContain("Ausstehende Coins 22 (0,22 €)");
    expect(german).toContain(
      "Die nächsten sind ab dem 14. Januar 2027 einlösbar.",
    );
  });

  it("says how many coins expire next and when", () => {
    expect(section("rewards-balance")).toContain(
      "41 coins expire on 2 November 2027.",
    );
    expect(section("rewards-balance", "de")).toContain(
      "41 Coins verfallen am 2. November 2027.",
    );
    (state.mine as MyRewards).account.expiringCoins = 1;
    expect(section("rewards-balance")).toContain(
      "1 coin expires on 2 November 2027.",
    );
    // No coins expire: no line.
    (state.mine as MyRewards).account.expiresAt = null;
    (state.mine as MyRewards).account.expiringCoins = 0;
    expect(section("rewards-balance")).not.toMatch(/expires? on/);
  });

  it("leaves the pending coins out while there are none", () => {
    const account = (state.mine as MyRewards).account;
    account.pending = 0;
    account.pendingAmount = 0;
    account.nextAvailableAt = null;
    account.coins = account.coins.slice(1);
    const text = page();
    expect(text).not.toContain("Pending");
    expect(text).not.toContain("The next can be redeemed");
    expect(text).not.toContain("redeemable from");
  });

  it("lists the coins by credit: redeemable from for the pending ones, valid until for each", () => {
    const text = section("rewards-credits");
    expect(text).toBe(
      "Coins and their validity " +
        "Order RF-1084 Pending redeemable from 14 January 2027 valid until 30 December 2027 22 coins (€0.22) " +
        "Welcome coins valid until 2 November 2027 41 coins (€0.41)",
    );
    expect(section("rewards-credits", "de")).toBe(
      "Coins und ihre Gültigkeit " +
        "Bestellung RF-1084 Ausstehend einlösbar ab dem 14. Januar 2027 gültig bis zum 30. Dezember 2027 22 Coins (0,22 €) " +
        "Willkommens-Coins gültig bis zum 2. November 2027 41 Coins (0,41 €)",
    );
  });

  it("names coins from before 2026-12-30, which have no type and no dates, and coins that never expire without a day", () => {
    const account = (state.mine as MyRewards).account;
    account.coins = [
      { ...account.coins[1], expiresAt: null },
      { orderNumber: null, coins: 40, amount: 40, state: "available" },
    ];
    expect(section("rewards-credits")).toBe(
      "Coins and their validity Welcome coins 41 coins (€0.41) Earlier coins 40 coins (€0.40)",
    );
    account.coins = [];
    expect(page()).not.toContain("Coins and their validity");
  });

  it("marks a row of the history that gave coins: pending with its day, and valid until", () => {
    state.history = [
      row({
        id: "a",
        pending: true,
        availableAt: "2027-01-14T10:15:00.000Z",
        expiresAt: "2027-12-30T10:15:00.000Z",
      }),
      row({ id: "b", type: "redeem", coins: -59, orderNumber: "RF-1085" }),
      row({
        id: "c",
        type: "welcome",
        coins: 100,
        orderNumber: null,
        at: "2026-11-02T09:00:00.000Z",
        expiresAt: "2027-11-02T09:00:00.000Z",
      }),
    ];
    expect(section("rewards-history")).toBe(
      "History " +
        "Order RF-1084 30 December 2026 Pending redeemable from 14 January 2027 valid until 30 December 2027 +22 " +
        "Redeemed on RF-1085 30 December 2026 −59 " +
        "Welcome coins 2 November 2026 valid until 2 November 2027 +100",
    );
    // A row from an API that does not name the dates stays as it was.
    state.history = [
      {
        id: "d",
        type: "welcome",
        coins: 100,
        state: "done",
        orderNumber: null,
        reference: null,
        reason: null,
        at: "2026-11-02T09:00:00.000Z",
      },
    ];
    expect(section("rewards-history")).toBe(
      "History Welcome coins 2 November 2026 +100",
    );
  });

  it("speaks of the paid order, not of the delivered one", () => {
    expect(page()).toContain(
      "Collect coins with every paid order and redeem them in the cart for money off the goods.",
    );
    expect(page("de")).toContain(
      "Sammeln Sie mit jeder bezahlten Bestellung Coins und lösen Sie sie im Warenkorb gegen einen Rabatt auf den Warenwert ein.",
    );
    expect(page()).toContain(
      "No coins have moved yet. Your first paid order brings the first ones.",
    );
    expect(page("de")).toContain(
      "Ihre erste bezahlte Bestellung bringt die ersten Coins.",
    );
    expect(page() + page("de")).not.toMatch(/delivered order|gelieferte/);
  });
});

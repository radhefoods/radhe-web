import { describe, expect, it } from "vitest";
import { hasErrorCode } from "../src/lib/api/errors.ts";
import type { AddressInput, CheckoutInput } from "../src/lib/api/types.ts";
import { consentVersions } from "../src/lib/checkout/order-attempt.ts";
import { SKU } from "./data/catalogue.ts";
import { startMockApi, TEST_NAME, TEST_PASSWORD } from "./testing.ts";

// The loyalty coins (reference/backend/rewards.md 1, 3, 5 and 7, the rules
// of 2026-12-30), exercised through the shop's API client against the
// mock: the program, the welcome coins, the bill with coins, the order's
// life, the dates of a credit, and the history.

const mock = startMockApi();

const DAY = 86_400_000;

const home: AddressInput = {
  firstName: "Priya",
  lastName: "Shah",
  street: "Hauptstraße",
  houseNumber: "12",
  postalCode: "60311",
  city: "Frankfurt am Main",
};

/**
 * A new customer with the 100 welcome coins, an address and two bags of
 * atta: 25.98 of goods, 4.99 delivery, 30.97 in all. A coin takes one cent
 * off: the 100 coins are worth 1.00, and the bill allows all of them.
 */
async function withAtta(email = "priya@example.com", bags = 2) {
  const client = await mock.signIn(email);
  const { items } = await client.api.createAddress(home);
  await client.api.setCartItem(SKU.chakkiAtta5kg, bags);
  const legal = await client.api.listLegal();
  const input = (expectedTotal: number): CheckoutInput => ({
    addressId: items[0].id,
    expectedTotal,
    consent: {
      accepted: true,
      versions: consentVersions(legal.items),
    },
  });
  return { ...client, input };
}

function payOnPage(url: string) {
  return fetch(`${url}/pay?type=card`, { redirect: "manual" });
}

/** Time passes for the coins of a customer. */
function later(days: number, email = "priya@example.com") {
  return mock.control("rewards", { age: { email, days } });
}

async function reasonOf(promise: Promise<unknown>) {
  try {
    await promise;
    return null;
  } catch (error) {
    if (hasErrorCode(error, "REWARDS_NOT_APPLICABLE")) {
      return { status: error.status, ...error.details };
    }
    throw error;
  }
}

describe("the program", () => {
  it("is public and names the rules, null where a rule is off", async () => {
    const { program } = await mock.guestApi().getRewardsProgram();
    expect(program).toEqual({
      enabled: true,
      earning: {
        // A reward of 100 %: 100 coins for a payment of 100 euros.
        order: { coinsPerEuro: 1, percent: 100, pendingDays: 15 },
        welcome: 100,
        referral: { inviter: 100, invitee: null },
        review: 25,
        campaign: null,
      },
      redemption: {
        // 100 coins are one euro; no percentage of the goods any more.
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
    });
  });

  it("says the reward in percent and in coins per euro, and null where coins do not expire", async () => {
    await mock.control("rewards", {
      settings: {
        earning: { order: { percent: 50 } },
        expiry: { enabled: false },
      },
    });
    const { program } = await mock.guestApi().getRewardsProgram();
    expect(program.earning.order).toEqual({
      coinsPerEuro: 0.5,
      percent: 50,
      pendingDays: 15,
    });
    expect(program.expiry).toBeNull();
  });

  it("can be switched off: nothing is earned or redeemed, balances stay", async () => {
    const { api } = await withAtta();
    await mock.control("rewards", { settings: { enabled: false } });
    expect((await mock.guestApi().getRewardsProgram()).program.enabled).toBe(
      false,
    );
    const mine = await api.getMyRewards();
    expect(mine).toMatchObject({
      canRedeem: false,
      reason: "disabled",
      account: { available: 100, availableAmount: 100 },
    });
    expect((await api.getCart()).rewards).toMatchObject({
      applied: false,
      reason: "disabled",
      maxCoins: 0,
      available: 100,
      availableAmount: 100,
      earn: 0,
    });
    expect(await reasonOf(api.redeemCoins())).toEqual({
      status: 400,
      reason: "disabled",
    });
    // A sign-up gives nothing while the program is off.
    const { api: fresh } = mock.customerApi();
    await fresh.signUp({
      ...TEST_NAME,
      email: "max@example.com",
      password: TEST_PASSWORD,
    });
    const verified = await fresh.signUpVerify({
      email: "max@example.com",
      code: await mock.signupCode("max@example.com"),
    });
    expect(verified.rewards).toEqual({ welcomeCoins: 0 });
  });
});

describe("the welcome coins", () => {
  it("arrive with the verified sign-up, once per address, can be redeemed at once and show everywhere", async () => {
    const { api } = mock.customerApi();
    await api.signUp({
      ...TEST_NAME,
      email: "anna@example.com",
      password: TEST_PASSWORD,
    });
    const verified = await api.signUpVerify({
      email: "anna@example.com",
      code: await mock.signupCode("anna@example.com"),
    });
    expect(verified.rewards).toEqual({ welcomeCoins: 100 });

    const mine = await api.getMyRewards();
    expect(mine.account).toMatchObject({
      available: 100,
      availableAmount: 100,
      balance: 100,
      pending: 0,
      pendingAmount: 0,
      reserved: 0,
      earnedTotal: 100,
      redeemedTotal: 0,
      nextAvailableAt: null,
      expiringCoins: 100,
    });
    // One credit: redeemable at once, valid for 365 days from its day.
    expect(mine.account.coins).toHaveLength(1);
    const [credit] = mine.account.coins;
    expect(credit).toMatchObject({
      type: "welcome",
      orderNumber: null,
      coins: 100,
      amount: 100,
      availableAt: null,
      state: "available",
    });
    expect(Date.parse(credit.expiresAt!) - Date.parse(credit.creditedAt!)).toBe(
      365 * DAY,
    );
    expect(mine.account.expiresAt).toBe(credit.expiresAt);
    expect(mine.canRedeem).toBe(true);
    expect(mine.reason).toBeNull();
    expect(mine.program.enabled).toBe(true);

    const history = await api.listRewardTransactions();
    expect(history).toMatchObject({ page: 1, total: 1, totalPages: 1 });
    expect(history.items[0]).toMatchObject({
      type: "welcome",
      coins: 100,
      state: "done",
      orderNumber: null,
      availableAt: null,
      expiresAt: credit.expiresAt,
      pending: false,
    });

    const overview = await api.getOverview();
    expect(overview.rewards).toEqual({ enabled: true, available: 100 });
  });

  it("are not given again when the address closes its account and signs up anew", async () => {
    const first = await mock.signIn("anna@example.com");
    await first.api.deleteAccount({ password: TEST_PASSWORD, confirm: true });
    const { api } = mock.customerApi();
    await api.signUp({
      ...TEST_NAME,
      email: "anna@example.com",
      password: TEST_PASSWORD,
    });
    const verified = await api.signUpVerify({
      email: "anna@example.com",
      code: await mock.signupCode("anna@example.com"),
    });
    expect(verified.rewards).toEqual({ welcomeCoins: 0 });
    expect((await api.getMyRewards()).account.available).toBe(0);
  });
});

describe("coins on the bill", () => {
  it("says what the customer can redeem, what the cart allows and what the order will earn before anything is chosen", async () => {
    const { api } = await withAtta();
    const bill = await api.getCart();
    expect(bill.rewards).toEqual({
      requested: 0,
      coins: 0,
      amount: 0,
      applied: false,
      reason: null,
      maxCoins: 100,
      maxAmount: 100,
      available: 100,
      availableAmount: 100,
      // On the total, delivery included: 30.97 at 100 % are 31 coins.
      earn: 31,
    });
    expect(bill.totals.rewards).toBe(0);
    expect(bill.lines[0].rewardAmount).toBe(0);
    // A visitor's preview has no coins.
    const preview = await mock
      .guestApi()
      .previewCart([{ variantId: SKU.chakkiAtta5kg, quantity: 2 }]);
    expect(preview.rewards).toBeNull();
  });

  it("prices the coins asked for into the bill: a coin is one cent", async () => {
    const { api } = await withAtta();
    const bill = await api.redeemCoins(59);
    expect(bill.rewards).toMatchObject({
      requested: 59,
      coins: 59,
      amount: 59,
      applied: true,
      reason: null,
      maxCoins: 100,
      maxAmount: 100,
      available: 100,
      availableAmount: 100,
      // 30.38 are paid now: 30 coins.
      earn: 30,
    });
    expect(bill.lines[0]).toMatchObject({
      rewardAmount: 59,
      lineTotal: 2598 - 59,
    });
    expect(bill.totals).toMatchObject({
      subtotal: 2598,
      discount: 0,
      rewards: 59,
      deliveryFee: 499,
      total: 2598 - 59 + 499,
    });
    // VAT is computed on what is paid; the choice stays with the cart.
    expect(bill.totals.vat[0].gross).toBe(bill.totals.total);
    expect((await api.getCart()).rewards?.coins).toBe(59);
    expect((await api.getCart()).totals.total).toBe(3038);
  });

  it("redeems as many as allowed without a number, after the discount code, and can be removed", async () => {
    const { api } = await withAtta();
    await api.applyDiscount("DIWALI10"); // 2.60 off: 23.38 of goods
    const bill = await api.redeemCoins();
    expect(bill.discount?.amount).toBe(260);
    expect(bill.rewards).toMatchObject({
      requested: null,
      applied: true,
      coins: 100,
      amount: 100,
    });
    expect(bill.rewards?.coins).toBe(bill.rewards?.maxCoins);
    expect(bill.totals.total).toBe(2338 - 100 + 499);
    expect(bill.delivery.missingForFree).toBe(5000 - (2338 - 100));

    const without = await api.removeCoins();
    expect(without.rewards).toMatchObject({ requested: 0, applied: false });
    expect(without.totals).toMatchObject({ rewards: 0, total: 2338 + 499 });
    expect(without.discount?.applied).toBe(true);
  });

  it("refuses with the reason and keeps nothing", async () => {
    const { api } = await withAtta();
    expect(await reasonOf(api.redeemCoins(500))).toEqual({
      status: 400,
      reason: "insufficient",
    });
    await mock.control("rewards", {
      settings: { redemption: { combinableWithDiscountCodes: false } },
    });
    await api.applyDiscount("DIWALI10");
    expect(await reasonOf(api.redeemCoins())).toEqual({
      status: 400,
      reason: "code_applied",
    });
    expect((await api.getCart()).rewards).toMatchObject({
      applied: false,
      reason: "code_applied",
      requested: 0,
    });
    await api.removeDiscount();
    await mock.control("rewards", {
      settings: { redemption: { minOrderValue: 5000 } },
    });
    expect((await api.getCart()).rewards?.reason).toBe("below_min_order");
    await mock.control("rewards", {
      settings: { redemption: { minOrderValue: null, minCoins: 200 } },
    });
    expect((await api.getCart()).rewards?.reason).toBe("below_min_coins");
    expect((await api.getMyRewards()).reason).toBe("below_min_coins");
    await mock.control("rewards", {
      settings: { redemption: { minCoins: null, maxDiscount: 10 } },
    });
    // At most 10 cents per order: 10 coins.
    expect((await api.getCart()).rewards).toMatchObject({
      maxCoins: 10,
      maxAmount: 10,
    });
    await mock.control("rewards", {
      settings: { redemption: { maxDiscount: null, maxCoinsPerOrder: 40 } },
    });
    expect((await api.getCart()).rewards).toMatchObject({
      maxCoins: 40,
      maxAmount: 40,
    });
  });
});

describe("at the checkout", () => {
  it("holds the coins with the order, spends them when paid, and earns with the payment: pending for 15 days", async () => {
    const { api, input } = await withAtta();
    const bill = await api.redeemCoins(56);
    const result = await api.checkout(input(bill.totals.total), "key-coins-1");
    expect(result.order.rewards).toEqual({
      coins: 56,
      amount: 56,
      centsPerCoin: 1,
      percentPerCoin: null,
      state: "reserved",
    });
    expect(result.order.totals.rewards).toBe(56);
    expect(result.order.items[0].rewardAmount).toBe(56);
    expect(result.order.payment.amount).toBe(3041);
    let mine = await api.getMyRewards();
    expect(mine.account).toMatchObject({
      available: 44,
      pending: 0,
      reserved: 56,
    });
    // What is left of the welcome credit.
    expect(mine.account.coins).toMatchObject([{ type: "welcome", coins: 44 }]);
    const held = await api.listRewardTransactions();
    expect(held.items[0]).toMatchObject({
      type: "redeem",
      coins: -56,
      state: "reserved",
      orderNumber: result.order.orderNumber,
      pending: false,
    });

    // Paid three days later, so that the two credits have days of their own.
    await later(3);
    await payOnPage(result.checkout.url);
    const { order } = await api.getOrder(result.order.orderNumber);
    expect(order.status).toBe("confirmed");
    expect(order.rewards?.state).toBe("used");
    expect(order.finalTotals.rewards).toBe(56);
    // Paid: 30.41, delivery included, earn 30 coins. They are pending.
    mine = await api.getMyRewards();
    expect(mine.account).toMatchObject({
      available: 44,
      availableAmount: 44,
      pending: 30,
      pendingAmount: 30,
      reserved: 0,
      earnedTotal: 130,
      redeemedTotal: 56,
    });
    const [pendingCredit, welcomeCredit] = mine.account.coins;
    expect(pendingCredit).toMatchObject({
      type: "order",
      orderNumber: order.orderNumber,
      coins: 30,
      amount: 30,
      state: "pending",
    });
    expect(
      Date.parse(pendingCredit.availableAt!) -
        Date.parse(pendingCredit.creditedAt!),
    ).toBe(15 * DAY);
    expect(
      Date.parse(pendingCredit.expiresAt!) -
        Date.parse(pendingCredit.creditedAt!),
    ).toBe(365 * DAY);
    expect(mine.account.nextAvailableAt).toBe(pendingCredit.availableAt);
    expect(welcomeCredit).toMatchObject({
      type: "welcome",
      state: "available",
    });
    // The welcome coins expire first.
    expect(mine.account.expiresAt).toBe(welcomeCredit.expiresAt);
    expect(mine.account.expiringCoins).toBe(44);
    const paid = await api.listRewardTransactions();
    expect(paid.items[0]).toMatchObject({
      type: "order",
      coins: 30,
      orderNumber: order.orderNumber,
      pending: true,
      availableAt: pendingCredit.availableAt,
      expiresAt: pendingCredit.expiresAt,
    });
    expect(paid.items[1]).toMatchObject({ type: "redeem", state: "spent" });
    // Pending coins are not offered in the cart.
    await api.setCartItem(SKU.toorDal1kg, 1);
    expect((await api.getCart()).rewards).toMatchObject({
      requested: 0,
      applied: false,
      available: 44,
      availableAmount: 44,
      maxCoins: 44,
    });

    // The invoice shows the line.
    const documents = await api.listInvoices({
      orderNumber: order.orderNumber,
    });
    const { invoice } = await api.getInvoice(documents.items[0].number);
    expect(invoice.lines.at(-1)).toMatchObject({
      description: "Coins redeemed (56)",
      lineTotal: -56,
    });
    expect(invoice.totals.rewards).toBe(56);
    expect(invoice.totals.total).toBe(3041);

    // The delivery brings nothing more: the order earned with its payment.
    await mock.control("order", {
      orderNumber: order.orderNumber,
      actions: ["process", "dispatch", "deliver"],
    });
    expect((await api.getMyRewards()).account).toMatchObject({
      available: 44,
      pending: 30,
      earnedTotal: 130,
    });
    const history = await api.listRewardTransactions({ limit: 2 });
    expect(history.total).toBe(3);
    expect(history.totalPages).toBe(2);

    // 15 days after the payment the coins can be redeemed.
    await later(14);
    expect((await api.getMyRewards()).account).toMatchObject({
      available: 44,
      pending: 30,
    });
    await later(1);
    mine = await api.getMyRewards();
    expect(mine.account).toMatchObject({
      available: 74,
      availableAmount: 74,
      pending: 0,
      pendingAmount: 0,
      nextAvailableAt: null,
    });
    expect(mine.account.coins.map((credit) => credit.state)).toEqual([
      "available",
      "available",
    ]);
    expect((await api.listRewardTransactions()).items[0]).toMatchObject({
      type: "order",
      pending: false,
    });
    expect((await api.getCart()).rewards).toMatchObject({
      available: 74,
      maxCoins: 74,
    });
  });

  it("offers nothing while every coin is pending", async () => {
    const { api, input } = await withAtta();
    const bill = await api.redeemCoins();
    const result = await api.checkout(input(bill.totals.total), "key-coins-6");
    await payOnPage(result.checkout.url);
    // 29.97 paid: 30 coins, pending; the 100 are spent.
    await api.setCartItem(SKU.toorDal1kg, 1);
    const mine = await api.getMyRewards();
    expect(mine).toMatchObject({
      canRedeem: false,
      reason: "no_coins",
      account: { available: 0, pending: 30 },
    });
    expect((await api.getCart()).rewards).toMatchObject({
      applied: false,
      reason: "no_coins",
      available: 0,
      availableAmount: 0,
      maxCoins: 0,
    });
    expect(await reasonOf(api.redeemCoins())).toEqual({
      status: 400,
      reason: "no_coins",
    });
  });

  it("earns by the rules the order was placed with, whatever the settings say at the payment", async () => {
    const { api, input } = await withAtta();
    const bill = await api.getCart();
    const result = await api.checkout(input(bill.totals.total), "key-coins-7");
    await mock.control("rewards", {
      settings: {
        earning: { order: { percent: 50 } },
        expiry: { validityDays: 30 },
      },
    });
    await payOnPage(result.checkout.url);
    // 30.97 at the 100 % of the day it was placed: 31 coins, for 365 days.
    const { account } = await api.getMyRewards();
    expect(account.pending).toBe(31);
    const credit = account.coins[0];
    expect(Date.parse(credit.expiresAt!) - Date.parse(credit.creditedAt!)).toBe(
      365 * DAY,
    );
    // The next order is promised half.
    await api.setCartItem(SKU.chakkiAtta5kg, 2);
    expect((await api.getCart()).rewards?.earn).toBe(15);
  });

  it("gives the coins back when the order is given up unpaid, and hides that row", async () => {
    const { api, input } = await withAtta();
    const bill = await api.redeemCoins();
    const result = await api.checkout(input(bill.totals.total), "key-coins-2");
    expect((await api.getMyRewards()).account).toMatchObject({
      available: 0,
      reserved: 100,
      coins: [],
    });
    await api.cancelOrder(result.order.orderNumber, { reason: "changed_mind" });
    const { account } = await api.getMyRewards();
    expect(account).toMatchObject({
      available: 100,
      pending: 0,
      reserved: 0,
      redeemedTotal: 0,
    });
    // Back in the credit they came from.
    expect(account.coins).toMatchObject([{ type: "welcome", coins: 100 }]);
    const history = await api.listRewardTransactions();
    expect(history.items.map((row) => row.type)).toEqual(["welcome"]);
  });

  it("returns the coins spent and takes back the coins earned when a paid order is cancelled", async () => {
    const { api, input } = await withAtta();
    const bill = await api.redeemCoins(56);
    const result = await api.checkout(input(bill.totals.total), "key-coins-8");
    await payOnPage(result.checkout.url);
    expect((await api.getMyRewards()).account).toMatchObject({
      available: 44,
      pending: 30,
    });
    await api.cancelOrder(result.order.orderNumber, { reason: "changed_mind" });
    const { account } = await api.getMyRewards();
    expect(account).toMatchObject({ available: 100, pending: 0 });
    const history = await api.listRewardTransactions();
    expect(history.items.map((row) => [row.type, row.coins])).toEqual([
      ["reversal", -30],
      ["redeem_return", 56],
      ["order", 30],
      ["redeem", -56],
      ["welcome", 100],
    ]);
    // The coins that came back keep the day the spent ones would have expired.
    const welcome = history.items[4];
    expect(history.items[1].expiresAt).toBe(welcome.expiresAt);
    // The credit of the order is empty: its day brings nothing.
    expect(history.items[2].pending).toBe(true);
    await later(15);
    expect((await api.getMyRewards()).account).toMatchObject({
      available: 100,
      pending: 0,
    });
    expect((await api.listRewardTransactions()).items[2]).toMatchObject({
      type: "order",
      pending: false,
    });
  });

  it("refuses the checkout with 409 when the coins stopped applying, and drops the choice", async () => {
    const { api, input } = await withAtta();
    const bill = await api.redeemCoins();
    // The balance is gone meanwhile (an adjustment by Radhe Foods).
    await mock.control("rewards", {
      adjust: { email: "priya@example.com", coins: -100, reason: "misuse" },
    });
    expect(
      await reasonOf(api.checkout(input(bill.totals.total), "key-coins-3")),
    ).toEqual({ status: 409, reason: "no_coins" });
    const after = await api.getCart();
    expect(after.rewards).toMatchObject({ requested: 0, reason: "no_coins" });
    expect(after.totals.total).toBe(2598 + 499);
    expect((await api.listRewardTransactions()).items[0]).toMatchObject({
      type: "adjustment",
      coins: -100,
      reason: "misuse",
    });
  });

  it("gives the coins of credited goods back and shrinks what the order earned to what is still paid", async () => {
    const { api, input } = await withAtta();
    const bill = await api.redeemCoins(56); // 56 cents on two bags
    const result = await api.checkout(input(bill.totals.total), "key-coins-4");
    await payOnPage(result.checkout.url);
    await mock.control("order", {
      orderNumber: result.order.orderNumber,
      actions: ["deliver"],
    });
    expect((await api.getMyRewards()).account).toMatchObject({
      available: 44,
      pending: 30,
    });
    const { return: returned } = await api.createReturn(
      result.order.orderNumber,
      {
        items: [
          { variantId: SKU.chakkiAtta5kg, quantity: 1, reason: "damaged" },
        ],
      },
    );
    await mock.control("return", {
      returnNumber: returned.returnNumber,
      action: "approve",
    });
    await mock.control("return", {
      returnNumber: returned.returnNumber,
      action: "complete",
    });
    const { order } = await api.getOrder(result.order.orderNumber);
    // One bag credited: 28 of the 56 cents stay on the kept bag, 28 cents
    // are unused, and 28 coins come back, redeemable at once.
    expect(order.finalTotals.rewards).toBe(28);
    // Still paid: 12.99 − 0.28 + 4.99 = 17.70, which is 18 coins; the
    // order earned 30, so 12 are taken back, from its own pending credit.
    expect(order.finalTotals.total).toBe(1770);
    const history = await api.listRewardTransactions();
    expect(history.items.map((row) => [row.type, row.coins])).toEqual([
      ["reversal", -12],
      ["redeem_return", 28],
      ["order", 30],
      ["redeem", -56],
      ["welcome", 100],
    ]);
    const { account } = await api.getMyRewards();
    expect(account).toMatchObject({ available: 44 + 28, pending: 30 - 12 });
    expect(
      account.coins.map((credit) => [credit.type, credit.coins, credit.state]),
    ).toEqual([
      ["order", 18, "pending"],
      ["welcome", 44, "available"],
      ["redeem_return", 28, "available"],
    ]);
  });
});

describe("coins for a review", () => {
  it("arrive when the admin publishes it, once, and go back when it is rejected", async () => {
    const { api, input } = await withAtta();
    const bill = await api.getCart();
    const result = await api.checkout(input(bill.totals.total), "key-coins-5");
    await payOnPage(result.checkout.url);
    await mock.control("order", {
      orderNumber: result.order.orderNumber,
      actions: ["deliver"],
    });
    await api.writeOrderReview(result.order.orderNumber, {
      rating: 5,
      text: "Fresh atta, quick delivery, nicely packed.",
    });
    // The 31 coins of the order are pending.
    expect((await api.getMyRewards()).account).toMatchObject({
      available: 100,
      pending: 31,
    });
    await mock.control("review", {
      orderNumber: result.order.orderNumber,
      action: "approve",
    });
    await mock.control("review", {
      orderNumber: result.order.orderNumber,
      action: "approve",
    });
    // The coins of a review can be redeemed at once.
    expect((await api.getMyRewards()).account.available).toBe(125);
    expect((await api.listRewardTransactions()).items[0]).toMatchObject({
      type: "review",
      coins: 25,
      orderNumber: result.order.orderNumber,
      pending: false,
      availableAt: null,
    });
    await mock.control("review", {
      orderNumber: result.order.orderNumber,
      action: "reject",
    });
    expect((await api.getMyRewards()).account.available).toBe(100);
    expect((await api.listRewardTransactions()).items[0]).toMatchObject({
      type: "reversal",
      coins: -25,
    });
  });
});

describe("the expiry", () => {
  it("names the next day coins expire and how many, and lets them expire that day", async () => {
    const { api } = await withAtta();
    await mock.control("rewards", {
      adjust: { email: "priya@example.com", coins: 20, reason: "goodwill" },
    });
    let { account } = await api.getMyRewards();
    // Both credits are of today: 120 coins expire in 365 days.
    expect(account.expiringCoins).toBe(120);
    await later(364);
    ({ account } = await api.getMyRewards());
    expect(account).toMatchObject({ available: 120, expiringCoins: 120 });
    await later(1);
    ({ account } = await api.getMyRewards());
    expect(account).toMatchObject({
      available: 0,
      availableAmount: 0,
      expiresAt: null,
      expiringCoins: 0,
      coins: [],
    });
    const history = await api.listRewardTransactions();
    expect(
      history.items.slice(0, 2).map((row) => [row.type, row.coins]),
    ).toEqual(
      expect.arrayContaining([
        ["expiry", -100],
        ["expiry", -20],
      ]),
    );
    expect((await api.getCart()).rewards).toMatchObject({
      reason: "no_coins",
      available: 0,
    });
  });

  it("keeps the dates of coins that were credited when the validity changes, and spends the coins that expire first", async () => {
    const { api, input } = await withAtta();
    await mock.control("rewards", {
      settings: { expiry: { validityDays: 30 } },
    });
    await mock.control("rewards", {
      adjust: { email: "priya@example.com", coins: 20, reason: "goodwill" },
    });
    let { account } = await api.getMyRewards();
    // The goodwill coins of today expire in 30 days, the welcome coins
    // keep their 365: the goodwill coins stand first and are spent first.
    expect(account.coins.map((credit) => credit.type)).toEqual([
      "adjustment",
      "welcome",
    ]);
    expect(account.expiringCoins).toBe(20);
    const bill = await api.redeemCoins(50);
    await api.checkout(input(bill.totals.total), "key-coins-9");
    ({ account } = await api.getMyRewards());
    expect(account.coins).toMatchObject([{ type: "welcome", coins: 70 }]);
  });

  it("names no day while coins do not expire", async () => {
    await mock.control("rewards", { settings: { expiry: { enabled: false } } });
    const { api } = await withAtta();
    const mine = await api.getMyRewards();
    expect(mine.program.expiry).toBeNull();
    expect(mine.account).toMatchObject({ expiresAt: null, expiringCoins: 0 });
    expect(mine.account.coins).toMatchObject([
      { type: "welcome", coins: 100, expiresAt: null },
    ]);
  });
});

describe("coins from before 2026-12-30", () => {
  it("are part of the balance and one entry without a credit, a type or dates", async () => {
    const { api } = await withAtta();
    await mock.control("rewards", {
      earlier: { email: "priya@example.com", coins: 40 },
    });
    const { account } = await api.getMyRewards();
    expect(account).toMatchObject({ available: 140, availableAmount: 140 });
    expect(account.coins).toHaveLength(2);
    expect(account.coins[1]).toEqual({
      orderNumber: null,
      coins: 40,
      amount: 40,
      state: "available",
    });
    // They do not expire and are spent after the coins that do.
    expect(account.expiringCoins).toBe(100);
    const bill = await api.redeemCoins(120);
    expect(bill.rewards).toMatchObject({ applied: true, coins: 120 });
  });
});

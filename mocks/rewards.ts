// The loyalty coins (reference/backend/rewards.md 1, 3 and 5), with the
// rules of 2026-12-30: the rules as the admin set them, the ledger with one
// row per movement, the arithmetic of redeeming and earning as the API
// computes it, and the hooks of an order's life (reserved at checkout,
// spent and earned at payment, released when the order is given up).
//
// A coin is worth one cent. An order earns with its payment, on what was
// paid (delivery included); those coins are pending for 15 days. Every row
// that gives coins is a credit with its own dates: from when its coins can
// be redeemed, until when they are valid, and how many are left of it.
// Coins are spent from the credit that expires first.

import { createHash, randomBytes } from "node:crypto";
import type {
  BillLine,
  BillRewards,
  MyRewards,
  Page,
  RewardsAccount,
  RewardsCredit,
  RewardsProgram,
  RewardsReason,
  RewardTransaction,
  RewardTransactionType,
} from "../src/lib/api/types.ts";
import { HttpError } from "./errors.ts";
import {
  db,
  type CustomerRecord,
  type OrderRecord,
  type RewardAccountRecord,
  type RewardTransactionRecord,
  type ReviewRecord,
} from "./state.ts";

/** What one coin takes off, in cents: 100 coins are one euro. In the code of the API, no setting. */
export const CENTS_PER_COIN = 1;
/** The days after the payment until the coins of an order can be redeemed. In the code of the API, no setting. */
export const PENDING_DAYS = 15;

const DAY_MS = 86_400_000;

// --- Settings (rewards.md 4) --------------------------------------------------

export interface RewardsSettings {
  enabled: boolean;
  earning: {
    /** `coinsPerEuro` is what is stored: the reward in percent, divided by 100. */
    order: { enabled: boolean; coinsPerEuro: number };
    welcome: { enabled: boolean; coins: number };
    referral: {
      inviter: { enabled: boolean; coins: number };
      invitee: { enabled: boolean; coins: number };
    };
    review: { enabled: boolean; coins: number };
    campaign: {
      enabled: boolean;
      multiplier: number;
      startsAt: string | null;
      endsAt: string | null;
      name: string | null;
    };
  };
  redemption: {
    enabled: boolean;
    minCoins: number | null;
    minRedeemValue: number | null;
    minOrderValue: number | null;
    maxCoinsPerOrder: number | null;
    maxDiscount: number | null;
    combinableWithDiscountCodes: boolean;
  };
  expiry: { enabled: boolean; validityDays: number };
}

/**
 * The program as the mock runs it: on, a reward of 100 % (one coin per
 * euro paid), 100 coins for the sign-up, 100 for the inviter when a
 * friend's first order is delivered, 25 for a published review, at most
 * 5 € per order, coins go with codes, and coins are valid for 365 days
 * (the API's default leaves the expiry off; here it is on, so that the
 * dates can be seen).
 */
export const DEFAULT_REWARDS_SETTINGS: RewardsSettings = {
  enabled: true,
  earning: {
    order: { enabled: true, coinsPerEuro: 1 },
    welcome: { enabled: true, coins: 100 },
    referral: {
      inviter: { enabled: true, coins: 100 },
      invitee: { enabled: false, coins: 50 },
    },
    review: { enabled: true, coins: 25 },
    campaign: {
      enabled: false,
      multiplier: 2,
      startsAt: null,
      endsAt: null,
      name: null,
    },
  },
  redemption: {
    enabled: true,
    minCoins: null,
    minRedeemValue: null,
    minOrderValue: null,
    maxCoinsPerOrder: null,
    maxDiscount: 500,
    combinableWithDiscountCodes: true,
  },
  expiry: { enabled: true, validityDays: 365 },
};

export const rewards = { settings: structuredClone(DEFAULT_REWARDS_SETTINGS) };

/**
 * A test control: parts of the settings, merged over the current ones.
 * `earning.order.percent` is taken like `PUT /v1/admin/rewards/settings`
 * takes it: the reward in percent of what is paid, stored as coins per
 * euro.
 */
export function changeRewardsSettings(patch: unknown): void {
  const merge = (target: unknown, source: unknown): unknown => {
    if (
      target === null ||
      typeof target !== "object" ||
      source === null ||
      typeof source !== "object"
    ) {
      return source;
    }
    const out: Record<string, unknown> = { ...(target as object) };
    for (const [key, value] of Object.entries(source)) {
      out[key] = key in out ? merge(out[key], value) : value;
    }
    return out;
  };
  const next = merge(rewards.settings, patch) as RewardsSettings;
  const order = next.earning.order as RewardsSettings["earning"]["order"] & {
    percent?: unknown;
  };
  if (typeof order.percent === "number") {
    order.coinsPerEuro = order.percent / 100;
  }
  delete order.percent;
  rewards.settings = next;
}

/** The rules as they were at start (`POST /__mock/reset`). */
export function resetRewards(): void {
  rewards.settings = structuredClone(DEFAULT_REWARDS_SETTINGS);
}

// --- The arithmetic (rewards.md 3), as the API's reward-rules.ts ------------

interface Redemption {
  requested: number | null;
  coins: number;
  amount: number;
  applied: boolean;
  reason: RewardsReason | null;
  maxCoins: number;
  maxAmount: number;
}

/**
 * What the coins take off this bill, and why not: the program is on, the
 * customer has coins that can be redeemed, the code and the goods allow
 * it, the caps, the minimum reward value. A coin takes one cent off, on
 * any order. `requested` 0 means nothing was chosen yet.
 */
export function redemptionOf(input: {
  goods: number;
  available: number;
  requested: number | null;
  codeApplied: boolean;
  settings: RewardsSettings;
}): Redemption {
  const { settings, goods, available, requested } = input;
  const rules = settings.redemption;
  const refused = (reason: RewardsReason): Redemption => ({
    requested,
    coins: 0,
    amount: 0,
    applied: false,
    reason,
    maxCoins: 0,
    maxAmount: 0,
  });
  if (!settings.enabled || !rules.enabled) return refused("disabled");
  if (available <= 0) return refused("no_coins");
  if (input.codeApplied && !rules.combinableWithDiscountCodes) {
    return refused("code_applied");
  }
  if (rules.minOrderValue && goods < rules.minOrderValue) {
    return refused("below_min_order");
  }
  if (rules.minCoins && available < rules.minCoins) {
    return refused("below_min_coins");
  }
  // The most the bill allows: the coins that can be redeemed, the cap in
  // coins, the cap in euros, and never more than the goods are worth.
  const cap = Math.min(goods, rules.maxDiscount ?? goods);
  const maxCoins = Math.max(
    0,
    Math.min(
      available,
      rules.maxCoinsPerOrder ?? available,
      Math.floor(cap / CENTS_PER_COIN),
    ),
  );
  const maxAmount = maxCoins * CENTS_PER_COIN;
  if (maxAmount <= 0) return refused("too_small");
  if (rules.minRedeemValue && maxAmount < rules.minRedeemValue) {
    return { ...refused("below_min_value"), maxCoins, maxAmount };
  }
  if (requested === 0) {
    return { ...refused("disabled"), reason: null, maxCoins, maxAmount };
  }
  if (requested !== null && requested > available) {
    return { ...refused("insufficient"), maxCoins, maxAmount };
  }
  const coins = requested === null ? maxCoins : Math.min(requested, maxCoins);
  const amount = coins * CENTS_PER_COIN;
  if (amount <= 0) return { ...refused("too_small"), maxCoins, maxAmount };
  if (rules.minRedeemValue && amount < rules.minRedeemValue) {
    return { ...refused("below_min_value"), maxCoins, maxAmount };
  }
  return {
    requested,
    coins,
    amount,
    applied: true,
    reason: null,
    maxCoins,
    maxAmount,
  };
}

function campaignActive(
  campaign: RewardsSettings["earning"]["campaign"],
  at: Date,
): boolean {
  if (!campaign.enabled || campaign.multiplier <= 0) return false;
  if (campaign.startsAt && new Date(campaign.startsAt) > at) return false;
  if (campaign.endsAt && new Date(campaign.endsAt) <= at) return false;
  return true;
}

/** Coins per euro paid at this moment: the reward, times the campaign. */
export function earningRateAt(settings: RewardsSettings, at: Date): number {
  const order = settings.earning.order;
  if (!settings.enabled || !order.enabled || order.coinsPerEuro <= 0) return 0;
  return campaignActive(settings.earning.campaign, at)
    ? order.coinsPerEuro * settings.earning.campaign.multiplier
    : order.coinsPerEuro;
}

/** Coins for a payment of `paid` cents at `rate` coins per euro, rounded. */
export function coinsAtRate(paid: number, rate: number): number {
  if (paid <= 0 || rate <= 0) return 0;
  const scaled = Math.round(rate * 10_000);
  return Math.round((paid * scaled) / 1_000_000);
}

/** The coins an order of this total would bring with its payment, as the rules stand now. */
export function coinsToEarn(total: number, now = new Date()): number {
  return coinsAtRate(total, earningRateAt(rewards.settings, now));
}

/**
 * The rules an order keeps from the moment it is placed (rewards.md 3):
 * its payment credits the coins by them, and every later correction counts
 * by them, whatever the settings say by then.
 */
export function coinTermsNow(
  now = new Date(),
): NonNullable<OrderRecord["coinTerms"]> {
  const { settings } = rewards;
  return {
    rate: earningRateAt(settings, now),
    pendingDays: PENDING_DAYS,
    validityDays: settings.expiry.enabled ? settings.expiry.validityDays : null,
  };
}

const daysAfter = (iso: string, days: number): string =>
  new Date(Date.parse(iso) + days * DAY_MS).toISOString();

/** The day coins credited at `at` expire by the validity of that day, or null. */
function validUntil(at: string): string | null {
  const { expiry } = rewards.settings;
  return expiry.enabled && expiry.validityDays > 0
    ? daysAfter(at, expiry.validityDays)
    : null;
}

// --- The ledger (rewards.md 4) ------------------------------------------------

/** The account of a customer, made on first use. */
export function accountOf(customerId: string): RewardAccountRecord {
  let account = db.rewardAccounts.get(customerId);
  if (!account) {
    account = {
      customerId,
      available: 0,
      pending: 0,
      reserved: 0,
      earned: 0,
      redeemed: 0,
      lastActivityAt: null,
    };
    db.rewardAccounts.set(customerId, account);
  }
  return account;
}

/** The credits of a customer that still hold coins. */
function creditsOf(customerId: string): RewardTransactionRecord[] {
  return db.rewardTransactions.filter(
    (row) => row.customerId === customerId && (row.remaining ?? 0) > 0,
  );
}

/** The order coins are spent in: those that expire first, coins without an expiry last. */
function byExpiry(
  a: RewardTransactionRecord,
  b: RewardTransactionRecord,
): number {
  const left = a.expiresAt ? Date.parse(a.expiresAt) : Infinity;
  const right = b.expiresAt ? Date.parse(b.expiresAt) : Infinity;
  return left - right || Date.parse(a.at) - Date.parse(b.at);
}

/**
 * Coins that became redeemable land on the balance. A balance that was
 * below zero is a debt, and the coins that arrive pay it first: what is
 * left of the credit is what the balance shows.
 */
function land(
  account: RewardAccountRecord,
  credit: RewardTransactionRecord,
): void {
  const coins = credit.remaining ?? 0;
  account.available += coins;
  if (account.available < coins) {
    credit.remaining = Math.max(0, account.available);
  }
}

/**
 * Takes `coins` out of the credits of a customer: out of `first` to begin
 * with (the credit of an order whose coins are taken back, pending or
 * not), then out of the redeemable ones, those that expire first. What no
 * credit holds comes off the coins from before 2026-12-30, or leaves the
 * balance below zero. Answers how many of them were pending and which
 * credits gave how many.
 */
function take(
  customerId: string,
  coins: number,
  first?: RewardTransactionRecord,
): { pending: number; lots: NonNullable<RewardTransactionRecord["lots"]> } {
  let left = coins;
  let pending = 0;
  const lots: NonNullable<RewardTransactionRecord["lots"]> = [];
  const from = (credit: RewardTransactionRecord) => {
    const part = Math.min(left, credit.remaining ?? 0);
    if (part <= 0) return;
    credit.remaining = (credit.remaining ?? 0) - part;
    left -= part;
    if (credit.pending) pending += part;
    else {
      lots.push({
        id: credit.id,
        coins: part,
        expiresAt: credit.expiresAt ?? null,
      });
    }
  };
  if (first) from(first);
  const redeemable = creditsOf(customerId)
    .filter((credit) => !credit.pending)
    .sort(byExpiry);
  for (const credit of redeemable) {
    if (left <= 0) break;
    from(credit);
  }
  return { pending, lots };
}

interface Movement {
  customerId: string;
  type: RewardTransactionType;
  coins: number;
  key: string;
  orderNumber?: string | null;
  reference?: string | null;
  rate?: number | null;
  reason?: string | null;
  note?: string | null;
  at?: string;
  /** Of coins that are given: the day they can be redeemed; left out: at once. */
  availableAt?: string | null;
  /** Of coins that are given: the day they expire; left out: by the validity of today. */
  expiresAt?: string | null;
  /** Of coins that are taken: the credit they are taken from first. */
  first?: RewardTransactionRecord;
}

/**
 * Writes one movement and changes the account with it. Coins that are
 * given make a credit with its dates; coins that are taken come out of the
 * credits. A key that exists means the movement was made before: nothing
 * happens and null is answered.
 */
export function move(movement: Movement): RewardTransactionRecord | null {
  if (db.rewardTransactions.some((row) => row.key === movement.key)) {
    return null;
  }
  const at = movement.at ?? new Date().toISOString();
  const row: RewardTransactionRecord = {
    id: `66fc${randomBytes(10).toString("hex")}`,
    customerId: movement.customerId,
    type: movement.type,
    coins: movement.coins,
    state: "done",
    key: movement.key,
    orderNumber: movement.orderNumber ?? null,
    reference: movement.reference ?? null,
    rate: movement.rate ?? null,
    reason: movement.reason ?? null,
    note: movement.note ?? null,
    at,
  };
  const account = accountOf(movement.customerId);
  if (movement.coins > 0) {
    row.availableAt = movement.availableAt ?? null;
    row.pending =
      row.availableAt !== null && Date.parse(row.availableAt) > Date.now();
    row.expiresAt =
      movement.expiresAt === undefined ? validUntil(at) : movement.expiresAt;
    row.remaining = movement.coins;
    if (row.pending) account.pending += movement.coins;
    else land(account, row);
    if (movement.type !== "redeem_return") account.earned += movement.coins;
  } else if (movement.coins < 0) {
    const taken = take(movement.customerId, -movement.coins, movement.first);
    account.pending -= taken.pending;
    account.available -= -movement.coins - taken.pending;
    if (movement.type === "redeem") row.lots = taken.lots;
  }
  db.rewardTransactions.push(row);
  account.lastActivityAt = at;
  return row;
}

/**
 * What is due (rewards.md 3): pending coins whose day has come can be
 * redeemed, and coins whose validity ran out expire with a row per
 * credit. The API does this whenever an account is read, and once a day.
 */
export function settleCoins(customerId: string, now = new Date()): void {
  const account = accountOf(customerId);
  const moment = now.getTime();
  // Every credit whose day has come, also one whose coins were all taken
  // back meanwhile: it stops being pending and brings nothing.
  for (const credit of db.rewardTransactions) {
    if (
      credit.customerId === customerId &&
      credit.pending &&
      (!credit.availableAt || Date.parse(credit.availableAt) <= moment)
    ) {
      credit.pending = false;
      account.pending -= credit.remaining ?? 0;
      land(account, credit);
    }
  }
  for (const credit of creditsOf(customerId)) {
    if (
      credit.pending ||
      !credit.expiresAt ||
      Date.parse(credit.expiresAt) > moment
    ) {
      continue;
    }
    move({
      customerId,
      type: "expiry",
      coins: -(credit.remaining ?? 0),
      key: `expiry:${credit.id}:${moment}`,
      orderNumber: credit.orderNumber,
      reference: credit.type,
      first: credit,
      at: now.toISOString(),
    });
  }
}

/** Takes back what a row gave, once: out of that credit first. */
function reverseKey(key: string, reversalKey: string): void {
  const given = db.rewardTransactions.find((row) => row.key === key);
  if (!given || given.coins <= 0) return;
  move({
    customerId: given.customerId,
    type: "reversal",
    coins: -given.coins,
    key: reversalKey,
    orderNumber: given.orderNumber,
    reference: given.reference,
    first: given,
  });
}

// --- Earning ------------------------------------------------------------------

/**
 * The welcome coins of a verified sign-up, once per email address even
 * after the account was closed and made again; they can be redeemed at
 * once. Answers the coins given, 0 when the rule is off or the address
 * had them before.
 */
export function grantWelcome(customer: CustomerRecord): number {
  const { settings } = rewards;
  const rule = settings.earning.welcome;
  if (!settings.enabled || !rule.enabled || rule.coins <= 0) return 0;
  const hash = createHash("sha256")
    .update(`welcome:${customer.email.toLowerCase()}`)
    .digest("hex")
    .slice(0, 32);
  const row = move({
    customerId: customer.id,
    type: "welcome",
    coins: rule.coins,
    key: `welcome:${hash}`,
  });
  return row ? row.coins : 0;
}

/**
 * The order was paid: it earns coins on what was paid, delivery included,
 * by the rules it was placed with, once. The coins are pending for the
 * days of those rules and valid for their validity from today.
 */
export function earnOnPayment(order: OrderRecord, at = new Date()): void {
  const terms = order.coinTerms;
  if (!terms) return;
  const coins = coinsAtRate(order.totals.total, terms.rate);
  if (coins <= 0) return;
  const credited = at.toISOString();
  move({
    customerId: order.customerId,
    type: "order",
    coins,
    key: `order:${order.orderNumber}`,
    orderNumber: order.orderNumber,
    rate: terms.rate,
    at: credited,
    availableAt: daysAfter(credited, terms.pendingDays),
    expiresAt:
      terms.validityDays === null
        ? null
        : daysAfter(credited, terms.validityDays),
  });
}

/** The admin published a review: coins for the reviewer, once per review. */
export function grantReview(review: ReviewRecord): void {
  const { settings } = rewards;
  const rule = settings.earning.review;
  if (!settings.enabled || !rule.enabled || rule.coins <= 0) return;
  move({
    customerId: review.customerId,
    type: "review",
    coins: rule.coins,
    key: `review:${review.id}`,
    orderNumber: review.orderNumber,
    reference: review.id,
  });
}

/** The review was rejected or deleted afterwards: its coins come back. */
export function revokeReview(review: ReviewRecord): void {
  reverseKey(`review:${review.id}`, `reversal:review:${review.id}`);
}

/**
 * By hand, by the admin (a test control here). Coins given can be
 * redeemed at once and expire by the validity of today; coins taken come
 * out of the credits that expire first.
 */
export function adjust(
  customer: CustomerRecord,
  coins: number,
  reason: "goodwill" | "correction" | "misuse" | "other",
  note: string | null,
): RewardTransactionRecord | null {
  return move({
    customerId: customer.id,
    type: "adjustment",
    coins,
    key: `adjustment:${randomBytes(6).toString("hex")}`,
    reason,
    note,
  });
}

/**
 * A test control: coins from before 2026-12-30. They are part of the
 * balance and no credit: they can be redeemed, do not expire, and the
 * account lists them as one entry without dates.
 */
export function grantEarlier(customer: CustomerRecord, coins: number): void {
  if (coins <= 0) return;
  const at = new Date().toISOString();
  db.rewardTransactions.push({
    id: `66fc${randomBytes(10).toString("hex")}`,
    customerId: customer.id,
    type: "adjustment",
    coins,
    state: "done",
    key: `earlier:${randomBytes(6).toString("hex")}`,
    orderNumber: null,
    reference: null,
    rate: null,
    reason: "correction",
    note: null,
    at,
  });
  const account = accountOf(customer.id);
  account.available += coins;
  account.earned += coins;
  account.lastActivityAt = at;
}

/**
 * A test control: time passes. Every date of the customer's coins moves
 * `days` days into the past, so that the next look at the account finds
 * pending coins redeemable and old coins expired.
 */
export function ageCoins(customer: CustomerRecord, days: number): void {
  const earlier = (iso: string) => daysAfter(iso, -days);
  for (const row of db.rewardTransactions) {
    if (row.customerId !== customer.id) continue;
    backdate(row, days);
  }
  const account = accountOf(customer.id);
  if (account.lastActivityAt) {
    account.lastActivityAt = earlier(account.lastActivityAt);
  }
}

/** Moves the dates of one row `days` days into the past (the demo account's history). */
export function backdate(row: RewardTransactionRecord, days: number): void {
  row.at = daysAfter(row.at, -days);
  if (row.availableAt) row.availableAt = daysAfter(row.availableAt, -days);
  if (row.expiresAt) row.expiresAt = daysAfter(row.expiresAt, -days);
  for (const lot of row.lots ?? []) {
    if (lot.expiresAt) lot.expiresAt = daysAfter(lot.expiresAt, -days);
  }
}

// --- Redeeming on the bill (rewards.md 3 and 5) -------------------------------

/**
 * The coins on a customer's bill: the coins that can be redeemed now with
 * their value, what the chosen coins take off, or why not, and the most
 * this cart allows. The discount is spread over the orderable lines in
 * proportion to their value (after the code), the cents that rounding
 * leaves going to the lines with the largest remainders. `lineTotal` and
 * the VAT of the lines are changed in place, like the discount code does
 * it. `earn` is filled in by the bill once its total is known: an order
 * earns on what is paid, delivery included.
 */
export function redeemOnBill(
  customer: Pick<CustomerRecord, "id" | "rewardCoins">,
  lines: BillLine[],
  codeApplied: boolean,
  now = new Date(),
): BillRewards {
  const { settings } = rewards;
  settleCoins(customer.id, now);
  const orderable = lines.filter((line) => line.issue === null);
  const goods = orderable.reduce((sum, line) => sum + line.lineTotal, 0);
  const requested =
    customer.rewardCoins === null ? 0 : customer.rewardCoins.requested;
  const available = Math.max(0, accountOf(customer.id).available);
  const redemption = redemptionOf({
    goods,
    available,
    requested,
    codeApplied,
    settings,
  });
  if (redemption.applied && redemption.amount > 0 && goods > 0) {
    const remainders: { line: BillLine; remainder: number }[] = [];
    let given = 0;
    for (const line of orderable) {
      const exact = (redemption.amount * line.lineTotal) / goods;
      const share = Math.floor(exact);
      line.rewardAmount = share;
      remainders.push({ line, remainder: exact - share });
      given += share;
    }
    remainders.sort((a, b) => b.remainder - a.remainder);
    for (
      let left = redemption.amount - given, i = 0;
      left > 0;
      left -= 1, i += 1
    ) {
      remainders[i % remainders.length].line.rewardAmount! += 1;
    }
    for (const line of orderable) line.lineTotal -= line.rewardAmount ?? 0;
  }
  return {
    ...redemption,
    available,
    availableAmount: available * CENTS_PER_COIN,
    earn: 0,
  };
}

/** `400 REWARDS_NOT_APPLICABLE` with the reason, as the API answers it. */
export function notApplicable(
  reason: RewardsReason,
  status: 400 | 409 = 400,
): HttpError {
  return new HttpError(
    status,
    "REWARDS_NOT_APPLICABLE",
    REDEMPTION_MESSAGES[reason],
    { reason },
  );
}

const REDEMPTION_MESSAGES: Record<RewardsReason, string> = {
  disabled: "Coins cannot be redeemed at the moment.",
  no_coins: "You have no coins to redeem.",
  below_min_coins: "You do not have enough coins to redeem yet.",
  below_min_order: "The goods in the cart are worth less than coins require.",
  below_min_value: "Your coins are not worth enough yet to be redeemed.",
  code_applied: "Coins cannot be combined with a discount code.",
  too_small: "These coins would take nothing off this order.",
  insufficient: "You do not have that many coins.",
};

// --- The order's life -----------------------------------------------------------

const redeemRowOf = (order: OrderRecord) =>
  db.rewardTransactions.find(
    (entry) => entry.key === `redeem:${order.orderNumber}`,
  );

/** The order is made: the coins are held for it (balance − coins). */
export function reserveCoins(order: OrderRecord): void {
  if (!order.rewards || order.rewards.coins <= 0) return;
  const account = accountOf(order.customerId);
  const coins = order.rewards.coins;
  const row = move({
    customerId: order.customerId,
    type: "redeem",
    coins: -coins,
    key: `redeem:${order.orderNumber}`,
    orderNumber: order.orderNumber,
  });
  if (row) row.state = "reserved";
  account.reserved += coins;
}

/** The order was paid: the coins are spent. */
export function spendCoins(order: OrderRecord): void {
  if (order.rewards?.state !== "reserved") return;
  const account = accountOf(order.customerId);
  const coins = order.rewards.coins;
  account.reserved = Math.max(0, account.reserved - coins);
  account.redeemed += coins;
  account.lastActivityAt = new Date().toISOString();
  const row = redeemRowOf(order);
  if (row) row.state = "spent";
  order.rewards.state = "used";
}

/**
 * The order was never paid and is given up: the coins go back to the
 * credits they came from. A credit whose day has passed meanwhile expires
 * with the next look at the account.
 */
export function releaseCoins(order: OrderRecord): void {
  if (order.rewards?.state !== "reserved") return;
  const account = accountOf(order.customerId);
  const coins = order.rewards.coins;
  account.reserved = Math.max(0, account.reserved - coins);
  account.available += coins;
  const row = redeemRowOf(order);
  if (row) {
    for (const lot of row.lots ?? []) {
      const credit = db.rewardTransactions.find((entry) => entry.id === lot.id);
      if (credit) credit.remaining = (credit.remaining ?? 0) + lot.coins;
    }
    row.state = "released";
  }
  order.rewards.state = "released";
}

/** The coins of an order that are spent and have not come back. */
function coinsOut(order: OrderRecord): number {
  return Math.max(
    0,
    db.rewardTransactions
      .filter(
        (row) =>
          row.orderNumber === order.orderNumber &&
          (row.type === "redeem" || row.type === "redeem_return"),
      )
      .reduce((sum, row) => sum - row.coins, 0),
  );
}

/**
 * Until when coins that come back from an order are valid: the latest day
 * the spent coins would have expired; for good when coins without an
 * expiry were among them; the validity of today when that day has passed,
 * so a refund never takes away coins that were spent in time.
 */
function returnedUntil(order: OrderRecord, now: string): string | null {
  const row = redeemRowOf(order);
  const lots = row?.lots ?? [];
  const fromCredits = lots.reduce((sum, lot) => sum + lot.coins, 0);
  if (
    !row ||
    fromCredits < -row.coins ||
    lots.some((lot) => lot.expiresAt === null)
  ) {
    return null;
  }
  const latest = Math.max(...lots.map((lot) => Date.parse(lot.expiresAt!)));
  return latest > Date.parse(now)
    ? new Date(latest).toISOString()
    : validUntil(now);
}

/** What the order earned and still has: its credit, less what was taken back. */
function earnedLeft(order: OrderRecord): {
  credit: RewardTransactionRecord;
  coins: number;
} | null {
  const credit = db.rewardTransactions.find(
    (row) => row.key === `order:${order.orderNumber}`,
  );
  if (!credit) return null;
  const reversed = db.rewardTransactions
    .filter(
      (row) =>
        row.type === "reversal" &&
        row.key.startsWith(`reversal:order:${order.orderNumber}:`),
    )
    .reduce((sum, row) => sum - row.coins, 0);
  return { credit, coins: credit.coins - reversed };
}

/**
 * An amount was refunded after the payment (a return completed): the
 * share of the coin discount on the credited goods comes back
 * (`redeem_return`), and the coins the order earned shrink to what is
 * still paid, at the reward the order was placed with (`reversal`), each
 * once per credit (rewards.md 3).
 */
export function creditCoins(
  order: OrderRecord,
  unusedCents: number,
  reference: string,
  finalTotals?: { total: number },
): void {
  const now = new Date().toISOString();
  if (order.rewards && order.rewards.state === "used" && unusedCents > 0) {
    const back = Math.min(
      coinsOut(order),
      Math.round((order.rewards.coins * unusedCents) / order.rewards.amount),
    );
    if (back > 0) {
      move({
        customerId: order.customerId,
        type: "redeem_return",
        coins: back,
        key: `redeem_return:${order.orderNumber}:${reference}`,
        orderNumber: order.orderNumber,
        reference,
        at: now,
        expiresAt: returnedUntil(order, now),
      });
    }
  }
  const earned = earnedLeft(order);
  if (earned && finalTotals) {
    const target = coinsAtRate(finalTotals.total, earned.credit.rate ?? 0);
    const takeBack = earned.coins - target;
    if (takeBack > 0) {
      move({
        customerId: order.customerId,
        type: "reversal",
        coins: -takeBack,
        key: `reversal:order:${order.orderNumber}:${reference}`,
        orderNumber: order.orderNumber,
        reference,
        rate: earned.credit.rate,
        first: earned.credit,
        at: now,
      });
    }
  }
}

/**
 * A paid order was cancelled and refunded in full: every coin that was
 * spent on it and has not come back yet returns, and every coin it earned
 * is taken back (rewards.md 3, "Cancellation").
 */
export function refundCoins(order: OrderRecord): void {
  const now = new Date().toISOString();
  if (order.rewards?.state === "used") {
    const back = coinsOut(order);
    if (back > 0) {
      move({
        customerId: order.customerId,
        type: "redeem_return",
        coins: back,
        key: `redeem_return:${order.orderNumber}:cancel`,
        orderNumber: order.orderNumber,
        reference: "cancel",
        at: now,
        expiresAt: returnedUntil(order, now),
      });
    }
  }
  const earned = earnedLeft(order);
  if (earned && earned.coins > 0) {
    move({
      customerId: order.customerId,
      type: "reversal",
      coins: -earned.coins,
      key: `reversal:order:${order.orderNumber}:cancel`,
      orderNumber: order.orderNumber,
      reference: "cancel",
      rate: earned.credit.rate,
      first: earned.credit,
      at: now,
    });
  }
}

// --- Views (rewards.md 5) ---------------------------------------------------------

export function programView(
  settings = rewards.settings,
  now = new Date(),
): RewardsProgram {
  const { earning, redemption, expiry } = settings;
  const campaign = earning.campaign;
  const rate = earningRateAt(settings, now);
  return {
    enabled: settings.enabled,
    earning: {
      order: earning.order.enabled
        ? {
            coinsPerEuro: earning.order.coinsPerEuro,
            percent: Math.round(earning.order.coinsPerEuro * 10_000) / 100,
            pendingDays: PENDING_DAYS,
          }
        : null,
      welcome: earning.welcome.enabled ? earning.welcome.coins : null,
      referral: {
        inviter: earning.referral.inviter.enabled
          ? earning.referral.inviter.coins
          : null,
        invitee: earning.referral.invitee.enabled
          ? earning.referral.invitee.coins
          : null,
      },
      review: earning.review.enabled ? earning.review.coins : null,
      campaign:
        campaign.enabled && rate > 0
          ? {
              name: campaign.name,
              multiplier: campaign.multiplier,
              startsAt: campaign.startsAt,
              endsAt: campaign.endsAt,
              active: rate !== earning.order.coinsPerEuro,
            }
          : null,
    },
    redemption: redemption.enabled
      ? {
          centsPerCoin: CENTS_PER_COIN,
          percentPerCoin: null,
          minCoins: redemption.minCoins,
          minRedeemValue: redemption.minRedeemValue,
          minOrderValue: redemption.minOrderValue,
          maxCoinsPerOrder: redemption.maxCoinsPerOrder,
          maxDiscount: redemption.maxDiscount,
          combinableWithDiscountCodes: redemption.combinableWithDiscountCodes,
        }
      : null,
    expiry: expiry.enabled ? { validityDays: expiry.validityDays } : null,
  };
}

function creditView(credit: RewardTransactionRecord): RewardsCredit {
  const coins = credit.remaining ?? 0;
  return {
    id: credit.id,
    type: credit.type,
    orderNumber: credit.orderNumber,
    coins,
    amount: coins * CENTS_PER_COIN,
    creditedAt: credit.at,
    availableAt: credit.availableAt ?? null,
    expiresAt: credit.expiresAt ?? null,
    state: credit.pending ? "pending" : "available",
  };
}

function accountView(account: RewardAccountRecord): RewardsAccount {
  const credits = creditsOf(account.customerId);
  const waiting = credits
    .filter((credit) => credit.pending)
    .sort(
      (a, b) =>
        Date.parse(a.availableAt ?? a.at) - Date.parse(b.availableAt ?? b.at),
    );
  const redeemable = credits.filter((credit) => !credit.pending).sort(byExpiry);
  const available = Math.max(0, account.available);
  // Coins that no credit holds are the ones from before 2026-12-30: one
  // entry without `id`, `type` and dates.
  const earlier =
    available -
    redeemable.reduce((sum, credit) => sum + (credit.remaining ?? 0), 0);
  // The next day on which coins expire, and how many do that day.
  const next = credits
    .filter((credit) => credit.expiresAt)
    .sort(byExpiry)[0]?.expiresAt;
  const expiring = next
    ? credits
        .filter(
          (credit) => credit.expiresAt?.slice(0, 10) === next.slice(0, 10),
        )
        .reduce((sum, credit) => sum + (credit.remaining ?? 0), 0)
    : 0;
  return {
    available,
    availableAmount: available * CENTS_PER_COIN,
    balance: account.available,
    pending: account.pending,
    pendingAmount: account.pending * CENTS_PER_COIN,
    reserved: account.reserved,
    earnedTotal: account.earned,
    redeemedTotal: account.redeemed,
    lastActivityAt: account.lastActivityAt,
    nextAvailableAt: waiting[0]?.availableAt ?? null,
    expiresAt: next ?? null,
    expiringCoins: expiring,
    coins: [
      ...waiting.map(creditView),
      ...redeemable.map(creditView),
      ...(earlier > 0
        ? [
            {
              orderNumber: null,
              coins: earlier,
              amount: earlier * CENTS_PER_COIN,
              state: "available" as const,
            },
          ]
        : []),
    ],
  };
}

/** `GET /v1/store/me/rewards`. */
export function myRewards(customer: CustomerRecord): MyRewards {
  const { settings } = rewards;
  settleCoins(customer.id);
  const account = accountOf(customer.id);
  const rules = settings.redemption;
  const reason =
    !settings.enabled || !rules.enabled
      ? "disabled"
      : account.available <= 0
        ? "no_coins"
        : rules.minCoins && account.available < rules.minCoins
          ? "below_min_coins"
          : null;
  return {
    account: accountView(account),
    canRedeem: reason === null,
    reason,
    program: programView(settings),
  };
}

/** `GET /v1/store/me/overview`: the tile. */
export function overviewRewards(customer: CustomerRecord) {
  settleCoins(customer.id);
  return {
    enabled: rewards.settings.enabled,
    available: Math.max(0, accountOf(customer.id).available),
  };
}

function transactionView(row: RewardTransactionRecord): RewardTransaction {
  const gave = row.coins > 0;
  return {
    id: row.id,
    type: row.type,
    coins: row.coins,
    state: row.state,
    orderNumber: row.orderNumber,
    reference: row.reference,
    reason: row.reason,
    // Set on rows that gave coins (rewards.md 5).
    availableAt: gave ? (row.availableAt ?? null) : null,
    expiresAt: gave ? (row.expiresAt ?? null) : null,
    pending: gave ? (row.pending ?? false) : false,
    at: row.at,
  };
}

/**
 * `GET /v1/store/me/rewards/transactions`: newest first; the coins of
 * orders that were given up are left out.
 */
export function historyOf(
  customer: CustomerRecord,
  page: number,
  limit: number,
): Page<RewardTransaction> {
  settleCoins(customer.id);
  // Newest first; two movements of the same millisecond (a return and its
  // reversal) keep the order they were written in, the later one first.
  const rows = db.rewardTransactions
    .map((row, index) => ({ row, index }))
    .filter(
      ({ row }) => row.customerId === customer.id && row.state !== "released",
    )
    .sort(
      (a, b) =>
        Date.parse(b.row.at) - Date.parse(a.row.at) || b.index - a.index,
    )
    .map(({ row }) => row);
  const start = (page - 1) * limit;
  return {
    items: rows.slice(start, start + limit).map(transactionView),
    page,
    limit,
    total: rows.length,
    totalPages: Math.max(1, Math.ceil(rows.length / limit)),
  };
}

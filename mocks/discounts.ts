// Discount codes on the checkout page (docs/reference/backend/
// discount-codes.md, sections 1 to 3 and 5): the rules of a code, who it is
// for and how a guest proves an email address (2.2 and 5.1), the
// proportional split over the lines, and the uses that are reserved at
// checkout, counted at payment and released when an order is given up.

import { randomBytes, randomInt } from "node:crypto";
import type {
  BillDiscount,
  BillLine,
  DiscountEmailCodeRequested,
  DiscountEmailConfirmed,
  DiscountReason,
} from "../src/lib/api/types.ts";
import { categories, products } from "./data/catalogue.ts";
import { discounts, type DiscountRecord } from "./data/discounts.ts";
import { HttpError, emailOf, objectBody, validationFailed } from "./errors.ts";
import { db, type Locale, type OrderRecord } from "./state.ts";

/**
 * Why a code cannot be applied, in both languages of the shop, word for
 * word as the API has them (`REFUSAL_MESSAGES` and `REFUSAL_MESSAGES_DE` of
 * its `discount-rules.ts`): `discount.message` of the bill, and
 * `details.messages` of `DISCOUNT_NOT_APPLICABLE`.
 */
export const REFUSAL_MESSAGES: Record<
  DiscountReason,
  Record<Locale, string>
> = {
  not_found: {
    en: "This code does not exist.",
    de: "Diesen Code gibt es nicht.",
  },
  inactive: {
    en: "This code is no longer valid.",
    de: "Dieser Code ist nicht mehr gültig.",
  },
  not_started: {
    en: "This code is not valid yet.",
    de: "Dieser Code ist noch nicht gültig.",
  },
  expired: {
    en: "This code has expired.",
    de: "Dieser Code ist abgelaufen.",
  },
  exhausted: {
    en: "This code has been used up.",
    de: "Dieser Code ist aufgebraucht.",
  },
  already_used: {
    en: "This code can be used once per customer, and you have used it.",
    de: "Dieser Code kann einmal pro Kunde eingelöst werden, und Sie haben ihn bereits eingelöst.",
  },
  below_minimum: {
    en: "The goods in the cart are worth less than this code requires.",
    de: "Der Warenwert im Warenkorb liegt unter dem Mindestbestellwert für diesen Code.",
  },
  nothing_eligible: {
    en: "This code does not apply to products that are on sale already.",
    de: "Dieser Code gilt nicht für Produkte, die bereits reduziert sind.",
  },
  no_matching_products: {
    en: "This code is not valid for the products in your cart.",
    de: "Dieser Code gilt nicht für die Produkte in Ihrem Warenkorb.",
  },
  sign_in_required: {
    en: "This code is for customers with an account. Please sign in to use it.",
    de: "Dieser Code gilt für Kundinnen und Kunden mit Konto. Bitte melden Sie sich an, um ihn einzulösen.",
  },
  email_required: {
    en: "This code is for certain email addresses. Please enter your email address first.",
    de: "Dieser Code gilt für bestimmte E-Mail-Adressen. Bitte geben Sie zuerst Ihre E-Mail-Adresse ein.",
  },
  email_verification_required: {
    en: "This code is for certain email addresses. Please confirm your email address to use it.",
    de: "Dieser Code gilt für bestimmte E-Mail-Adressen. Bitte bestätigen Sie Ihre E-Mail-Adresse, um ihn einzulösen.",
  },
  email_not_eligible: {
    en: "This code is not valid for your email address.",
    de: "Dieser Code gilt nicht für Ihre E-Mail-Adresse.",
  },
};

/**
 * What a cart lacks for the minimum of a code (section 5, since
 * 2026-12-29), in cents: the goods value the code requires, and what the
 * goods in the cart are short of it.
 */
export interface MinimumGap {
  minOrderValue: number;
  missingAmount: number;
}

/**
 * The text for `below_minimum` with the amount to add, as the API formats
 * it: "€10.50" in English, "10,50 €" with a non-breaking space in German.
 */
export function belowMinimumMessages(
  missingAmount: number,
): Record<Locale, string> {
  const amount = (missingAmount / 100).toFixed(2);
  return {
    en: `Add €${amount} more to your cart to use this discount code.`,
    de: `Legen Sie noch Artikel im Wert von ${amount.replace(".", ",")}\u00a0€ in den Warenkorb, um diesen Rabattcode zu nutzen.`,
  };
}

/** The texts of a refusal: with the amount where the cart is under the minimum. */
function messagesOf(
  reason: DiscountReason,
  gap: MinimumGap | null,
): Record<Locale, string> {
  return reason === "below_minimum" && gap
    ? belowMinimumMessages(gap.missingAmount)
    : REFUSAL_MESSAGES[reason];
}

/**
 * `details` of `DISCOUNT_NOT_APPLICABLE` (section 7); for `below_minimum`
 * with the two figures of the gap.
 */
export function refusalDetails(
  code: string,
  reason: DiscountReason,
  gap: MinimumGap | null = null,
) {
  return {
    code,
    reason,
    messages: messagesOf(reason, gap),
    ...(reason === "below_minimum" && gap),
  };
}

/** `400` on applying a code, `409` at checkout; the message is the English text. */
export function discountRefused(
  status: 400 | 409,
  code: string,
  reason: DiscountReason,
  gap: MinimumGap | null = null,
): HttpError {
  return new HttpError(
    status,
    "DISCOUNT_NOT_APPLICABLE",
    messagesOf(reason, gap).en,
    refusalDetails(code, reason, gap),
  );
}

/**
 * Who asks for a code: a customer of the mock, or for a visitor's preview
 * and a guest's order the address of the body and the proof that it was
 * confirmed (section 5.1).
 */
export interface DiscountCustomer {
  id: string;
  kind?: "registered" | "guest";
  email?: string | null;
  discountEmailToken?: string | null;
}

export function findDiscount(code: string): DiscountRecord | undefined {
  const wanted = code.trim().toUpperCase();
  return discounts.find((record) => record.code === wanted);
}

/** The derived state of a code, in the order the documentation gives (section 2). */
export function stateOf(
  record: DiscountRecord,
  now = Date.now(),
): "inactive" | "scheduled" | "expired" | "exhausted" | "active" {
  if (!record.isActive) return "inactive";
  if (record.startsAt && Date.parse(record.startsAt) > now) return "scheduled";
  if (record.expiresAt && Date.parse(record.expiresAt) <= now) return "expired";
  if (
    record.maxUses !== null &&
    record.usedCount + record.reservedCount >= record.maxUses
  ) {
    return "exhausted";
  }
  return "active";
}

/** Orderable lines, before any share is taken off. */
function orderableLines(lines: BillLine[]): BillLine[] {
  return lines.filter((line) => line.issue === null);
}

const productOfVariant = new Map(
  products.flatMap((p) => p.variants.map((v) => [v.id, p] as const)),
);
const categoryOfSlug = (slug: string) =>
  categories.find((c) => c.slug.en === slug);

/** The category of a product and every category above it, by id. */
function categoryChain(categoryId: string): string[] {
  const chain: string[] = [];
  let current = categories.find((c) => c.id === categoryId);
  while (current) {
    chain.push(current.id);
    const parentId = current.parentId;
    current = parentId ? categories.find((c) => c.id === parentId) : undefined;
  }
  return chain;
}

/**
 * The lines of the products a code is for (section 2.1): every line of a
 * code without a scope; else those of its categories (a category includes
 * the ones under it) and of its brands, both where both are named.
 */
function scopeLines(record: DiscountRecord, lines: BillLine[]): BillLine[] {
  if (record.categorySlugs.length === 0 && record.brands.length === 0) {
    return lines;
  }
  const wanted = record.categorySlugs.map((slug) => categoryOfSlug(slug)?.id);
  return lines.filter((line) => {
    const product = productOfVariant.get(line.variantId);
    if (!product) return false;
    const inCategory =
      wanted.length === 0 ||
      categoryChain(product.categoryId).some((id) => wanted.includes(id));
    const ofBrand =
      record.brands.length === 0 ||
      (product.brand !== null && record.brands.includes(product.brand));
    return inCategory && ofBrand;
  });
}

/**
 * The lines a code applies to: the orderable ones of its scope, or of
 * those the ones not reduced (by a sale price or an automatic discount).
 */
function eligibleLines(record: DiscountRecord, lines: BillLine[]): BillLine[] {
  return scopeLines(record, orderableLines(lines)).filter(
    (line) =>
      record.appliesToSaleItems ||
      line.product === null ||
      line.unitPrice >= line.product.pricing.regularPrice,
  );
}

/** The goods a line is worth before the discount. */
const goodsOf = (line: BillLine) => line.lineTotal + line.discountAmount;

/**
 * Why a code cannot be applied to these lines for this customer, or `null`
 * when it can. The checks run in the order of the documented reasons.
 */
export function checkDiscount(
  record: DiscountRecord,
  lines: BillLine[],
  customer: DiscountCustomer,
): DiscountReason | null {
  switch (stateOf(record)) {
    case "inactive":
      return "inactive";
    case "scheduled":
      return "not_started";
    case "expired":
      return "expired";
    case "exhausted":
      return "exhausted";
  }
  // Who the customer is comes after the state of the code and before
  // everything about the cart (section 2.2, "Order of the checks").
  const notFor = notEligible(record, customer);
  if (notFor) return notFor;
  if (record.oncePerCustomer) {
    const paidWithIt = [...db.orders.values()].some(
      (order) =>
        order.customerId === customer.id &&
        order.discount?.code === record.code &&
        order.discount.state === "used",
    );
    if (paidWithIt) return "already_used";
  }
  if (minimumGapOf(record, lines)) return "below_minimum";
  // Free delivery is for the order, whatever is in it.
  if (record.type === "free_delivery") return null;
  if (eligibleLines(record, lines).length > 0) return null;
  // Nothing of its categories and brands in the cart; or only products
  // that are on sale, which the code leaves out.
  const orderable = orderableLines(lines);
  return orderable.length > 0 && scopeLines(record, orderable).length === 0
    ? "no_matching_products"
    : "nothing_eligible";
}

/**
 * What the cart lacks for the minimum of the code, or `null` when the
 * code has none or the cart reaches it: the goods of all lines that can be
 * ordered, before the discount, delivery not counted (section 2). The
 * figure the refusal `below_minimum` rests on.
 */
export function minimumGapOf(
  record: DiscountRecord,
  lines: BillLine[],
): MinimumGap | null {
  if (record.minOrderValue === null) return null;
  const goods = orderableLines(lines).reduce(
    (sum, line) => sum + goodsOf(line),
    0,
  );
  return goods < record.minOrderValue
    ? {
        minOrderValue: record.minOrderValue,
        missingAmount: record.minOrderValue - goods,
      }
    : null;
}

/** The gap a bill names for its code, for the refusal at checkout. */
export function gapOnBill(discount: BillDiscount): MinimumGap | null {
  const { minOrderValue, missingAmount } = discount;
  return minOrderValue != null && missingAmount != null
    ? { minOrderValue, missingAmount }
    : null;
}

/**
 * Whether the code is for this customer (section 2.2): everybody; somebody
 * with an account who is signed in; or the people behind some addresses.
 * An account uses its own address, which the sign-up proved. Anybody else
 * gives an address and proves it with the token of section 5.1; whether
 * the address is on the code is told only once it is proven.
 */
function notEligible(
  record: DiscountRecord,
  customer: DiscountCustomer,
): DiscountReason | null {
  if (record.customerEligibility === "all") return null;
  const registered = customer.kind === "registered";
  if (record.customerEligibility === "registered") {
    return registered ? null : "sign_in_required";
  }
  const email = customer.email?.trim().toLowerCase() ?? "";
  if (!registered) {
    if (email === "") return "email_required";
    if (!isEmailProven(email, customer.discountEmailToken)) {
      return "email_verification_required";
    }
  }
  return record.eligibleEmails.includes(email) ? null : "email_not_eligible";
}

// --- A guest proves an email address (section 5.1) ----------------------------

const EMAIL_CODE_TTL_MINUTES = 15;
const EMAIL_CODE_RESEND_AFTER_SECONDS = 60;
/** Codes to one address while one is alive, and wrong guesses per code. */
const EMAIL_CODE_MAX_SENDS = 5;
const EMAIL_CODE_MAX_ATTEMPTS = 5;
const EMAIL_PROOF_TTL_MINUTES = 120;
/** The shape of a token, as the API checks it before it looks at it. */
const EMAIL_TOKEN = /^[a-z0-9]{6,12}\.[A-Za-z0-9_-]{43}$/;

interface EmailCodeRecord {
  /** Kept as typed: this is a mock, and the tests read it (`GET /__mock/tokens`). */
  code: string;
  expiresAt: number;
  lastSentAt: number;
  sends: number;
  attempts: number;
}

/** The code that waits to be typed in, one per address. */
const emailCodes = new Map<string, EmailCodeRecord>();
/** The proofs that were given out, by token. */
const emailProofs = new Map<string, { email: string; expiresAt: number }>();

/** A new code for the address, or `null` when none may be sent now. */
function issueEmailCode(email: string, now: number): string | null {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const fresh = {
    code,
    expiresAt: now + EMAIL_CODE_TTL_MINUTES * 60_000,
    lastSentAt: now,
    attempts: 0,
  };
  const waits = emailCodes.get(email);
  if (waits && waits.expiresAt > now) {
    // Another code for an address that waits for one: not within the
    // minute, and a few at most.
    if (
      waits.sends >= EMAIL_CODE_MAX_SENDS ||
      waits.lastSentAt > now - EMAIL_CODE_RESEND_AFTER_SECONDS * 1000
    ) {
      return null;
    }
    emailCodes.set(email, { ...fresh, sends: waits.sends + 1 });
    return code;
  }
  emailCodes.set(email, { ...fresh, sends: 1 });
  return code;
}

/**
 * `POST /v1/store/checkout/discount/email-verification`: the same answer
 * whatever happened. A code is "emailed" only when the discount code is
 * switched on, is for some addresses, and names this one.
 */
export function requestDiscountEmailCode(
  raw: unknown,
  locale: Locale,
): DiscountEmailCodeRequested {
  const body = objectBody(raw, ["discountCode", "email"]);
  const { discountCode } = body;
  if (
    typeof discountCode !== "string" ||
    discountCode.trim() === "" ||
    discountCode.length > 40
  ) {
    throw validationFailed(
      "discountCode",
      "discountCode must be 1 to 40 characters",
    );
  }
  const email = emailOf(body.email);
  const record = findDiscount(discountCode);
  if (
    record?.isActive &&
    record.customerEligibility === "emails" &&
    record.eligibleEmails.includes(email)
  ) {
    const code = issueEmailCode(email, Date.now());
    if (code) {
      console.log(
        `[mock] discount confirmation code email (${locale}) to ${email}: ${code}`,
      );
    }
  }
  return {
    accepted: true,
    validMinutes: EMAIL_CODE_TTL_MINUTES,
    resendAfterSeconds: EMAIL_CODE_RESEND_AFTER_SECONDS,
  };
}

/**
 * `POST /v1/store/checkout/discount/email-verification/confirm`: the code
 * came back, and the address is proven for two hours. A wrong code, a dead
 * one and an address nobody sent a code to are answered the same way.
 */
export function confirmDiscountEmail(raw: unknown): DiscountEmailConfirmed {
  const body = objectBody(raw, ["email", "verificationCode"]);
  const email = emailOf(body.email);
  const typed = body.verificationCode;
  if (typeof typed !== "string" || !/^\d{6}$/.test(typed)) {
    throw validationFailed(
      "verificationCode",
      "verificationCode must be six digits",
    );
  }
  const now = Date.now();
  const invalid = () =>
    new HttpError(
      400,
      "DISCOUNT_EMAIL_CODE_INVALID",
      "The confirmation code is not right or no longer valid. Please request a new one.",
      {
        messages: {
          en: "The confirmation code is not right or no longer valid. Please request a new one.",
          de: "Der Bestätigungscode ist nicht richtig oder nicht mehr gültig. Bitte fordern Sie einen neuen an.",
        },
      },
    );
  const waits = emailCodes.get(email);
  if (
    !waits ||
    waits.expiresAt <= now ||
    waits.attempts >= EMAIL_CODE_MAX_ATTEMPTS
  ) {
    throw invalid();
  }
  // The attempt counts before the code is looked at.
  waits.attempts += 1;
  if (waits.code !== typed) throw invalid();
  emailCodes.delete(email);
  const expiresAt = now + EMAIL_PROOF_TTL_MINUTES * 60_000;
  const token = `${expiresAt.toString(36)}.${randomBytes(32).toString("base64url")}`;
  emailProofs.set(token, { email, expiresAt });
  return {
    discountEmailToken: token,
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

/** `discountEmailToken` of a body: absent, or of the shape of a token (`400` otherwise). */
export function discountEmailTokenOf(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !EMAIL_TOKEN.test(value)) {
    throw validationFailed(
      "discountEmailToken",
      "discountEmailToken is not valid",
    );
  }
  return value;
}

/** Whether the token says that this address was proven, and still does. */
function isEmailProven(email: string, token?: string | null): boolean {
  const proof = token ? emailProofs.get(token) : undefined;
  return (
    proof !== undefined && proof.email === email && proof.expiresAt > Date.now()
  );
}

/** For tests (`GET /__mock/tokens`): the code that waits for this address. */
export function discountEmailCodeOf(email: string): string | null {
  const waits = emailCodes.get(email);
  return waits && waits.expiresAt > Date.now() ? waits.code : null;
}

/**
 * For tests (`POST /__mock/discount-email-proofs/expire`): the two hours
 * of every proof are over. Answers how many there were.
 */
export function expireEmailProofs(): number {
  for (const proof of emailProofs.values()) proof.expiresAt = 0;
  return emailProofs.size;
}

/**
 * The amount of the code and its split over the eligible lines (section 3):
 * `round(goods × percent / 100)` or `min(fixed, goods)`, each line's share
 * rounded down and the cents that rounding leaves over given to the lines
 * with the largest remainders, so the shares add up exactly. By `variantId`.
 * A free-delivery code takes nothing off the goods: no line has a share.
 */
export function shareOut(
  record: DiscountRecord,
  lines: BillLine[],
): Map<string, number> {
  if (record.type === "free_delivery") return new Map();
  const eligible = eligibleLines(record, lines);
  const goods = eligible.reduce((sum, line) => sum + goodsOf(line), 0);
  const amount =
    record.type === "percent"
      ? Math.round((goods * record.value) / 100)
      : Math.min(record.value, goods);
  const shares = new Map<string, number>();
  if (goods === 0 || amount === 0) return shares;
  const remainders: { variantId: string; remainder: number }[] = [];
  let given = 0;
  for (const line of eligible) {
    const exact = (amount * goodsOf(line)) / goods;
    const share = Math.floor(exact);
    shares.set(line.variantId, share);
    remainders.push({ variantId: line.variantId, remainder: exact - share });
    given += share;
  }
  remainders.sort((a, b) => b.remainder - a.remainder);
  for (let left = amount - given, i = 0; left > 0; left -= 1, i += 1) {
    const { variantId } = remainders[i % remainders.length];
    shares.set(variantId, shares.get(variantId)! + 1);
  }
  return shares;
}

/**
 * The `discount` block of the bill (doc 9.6). `gap`: what the cart lacks
 * for the minimum, while that is the reason.
 */
export function discountView(
  record: DiscountRecord,
  amount: number,
  reason: DiscountReason | null,
  locale: Locale,
  gap: MinimumGap | null = null,
): BillDiscount {
  const scoped = record.categorySlugs.length + record.brands.length > 0;
  return {
    code: record.code,
    type: record.type,
    value: record.value,
    amount,
    applied: reason === null,
    reason,
    // The text for the reason in the language of the request (2026-12-24);
    // under the minimum it says the amount to add (2026-12-29).
    message: reason ? messagesOf(reason, gap)[locale] : null,
    minOrderValue:
      reason === "below_minimum" ? (gap?.minOrderValue ?? null) : null,
    missingAmount:
      reason === "below_minimum" ? (gap?.missingAmount ?? null) : null,
    // What the code is for, the names in the language of the request.
    scope: scoped
      ? {
          categories: record.categorySlugs.flatMap((slug) => {
            const category = categoryOfSlug(slug);
            return category
              ? [
                  {
                    id: category.id,
                    slug: category.slug[locale],
                    name: category.name[locale],
                  },
                ]
              : [];
          }),
          brands: [...record.brands],
        }
      : null,
  };
}

// --- Uses: reserved at checkout, counted when paid, released when given up --

/** One use is reserved for the order that waits for its payment. */
export function reserveDiscount(record: DiscountRecord): void {
  record.reservedCount += 1;
}

/** The order was paid: the use is counted. */
export function countDiscount(order: OrderRecord): void {
  if (order.discount?.state !== "reserved") return;
  const record = findDiscount(order.discount.code);
  if (record) {
    record.reservedCount = Math.max(0, record.reservedCount - 1);
    record.usedCount += 1;
  }
  order.discount.state = "used";
}

/** The order was never paid and is given up: the use is given back. */
export function releaseDiscount(order: OrderRecord): void {
  if (order.discount?.state !== "reserved") return;
  const record = findDiscount(order.discount.code);
  if (record) record.reservedCount = Math.max(0, record.reservedCount - 1);
  order.discount.state = "released";
}

// --- Fixtures ----------------------------------------------------------------

const initialUses = new Map(
  discounts.map((record) => [
    record.code,
    [record.usedCount, record.reservedCount] as const,
  ]),
);

/** The uses as they were at start (`POST /__mock/reset`). */
export function resetDiscounts(): void {
  for (const record of discounts) {
    const [used, reserved] = initialUses.get(record.code)!;
    record.usedCount = used;
    record.reservedCount = reserved;
    record.isActive = record.code !== "PAUSED";
  }
  emailCodes.clear();
  emailProofs.clear();
}

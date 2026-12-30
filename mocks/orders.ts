// Addresses, checkout and orders of the mock API (doc 3 and 9): the checks
// of a checkout in the order the documentation lists them, the order that
// waits for its payment, and what the customer can do with it.

import { randomBytes } from "node:crypto";
import type {
  Address,
  CartItemInput,
  CheckoutResult,
  ConsentVersions,
  CursorPage,
  CustomerCancellationReason,
  GuestCheckoutResult,
  OrderAddress,
  OrderDetail,
  OrderSummary,
} from "../src/lib/api/types.ts";
import { products } from "./data/catalogue.ts";
import {
  checkDiscount,
  discountEmailTokenOf,
  discountRefused,
  findDiscount,
  gapOnBill,
  minimumGapOf,
  releaseDiscount,
  reserveDiscount,
  resetDiscounts,
} from "./discounts.ts";
import {
  HttpError,
  OBJECT_ID,
  PHONE,
  cartItems,
  emailOf,
  objectBody,
  validationFailed,
} from "./errors.ts";
import {
  CONSENT_TYPES,
  customerByEmail,
  db,
  legalDocuments,
  newCustomer,
  settings,
  type CustomerRecord,
  type Locale,
  type OrderRecord,
} from "./state.ts";
import {
  agreedTotalsOf,
  finalTotalsOf,
  issueCancellationInvoice,
  paymentBlockOf,
  paymentPage,
  releaseStock,
  returnsInfo,
  stripe,
} from "./payments.ts";
import {
  CENTS_PER_COIN,
  coinTermsNow,
  notApplicable,
  refundCoins,
  releaseCoins,
  reserveCoins,
} from "./rewards.ts";
import { billOf, findVariant, packSizeOf, variantImageUrl } from "./views.ts";
import { linkCartToOrder, optionalCartKey } from "./cookie-consent.ts";

const ADDRESS_LIMIT = 10;

// --- Fixtures that orders and tests change, and how to restore them ----------

const initialStock = new Map(
  products.flatMap((p) => p.variants.map((v) => [v.id, v.stock] as const)),
);
const initialPrices = new Map(
  products.flatMap((p) =>
    p.variants.map((v) => [v.id, [v.regularPrice, v.salePrice] as const]),
  ),
);
const initialLegal = new Map(
  legalDocuments.map((document) => [
    document.type,
    { version: document.version, published: document.published },
  ]),
);

/** Back to the fixtures as they were at start (`POST /__mock/reset`). */
export function resetFixtures(): void {
  for (const p of products) {
    for (const v of p.variants) {
      const [regular, sale] = initialPrices.get(v.id)!;
      v.regularPrice = regular;
      v.salePrice = sale;
      v.automatic = null;
      v.stock = initialStock.get(v.id) ?? v.stock;
    }
  }
  for (const document of legalDocuments) {
    Object.assign(document, initialLegal.get(document.type));
  }
  resetDiscounts();
}

// --- 9.6 Discount codes on the checkout page ---------------------------------

/**
 * `PUT /v1/store/checkout/discount`: the code is checked against the cart as
 * it is (without a code applied before) and kept with the cart; the answer
 * is the bill with the discount. A code that cannot be applied answers
 * `400 DISCOUNT_NOT_APPLICABLE` with the reason, and nothing is kept.
 */
export function applyDiscount(
  customer: CustomerRecord,
  raw: unknown,
  locale: Locale,
) {
  const body = objectBody(raw, ["code"]);
  const code = body.code;
  if (typeof code !== "string" || code.trim() === "" || code.length > 40) {
    throw validationFailed("code", "code must be 1 to 40 characters");
  }
  const record = findDiscount(code);
  if (!record) {
    throw discountRefused(400, code.trim().toUpperCase(), "not_found");
  }
  const bare = billOf(customer.cart, locale);
  const reason = checkDiscount(record, bare.lines, customer);
  if (reason) {
    // Under the minimum the refusal says the amount to add (2026-12-29).
    throw discountRefused(
      400,
      record.code,
      reason,
      reason === "below_minimum" ? minimumGapOf(record, bare.lines) : null,
    );
  }
  customer.discountCode = record.code;
  return billOf(customer.cart, locale, customer);
}

/** `DELETE /v1/store/checkout/discount`: the bill without the code. */
export function removeDiscount(customer: CustomerRecord, locale: Locale) {
  customer.discountCode = null;
  return billOf(customer.cart, locale, customer);
}

// --- 24 Coins on the checkout page (REWARDS 5) --------------------------------

/**
 * `PUT /v1/store/checkout/rewards`: the coins asked for (or as many as the
 * rules allow, without `coins`) are priced into the bill; the choice is
 * kept with the cart. `400 REWARDS_NOT_APPLICABLE` with the reason when
 * they cannot be used on this cart; nothing is kept then.
 */
export function applyRewards(
  customer: CustomerRecord,
  raw: unknown,
  locale: Locale,
) {
  const body = objectBody(raw ?? {}, ["coins"]);
  const coins = body.coins;
  if (
    coins !== undefined &&
    (typeof coins !== "number" ||
      !Number.isInteger(coins) ||
      coins < 1 ||
      coins > 1_000_000)
  ) {
    throw validationFailed(
      "coins",
      "coins must be an integer from 1 to 1000000",
    );
  }
  const choice = { requested: coins === undefined ? null : coins };
  const bill = billOf(customer.cart, locale, {
    ...customer,
    rewardCoins: choice,
  });
  if (!bill.rewards?.applied) {
    throw notApplicable(bill.rewards?.reason ?? "disabled");
  }
  customer.rewardCoins = choice;
  return bill;
}

/** `DELETE /v1/store/checkout/rewards`: the bill without the coins. */
export function removeRewards(customer: CustomerRecord, locale: Locale) {
  customer.rewardCoins = null;
  return billOf(customer.cart, locale, customer);
}

// --- 3 Addresses ------------------------------------------------------------

const ADDRESS_KEYS = [
  "label",
  "firstName",
  "lastName",
  "company",
  "street",
  "houseNumber",
  "additionalLine",
  "postalCode",
  "city",
  "countryCode",
  "phone",
  "isDefault",
];

/** The address of a guest order: a saved address without `label` and `isDefault`. */
const GUEST_ADDRESS_KEYS = ADDRESS_KEYS.filter(
  (key) => key !== "label" && key !== "isDefault",
);

function text(
  body: Record<string, unknown>,
  key: string,
  min: number,
  max: number,
): string {
  const value =
    typeof body[key] === "string" ? (body[key] as string).trim() : "";
  if (value.length < min || value.length > max) {
    throw validationFailed(key, `${key} must be ${min} to ${max} characters`);
  }
  return value;
}

function optionalText(
  body: Record<string, unknown>,
  key: string,
  max: number,
): string | null {
  const value = body[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || value.trim().length > max) {
    throw validationFailed(key, `${key} must be at most ${max} characters`);
  }
  // An empty optional string counts as "not provided".
  return value.trim() || null;
}

/**
 * The billing address of an order (doc 32): a delivery address without
 * `label`, `isDefault` and `phone`, which are refused here.
 */
const BILLING_ADDRESS_KEYS = GUEST_ADDRESS_KEYS.filter(
  (key) => key !== "phone",
);

/** The parts two addresses are compared by: every field but the phone number. */
const ADDRESS_PARTS = [
  "firstName",
  "lastName",
  "company",
  "street",
  "houseNumber",
  "additionalLine",
  "postalCode",
  "city",
  "countryCode",
] as const;

/**
 * `billingAddress` of a checkout body (doc 32). Left out or `null`: the
 * invoice goes to the delivery address. An object is checked like a
 * delivery address, and a refusal names the field as `billingAddress.…`.
 */
export function billingAddressOf(raw: unknown): OrderAddress | null {
  if (raw === undefined || raw === null) return null;
  const fields = fieldsUnder("billingAddress", () =>
    addressFields(raw, false, BILLING_ADDRESS_KEYS),
  );
  return {
    firstName: fields.firstName!,
    lastName: fields.lastName!,
    street: fields.street!,
    houseNumber: fields.houseNumber!,
    postalCode: fields.postalCode!,
    city: fields.city!,
    countryCode: "DE",
    // Absent when they were not set, as on a delivery address.
    ...(fields.company && { company: fields.company }),
    ...(fields.additionalLine && { additionalLine: fields.additionalLine }),
  };
}

/**
 * The fields of an address that is one field of a body: a refusal names
 * the field as `<name>.postalCode`, as the API does.
 */
function fieldsUnder(
  name: string,
  check: () => Partial<Omit<Address, "id">>,
): Partial<Omit<Address, "id">> {
  try {
    return check();
  } catch (error) {
    if (
      error instanceof HttpError &&
      error.code === "VALIDATION_FAILED" &&
      Array.isArray(error.details)
    ) {
      const [{ field, problems }] = error.details as {
        field: string;
        problems: string[];
      }[];
      throw field
        ? new HttpError(400, error.code, error.message, [
            { field: `${name}.${field}`, problems },
          ])
        : validationFailed(name, `${name} must be an object`);
    }
    throw error;
  }
}

/**
 * `address` of the form of the checkout page (doc 38): the delivery
 * address with the rules of a saved one, without `label` and `isDefault`.
 * A refusal names the field as `address.…`.
 */
export function formAddressOf(raw: unknown): Address {
  const fields = fieldsUnder("address", () =>
    addressFields(raw, false, GUEST_ADDRESS_KEYS),
  );
  return {
    id: `66e1${randomBytes(10).toString("hex")}`,
    label: null,
    firstName: fields.firstName!,
    lastName: fields.lastName!,
    company: fields.company ?? null,
    street: fields.street!,
    houseNumber: fields.houseNumber!,
    additionalLine: fields.additionalLine ?? null,
    postalCode: fields.postalCode!,
    city: fields.city!,
    countryCode: "DE",
    phone: fields.phone ?? null,
    isDefault: true,
  };
}

/** Checks the fields that are present; `partial` skips the missing ones. */
function addressFields(
  raw: unknown,
  partial: boolean,
  allowed = ADDRESS_KEYS,
): Partial<Omit<Address, "id">> {
  const body = objectBody(raw, allowed);
  const fields: Partial<Omit<Address, "id">> = {};
  const has = (key: string) => !partial || body[key] !== undefined;

  if (body.label !== undefined) {
    fields.label = optionalText(body, "label", 30);
  }
  if (has("firstName")) fields.firstName = text(body, "firstName", 1, 80);
  if (has("lastName")) fields.lastName = text(body, "lastName", 1, 80);
  if (has("street")) fields.street = text(body, "street", 1, 120);
  if (has("houseNumber")) fields.houseNumber = text(body, "houseNumber", 1, 20);
  if (has("city")) fields.city = text(body, "city", 1, 80);
  if (has("postalCode")) {
    if (
      typeof body.postalCode !== "string" ||
      !/^\d{5}$/.test(body.postalCode)
    ) {
      throw validationFailed(
        "postalCode",
        "postalCode must be exactly 5 digits",
      );
    }
    fields.postalCode = body.postalCode;
  }
  if (body.company !== undefined) {
    fields.company = optionalText(body, "company", 120);
  }
  if (body.additionalLine !== undefined) {
    fields.additionalLine = optionalText(body, "additionalLine", 120);
  }
  if (body.phone !== undefined) {
    const phone = optionalText(body, "phone", 16);
    if (phone !== null && !PHONE.test(phone)) {
      throw validationFailed("phone", "phone must be in international format");
    }
    fields.phone = phone;
  }
  if (body.countryCode !== undefined && body.countryCode !== "DE") {
    throw validationFailed("countryCode", "countryCode must be DE");
  }
  if (body.isDefault !== undefined) {
    if (typeof body.isDefault !== "boolean") {
      throw validationFailed("isDefault", "isDefault must be a boolean value");
    }
    fields.isDefault = body.isDefault;
  }
  return fields;
}

function makeDefault(customer: CustomerRecord, id: string): void {
  for (const address of customer.addresses)
    address.isDefault = address.id === id;
}

function findAddress(customer: CustomerRecord, id: string): Address {
  const address = customer.addresses.find((a) => a.id === id);
  if (!OBJECT_ID.test(id) || !address) {
    throw new HttpError(
      404,
      "ADDRESS_NOT_FOUND",
      "This address does not exist.",
    );
  }
  return address;
}

let addressSequence = 0;

export const addresses = {
  list: (customer: CustomerRecord) => ({ items: customer.addresses }),

  create(customer: CustomerRecord, raw: unknown) {
    const fields = addressFields(raw, false);
    if (customer.addresses.length >= ADDRESS_LIMIT) {
      throw new HttpError(
        400,
        "ADDRESS_LIMIT_REACHED",
        "The address book is full.",
        { maximum: ADDRESS_LIMIT },
      );
    }
    addressSequence += 1;
    const address: Address = {
      id: `66e1${addressSequence.toString(16).padStart(20, "0")}`,
      label: fields.label ?? null,
      firstName: fields.firstName!,
      lastName: fields.lastName!,
      company: fields.company ?? null,
      street: fields.street!,
      houseNumber: fields.houseNumber!,
      additionalLine: fields.additionalLine ?? null,
      postalCode: fields.postalCode!,
      city: fields.city!,
      countryCode: "DE",
      phone: fields.phone ?? null,
      isDefault: false,
    };
    customer.addresses.push(address);
    // The first address becomes the default.
    if (fields.isDefault || customer.addresses.length === 1) {
      makeDefault(customer, address.id);
    }
    return { items: customer.addresses };
  },

  update(customer: CustomerRecord, id: string, raw: unknown) {
    const address = findAddress(customer, id);
    const { isDefault, ...fields } = addressFields(raw, true);
    Object.assign(address, fields);
    if (isDefault) makeDefault(customer, id);
    return { items: customer.addresses };
  },

  setDefault(customer: CustomerRecord, id: string) {
    findAddress(customer, id);
    makeDefault(customer, id);
    return { items: customer.addresses };
  },

  remove(customer: CustomerRecord, id: string) {
    const address = findAddress(customer, id);
    customer.addresses = customer.addresses.filter((a) => a.id !== id);
    if (address.isDefault && customer.addresses[0]) {
      customer.addresses[0].isDefault = true;
    }
    return { items: customer.addresses };
  },
};

// --- 9 Orders and checkout --------------------------------------------------

function trackingUrlOf(order: OrderRecord, locale: Locale): string | null {
  const number = order.delivery.trackingNumber;
  if (!number) return null;
  if (order.delivery.method === "dhl") {
    return `https://www.dhl.de/de/privatkunden/pakete-empfangen/verfolgen.html?piececode=${number}&lang=${locale}`;
  }
  if (order.delivery.method === "hermes") {
    return `https://www.myhermes.de/empfangen/sendungsverfolgung/sendungsinformation#${number}`;
  }
  return null;
}

export function summaryOf(order: OrderRecord, locale: Locale): OrderSummary {
  return {
    orderNumber: order.orderNumber,
    isGuest: order.guestToken !== null,
    status: order.status,
    paymentStatus: order.paymentStatus,
    placedAt: order.placedAt,
    total: order.totals.total,
    finalTotal: finalTotalsOf(order).total,
    currency: "EUR",
    itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
    preview: order.items.slice(0, 3).map((item) => ({
      name: item.name[locale] || item.name.en,
      imageUrl: variantImageUrl(item.variantId),
    })),
    delivery: {
      method: order.delivery.method,
      trackingNumber: order.delivery.trackingNumber,
      trackingUrl: trackingUrlOf(order, locale),
      dispatchedAt: order.delivery.dispatchedAt,
      deliveredAt: order.delivery.deliveredAt,
    },
  };
}

/**
 * Whether the customer may cancel (doc 9.5): always while the order waits
 * for its payment; a paid order until it is dispatched (the default rule).
 */
export function canCancelOf(order: OrderRecord): boolean {
  return (
    order.status === "pending_payment" ||
    order.status === "confirmed" ||
    order.status === "processing"
  );
}

export function orderDetail(order: OrderRecord, locale: Locale): OrderDetail {
  const delivered = order.delivery.deliveredAt !== null;
  return {
    ...summaryOf(order, locale),
    language: order.language,
    items: order.items.map((item) => {
      const kept = delivered
        ? item.deliveredQuantity - item.returnedQuantity
        : item.quantity;
      const name = item.name[locale] || item.name.en;
      const size = packSizeOf(item.packValue, item.packUnit, locale);
      return {
        productId: item.productId,
        variantId: item.variantId,
        sku: item.sku,
        name,
        displayName: `${name} (${size.label})`,
        packSize: size,
        imageUrl: variantImageUrl(item.variantId),
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        regularUnitPrice: item.regularUnitPrice,
        lineTotal: item.lineTotal,
        vatRate: item.vatRate,
        vatPercent: item.vatRate / 100,
        vatAmount: item.vatAmount,
        discountAmount: item.discountAmount,
        rewardAmount: item.rewardAmount,
        deliveredQuantity: item.deliveredQuantity,
        returnedQuantity: item.returnedQuantity,
        finalLineTotal: Math.max(0, kept) * item.unitPrice,
        // `null` on an order that paid the flat delivery fee.
        unitWeight: item.unitWeight ?? null,
        weightEstimated: item.weightEstimated ?? false,
      };
    }),
    totals: agreedTotalsOf(order),
    finalTotals: finalTotalsOf(order),
    discount: order.discount,
    rewards: order.rewards,
    // The boxes the order was placed with, or `null` (BOX_BASED_SHIPPING 8).
    shipping: order.shipping ?? null,
    adjustments: order.adjustments,
    deliveryAddress: order.deliveryAddress,
    // Always an address: the customer's own, or the delivery address again
    // where the order has no other (doc 32).
    billingAddress: order.billingAddress ?? order.deliveryAddress,
    billingSameAsDelivery: !order.billingAddress,
    note: order.note,
    payment: paymentBlockOf(order),
    canCancel: canCancelOf(order),
    returns: returnsInfo(order),
    cancellation: order.cancellation,
    acceptedTerms: order.consent,
  };
}

/**
 * An unpaid order the customer or the admin cancelled is hidden from the
 * customer at once (doc 9): not listed, its detail answers 404. One the
 * API gave up (sold out, no payment) stays, with its reason.
 */
export function isHiddenOrder(order: OrderRecord): boolean {
  return (
    order.status === "cancelled" &&
    order.payment.paidAmount === 0 &&
    order.cancellation?.by !== "system"
  );
}

/** The orders a customer sees, newest first. */
export function ordersOf(customer: CustomerRecord): OrderRecord[] {
  return [...db.orders.values()]
    .filter(
      (order) => order.customerId === customer.id && !isHiddenOrder(order),
    )
    .reverse();
}

export function findOrder(
  customer: CustomerRecord,
  orderNumber: string,
): OrderRecord {
  const order = db.orders.get(orderNumber.toUpperCase());
  if (!order || order.customerId !== customer.id || isHiddenOrder(order)) {
    throw new HttpError(404, "ORDER_NOT_FOUND", "This order does not exist.");
  }
  return order;
}

/**
 * A guest order by its token (doc 20): `403 ORDER_TOKEN_INVALID` without
 * the right token, `404 ORDER_NOT_FOUND` for an order that does not exist
 * (or is not a guest order).
 */
export function findGuestOrder(
  orderNumber: string,
  token: string | undefined,
): OrderRecord {
  const order = db.orders.get(orderNumber.toUpperCase());
  if (!order || order.guestToken === null || isHiddenOrder(order)) {
    throw new HttpError(404, "ORDER_NOT_FOUND", "This order does not exist.");
  }
  if (!token || token !== order.guestToken) {
    throw new HttpError(
      403,
      "ORDER_TOKEN_INVALID",
      "The token does not open this order.",
    );
  }
  return order;
}

const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,64}$/;

/** What the account checkout and the guest checkout both send (doc 9, 20). */
interface CheckoutFields {
  expectedTotal: number;
  versions: ConsentVersions;
  note: string | null;
  language: Locale | undefined;
}

/** The fields the two checkouts share, checked as the API does. */
function checkoutFields(body: Record<string, unknown>): CheckoutFields {
  const expectedTotal = body.expectedTotal;
  if (
    typeof expectedTotal !== "number" ||
    !Number.isInteger(expectedTotal) ||
    expectedTotal < 1 ||
    expectedTotal > 1_000_000_000
  ) {
    throw validationFailed("expectedTotal", "expectedTotal must be an integer");
  }
  const consent = objectBody(body.consent, ["accepted", "versions"]);
  if (consent.accepted !== true) {
    throw validationFailed("consent.accepted", "accepted must be true");
  }
  // Only the two texts with `requiresConsent`: the key of another legal
  // page is refused like any unknown field.
  const versions = objectBody(consent.versions, [...CONSENT_TYPES]);
  for (const type of CONSENT_TYPES) {
    const version = versions[type];
    if (
      version !== undefined &&
      (typeof version !== "number" || !Number.isInteger(version) || version < 1)
    ) {
      throw validationFailed(
        `consent.versions.${type}`,
        `${type} must not be less than 1`,
      );
    }
  }
  // The optional yes to news by email (doc 29): recorded by the route,
  // and only when this call creates the order.
  if (
    body.marketingOptIn !== undefined &&
    typeof body.marketingOptIn !== "boolean"
  ) {
    throw validationFailed(
      "marketingOptIn",
      "marketingOptIn must be a boolean value",
    );
  }
  if (body.note !== undefined && typeof body.note !== "string") {
    throw validationFailed("note", "note must be a string");
  }
  const note = (body.note as string | undefined)?.trim() || null;
  if (note && note.length > 500) {
    throw validationFailed("note", "note must be at most 500 characters");
  }
  if (
    body.language !== undefined &&
    body.language !== "en" &&
    body.language !== "de"
  ) {
    throw validationFailed("language", "language must be one of: en, de");
  }
  return {
    expectedTotal,
    versions: versions as ConsentVersions,
    note,
    language: body.language as Locale | undefined,
  };
}

/**
 * `POST /v1/store/checkout`, with the checks in the documented order. The
 * order is created as `pending_payment` with a payment page on the mock;
 * nothing is reserved and the cart is kept until the payment goes through.
 */
export function checkout(
  customer: CustomerRecord,
  key: string | undefined,
  raw: unknown,
  locale: Locale,
  mockBase: string,
): { status: 200 | 201; body: CheckoutResult } {
  const body = objectBody(raw, [
    "addressId",
    "billingAddress",
    "expectedTotal",
    "consent",
    "note",
    "language",
    "marketingOptIn",
  ]);
  if (typeof body.addressId !== "string" || !OBJECT_ID.test(body.addressId)) {
    throw validationFailed("addressId", "addressId must be an id");
  }
  const billingAddress = billingAddressOf(body.billingAddress);
  const fields = checkoutFields(body);
  if (!key || !IDEMPOTENCY_KEY.test(key)) {
    throw new HttpError(
      400,
      "IDEMPOTENCY_KEY_REQUIRED",
      "Send an Idempotency-Key header: 8 to 64 letters, digits, hyphens or underscores, for example a UUID.",
    );
  }
  if (!stripe.enabled) {
    throw new HttpError(
      503,
      "PAYMENTS_NOT_CONFIGURED",
      "Online payment is not set up on this server.",
    );
  }
  // (409 COMPANY_DETAILS_MISSING: the seller of the mock is always complete.)

  // The same attempt again: the first order and its page, nothing else happens.
  const existing = [...db.orders.values()].find(
    (order) => order.customerId === customer.id && order.idempotencyKey === key,
  );
  if (existing) {
    const page = paymentPage(existing, mockBase);
    return {
      status: 200,
      body: {
        created: false,
        order: orderDetail(existing, locale),
        checkout: page,
      },
    };
  }

  if (customer.blocked) {
    throw new HttpError(403, "CUSTOMER_BLOCKED", "This account is blocked.");
  }
  const address = customer.addresses.find((a) => a.id === body.addressId);
  if (!address) {
    throw new HttpError(
      404,
      "ADDRESS_NOT_FOUND",
      "This address does not exist.",
    );
  }
  return placeOrder(
    customer,
    key,
    {
      ...fields,
      address,
      billingAddress,
      items: customer.cart,
      guestToken: null,
    },
    locale,
    mockBase,
  );
}

/**
 * `POST /v1/store/guest/checkout` (doc 20): the cart, the address and the
 * email come in the body; the order belongs to a guest record of that
 * email and is opened with a token afterwards.
 */
export function guestCheckout(
  key: string | undefined,
  raw: unknown,
  locale: Locale,
  mockBase: string,
): { status: 200 | 201; body: GuestCheckoutResult } {
  const body = objectBody(raw, [
    "email",
    "items",
    "address",
    "billingAddress",
    "discountCode",
    "discountEmailToken",
    "expectedTotal",
    "consent",
    "note",
    "language",
    "cartKey",
    "marketingOptIn",
  ]);
  // The record of the browser's cart follows it to the order (doc 34).
  const cartKey = optionalCartKey(body.cartKey);
  const email = emailOf(body.email);
  const items = cartItems(body.items, 1);
  const addressFieldsOf = addressFields(
    body.address,
    false,
    GUEST_ADDRESS_KEYS,
  );
  const billingAddress = billingAddressOf(body.billingAddress);
  if (
    body.discountCode !== undefined &&
    (typeof body.discountCode !== "string" || body.discountCode.length > 40)
  ) {
    throw validationFailed("discountCode", "discountCode must be a string");
  }
  // The proof that `email` was confirmed, for a code for some addresses.
  const discountEmailToken = discountEmailTokenOf(body.discountEmailToken);
  const fields = checkoutFields(body);
  if (!key || !IDEMPOTENCY_KEY.test(key)) {
    throw new HttpError(
      400,
      "IDEMPOTENCY_KEY_REQUIRED",
      "Send an Idempotency-Key header: 8 to 64 letters, digits, hyphens or underscores, for example a UUID.",
    );
  }

  let customer = customerByEmail(email);
  if (customer && customer.kind === "registered") {
    throw new HttpError(
      409,
      "CUSTOMER_EMAIL_TAKEN",
      "This email address has an account. Sign in to order.",
      { action: "sign_in" },
    );
  }
  if (customer?.blocked) {
    throw new HttpError(403, "CUSTOMER_BLOCKED", "This account is blocked.");
  }
  customer ??= newCustomer({
    email,
    locale: fields.language ?? locale,
    firstName: addressFieldsOf.firstName!,
    lastName: addressFieldsOf.lastName!,
    passwordHash: null,
  });
  // The guest's one address: there when the person signs up later.
  const address: Address = {
    id: customer.addresses[0]?.id ?? `66e1${randomBytes(10).toString("hex")}`,
    label: null,
    firstName: addressFieldsOf.firstName!,
    lastName: addressFieldsOf.lastName!,
    company: addressFieldsOf.company ?? null,
    street: addressFieldsOf.street!,
    houseNumber: addressFieldsOf.houseNumber!,
    additionalLine: addressFieldsOf.additionalLine ?? null,
    postalCode: addressFieldsOf.postalCode!,
    city: addressFieldsOf.city!,
    countryCode: "DE",
    phone: addressFieldsOf.phone ?? null,
    isDefault: true,
  };
  customer.addresses = [address];
  const guestToken = randomBytes(24).toString("base64url");
  const result = placeOrder(
    customer,
    key,
    {
      ...fields,
      address,
      billingAddress,
      items,
      discountCode:
        typeof body.discountCode === "string"
          ? body.discountCode.trim().toUpperCase() || null
          : null,
      discountEmailToken,
      guestToken,
    },
    locale,
    mockBase,
  );
  const order = db.orders.get(result.body.order.orderNumber)!;
  linkCartToOrder(cartKey, order.orderNumber);
  return {
    status: result.status,
    body: { ...result.body, token: order.guestToken! },
  };
}

/** What makes an order, once the body and the key are checked. */
interface OrderIntent extends CheckoutFields {
  address: Address;
  /** Who the invoice is made out to, when the body named someone (doc 32). */
  billingAddress?: OrderAddress | null;
  items: CartItemInput[];
  /** A guest's code from the body; an account's is kept with its cart. */
  discountCode?: string | null;
  /** A guest's proof of the address of the order (discount-codes.md 5.1). */
  discountEmailToken?: string;
  guestToken: string | null;
}

function placeOrder(
  customer: CustomerRecord,
  key: string,
  intent: OrderIntent,
  locale: Locale,
  mockBase: string,
): { status: 200 | 201; body: CheckoutResult } {
  const { address, expectedTotal, versions, note, guestToken } = intent;
  const body = { language: intent.language };
  // The same attempt again: the first order and its page, nothing else happens.
  const existing = [...db.orders.values()].find(
    (order) => order.customerId === customer.id && order.idempotencyKey === key,
  );
  if (existing) {
    const page = paymentPage(existing, mockBase);
    return {
      status: 200,
      body: {
        created: false,
        order: orderDetail(existing, locale),
        checkout: page,
      },
    };
  }

  // The other four legal pages inform: a missing one never blocks an order,
  // and a new version of one never interrupts a checkout.
  const published = new Map(
    legalDocuments
      .filter(
        (d) =>
          d.published && (CONSENT_TYPES as readonly string[]).includes(d.type),
      )
      .map((d) => [d.type, d.version]),
  );
  const missing = CONSENT_TYPES.filter((type) => !published.has(type));
  if (missing.length > 0) {
    throw new HttpError(
      409,
      "LEGAL_DOCUMENTS_MISSING",
      "The shop has no published terms or privacy policy yet.",
      { missing },
    );
  }
  const current = Object.fromEntries(published);
  const accepted = versions as Record<string, number | undefined>;
  if ([...published].some(([type, version]) => accepted[type] !== version)) {
    throw new HttpError(
      409,
      "LEGAL_VERSION_CHANGED",
      "A legal text was republished. Please read and accept the current version.",
      { current },
    );
  }

  if (intent.items.length === 0) {
    throw new HttpError(409, "CART_EMPTY", "The cart is empty.");
  }
  // A guest's code travels with the body; the bill is priced as if it
  // were kept with the cart.
  const bill = billOf(
    intent.items,
    locale,
    intent.discountCode === undefined
      ? customer
      : {
          ...customer,
          discountCode: intent.discountCode,
          discountEmailToken: intent.discountEmailToken,
        },
  );
  const issues = bill.lines.filter((line) => line.issue !== null);
  if (issues.length > 0) {
    throw new HttpError(
      409,
      "ORDER_ITEMS_NOT_ORDERABLE",
      "Some products cannot be ordered.",
      {
        lines: issues.map((line) => ({
          productId: line.productId,
          variantId: line.variantId,
          sku: line.product?.sku ?? null,
          quantity: line.quantity,
          issue: line.issue,
          minQuantity: line.ordering?.minQuantity ?? null,
          maxQuantity: line.ordering?.maxQuantity ?? null,
          remaining: line.ordering?.remaining ?? null,
        })),
      },
    );
  }
  // A code that stopped applying (the cart shrank below the minimum, the
  // code ran out) is removed from the cart before the total is compared:
  // the page loads the bill again and tells the customer (doc 9.6).
  if (bill.discount && !bill.discount.applied) {
    customer.discountCode = null;
    throw discountRefused(
      409,
      bill.discount.code,
      bill.discount.reason ?? "not_found",
      gapOnBill(bill.discount),
    );
  }
  // Coins that stopped applying (the balance shrank, the rules changed)
  // are dropped from the cart the same way (REWARDS 5).
  if (bill.rewards && bill.rewards.requested !== 0 && !bill.rewards.applied) {
    customer.rewardCoins = null;
    throw notApplicable(bill.rewards.reason ?? "disabled", 409);
  }
  if (bill.totals.total !== expectedTotal) {
    throw new HttpError(
      409,
      "ORDER_TOTAL_CHANGED",
      "The total has changed since the customer saw it.",
      { expectedTotal, total: bill.totals.total, totals: bill.totals },
    );
  }
  // The delivery country, checked when an order is placed
  // (BOX_BASED_SHIPPING 5). Addresses are German only, so this is reached
  // only when a test takes Germany off the list.
  const countryCode = "DE";
  if (!settings.shipping.countries.includes(countryCode)) {
    throw new HttpError(
      409,
      "DELIVERY_COUNTRY_NOT_SERVED",
      "Radhe Foods does not deliver to this country.",
      { countryCode, countries: [...settings.shipping.countries] },
    );
  }

  db.orderSequence += 1;
  const deliveryAddress: OrderAddress = {
    firstName: address.firstName,
    lastName: address.lastName,
    street: address.street,
    houseNumber: address.houseNumber,
    postalCode: address.postalCode,
    city: address.city,
    countryCode: "DE",
    // These three are absent when they were not set.
    ...(address.company && { company: address.company }),
    ...(address.additionalLine && { additionalLine: address.additionalLine }),
    ...(address.phone && { phone: address.phone }),
  };
  // A billing address of its own is kept with the order. The delivery
  // address typed again is not a second address: the order keeps one
  // (doc 32).
  const typed = intent.billingAddress ?? null;
  const billingAddress =
    typed &&
    ADDRESS_PARTS.some(
      (part) => (typed[part] ?? "") !== (deliveryAddress[part] ?? ""),
    )
      ? typed
      : null;
  const now = new Date().toISOString();
  const order: OrderRecord = {
    orderNumber: `RF-${db.orderSequence}`,
    customerId: customer.id,
    idempotencyKey: key,
    status: "pending_payment",
    paymentStatus: "pending",
    placedAt: now,
    language: body.language ?? customer.locale,
    items: bill.lines.map((line) => {
      const { product, variant } = findVariant(line.variantId)!;
      return {
        productId: product.id,
        variantId: variant.id,
        sku: variant.sku,
        name: product.name,
        packValue: variant.packValue,
        packUnit: variant.packUnit,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        regularUnitPrice:
          line.unitPrice < variant.regularPrice ? variant.regularPrice : null,
        lineTotal: line.lineTotal,
        vatRate: line.vatRate,
        vatAmount: line.vatAmount,
        discountAmount: line.discountAmount,
        rewardAmount: line.rewardAmount ?? 0,
        deliveredQuantity: 0,
        returnedQuantity: 0,
        // Only on orders placed while delivery was priced by the box.
        ...(line.weight && {
          unitWeight: line.weight.unit,
          weightEstimated: line.weight.estimated,
        }),
      };
    }),
    // The agreed bill: order totals carry no `vatPercent`.
    totals: {
      ...bill.totals,
      vat: bill.totals.vat.map(({ vatRate, gross, net, vat }) => ({
        vatRate,
        gross,
        net,
        vat,
      })),
    },
    // One use of the code is reserved for this order; the payment counts it.
    discount: bill.discount
      ? {
          code: bill.discount.code,
          type: bill.discount.type,
          value: bill.discount.value,
          amount: bill.discount.amount,
          state: "reserved",
        }
      : null,
    // The coins are held for this order; the payment spends them.
    rewards: bill.rewards?.applied
      ? {
          coins: bill.rewards.coins,
          amount: bill.rewards.amount,
          // What a coin was worth; an order from before 2026-12-30 names
          // a percent of the goods instead (rewards.md 3).
          centsPerCoin: CENTS_PER_COIN,
          percentPerCoin: null,
          state: "reserved",
        }
      : null,
    // The rules of the coins as they stand now: the payment credits the
    // coins by them. A guest has no coins.
    coinTerms: customer.kind === "registered" ? coinTermsNow() : null,
    // What was agreed when the order was placed: the boxes, their weights
    // and the fee. It does not change when the rules change afterwards.
    shipping: bill.shipping
      ? {
          orderValue: bill.shipping.orderValue,
          weight: { ...bill.shipping.weight },
          requiredBoxes: bill.shipping.requiredBoxes,
          freeBoxes: bill.shipping.freeBoxes,
          paidBoxes: bill.shipping.paidBoxes,
          feePerPaidBox: bill.shipping.feePerPaidBox,
          regularFee: bill.shipping.regularFee,
          fee: bill.shipping.fee,
          freeByCode: bill.shipping.freeByCode,
          boxes: bill.shipping.boxes.map(
            ({ number, weight, separate, overweight, free, fee }) => ({
              number,
              weight,
              separate,
              overweight,
              free,
              fee,
            }),
          ),
        }
      : null,
    deliveryAddress,
    ...(billingAddress && { billingAddress }),
    note,
    consent: {
      at: now,
      documents: [...published].map(([type, version]) => ({ type, version })),
      // The other published pages, as they were in force (legal pages).
      applicable: legalDocuments
        .filter((d) => d.published && !published.has(d.type))
        .map(({ type, version }) => ({ type, version })),
    },
    cancellation: null,
    delivery: {
      method: "radhe_delivery",
      trackingNumber: null,
      dispatchedAt: null,
      deliveredAt: null,
    },
    adjustments: [],
    payment: {
      amount: bill.totals.total,
      paidAmount: 0,
      creditedAmount: 0,
      refundedAmount: 0,
      method: null,
      wallet: null,
      paidAt: null,
      receiptUrl: null,
      invoiceNumber: null,
      invoiceIssuedAt: null,
      checkout: null,
      attempts: 0,
      lastFailure: null,
      stockTaken: false,
    },
    pendingUntil: null,
    guestToken,
  };
  db.orders.set(order.orderNumber, order);
  if (bill.discount) reserveDiscount(findDiscount(bill.discount.code)!);
  reserveCoins(order);
  const page = paymentPage(order, mockBase);
  return {
    status: 201,
    body: {
      created: true,
      order: orderDetail(order, locale),
      checkout: page,
    },
  };
}

/**
 * The order of a checkout on Stripe's page (doc 37), made once the page
 * is paid: the cart as it was priced at the start, the address typed on
 * Stripe's page and the terms accepted there. The order is made by the
 * same checks as any other (a product may have sold out meanwhile, a code
 * may have run out): the caller turns a refusal into the checkout's
 * `failure`, and settles the payment of the order it gets.
 */
export function orderOfPaidCheckout(
  customer: CustomerRecord,
  paid: {
    /** The key of the order: one per checkout. */
    key: string;
    items: CartItemInput[];
    /** `undefined`: the code kept with the account's cart. */
    discountCode?: string | null;
    discountEmailToken?: string;
    expectedTotal: number;
    note: string | null;
    language: Locale;
    address: Address;
    /** Who the invoice is made out to, when the form of the shop named someone (doc 38). */
    billingAddress?: OrderAddress | null;
    /** Set for the order of a guest: what opens it. */
    guestToken: string | null;
  },
  mockBase: string,
): OrderRecord {
  // What Stripe's page had accepted: the texts in force.
  const versions = Object.fromEntries(
    legalDocuments
      .filter(
        (d) =>
          d.published && (CONSENT_TYPES as readonly string[]).includes(d.type),
      )
      .map((d) => [d.type, d.version]),
  ) as ConsentVersions;
  const result = placeOrder(
    customer,
    paid.key,
    {
      expectedTotal: paid.expectedTotal,
      versions,
      note: paid.note,
      language: paid.language,
      address: paid.address,
      billingAddress: paid.billingAddress ?? null,
      items: paid.items,
      ...(paid.discountCode !== undefined && {
        discountCode: paid.discountCode,
      }),
      discountEmailToken: paid.discountEmailToken,
      guestToken: paid.guestToken,
    },
    paid.language,
    mockBase,
  );
  return db.orders.get(result.body.order.orderNumber)!;
}

export function listOrders(
  customer: CustomerRecord,
  locale: Locale,
  limit: number,
  cursor: string | undefined,
): CursorPage<OrderSummary> {
  const all = ordersOf(customer);
  // The cursor of the mock is the order number the next page starts after.
  const start = cursor
    ? all.findIndex((order) => order.orderNumber === cursor) + 1
    : 0;
  const pageItems = all.slice(start, start + limit);
  const more = start + limit < all.length;
  return {
    items: pageItems.map((order) => summaryOf(order, locale)),
    nextCursor: more ? pageItems[pageItems.length - 1].orderNumber : null,
  };
}

export function getOrder(
  customer: CustomerRecord,
  orderNumber: string,
  locale: Locale,
) {
  return { order: orderDetail(findOrder(customer, orderNumber), locale) };
}

const CANCEL_REASONS: CustomerCancellationReason[] = [
  "changed_mind",
  "ordered_by_mistake",
  "wrong_items",
  "delivery_too_late",
  "other",
];

/**
 * `POST …/cancel`. An unpaid order is given up: its page is closed, nothing
 * is charged. A paid one gives its units back and gets its cancellation
 * invoice; the refund is decided by Radhe Foods (a test control stands in
 * for that).
 */
export function cancelOrder(
  customer: CustomerRecord,
  orderNumber: string,
  raw: unknown,
  locale: Locale,
) {
  return cancelOrderRecord(findOrder(customer, orderNumber), raw, locale);
}

/** The cancel of an order already found: the account's, or a guest's (doc 20). */
export function cancelOrderRecord(
  order: OrderRecord,
  raw: unknown,
  locale: Locale,
) {
  const body = objectBody(raw, ["reason", "text"]);
  if (!CANCEL_REASONS.includes(body.reason as CustomerCancellationReason)) {
    throw validationFailed(
      "reason",
      `reason must be one of: ${CANCEL_REASONS.join(", ")}`,
    );
  }
  if (
    body.text !== undefined &&
    (typeof body.text !== "string" || body.text.length > 1000)
  ) {
    throw validationFailed("text", "text must be at most 1000 characters");
  }
  // Cancelling a cancelled order answers 200, unchanged.
  if (order.status === "cancelled") {
    return { order: orderDetail(order, locale) };
  }
  if (!canCancelOf(order)) {
    throw new HttpError(
      409,
      "ORDER_CANNOT_BE_CANCELLED",
      "This order can no longer be cancelled. Please contact Radhe Foods.",
      { status: order.status },
    );
  }
  order.payment.checkout = null;
  order.pendingUntil = null;
  releaseStock(order);
  // Given up unpaid: the use goes back. A paid order keeps its use.
  releaseDiscount(order);
  releaseCoins(order);
  order.status = "cancelled";
  order.cancellation = {
    reason: body.reason as CustomerCancellationReason,
    text: (body.text as string | undefined) ?? null,
    by: "customer",
    at: new Date().toISOString(),
  };
  // As the API does: the answer is the order as the cancellation left it,
  // and the cancellation invoice is issued in a step of its own after that.
  // `creditedAmount` of this answer is therefore from before it.
  const answer = { order: orderDetail(order, locale) };
  issueCancellationInvoice(order);
  // A paid order that is cancelled gives back the coins spent on it and
  // loses the coins it earned (rewards.md 3); an unpaid one has neither.
  refundCoins(order);
  return answer;
}

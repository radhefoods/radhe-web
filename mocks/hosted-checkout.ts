// The checkout of the mock API (doc 37, 38): the cart is priced and a
// checkout is opened, and the order is made after the payment.
//
// On Stripe's page (37, `ui` left out or `hosted`) the page of the mock
// stands in for Stripe Checkout: it asks nothing (the address and the
// email of a guest are made up) and charges nothing.
//
// On the page of the shop (38, `ui: "elements"`) there is no page: the
// answer has a made-up `clientSecret` and a made-up publishable key, the
// form of the shop is taken by `PUT …/form`, and the order is made of the
// form once the checkout is paid (`POST /__mock/checkout`, which stands in
// for the confirmation of Stripe.js; nothing here talks to Stripe).

import { randomBytes } from "node:crypto";
import type {
  Address,
  CartItemInput,
  CheckoutFormSaved,
  CheckoutUi,
  HostedCheckout,
  HostedCheckoutFailureReason,
  HostedCheckoutStatus,
  OrderAddress,
  StripeContact,
} from "../src/lib/api/types.ts";
import {
  linkCartToOrder,
  noteCheckoutStarted,
  optionalCartKey,
} from "./cookie-consent.ts";
import {
  discountEmailTokenOf,
  discountRefused,
  gapOnBill,
} from "./discounts.ts";
import {
  HttpError,
  cartItems,
  emailOf,
  objectBody,
  validationFailed,
} from "./errors.ts";
import {
  billingAddressOf,
  formAddressOf,
  orderOfPaidCheckout,
} from "./orders.ts";
import { settlePayment, stripe } from "./payments.ts";
import { notApplicable } from "./rewards.ts";
import {
  CONSENT_TYPES,
  customerByEmail,
  db,
  legalDocuments,
  newCustomer,
  settings,
  type CustomerRecord,
  type Locale,
} from "./state.ts";
import { billOf } from "./views.ts";

const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,64}$/;
/** Stripe charges nothing under 50 cents. */
const LOWEST_TOTAL = 50;
/** How long the page of the mock stays open. */
const OPEN_FOR_MS = 30 * 60_000;
/** The address a guest of the mock "types" on the payment page. */
const GUEST_EMAIL = "stripe-guest@example.com";
/**
 * The publishable key the mock answers for a checkout on the page of the
 * shop. Not a key of any Stripe account: the real Stripe.js cannot open a
 * session with it, and the browser tests put their own Stripe.js in its
 * place.
 */
export const MOCK_PUBLISHABLE_KEY = "pk_test_mockRadheFoods";

/** The form of the checkout page as it was sent last (doc 38). */
export interface CheckoutFormRecord {
  /** The address the order of a visitor will have. */
  email: string | null;
  address: Address;
  billingAddress: OrderAddress | null;
  savedAt: string;
}

export interface CheckoutRecord {
  id: string;
  token: string;
  /** Where the customer pays: Stripe's page, or the page of the shop. */
  ui: CheckoutUi;
  /** What Stripe.js would open the session with (`elements` only). */
  clientSecret: string | null;
  /** The form of the page of the shop, once one was sent. */
  form: CheckoutFormRecord | null;
  /** Whose checkout: `customer:<id>`, or `guest:<cartKey | none>`. */
  ownerKey: string;
  key: string;
  customerId: string | null;
  items: CartItemInput[];
  /** A guest's code; `undefined`: the code of the account's cart. */
  discountCode?: string | null;
  email?: string;
  discountEmailToken?: string;
  cartKey: string | null;
  note: string | null;
  language: Locale;
  marketingOptIn: boolean;
  total: number;
  status: HostedCheckoutStatus;
  expiresAt: string;
  codeField: boolean;
  order: { orderNumber: string; isGuest: boolean; token: string | null } | null;
  failure: { reason: HostedCheckoutFailureReason } | null;
}

const checkouts = new Map<string, CheckoutRecord>();

/** Back to no checkout at all (`POST /__mock/reset`). */
export function resetCheckouts(): void {
  checkouts.clear();
}

/** A page whose time is over is `expired` the next time anyone looks. */
function settle(record: CheckoutRecord): CheckoutRecord {
  if (record.status === "open" && Date.parse(record.expiresAt) <= Date.now()) {
    record.status = "expired";
  }
  return record;
}

function viewOf(
  record: CheckoutRecord,
  mockBase: string,
  shopUrl: string,
): HostedCheckout {
  settle(record);
  const { order } = record;
  return {
    checkoutId: record.id,
    token: record.token,
    ui: record.ui,
    status: record.status,
    url:
      record.ui === "hosted" && record.status === "open"
        ? `${mockBase}/__mock/checkout/${record.id}`
        : null,
    clientSecret:
      record.ui === "elements" && record.status === "open"
        ? record.clientSecret
        : null,
    publishableKey: record.ui === "elements" ? MOCK_PUBLISHABLE_KEY : null,
    expiresAt: record.expiresAt,
    codeField: record.codeField,
    order: order && {
      orderNumber: order.orderNumber,
      isGuest: order.isGuest,
      ...(order.isGuest && { token: order.token }),
      url: order.isGuest
        ? `${shopUrl}/guest/orders/${order.orderNumber}?token=${order.token}`
        : `${shopUrl}/account/orders/${order.orderNumber}`,
    },
    failure: record.failure,
  };
}

/**
 * `POST /v1/store/checkout/sessions` and `POST
 * /v1/store/guest/checkout/sessions`, with the checks in the documented
 * order. `customer` is `null` for a visitor, whose cart comes in the body.
 */
export function startCheckout(
  customer: CustomerRecord | null,
  key: string | undefined,
  raw: unknown,
  locale: Locale,
  mockBase: string,
  shopUrl: string,
): { status: 200 | 201; body: { created: boolean; checkout: HostedCheckout } } {
  const shared = ["ui", "expectedTotal", "language", "note", "marketingOptIn"];
  const body = objectBody(
    raw,
    customer
      ? shared
      : [
          ...shared,
          "items",
          "cartKey",
          "discountCode",
          "email",
          "discountEmailToken",
        ],
  );
  if (body.ui !== undefined && body.ui !== "hosted" && body.ui !== "elements") {
    throw validationFailed("ui", "ui must be one of: hosted, elements");
  }
  const ui: CheckoutUi = body.ui === "elements" ? "elements" : "hosted";
  const expectedTotal = body.expectedTotal;
  if (
    typeof expectedTotal !== "number" ||
    !Number.isInteger(expectedTotal) ||
    expectedTotal < 1 ||
    expectedTotal > 1_000_000_000
  ) {
    throw validationFailed("expectedTotal", "expectedTotal must be an integer");
  }
  if (
    body.language !== undefined &&
    body.language !== "en" &&
    body.language !== "de"
  ) {
    throw validationFailed("language", "language must be one of: en, de");
  }
  if (body.note !== undefined && typeof body.note !== "string") {
    throw validationFailed("note", "note must be a string");
  }
  const note = (body.note as string | undefined)?.trim() || null;
  if (note && note.length > 500) {
    throw validationFailed("note", "note must be at most 500 characters");
  }
  if (
    body.marketingOptIn !== undefined &&
    typeof body.marketingOptIn !== "boolean"
  ) {
    throw validationFailed(
      "marketingOptIn",
      "marketingOptIn must be a boolean value",
    );
  }
  let guest:
    | {
        items: CartItemInput[];
        cartKey: string | null;
        discountCode: string | null;
        email?: string;
        discountEmailToken?: string;
      }
    | undefined;
  if (!customer) {
    if (
      body.discountCode !== undefined &&
      (typeof body.discountCode !== "string" || body.discountCode.length > 40)
    ) {
      throw validationFailed("discountCode", "discountCode must be a string");
    }
    guest = {
      items: cartItems(body.items, 1),
      cartKey: optionalCartKey(body.cartKey),
      discountCode:
        typeof body.discountCode === "string"
          ? body.discountCode.trim().toUpperCase() || null
          : null,
      email: body.email === undefined ? undefined : emailOf(body.email),
      discountEmailToken: discountEmailTokenOf(body.discountEmailToken),
    };
  }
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

  // The same attempt again: the same page while it is open, and the
  // checkout as it stands once it was paid.
  const ownerKey = customer
    ? `customer:${customer.id}`
    : `guest:${guest!.cartKey ?? "none"}`;
  const all = [...checkouts.values()].map(settle);
  const earlier = all.find(
    (record) => record.ownerKey === ownerKey && record.key === key,
  );
  if (
    earlier &&
    (earlier.status === "open" ||
      earlier.status === "processing" ||
      earlier.status === "completed")
  ) {
    return {
      status: 200,
      body: { created: false, checkout: viewOf(earlier, mockBase, shopUrl) },
    };
  }
  // One page per cart: an earlier one of this customer or this browser
  // is closed, so that nobody pays for the same cart twice. A visitor
  // without a recorded cart cannot be told from another one.
  for (const record of all) {
    if (
      record.status === "open" &&
      record.ownerKey === ownerKey &&
      ownerKey !== "guest:none"
    ) {
      record.status = "replaced";
    }
  }

  const missing = CONSENT_TYPES.filter(
    (type) => !legalDocuments.some((d) => d.published && d.type === type),
  );
  if (missing.length > 0) {
    throw new HttpError(
      409,
      "LEGAL_DOCUMENTS_MISSING",
      "The shop has no published terms or privacy policy yet.",
      { missing },
    );
  }
  if (customer?.blocked) {
    throw new HttpError(403, "CUSTOMER_BLOCKED", "This account is blocked.");
  }
  const items = customer ? [...customer.cart] : guest!.items;
  if (items.length === 0) {
    throw new HttpError(409, "CART_EMPTY", "The cart is empty.");
  }
  const bill = billOf(
    items,
    locale,
    customer ?? {
      id: "",
      discountCode: guest!.discountCode,
      email: guest!.email,
      discountEmailToken: guest!.discountEmailToken,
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
  // A code or coins that stopped applying leave the account's cart, and
  // the cart page reads the bill again (doc 9.6, REWARDS 5).
  if (bill.discount && !bill.discount.applied) {
    if (customer) customer.discountCode = null;
    throw discountRefused(
      409,
      bill.discount.code,
      bill.discount.reason ?? "not_found",
      gapOnBill(bill.discount),
    );
  }
  if (bill.rewards && bill.rewards.requested !== 0 && !bill.rewards.applied) {
    if (customer) customer.rewardCoins = null;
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
  if (bill.totals.total < LOWEST_TOTAL) {
    throw new HttpError(
      409,
      "ORDER_TOTAL_TOO_LOW",
      "The total is too low to be paid online.",
    );
  }

  const id = randomBytes(12).toString("hex");
  const record: CheckoutRecord = {
    id,
    token: randomBytes(24).toString("base64url"),
    ui,
    clientSecret:
      ui === "elements"
        ? `cs_test_mock${id}_secret_${randomBytes(18).toString("base64url")}`
        : null,
    form: null,
    ownerKey,
    key,
    customerId: customer?.id ?? null,
    items,
    ...(guest && {
      discountCode: guest.discountCode,
      email: guest.email,
      discountEmailToken: guest.discountEmailToken,
    }),
    cartKey: guest?.cartKey ?? null,
    note,
    language:
      (body.language as Locale | undefined) ?? customer?.locale ?? locale,
    marketingOptIn: body.marketingOptIn === true,
    total: bill.totals.total,
    status: "open",
    expiresAt: new Date(Date.now() + OPEN_FOR_MS).toISOString(),
    // Stripe's page has a field for a code only while the cart has no
    // code and no coins. The page of the shop has its own field (doc 38).
    codeField: ui === "hosted" && !bill.discount && !bill.rewards?.applied,
    order: null,
    failure: null,
  };
  checkouts.set(record.id, record);
  // Starting a checkout is the step "checkout viewed" of the cart's
  // record (stripe-checkout.md 2): the website says no step itself.
  noteCheckoutStarted(record.cartKey, record.customerId);
  return {
    status: 201,
    body: { created: true, checkout: viewOf(record, mockBase, shopUrl) },
  };
}

/** A checkout by its id alone: for the page and the controls of the mock. */
export function checkoutRecord(checkoutId: string): CheckoutRecord {
  const record = checkouts.get(checkoutId);
  if (!record) {
    throw new HttpError(
      404,
      "CHECKOUT_NOT_FOUND",
      "This checkout does not exist.",
    );
  }
  return settle(record);
}

/** `GET /v1/store/checkout/sessions/{checkoutId}?token=…`. */
export function getCheckout(
  checkoutId: string,
  token: string | null,
  mockBase: string,
  shopUrl: string,
): { checkout: HostedCheckout } {
  const record = checkouts.get(checkoutId);
  // An unknown checkout and a wrong token answer the same.
  if (!record || !token || token !== record.token) {
    throw new HttpError(
      404,
      "CHECKOUT_NOT_FOUND",
      "This checkout does not exist.",
    );
  }
  return { checkout: viewOf(record, mockBase, shopUrl) };
}

/** A name and an address as Stripe.js takes them (doc 38): one name, one street line. */
function stripeContactOf(
  address: Pick<
    OrderAddress,
    | "firstName"
    | "lastName"
    | "street"
    | "houseNumber"
    | "postalCode"
    | "city"
    | "countryCode"
  > & { additionalLine?: string | null },
): StripeContact {
  const clean = (value: string | null | undefined) =>
    (value ?? "").replace(/\s+/g, " ").trim();
  return {
    name: clean(`${address.firstName} ${address.lastName}`),
    address: {
      line1: clean(`${address.street} ${address.houseNumber}`),
      line2: clean(address.additionalLine) || null,
      city: clean(address.city),
      postal_code: clean(address.postalCode),
      country: clean(address.countryCode).toUpperCase(),
    },
  };
}

/**
 * `PUT /v1/store/checkout/sessions/{checkoutId}/form?token=…` (doc 38):
 * the form of the checkout page of the shop, whole. The order is made of
 * what was sent last; a form that is refused changes nothing.
 */
export function saveCheckoutForm(
  checkoutId: string,
  token: string | null,
  raw: unknown,
  mockBase: string,
  shopUrl: string,
): CheckoutFormSaved {
  const body = objectBody(raw, [
    "email",
    "address",
    "billingAddress",
    "marketingOptIn",
    "note",
  ]);
  const typedEmail = body.email === undefined ? null : emailOf(body.email);
  const address = formAddressOf(body.address);
  const billingAddress = billingAddressOf(body.billingAddress);
  if (
    body.marketingOptIn !== undefined &&
    typeof body.marketingOptIn !== "boolean"
  ) {
    throw validationFailed(
      "marketingOptIn",
      "marketingOptIn must be a boolean value",
    );
  }
  if (
    body.note !== undefined &&
    body.note !== null &&
    typeof body.note !== "string"
  ) {
    throw validationFailed("note", "note must be a string");
  }
  const note =
    typeof body.note === "string" ? body.note.trim() || null : body.note;
  if (note && note.length > 500) {
    throw validationFailed("note", "note must be at most 500 characters");
  }

  const record = checkouts.get(checkoutId);
  // An unknown checkout and a wrong token answer the same.
  if (!record || !token || token !== record.token) {
    throw new HttpError(
      404,
      "CHECKOUT_NOT_FOUND",
      "This checkout does not exist.",
    );
  }
  if (settle(record).status !== "open" || record.ui !== "elements") {
    throw new HttpError(
      409,
      "CHECKOUT_NOT_OPEN",
      "This checkout is not open any more.",
      { status: record.status },
    );
  }
  // The address the order will have: the one of the account; else the one
  // a discount code was proven for; else the one typed into the form.
  const account = record.customerId
    ? (db.customers.get(record.customerId) ?? null)
    : null;
  const email = account ? account.email : (record.email ?? typedEmail);
  if (!email) throw validationFailed("email", "email must be an email");
  if (account ? account.blocked : customerByEmail(email)?.blocked) {
    throw new HttpError(
      403,
      "CUSTOMER_BLOCKED",
      "This email address cannot place orders. Please contact Radhe Foods.",
    );
  }
  if (!settings.shipping.countries.includes(address.countryCode)) {
    throw new HttpError(
      409,
      "DELIVERY_COUNTRY_NOT_SERVED",
      "Radhe Foods does not deliver to this country.",
      {
        countryCode: address.countryCode,
        countries: [...settings.shipping.countries],
      },
    );
  }

  record.form = {
    email: account ? null : email,
    address,
    billingAddress,
    savedAt: new Date().toISOString(),
  };
  if (body.marketingOptIn !== undefined) {
    record.marketingOptIn = body.marketingOptIn;
  }
  if (note !== undefined) record.note = note;
  const shipping = stripeContactOf(address);
  return {
    checkout: viewOf(record, mockBase, shopUrl),
    stripe: {
      email,
      shipping,
      billing: billingAddress ? stripeContactOf(billingAddress) : shipping,
    },
  };
}

/** Why an order could not be made of a paid checkout, from the refusal of the order. */
function failureOf(error: unknown): HostedCheckoutFailureReason {
  if (!(error instanceof HttpError)) throw error;
  switch (error.code) {
    case "ORDER_ITEMS_NOT_ORDERABLE":
    case "CART_EMPTY":
      return "sold_out";
    case "DISCOUNT_NOT_APPLICABLE":
      return "discount_unavailable";
    case "REWARDS_NOT_APPLICABLE":
      return "rewards_unavailable";
    case "CUSTOMER_BLOCKED":
      return "customer_blocked";
    case "DELIVERY_COUNTRY_NOT_SERVED":
      return "address_unusable";
    case "ORDER_TOTAL_CHANGED":
      return "amount_mismatch";
    default:
      return "payment_failed";
  }
}

/**
 * The checkout was paid: the order is made of the cart as it was priced,
 * and its payment settled. A checkout on the page of the shop has the
 * form of the shop (doc 38): the order gets its fields, unless a wallet
 * paid (`wallet`), which brings its own name and address. Without a form,
 * and on Stripe's page, what the customer would type at Stripe is made
 * up: the default address of the account, or a German address and an
 * email address for a guest. An order that cannot be made (a product sold
 * out meanwhile) makes the checkout `failed`; nothing is charged.
 *
 * @returns the guest whose order it is, for the route's newsletter email
 */
export function payCheckout(
  record: CheckoutRecord,
  mockBase: string,
  options: {
    email?: string;
    wallet?: "apple_pay" | "google_pay" | "link" | null;
  } = {},
): { guestEmail: string | null } {
  if (settle(record).status !== "open") return { guestEmail: null };
  const account = record.customerId
    ? (db.customers.get(record.customerId) ?? null)
    : null;
  // A wallet brings its own address: the form is not what was paid with.
  const form = options.wallet ? null : record.form;
  const email = account
    ? null
    : (record.email ?? options.email ?? form?.email ?? GUEST_EMAIL);
  let customer = account ?? customerByEmail(email!);
  try {
    if (customer?.blocked) {
      throw new HttpError(403, "CUSTOMER_BLOCKED", "This account is blocked.");
    }
    customer ??= newCustomer({
      email: email!,
      locale: record.language,
      firstName: form?.address.firstName ?? "Stripe",
      lastName: form?.address.lastName ?? "Guest",
      passwordHash: null,
    });
    const address: Address = form?.address ??
      customer.addresses.find((a) => a.isDefault) ??
      customer.addresses[0] ?? {
        id: `66e1${randomBytes(10).toString("hex")}`,
        label: null,
        firstName: customer.firstName,
        lastName: customer.lastName,
        company: null,
        street: "Musterstraße",
        houseNumber: "1",
        additionalLine: null,
        postalCode: "10115",
        city: "Berlin",
        countryCode: "DE",
        phone: null,
        isDefault: true,
      };
    // The order of a visitor is a guest order, also when the address
    // belongs to an account: it is kept there and opened with its token.
    const guestToken = account ? null : randomBytes(24).toString("base64url");
    const order = orderOfPaidCheckout(
      customer,
      {
        key: `hosted:${record.id}`,
        items: record.items,
        ...(!account && { discountCode: record.discountCode ?? null }),
        discountEmailToken: record.discountEmailToken,
        expectedTotal: record.total,
        note: record.note,
        language: record.language,
        address,
        billingAddress: form?.billingAddress ?? null,
        guestToken,
      },
      mockBase,
    );
    settlePayment(order, "card", options.wallet ?? null);
    linkCartToOrder(record.cartKey, order.orderNumber);
    record.status = "completed";
    // The record lets go of the form once the checkout ended (doc 38).
    record.form = null;
    record.clientSecret = null;
    record.order = {
      orderNumber: order.orderNumber,
      isGuest: guestToken !== null,
      token: guestToken,
    };
    return { guestEmail: email };
  } catch (error) {
    record.status = "failed";
    record.form = null;
    record.clientSecret = null;
    record.failure = { reason: failureOf(error) };
    return { guestEmail: null };
  }
}

const WALLETS = ["apple_pay", "google_pay", "link"] as const;

const STATUSES: readonly HostedCheckoutStatus[] = [
  "open",
  "processing",
  "completed",
  "failed",
  "expired",
  "replaced",
];

/**
 * What Stripe.js would know of a session it opened with this
 * `clientSecret` (`GET /__mock/checkout-session`): its state and its
 * total. For the stand-in of Stripe.js in the browser tests; the shop
 * itself never asks.
 */
export function stripeSessionOf(clientSecret: string): {
  status: HostedCheckoutStatus;
  currency: "eur";
  total: number;
} {
  const record = [...checkouts.values()].find(
    (entry) =>
      entry.clientSecret !== null && entry.clientSecret === clientSecret,
  );
  if (!record) throw validationFailed("clientSecret", "unknown session");
  return {
    status: settle(record).status,
    currency: "eur",
    total: record.total,
  };
}

/**
 * `POST /__mock/checkout`, not part of the real API: `{ checkoutId, status,
 * reason? }` puts a checkout into a state as it is (`processing`: paid,
 * the order is being made; `failed` with the reason; `expired`,
 * `replaced`; `open` again); `{ checkoutId, pay: true, email?, wallet? }`
 * pays it the way the page of the mock does, or, for a checkout on the
 * page of the shop, the way the confirmation of Stripe.js does: with the
 * form that was sent last, or with a wallet (`apple_pay`, `google_pay`,
 * `link`), which brings its own address. `{ clientSecret, pay: true }`
 * finds the checkout by what Stripe.js was opened with: the Stripe.js of
 * the browser tests knows nothing else. With `slow: true` the payment is
 * there and the order takes a moment: the checkout is `processing` first,
 * and paid after `slowMs` (`later` then gets the guest of the order).
 */
export function controlCheckout(
  raw: unknown,
  mockBase: string,
  slowMs = 0,
  later: (record: CheckoutRecord, guestEmail: string | null) => void = () => {},
): { guestEmail: string | null; record: CheckoutRecord } {
  const body = objectBody(raw, [
    "checkoutId",
    "clientSecret",
    "status",
    "reason",
    "pay",
    "slow",
    "email",
    "wallet",
  ]);
  const record =
    typeof body.clientSecret === "string"
      ? [...checkouts.values()].find(
          (entry) => entry.clientSecret === body.clientSecret,
        )
      : checkouts.get(String(body.checkoutId));
  if (!record) throw validationFailed("checkoutId", "unknown checkout");
  if (body.pay === true) {
    const options = {
      email: typeof body.email === "string" ? body.email : undefined,
      wallet: WALLETS.find((wallet) => wallet === body.wallet) ?? null,
    };
    if (body.slow === true && settle(record).status === "open") {
      // Paid, and the order is being made: the page after the payment
      // asks until it is there.
      record.status = "processing";
      setTimeout(() => {
        if (record.status !== "processing") return;
        record.status = "open";
        later(record, payCheckout(record, mockBase, options).guestEmail);
      }, slowMs).unref();
      return { guestEmail: null, record };
    }
    return { ...payCheckout(record, mockBase, options), record };
  }
  if (!STATUSES.includes(body.status as HostedCheckoutStatus)) {
    throw validationFailed(
      "status",
      `status must be one of: ${STATUSES.join(", ")}`,
    );
  }
  record.status = body.status as HostedCheckoutStatus;
  record.failure =
    record.status === "failed"
      ? {
          reason:
            typeof body.reason === "string"
              ? (body.reason as HostedCheckoutFailureReason)
              : "payment_failed",
        }
      : null;
  return { guestEmail: null, record };
}

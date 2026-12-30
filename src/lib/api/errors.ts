import type {
  CartLineIssue,
  HostedCheckoutStatus,
  RewardsReason,
  Cents,
  ConsentVersions,
  DiscountReason,
  RefusalMessages,
  Id,
  IsoDateTime,
  LegalType,
  Ordering,
  OrderStatus,
  PaymentStatus,
  Totals,
} from "./types";

/**
 * Every error code the store API documents. The API's `message` is English
 * and meant for developers; the shop translates the `code` (messages
 * `errors.<CODE>`).
 */
export const API_ERROR_CODES = [
  // generic (0.4)
  "VALIDATION_FAILED",
  "BAD_REQUEST",
  "AUTH_TOKEN_INVALID",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "ORIGIN_NOT_ALLOWED",
  "NOT_FOUND",
  "CONFLICT",
  "RATE_LIMITED",
  "SERVICE_UNAVAILABLE",
  "INTERNAL_ERROR",
  // authentication (1)
  "CUSTOMER_EMAIL_TAKEN",
  "CUSTOMER_CREDENTIALS_INVALID",
  "PASSWORD_TOO_WEAK",
  "PASSWORD_RESET_INVALID",
  "AUTH_REFRESH_INVALID",
  "CUSTOMER_BLOCKED",
  "SIGNUP_CODE_INVALID",
  "SIGNUP_NOT_FOUND",
  // account (2, 3)
  "CUSTOMER_NOT_FOUND",
  "CUSTOMER_HAS_OPEN_ORDERS",
  "ADDRESS_LIMIT_REACHED",
  "ADDRESS_NOT_FOUND",
  // legal and catalogue (6, 7)
  "LEGAL_DOCUMENT_NOT_FOUND",
  "BLOG_POST_NOT_FOUND",
  "CATEGORY_NOT_FOUND",
  "PRODUCT_NOT_FOUND",
  "PRODUCT_VARIANT_NOT_FOUND",
  // cart (8)
  "CART_PRODUCT_NOT_FOUND",
  "CART_FULL",
  // checkout and orders (9)
  "IDEMPOTENCY_KEY_REQUIRED",
  "PAYMENTS_NOT_CONFIGURED",
  "COMPANY_DETAILS_MISSING",
  "LEGAL_DOCUMENTS_MISSING",
  "LEGAL_VERSION_CHANGED",
  "CART_EMPTY",
  "ORDER_ITEMS_NOT_ORDERABLE",
  "ORDER_TOTAL_CHANGED",
  "ORDER_TOTAL_TOO_LOW",
  "DISCOUNT_NOT_APPLICABLE",
  "DISCOUNT_EMAIL_CODE_INVALID",
  "DELIVERY_COUNTRY_NOT_SERVED",
  "ORDER_NOT_PAYABLE",
  "PAYMENT_PROVIDER_ERROR",
  "ORDER_NOT_FOUND",
  "ORDER_CANNOT_BE_CANCELLED",
  // checkout on Stripe's page (37) and on the page of the shop (38)
  "CHECKOUT_NOT_FOUND",
  "CHECKOUT_NOT_OPEN",
  // invoices (11)
  "INVOICE_NOT_FOUND",
  // returns (12)
  "RETURN_NOT_POSSIBLE",
  "RETURN_WINDOW_CLOSED",
  "ORDER_ITEM_NOT_FOUND",
  "RETURN_QUANTITY_INVALID",
  "RETURN_NOT_FOUND",
  "RETURN_TRANSITION_NOT_ALLOWED",
  // wishlist (16)
  "WISHLIST_FULL",
  "WISHLIST_NOT_FOUND",
  "WISHLIST_NAME_TAKEN",
  "WISHLIST_LIMIT_REACHED",
  // guest checkout (20)
  "ORDER_TOKEN_INVALID",
  // referrals (21)
  "REFERRAL_CODE_UNKNOWN",
  // points and rewards (24)
  "REWARDS_NOT_APPLICABLE",
  // order reviews (doc ORDER_REVIEWS)
  "REVIEW_NOT_POSSIBLE",
  "REVIEW_ALREADY_WRITTEN",
  "REVIEW_NOT_FOUND",
  // problem reports (23)
  "ISSUE_NOT_FOUND",
  "ISSUE_NOT_POSSIBLE",
  "ISSUE_WINDOW_CLOSED",
  "ISSUE_QUANTITY_INVALID",
  "ISSUE_TRANSITION_NOT_ALLOWED",
  "IMAGE_LIMIT_REACHED",
  "IMAGE_INVALID",
  // back-in-stock emails (26)
  "STOCK_ALERTS_DISABLED",
  "STOCK_ALERT_NOT_NEEDED",
  "STOCK_ALERT_LIMIT_REACHED",
  "STOCK_ALERT_TOKEN_INVALID",
  "STOCK_ALERT_NOT_FOUND",
  // newsletter sign-up (29)
  "NEWSLETTER_DISABLED",
  "NEWSLETTER_TOKEN_INVALID",
  // withdrawal from the contract (31)
  "WITHDRAWAL_TOKEN_INVALID",
  // the link of a cart reminder (35)
  "CART_RECOVERY_LINK_INVALID",
  // the chat of the AI assistant (36)
  "CHATBOT_DISABLED",
  "CHAT_MESSAGE_TOO_LONG",
  "CHAT_CONVERSATION_NOT_FOUND",
  "CHAT_MESSAGE_NOT_FOUND",
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/**
 * Codes the shop itself raises: the API could not be reached, or it answered
 * with something that is not its error format.
 */
export type ClientErrorCode = "NETWORK_ERROR" | "UNEXPECTED_RESPONSE";

export type ErrorCode = ApiErrorCode | ClientErrorCode;

const KNOWN_CODES: ReadonlySet<string> = new Set(API_ERROR_CODES);

/** One entry of `details` for `VALIDATION_FAILED` (0.4). */
export interface FieldProblem {
  field: string;
  problems: string[];
}

/** `details` per code, as documented with each endpoint. */
export interface ErrorDetails {
  VALIDATION_FAILED: FieldProblem[];
  /** How many tries are left (five in all). */
  SIGNUP_CODE_INVALID: { attemptsLeft: number };
  /** At the guest checkout: the address has an account, offer the sign-in. */
  CUSTOMER_EMAIL_TAKEN: { action?: "sign_in" } | undefined;
  CUSTOMER_HAS_OPEN_ORDERS: {
    orderNumbers: string[];
    openReturns: number;
    openIssues: number;
  };
  ADDRESS_LIMIT_REACHED: { maximum: number };
  CART_FULL: { maximum: number };
  /** The most characters of one message to the AI assistant (36). */
  CHAT_MESSAGE_TOO_LONG: { max: number };
  COMPANY_DETAILS_MISSING: { missing: string[] };
  LEGAL_DOCUMENTS_MISSING: { missing: LegalType[] };
  LEGAL_VERSION_CHANGED: { current: ConsentVersions };
  /** One per cart line with an issue; all but `variantId`, `quantity` and `issue` are `null` for `product_not_found`. */
  ORDER_ITEMS_NOT_ORDERABLE: {
    lines: {
      productId: Id | null;
      variantId: Id;
      sku: string | null;
      quantity: number;
      issue: CartLineIssue;
      minQuantity: number | null;
      maxQuantity: number | null;
      remaining: number | null;
    }[];
  };
  ORDER_TOTAL_CHANGED: { expectedTotal: Cents; total: Cents; totals: Totals };
  /** `400` on applying a code, `409` at checkout when it stopped applying (9.6). */
  DISCOUNT_NOT_APPLICABLE: {
    code: string;
    reason: DiscountReason;
    /** The text for the reason in both languages (since 2026-12-24). */
    messages?: RefusalMessages;
    /**
     * For `below_minimum` only (since 2026-12-29): the goods value the
     * code requires and what the cart is short of it; `messages` then say
     * the amount.
     */
    minOrderValue?: Cents;
    missingAmount?: Cents;
  };
  /** `400`: a guest's confirmation code is wrong or dead, or none was sent (9.6). */
  DISCOUNT_EMAIL_CODE_INVALID: { messages?: RefusalMessages } | undefined;
  /** `409` at checkout: the address is in a country the shop does not deliver to. */
  DELIVERY_COUNTRY_NOT_SERVED: { countryCode: string; countries: string[] };
  /**
   * `409` at the form of the checkout page (38): the checkout was paid,
   * closed or replaced, or (`open`) is one of Stripe's page.
   */
  CHECKOUT_NOT_OPEN: { status: HostedCheckoutStatus };
  ORDER_NOT_PAYABLE: { status: OrderStatus; paymentStatus: PaymentStatus };
  ORDER_CANNOT_BE_CANCELLED: { status: OrderStatus };
  RETURN_NOT_POSSIBLE: { status: OrderStatus };
  RETURN_WINDOW_CLOSED: { until: IsoDateTime | null; windowDays: number };
  ORDER_ITEM_NOT_FOUND: { variantId: Id };
  RETURN_QUANTITY_INVALID: { variantId: Id; sku: string; available: number };
  RETURN_TRANSITION_NOT_ALLOWED: { from: string; to: string };
  WISHLIST_FULL: { maximum: number };
  /** `400` on redeeming, `409` at checkout when the coins stopped applying (24). */
  REWARDS_NOT_APPLICABLE: { reason: RewardsReason };
  /** `409`: the pack size can be ordered now, as `ordering` says (26). */
  STOCK_ALERT_NOT_NEEDED: { variantId: Id; ordering: Ordering };
  /**
   * `409`: the address waits for `maximum` pack sizes already; with
   * `unconfirmed` it has that many requests that wait for their
   * confirmation (26).
   */
  STOCK_ALERT_LIMIT_REACHED: { maximum: number; unconfirmed?: boolean };
}

export class ApiError extends Error {
  /** HTTP status; 0 when the API was not reached. */
  readonly status: number;
  /**
   * A documented code, or a client code. A code the shop does not know
   * (a newer API) is kept in `rawCode` and reported as `INTERNAL_ERROR`,
   * so that the interface always has a translation.
   */
  readonly code: ErrorCode;
  readonly rawCode: string;
  readonly details: unknown;
  /** Shown to the customer on unexpected errors, for support. */
  readonly requestId: string | null;

  constructor(input: {
    status: number;
    code: string;
    message: string;
    details?: unknown;
    requestId?: string | null;
  }) {
    super(input.message);
    this.name = "ApiError";
    this.status = input.status;
    this.rawCode = input.code;
    this.code =
      KNOWN_CODES.has(input.code) ||
      input.code === "NETWORK_ERROR" ||
      input.code === "UNEXPECTED_RESPONSE"
        ? (input.code as ErrorCode)
        : "INTERNAL_ERROR";
    this.details = input.details;
    this.requestId = input.requestId ?? null;
  }

  /** Narrowing check with typed `details`. */
  is<C extends ErrorCode>(
    code: C,
  ): this is ApiError & {
    code: C;
    details: C extends keyof ErrorDetails ? ErrorDetails[C] : unknown;
  } {
    return this.code === code;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function hasErrorCode<C extends ErrorCode>(
  error: unknown,
  code: C,
): error is ApiError & {
  code: C;
  details: C extends keyof ErrorDetails ? ErrorDetails[C] : unknown;
} {
  return isApiError(error) && error.code === code;
}

/**
 * The problems of a `VALIDATION_FAILED` answer by field path
 * (`postalCode`, `items.0.quantity`), for showing them next to the field.
 */
export function fieldProblems(error: unknown): Record<string, string[]> {
  if (!hasErrorCode(error, "VALIDATION_FAILED")) return {};
  const details = error.details;
  if (!Array.isArray(details)) return {};
  const byField: Record<string, string[]> = {};
  for (const entry of details) {
    if (
      entry &&
      typeof entry.field === "string" &&
      Array.isArray(entry.problems)
    ) {
      byField[entry.field] = entry.problems.filter(
        (problem): problem is string => typeof problem === "string",
      );
    }
  }
  return byField;
}

/** Errors worth showing the request id for: nothing the customer did wrong. */
export function isUnexpectedError(error: unknown): boolean {
  if (!isApiError(error)) return true;
  return (
    error.status >= 500 ||
    error.status === 0 ||
    error.code === "INTERNAL_ERROR" ||
    error.code === "UNEXPECTED_RESPONSE"
  );
}

/**
 * Whether asking again can help, and is safe. Used for reads only: the
 * network failed, the API was busy (429) or briefly unavailable (502/503/504).
 */
export function isRetryable(error: unknown): boolean {
  if (!isApiError(error)) return false;
  if (error.code === "NETWORK_ERROR" || error.code === "RATE_LIMITED") {
    return true;
  }
  return error.status === 502 || error.status === 503 || error.status === 504;
}

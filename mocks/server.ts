// A stand-in for the Radhe Foods API (radhe-api), for development and tests.
// It answers the store endpoints in the shapes and with the error codes of
// doc/CUSTOMER_WEB_API_DOCUMENTATION.md, from fixtures kept in memory.
//
//   npm run dev:mock        starts it on http://localhost:3000
//
// Built so far: settings, legal texts, categories, products with their
// stock, cart (preview, stored cart, merge), sign-up and sign-in with email
// and password, the password reset by link, addresses, checkout with a
// stand-in payment page, orders and payments, invoices and credit notes
// with PDF, returns, the wishlist (preview, stored list, merge), the
// banners of the home page, the FAQ, the blog and the back-in-stock
// requests ("Notify me"). `demo@radhefoods.de` gets a filled demo account.
//
// Runs on the project's Node (24, see .nvmrc) and needs at least 22.18, which
// reads TypeScript directly; no build step.

import { randomBytes, randomUUID } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { pathToFileURL } from "node:url";
import type { ProductQuery } from "../src/lib/api/types.ts";
import {
  EMAIL,
  HttpError,
  OBJECT_ID,
  PHONE,
  cartItems,
  emailOf,
  objectBody,
  validationFailed,
} from "./errors.ts";
import {
  confirmDiscountEmail,
  discountEmailCodeOf,
  discountEmailTokenOf,
  expireEmailProofs,
  requestDiscountEmailCode,
} from "./discounts.ts";
import {
  HOMEPAGE_SECTION_DEFAULTS,
  type HomepageSectionRecord,
} from "./data/homepage.ts";
import {
  addresses,
  applyDiscount,
  applyRewards,
  cancelOrder,
  cancelOrderRecord,
  checkout,
  findGuestOrder,
  findOrder,
  getOrder,
  guestCheckout,
  listOrders,
  orderDetail,
  ordersOf,
  summaryOf,
  removeDiscount,
  removeRewards,
  resetFixtures,
} from "./orders.ts";
import {
  checkoutRecord,
  controlCheckout,
  getCheckout,
  payCheckout,
  saveCheckoutForm,
  stripeSessionOf,
  resetCheckouts,
  startCheckout,
  type CheckoutRecord,
} from "./hosted-checkout.ts";
import {
  blogCategoriesView,
  blogImageSvg,
  blogPostView,
  blogTagsView,
  faqsView,
  listBlogPosts,
} from "./content.ts";
import { DEMO_EMAIL, DEMO_PASSWORD, seedDemoAccount } from "./demo.ts";
import {
  addIssueImages,
  cancelIssue,
  createIssue,
  decideIssue,
  findIssue,
  issueView,
  listIssues,
  openIssuesOf,
  orderIssues,
  removeIssueImage,
} from "./issues.ts";
import { boundaryOf, parseMultipart, type MultipartBody } from "./multipart.ts";
import {
  advanceOrder,
  cancelReturn,
  createReturn,
  decideReturn,
  documentsOf,
  ASYNC_SETTLE_MS,
  expirePaymentPage,
  failPayment,
  findInvoice,
  findReturn,
  invoicePdf,
  listInvoices,
  openReturnsOf,
  orderPayment,
  orderReturns,
  paymentPage,
  settleLater,
  settlePayment,
  stripe,
  type OrderAction,
} from "./payments.ts";
import {
  adjust as adjustCoins,
  ageCoins,
  changeRewardsSettings,
  grantEarlier,
  grantReview,
  grantWelcome,
  historyOf,
  myRewards,
  overviewRewards,
  programView,
  resetRewards,
  revokeReview,
} from "./rewards.ts";
import {
  alertsOf,
  askAsCustomer,
  askAsGuest,
  cancelOwn,
  confirmAlert,
  forgetAlertsOf,
  guestAlertView,
  ownAlertView,
  runStockAlerts,
  stockAlertToken,
  unsubscribeAlert,
} from "./stock-alerts.ts";
import {
  ACCESS_TTL_SECONDS,
  BLOCKED_EMAIL,
  REFRESH_TTL_SECONDS,
  RESET_MAX_PER_HOUR,
  RESET_TTL_SECONDS,
  customerByEmail,
  db,
  hashPassword,
  isWeakPassword,
  legalDocuments,
  makeReferralCode,
  newCustomer,
  resetState,
  settings,
  shippingMarks,
  type CustomerRecord,
  type Locale,
  type PendingSignupRecord,
  type ReviewRecord,
  type SessionRecord,
  type WishlistListRecord,
  type WithdrawalRecord,
} from "./state.ts";
import {
  bannerSvg,
  bannerView,
  billOf,
  categoryBySlug,
  categoryDetail,
  categorySvg,
  categoryTree,
  communicationView,
  customerView,
  enabledVariants,
  findVariant,
  homepageView,
  legalDocument,
  legalList,
  listProducts,
  liveBanners,
  productFacets,
  suggestSearch,
  placeholderSvg,
  productBySlug,
  productDetail,
  setAutomaticDiscount,
  setMediaBase,
  settingsView,
  soldProduct,
  wishlistView,
} from "./views.ts";
import {
  PAYMENT_METHOD_IDS,
  answerPaymentMethods,
  offerPaymentMethods,
  paymentMethodOffered,
  paymentMethodsAnswering,
  paymentMethodsView,
  resetPaymentMethods,
} from "./payment-methods.ts";
import {
  consentRecords,
  controlCookieConsent,
  cookieConsentView,
  linkCartToCustomer,
  notePreview,
  optionalCartKey,
  recordCookieConsent,
  recordCustomerVisit,
  resetCookieConsent,
  trackCart,
} from "./cookie-consent.ts";
import {
  chatbotSetting,
  chatHistory,
  chatRecords,
  chatView,
  controlChat,
  endChat,
  rateChatReply,
  resetChat,
  sendChatMessage,
} from "./chat.ts";

const ACCESS_COOKIE = "rf_customer_access";
const REFRESH_COOKIE = "rf_customer_refresh";
const REFRESH_PATH = "/v1/store/auth";
const CART_MAX_LINES = 100;
/** The shop, for the links the API builds (`SHOP_URL` of the real API). */
const SHOP_URL = process.env.SHOP_URL || "http://localhost:3001";

/** The address of the mock itself, where its payment page lives. */
function mockBaseOf(ctx: Context): string {
  return `http://${ctx.headers.host}`;
}

// --- Errors (doc 0.4) -------------------------------------------------------

// --- Request context --------------------------------------------------------

interface Context {
  method: string;
  url: URL;
  params: Record<string, string>;
  locale: Locale;
  body: unknown;
  cookies: Record<string, string>;
  headers: IncomingMessage["headers"];
}

interface Result {
  status?: number;
  body?: unknown;
  setCookies?: string[];
  raw?: {
    contentType: string;
    content: string | Buffer;
    cacheControl?: string;
  };
  /** Extra response headers, for example `Location` of a redirect. */
  headers?: Record<string, string>;
}

type Handler = (ctx: Context) => Result | Promise<Result>;

interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  handler: Handler;
}

const routes: Route[] = [];

function route(method: string, path: string, handler: Handler): void {
  const keys: string[] = [];
  const pattern = new RegExp(
    `^${path.replace(/:([a-zA-Z]+)/g, (_, key: string) => {
      keys.push(key);
      return "([^/]+)";
    })}$`,
  );
  routes.push({ method, pattern, keys, handler });
}

function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0) {
      cookies[part.slice(0, index).trim()] = decodeURIComponent(
        part.slice(index + 1).trim(),
      );
    }
  }
  return cookies;
}

function localeOf(url: URL, headers: IncomingMessage["headers"]): Locale {
  const fromQuery = url.searchParams.get("locale");
  if (fromQuery === "en" || fromQuery === "de") return fromQuery;
  const accepted = String(headers["accept-language"] ?? "")
    .split(",")
    .map((entry) => entry.trim().slice(0, 2).toLowerCase());
  return accepted.find((l): l is Locale => l === "en" || l === "de") ?? "en";
}

// --- Validation helpers (unknown fields are rejected, doc 0.2) --------------

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function optionalLocale(value: unknown, fallback: Locale): Locale {
  if (value === undefined) return fallback;
  if (value !== "en" && value !== "de") {
    throw validationFailed("locale", "locale must be one of: en, de");
  }
  return value;
}

function booleanParam(url: URL, key: string): boolean | undefined {
  const value = url.searchParams.get(key);
  if (value === null) return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  throw validationFailed(key, `${key} must be a boolean value`);
}

function intParam(
  url: URL,
  key: string,
  min: number,
  max: number,
): number | undefined {
  const value = url.searchParams.get(key);
  if (value === null) return undefined;
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw validationFailed(
      key,
      `${key} must be an integer from ${min} to ${max}`,
    );
  }
  return number;
}

// --- Sessions and cookies (doc 0.5) -----------------------------------------

function cookie(
  name: string,
  value: string,
  path: string,
  maxAge: number,
): string {
  return `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`;
}

function clearCookies(): string[] {
  return [
    cookie(ACCESS_COOKIE, "", "/", 0),
    cookie(REFRESH_COOKIE, "", REFRESH_PATH, 0),
  ];
}

function token(): string {
  return randomBytes(24).toString("base64url");
}

function startSession(customer: CustomerRecord): Result {
  const session: SessionRecord = {
    customerId: customer.id,
    accessToken: token(),
    accessExpiresAt: Date.now() + ACCESS_TTL_SECONDS * 1000,
    refreshToken: token(),
    refreshExpiresAt: Date.now() + REFRESH_TTL_SECONDS * 1000,
  };
  db.sessions.add(session);
  return {
    body: {
      customer: customerView(customer),
      accessTokenExpiresInSeconds: ACCESS_TTL_SECONDS,
    },
    setCookies: [
      cookie(ACCESS_COOKIE, session.accessToken, "/", ACCESS_TTL_SECONDS),
      cookie(
        REFRESH_COOKIE,
        session.refreshToken,
        REFRESH_PATH,
        REFRESH_TTL_SECONDS,
      ),
    ],
  };
}

function accessTokenOf(ctx: Context): string | undefined {
  const bearer = /^Bearer (.+)$/.exec(String(ctx.headers.authorization ?? ""));
  return bearer?.[1] ?? ctx.cookies[ACCESS_COOKIE];
}

/** The signed-in customer, or `401 AUTH_TOKEN_INVALID`. */
function requireCustomer(ctx: Context): CustomerRecord {
  const access = accessTokenOf(ctx);
  for (const session of db.sessions) {
    if (
      session.accessToken === access &&
      session.accessExpiresAt > Date.now()
    ) {
      const customer = db.customers.get(session.customerId);
      // A closed account has no session left; its token means nothing.
      if (customer && customer.deletedAt === null) return customer;
    }
  }
  throw new HttpError(
    401,
    "AUTH_TOKEN_INVALID",
    "The access token is missing, invalid or expired.",
  );
}

// --- Health -----------------------------------------------------------------

route("GET", "/health/live", () => ({ body: { status: "ok" } }));
route("GET", "/health", () => ({
  body: {
    status: "ok",
    database: "up",
    uptimeSeconds: Math.floor(process.uptime()),
  },
}));

// --- 1 Authentication -------------------------------------------------------

/** First or last name: 1 to 80 characters after trimming (doc 1). */
function nameOf(
  body: Record<string, unknown>,
  field: "firstName" | "lastName",
): string {
  const value = body[field];
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (trimmed.length < 1 || trimmed.length > 80) {
    throw validationFailed(field, `${field} must be 1 to 80 characters`);
  }
  return trimmed;
}

/** A password of 8 to 128 characters, else `VALIDATION_FAILED` (doc 4). */
function passwordOf(value: unknown): string {
  if (typeof value !== "string" || value.length < 8 || value.length > 128) {
    throw validationFailed("password", "password must be 8 to 128 characters");
  }
  return value;
}

function assertNotWeak(password: string, email: string): void {
  if (isWeakPassword(password, email)) {
    throw new HttpError(
      400,
      "PASSWORD_TOO_WEAK",
      "This password is too easy to guess. Choose another one.",
    );
  }
}

function createAccount(
  input: Parameters<typeof newCustomer>[0],
  mockBase: string,
): CustomerRecord {
  const customer = newCustomer(input);
  if (customer.email === DEMO_EMAIL) seedDemoAccount(customer, mockBase);
  if (customer.email === BLOCKED_EMAIL) customer.blocked = true;
  return customer;
}

// --- The sign-up with an emailed code (doc 1, CUSTOMER_ACCOUNTS 1) -----------

const SIGNUP_CODE_TTL_MS = 15 * 60_000;
const SIGNUP_ATTEMPTS = 5;
const SIGNUP_RESEND_AFTER_SECONDS = 60;
const SIGNUP_RESENDS = 3;
const REFERRAL_CODE = /^[A-Za-z0-9]{6,12}$/;

function newSignupCode(): string {
  return String(100_000 + (randomBytes(4).readUInt32BE(0) % 900_000));
}

/** A pending sign-up that still counts: not expired, attempts left. */
function pendingSignupOf(email: string): PendingSignupRecord | undefined {
  const pending = db.pendingSignups.get(email);
  if (!pending) return undefined;
  if (pending.expiresAt < Date.now() || pending.attemptsLeft <= 0) {
    db.pendingSignups.delete(email);
    return undefined;
  }
  return pending;
}

/**
 * Whether the referral code of the sign-up counts (doc 21): the code must
 * belong to another account, and the person must be new to the shop.
 */
function applyReferral(
  customer: CustomerRecord,
  code: string | null,
): { applied: boolean; reason: string | null } {
  if (!code) return { applied: false, reason: null };
  const referrer = [...db.customers.values()].find(
    (candidate) =>
      candidate.referralCode !== null &&
      candidate.referralCode.toUpperCase() === code.toUpperCase(),
  );
  if (!referrer) return { applied: false, reason: "unknown_code" };
  if (referrer.id === customer.id)
    return { applied: false, reason: "own_code" };
  const paidAsGuest = [...db.orders.values()].some(
    (order) => order.customerId === customer.id && order.payment.paidAmount > 0,
  );
  if (paidAsGuest) return { applied: false, reason: "already_customer" };
  if (db.referrals.some((record) => record.referredId === customer.id)) {
    return { applied: false, reason: "already_referred" };
  }
  db.referrals.push({
    id: `66f9${randomBytes(10).toString("hex")}`,
    code: referrer.referralCode!,
    referrerId: referrer.id,
    referredId: customer.id,
    status: "registered",
    registeredAt: new Date().toISOString(),
    orderNumber: null,
    qualifiedAt: null,
    voidReason: null,
    voidAt: null,
  });
  return { applied: true, reason: null };
}

/**
 * The account, once the code was right: a guest record of the address
 * becomes the account in place (doc 20), else the account is new.
 */
function completeSignUp(
  pending: PendingSignupRecord,
  mockBase: string,
): CustomerRecord {
  const guest = customerByEmail(pending.email);
  if (guest && guest.kind === "guest") {
    guest.firstName = pending.firstName;
    guest.lastName = pending.lastName;
    guest.locale = pending.locale;
    guest.passwordHash = pending.passwordHash;
    guest.kind = "registered";
    guest.emailVerifiedAt = new Date().toISOString();
    guest.referralCode = makeReferralCode();
    return guest;
  }
  return createAccount(
    {
      email: pending.email,
      locale: pending.locale,
      firstName: pending.firstName,
      lastName: pending.lastName,
      passwordHash: pending.passwordHash,
    },
    mockBase,
  );
}

route("POST", "/v1/store/auth/signup", (ctx) => {
  const body = objectBody(ctx.body, [
    "firstName",
    "lastName",
    "email",
    "password",
    "locale",
    "referralCode",
    "marketingOptIn",
  ]);
  // The optional box "news and offers by email" (doc 29).
  if (
    body.marketingOptIn !== undefined &&
    typeof body.marketingOptIn !== "boolean"
  ) {
    throw validationFailed(
      "marketingOptIn",
      "marketingOptIn must be a boolean value",
    );
  }
  const firstName = nameOf(body, "firstName");
  const lastName = nameOf(body, "lastName");
  const email = emailOf(body.email);
  const password = passwordOf(body.password);
  const locale = optionalLocale(body.locale, ctx.locale);
  if (
    body.referralCode !== undefined &&
    (typeof body.referralCode !== "string" ||
      !REFERRAL_CODE.test(body.referralCode))
  ) {
    throw validationFailed(
      "referralCode",
      "referralCode must be 6 to 12 letters or digits",
    );
  }
  assertNotWeak(password, email);
  // An address with guest orders only is not refused (doc 20).
  if (customerByEmail(email)?.kind === "registered") {
    throw new HttpError(
      409,
      "CUSTOMER_EMAIL_TAKEN",
      "An account with this email already exists.",
    );
  }
  const now = Date.now();
  const code = newSignupCode();
  // A sign-up started again for the same address replaces the one before.
  db.pendingSignups.set(email, {
    email,
    firstName,
    lastName,
    locale,
    passwordHash: hashPassword(password),
    referralCode: (body.referralCode as string | undefined) ?? null,
    marketingOptIn: body.marketingOptIn === true,
    code,
    expiresAt: now + SIGNUP_CODE_TTL_MS,
    attemptsLeft: SIGNUP_ATTEMPTS,
    resends: 0,
    lastSentAt: now,
  });
  console.log(`[mock] sign-up code email (${locale}) to ${email}: ${code}`);
  return {
    status: 202,
    body: {
      email,
      validMinutes: SIGNUP_CODE_TTL_MS / 60_000,
      resendAfterSeconds: SIGNUP_RESEND_AFTER_SECONDS,
    },
  };
});

route("POST", "/v1/store/auth/signup/verify", (ctx) => {
  const body = objectBody(ctx.body, ["email", "code"]);
  const email = emailOf(body.email);
  if (typeof body.code !== "string" || !/^\d{6}$/.test(body.code)) {
    throw validationFailed("code", "code must be six digits");
  }
  const pending = pendingSignupOf(email);
  if (!pending) {
    throw new HttpError(
      400,
      "SIGNUP_NOT_FOUND",
      "No sign-up waits for this address, or the code expired. Start again.",
    );
  }
  if (pending.code !== body.code) {
    pending.attemptsLeft -= 1;
    if (pending.attemptsLeft <= 0) db.pendingSignups.delete(email);
    throw new HttpError(400, "SIGNUP_CODE_INVALID", "The code is wrong.", {
      attemptsLeft: pending.attemptsLeft,
    });
  }
  db.pendingSignups.delete(email);
  const customer = completeSignUp(pending, mockBaseOf(ctx));
  // The yes of the sign-up counts with the account: the code proved the
  // address, so no notice by email follows (doc 29).
  if (pending.marketingOptIn && !customer.communication.marketingOptIn) {
    customer.communication.marketingOptIn = true;
    customer.communication.marketingOptInAt = new Date().toISOString();
    customer.marketingConsent = { source: "registration", signedIn: true };
  }
  // A request of the address that waited for its link is the account's
  // own box now.
  if (db.newsletter.get(email)?.status === "pending") {
    db.newsletter.delete(email);
  }
  const referral = applyReferral(customer, pending.referralCode);
  // The welcome coins, once per address (REWARDS 2).
  const welcomeCoins = grantWelcome(customer);
  console.log(`[mock] welcome email (${customer.locale}) to ${email}`);
  const session = startSession(customer);
  return {
    ...session,
    status: 201,
    body: {
      ...(session.body as object),
      referral,
      rewards: { welcomeCoins },
    },
  };
});

route("POST", "/v1/store/auth/signup/resend", (ctx) => {
  const body = objectBody(ctx.body, ["email"]);
  const email = emailOf(body.email);
  const pending = pendingSignupOf(email);
  // The same answer whatever happened: at most once a minute, three times.
  if (
    pending &&
    pending.resends < SIGNUP_RESENDS &&
    Date.now() - pending.lastSentAt >= SIGNUP_RESEND_AFTER_SECONDS * 1000
  ) {
    pending.code = newSignupCode();
    pending.resends += 1;
    pending.lastSentAt = Date.now();
    console.log(
      `[mock] sign-up code email (${pending.locale}) to ${email}: ${pending.code}`,
    );
  }
  return { status: 204 };
});

route("POST", "/v1/store/auth/login", (ctx) => {
  const body = objectBody(ctx.body, ["email", "password"]);
  const email = emailOf(body.email);
  const password = body.password;
  if (
    typeof password !== "string" ||
    password.length < 1 ||
    password.length > 128
  ) {
    throw validationFailed("password", "password must be 1 to 128 characters");
  }
  let customer = customerByEmail(email);
  // Not in the real API: the two accounts the mock knows by name exist the
  // moment someone signs in as them, so nobody has to sign up for them. The
  // blocked one takes whatever password its first sign-in brings.
  if (
    !customer &&
    (email === BLOCKED_EMAIL ||
      (email === DEMO_EMAIL && password === DEMO_PASSWORD))
  ) {
    customer = createAccount(
      {
        email,
        locale: ctx.locale,
        firstName: "Demo",
        lastName: "Customer",
        passwordHash: hashPassword(password),
      },
      mockBaseOf(ctx),
    );
  }
  if (!customer || customer.passwordHash !== hashPassword(password)) {
    // The same answer for an unknown address and a wrong password (doc 1).
    throw new HttpError(
      401,
      "CUSTOMER_CREDENTIALS_INVALID",
      "The email or password is incorrect.",
    );
  }
  if (customer.blocked) {
    throw new HttpError(403, "CUSTOMER_BLOCKED", "This account is blocked.");
  }
  return startSession(customer);
});

route("POST", "/v1/store/auth/password/forgot", (ctx) => {
  const body = objectBody(ctx.body, ["email", "locale"]);
  const email = emailOf(body.email);
  const locale = optionalLocale(body.locale, ctx.locale);
  const customer = customerByEmail(email);
  // The answer is the same whether or not the address has an account, and
  // whether or not a link went out: at most three per account and hour.
  if (customer) {
    const now = Date.now();
    const sent = (db.passwordResetRequests.get(customer.id) ?? []).filter(
      (at) => now - at < 3_600_000,
    );
    if (sent.length < RESET_MAX_PER_HOUR) {
      // A newer link replaces the older ones.
      for (const [token, reset] of db.passwordResets) {
        if (reset.customerId === customer.id) db.passwordResets.delete(token);
      }
      const resetToken = randomBytes(32).toString("base64url");
      db.passwordResets.set(resetToken, {
        customerId: customer.id,
        createdAt: now,
        expiresAt: now + RESET_TTL_SECONDS * 1000,
      });
      db.passwordResetRequests.set(customer.id, [...sent, now]);
      console.log(
        `[mock] password reset email (${locale}) to ${email}: ${SHOP_URL}/reset-password?token=${resetToken}`,
      );
    }
  }
  return { status: 204 };
});

route("POST", "/v1/store/auth/password/reset", (ctx) => {
  const body = objectBody(ctx.body, ["token", "password"]);
  const resetToken = body.token;
  if (
    typeof resetToken !== "string" ||
    resetToken.length < 20 ||
    resetToken.length > 200
  ) {
    throw validationFailed("token", "token must be 20 to 200 characters");
  }
  const password = passwordOf(body.password);
  const reset = db.passwordResets.get(resetToken);
  const customer = reset && db.customers.get(reset.customerId);
  if (!reset || !customer || reset.expiresAt < Date.now()) {
    throw new HttpError(
      400,
      "PASSWORD_RESET_INVALID",
      "The link is unknown, already used, replaced or expired.",
    );
  }
  // The link stays valid when the password is too easy to guess.
  assertNotWeak(password, customer.email);
  customer.passwordHash = hashPassword(password);
  db.passwordResets.delete(resetToken);
  // Every session of the customer ends. (The real API lets an access token
  // run out by itself, up to 15 minutes; the mock is stricter.)
  for (const session of db.sessions) {
    if (session.customerId === customer.id) db.sessions.delete(session);
  }
  return { status: 204 };
});

route("POST", "/v1/store/auth/refresh", (ctx) => {
  const refresh = ctx.cookies[REFRESH_COOKIE];
  const session = [...db.sessions].find((s) => s.refreshToken === refresh);
  if (!refresh || !session || session.refreshExpiresAt < Date.now()) {
    throw new HttpError(
      401,
      "AUTH_REFRESH_INVALID",
      "The session has ended. Please sign in again.",
      undefined,
      clearCookies(),
    );
  }
  const customer = db.customers.get(session.customerId);
  db.sessions.delete(session);
  if (!customer || customer.blocked) {
    throw new HttpError(
      403,
      "CUSTOMER_BLOCKED",
      "This account is blocked.",
      undefined,
      clearCookies(),
    );
  }
  // Refresh tokens rotate: the old one stops working.
  return startSession(customer);
});

route("POST", "/v1/store/auth/logout", (ctx) => {
  const refresh = ctx.cookies[REFRESH_COOKIE];
  const access = ctx.cookies[ACCESS_COOKIE];
  for (const session of db.sessions) {
    if (session.refreshToken === refresh || session.accessToken === access) {
      db.sessions.delete(session);
    }
  }
  return { status: 204, setCookies: clearCookies() };
});

route("POST", "/v1/store/auth/logout-all", (ctx) => {
  const customer = requireCustomer(ctx);
  for (const session of db.sessions) {
    if (session.customerId === customer.id) db.sessions.delete(session);
  }
  return { status: 204, setCookies: clearCookies() };
});

// --- 2 Account --------------------------------------------------------------

route("GET", "/v1/store/me", (ctx) => ({
  body: { customer: customerView(requireCustomer(ctx)) },
}));

route("PATCH", "/v1/store/me", (ctx) => {
  const customer = requireCustomer(ctx);
  const body = objectBody(ctx.body, [
    "firstName",
    "lastName",
    "phone",
    "locale",
  ]);
  for (const key of ["firstName", "lastName"] as const) {
    const value = body[key];
    if (value === undefined) continue;
    const text = typeof value === "string" ? value.trim() : "";
    if (text.length < 1 || text.length > 80) {
      throw validationFailed(key, `${key} must be 1 to 80 characters`);
    }
    customer[key] = text;
  }
  if (body.phone !== undefined) {
    if (typeof body.phone !== "string" || !PHONE.test(body.phone)) {
      throw validationFailed("phone", "phone must be in international format");
    }
    customer.phone = body.phone;
  }
  customer.locale = optionalLocale(body.locale, customer.locale);
  return { body: { customer: customerView(customer) } };
});

/** The referral code and link of an account (doc 21). */
function referralOf(customer: CustomerRecord) {
  // Accounts from before the codes get one on first request.
  customer.referralCode ??= makeReferralCode();
  const mine = db.referrals.filter(
    (record) => record.referrerId === customer.id,
  );
  return {
    code: customer.referralCode,
    link: `${SHOP_URL}/?ref=${customer.referralCode}`,
    counts: {
      registered: mine.filter((r) => r.status === "registered").length,
      qualified: mine.filter((r) => r.status === "qualified").length,
    },
    records: mine,
  };
}

/** "ra***@example.com": the invited person's address, masked (doc 21). */
function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 2)}***@${domain}`;
}

route("GET", "/v1/store/me/overview", (ctx) => {
  const customer = requireCustomer(ctx);
  const orders = ordersOf(customer);
  const referral = referralOf(customer);
  return {
    body: {
      customer: customerView(customer),
      memberSince: customer.createdAt,
      counts: {
        orders: orders.length,
        openOrders: orders.filter((order) =>
          ["confirmed", "processing", "dispatched"].includes(order.status),
        ).length,
        invoices: documentsOf(customer).length,
        wishlists: wishlistsOf(customer).length,
        wishlistItems: customer.wishlists.reduce(
          (sum, list) => sum + list.items.length,
          0,
        ),
        addresses: customer.addresses.length,
        openIssues: openIssuesOf(customer).length,
      },
      defaultAddress:
        customer.addresses.find((address) => address.isDefault) ?? null,
      referral: {
        code: referral.code,
        link: referral.link,
        counts: referral.counts,
      },
      rewards: overviewRewards(customer),
      locale: customer.locale,
    },
  };
});

route("POST", "/v1/store/me/delete", (ctx) => {
  const customer = requireCustomer(ctx);
  const body = objectBody(ctx.body, ["password", "confirm"]);
  if (body.confirm !== true) {
    throw validationFailed("confirm", "confirm must be true");
  }
  if (
    typeof body.password !== "string" ||
    customer.passwordHash !== hashPassword(body.password)
  ) {
    throw new HttpError(
      401,
      "CUSTOMER_CREDENTIALS_INVALID",
      "The password is incorrect.",
    );
  }
  const open = ordersOf(customer).filter((order) =>
    ["pending_payment", "confirmed", "processing", "dispatched"].includes(
      order.status,
    ),
  );
  const openReturns = openReturnsOf(customer).length;
  const openIssues = openIssuesOf(customer).length;
  if (open.length > 0 || openReturns > 0 || openIssues > 0) {
    throw new HttpError(
      409,
      "CUSTOMER_HAS_OPEN_ORDERS",
      "The account cannot be deleted while an order, a return or a report is open.",
      {
        orderNumbers: open.map((order) => order.orderNumber),
        openReturns,
        openIssues,
      },
    );
  }
  // Everything personal goes; the record keeps its id for the books.
  console.log(`[mock] goodbye email (${customer.locale}) to ${customer.email}`);
  forgetAlertsOf(customer);
  customer.email = `deleted:${customer.id}`;
  customer.firstName = null;
  customer.lastName = null;
  customer.phone = null;
  customer.passwordHash = null;
  customer.referralCode = null;
  customer.addresses = [];
  customer.wishlists = [];
  customer.cart = [];
  customer.discountCode = null;
  customer.communication = {
    whatsappNumber: null,
    whatsappOptIn: false,
    whatsappOptInAt: null,
    marketingOptIn: false,
    marketingOptInAt: null,
    marketingOptOutAt: null,
  };
  customer.marketingConsent = null;
  customer.deletedAt = new Date().toISOString();
  db.referrals = db.referrals.filter(
    (record) =>
      record.referredId !== customer.id && record.referrerId !== customer.id,
  );
  for (const session of db.sessions) {
    if (session.customerId === customer.id) db.sessions.delete(session);
  }
  return { status: 204, setCookies: clearCookies() };
});

/**
 * The lookup of a code before the account exists (CUSTOMER_ACCOUNTS 7,
 * 2026-11-02): the code of an active, registered account, in any case.
 */
route("GET", "/v1/store/referral-codes/:code", (ctx) => {
  const code = ctx.params.code.trim().toUpperCase();
  const inviter = REFERRAL_CODE.test(code)
    ? [...db.customers.values()].find(
        (candidate) =>
          candidate.referralCode === code &&
          candidate.kind === "registered" &&
          candidate.deletedAt === null &&
          !candidate.blocked,
      )
    : undefined;
  if (!inviter) {
    throw new HttpError(
      404,
      "REFERRAL_CODE_UNKNOWN",
      "This referral code is not known.",
    );
  }
  return {
    body: { valid: true, inviter: { firstName: inviter.firstName ?? null } },
  };
});

route("GET", "/v1/store/me/referral", (ctx) => {
  const customer = requireCustomer(ctx);
  const referral = referralOf(customer);
  return {
    body: {
      referral: {
        code: referral.code,
        link: referral.link,
        counts: referral.counts,
        invitees: referral.records.map((record) => {
          const invited = db.customers.get(record.referredId);
          const gone = !invited || invited.deletedAt !== null;
          return {
            name: gone
              ? null
              : `${invited.firstName ?? ""} ${invited.lastName ?? ""}`.trim(),
            email: gone ? null : maskEmail(invited.email),
            status: record.status,
            registeredAt: record.registeredAt,
            qualifiedAt: record.qualifiedAt,
          };
        }),
      },
    },
  };
});

route("PATCH", "/v1/store/me/communication", (ctx) => {
  const customer = requireCustomer(ctx);
  const body = objectBody(ctx.body, [
    "whatsappNumber",
    "whatsappOptIn",
    "marketingOptIn",
    "marketingWordingVersion",
  ]);
  if (
    body.marketingWordingVersion !== undefined &&
    (typeof body.marketingWordingVersion !== "number" ||
      !Number.isInteger(body.marketingWordingVersion) ||
      body.marketingWordingVersion < 1)
  ) {
    throw validationFailed(
      "marketingWordingVersion",
      "marketingWordingVersion must be a positive integer",
    );
  }
  const now = new Date().toISOString();
  const communication = customer.communication;
  if (body.whatsappNumber !== undefined) {
    if (
      body.whatsappNumber !== null &&
      (typeof body.whatsappNumber !== "string" ||
        !PHONE.test(body.whatsappNumber))
    ) {
      throw validationFailed(
        "whatsappNumber",
        "whatsappNumber must be in international format",
      );
    }
    communication.whatsappNumber = body.whatsappNumber;
  }
  for (const key of ["whatsappOptIn", "marketingOptIn"] as const) {
    if (body[key] !== undefined && typeof body[key] !== "boolean") {
      throw validationFailed(key, `${key} must be a boolean value`);
    }
  }
  if (typeof body.whatsappOptIn === "boolean") {
    communication.whatsappOptIn = body.whatsappOptIn;
    communication.whatsappOptInAt = body.whatsappOptIn ? now : null;
  }
  if (typeof body.marketingOptIn === "boolean") {
    // A yes that switches the news on is kept as given signed in (doc 29);
    // one in force keeps its first record.
    // `marketingWordingVersion` renews the words of a yes that is on
    // already (doc 35); since 2026-12-28 every yes in force allows every
    // marketing email, so it changes nothing the shop is answered.
    if (body.marketingOptIn && !communication.marketingOptIn) {
      customer.marketingConsent = { source: "profile", signedIn: true };
    }
    communication.marketingOptIn = body.marketingOptIn;
    if (body.marketingOptIn) communication.marketingOptInAt = now;
    else communication.marketingOptOutAt = now;
  }
  return { body: { communication: communicationView(customer) } };
});

// --- 33 Cookie consent ------------------------------------------------------

// The route lists `consentId` alone: any other query field is refused, a
// `locale` too (seen at the API, 2027-01-02). The language of the page
// comes as `Accept-Language`.
route("GET", "/v1/store/cookie-consent", (ctx) => {
  for (const key of ctx.url.searchParams.keys()) {
    if (key !== "consentId") {
      throw validationFailed(key, `property ${key} should not exist`);
    }
  }
  return { body: cookieConsentView(ctx.url.searchParams.get("consentId")) };
});

route("POST", "/v1/store/cookie-consent", (ctx) => ({
  body: recordCookieConsent(ctx.body, ctx.locale),
}));

// --- 6 Settings and legal texts ---------------------------------------------

route("GET", "/v1/store/settings", () => ({
  // `chatbot.enabled` (36): whether the shop shows the chat button.
  body: { ...settingsView(), chatbot: chatbotSetting() },
}));

// The ways of paying the payment page offers now (doc 10.6).
route("GET", "/v1/store/payment-methods", () => {
  if (!paymentMethodsAnswering()) {
    throw new HttpError(
      503,
      "SERVICE_UNAVAILABLE",
      "The mock was told not to answer the ways of paying.",
    );
  }
  return {
    headers: { "Cache-Control": "public, max-age=300" },
    body: paymentMethodsView(),
  };
});

route("GET", "/v1/store/legal", (ctx) => ({ body: legalList(ctx.locale) }));

// By the type or by the address of the page in either language. A key that
// names no page answers 404 like a page without a published version (until
// 2026-11-11 an unknown type answered 400).
route("GET", "/v1/store/legal/:key", (ctx) => {
  // `?version=N` (since 2026-12-26): an earlier published version.
  const raw = ctx.url.searchParams.get("version");
  if (raw !== null && !/^[1-9]\d*$/.test(raw)) {
    throw validationFailed("version", "version must not be less than 1");
  }
  const document = legalDocument(
    ctx.params.key,
    ctx.locale,
    raw === null ? undefined : Number(raw),
  );
  if (!document) {
    throw new HttpError(
      404,
      "LEGAL_DOCUMENT_NOT_FOUND",
      "This legal text is not published yet.",
    );
  }
  return { body: { document } };
});

// --- 7 Catalogue ------------------------------------------------------------

route("GET", "/v1/store/categories", (ctx) => ({
  body: categoryTree(ctx.locale),
}));

function slugParam(ctx: Context): string {
  const slug = ctx.params.slug;
  if (!SLUG.test(slug) || slug.length > 120) {
    throw new HttpError(404, "NOT_FOUND", "Not found.");
  }
  return slug;
}

route("GET", "/v1/store/categories/:slug", (ctx) => {
  const record = categoryBySlug(slugParam(ctx));
  if (!record) {
    throw new HttpError(
      404,
      "CATEGORY_NOT_FOUND",
      "This category does not exist.",
    );
  }
  return { body: { category: categoryDetail(record, ctx.locale) } };
});

const PRODUCT_QUERY_KEYS = [
  "locale",
  "category",
  "q",
  "tag",
  "brand",
  "storageType",
  "packSize",
  "onSale",
  "available",
  "orderable",
  "featured",
  "minPrice",
  "maxPrice",
  "sort",
  "view",
  "page",
  "limit",
];
const SORTS = [
  "recommended",
  "relevance",
  "newest",
  "price_asc",
  "price_desc",
  "discount",
  "name",
];
const VIEWS = ["product", "variants_by_product", "variants_by_size"];
const STORAGE_TYPES = ["ambient", "chilled", "frozen"];
/** `500g`, `1kg`, `0.5l`, `6pcs`: a size and a unit, no space. */
const PACK_SIZE = /^\d+(?:\.\d+)?(?:g|kg|ml|l|pcs)$/;

/** The repeated values of a parameter (`brand=a&brand=b`), or nothing. */
function listParam(
  url: URL,
  key: string,
  check?: (value: string) => boolean,
  hint?: string,
): string[] | undefined {
  const values = url.searchParams.getAll(key);
  if (values.length === 0) return undefined;
  for (const value of values) {
    if (value === "" || value.length > 80 || (check && !check(value))) {
      throw validationFailed(key, hint ?? `${key} has an invalid value`);
    }
  }
  return values;
}

/** The query of the product list and of its facets, checked like the API does. */
function productQueryOf(url: URL): ProductQuery {
  for (const key of url.searchParams.keys()) {
    if (!PRODUCT_QUERY_KEYS.includes(key)) {
      throw validationFailed(key, `property ${key} should not exist`);
    }
  }
  const q = url.searchParams.get("q") ?? undefined;
  if (q !== undefined && (q.trim().length < 2 || q.length > 80)) {
    throw validationFailed(
      "q",
      "q must be longer than or equal to 2 characters",
    );
  }
  const sort = url.searchParams.get("sort") ?? undefined;
  if (sort !== undefined && !SORTS.includes(sort)) {
    throw validationFailed("sort", `sort must be one of: ${SORTS.join(", ")}`);
  }
  const view = url.searchParams.get("view") ?? undefined;
  if (view !== undefined && !VIEWS.includes(view)) {
    throw validationFailed("view", `view must be one of: ${VIEWS.join(", ")}`);
  }
  return {
    category: url.searchParams.get("category") ?? undefined,
    q: q?.trim(),
    tag: listParam(url, "tag"),
    brand: listParam(url, "brand"),
    storageType: listParam(
      url,
      "storageType",
      (value) => STORAGE_TYPES.includes(value),
      `storageType must be one of: ${STORAGE_TYPES.join(", ")}`,
    ) as ProductQuery["storageType"],
    packSize: listParam(
      url,
      "packSize",
      (value) => PACK_SIZE.test(value),
      "packSize must be a size and a unit without a space, for example 1kg",
    ),
    onSale: booleanParam(url, "onSale"),
    available: booleanParam(url, "available"),
    orderable: booleanParam(url, "orderable"),
    featured: booleanParam(url, "featured"),
    minPrice: intParam(url, "minPrice", 0, 1_000_000_000),
    maxPrice: intParam(url, "maxPrice", 0, 1_000_000_000),
    sort: sort as ProductQuery["sort"],
    view: view as ProductQuery["view"],
    page: intParam(url, "page", 1, 500),
    limit: intParam(url, "limit", 1, 100),
  };
}

route("GET", "/v1/store/products", (ctx) => {
  const result = listProducts(productQueryOf(ctx.url), ctx.locale);
  if ("error" in result) {
    throw new HttpError(
      404,
      "CATEGORY_NOT_FOUND",
      "This category does not exist.",
    );
  }
  return { body: result };
});

// Before the product page: "facets" is not a slug.
route("GET", "/v1/store/products/facets", (ctx) => {
  const result = productFacets(productQueryOf(ctx.url), ctx.locale);
  if ("error" in result) {
    throw new HttpError(
      404,
      "CATEGORY_NOT_FOUND",
      "This category does not exist.",
    );
  }
  return { body: result };
});

// The dropdown of the search field (doc 28.1): the query checked like the
// API does, the numbers as upper limits.
const SUGGEST_LIMITS = {
  limit: [12, 6],
  terms: [10, 5],
  categories: [10, 4],
  brands: [10, 4],
} as const;
route("GET", "/v1/store/search/suggest", (ctx) => {
  for (const key of ctx.url.searchParams.keys()) {
    if (key !== "q" && key !== "locale" && !(key in SUGGEST_LIMITS)) {
      throw validationFailed(key, `property ${key} should not exist`);
    }
  }
  const q = ctx.url.searchParams.get("q") ?? "";
  if (q.trim().length < 2 || q.length > 80) {
    throw validationFailed(
      "q",
      "q must be longer than or equal to 2 characters",
    );
  }
  const limit = (key: keyof typeof SUGGEST_LIMITS) =>
    intParam(ctx.url, key, 0, SUGGEST_LIMITS[key][0]) ?? SUGGEST_LIMITS[key][1];
  return {
    body: suggestSearch(q, ctx.locale, {
      limit: limit("limit"),
      terms: limit("terms"),
      categories: limit("categories"),
      brands: limit("brands"),
    }),
  };
});

// The URL of a pack size, or the base slug of a product (its default size).
route("GET", "/v1/store/products/:slug", (ctx) => {
  const found = productBySlug(slugParam(ctx));
  if (!found) {
    throw new HttpError(
      404,
      "PRODUCT_NOT_FOUND",
      "This product does not exist.",
    );
  }
  return {
    body: { product: productDetail(found.product, found.variant, ctx.locale) },
  };
});

// --- 8 Cart -----------------------------------------------------------------

route("POST", "/v1/store/cart/preview", (ctx) => {
  const body = objectBody(ctx.body, [
    "items",
    "discountCode",
    "email",
    "discountEmailToken",
    "cartKey",
  ]);
  const items = cartItems(body.items, 1);
  // The key of the visitor's recorded cart (doc 34): noted, and nothing
  // about the answer changes.
  notePreview(optionalCartKey(body.cartKey));
  // For a code that is for some email addresses (9.6): the guest's
  // address, and the proof that it was confirmed.
  const email = body.email === undefined ? undefined : emailOf(body.email);
  const discountEmailToken = discountEmailTokenOf(body.discountEmailToken);
  // A visitor prices a code before the guest checkout (doc 20): the bill
  // carries the discount, or the code with the reason it does not apply.
  // The preview never refuses a code.
  if (body.discountCode === undefined) {
    return { body: billOf(items, ctx.locale) };
  }
  if (
    typeof body.discountCode !== "string" ||
    body.discountCode.trim() === "" ||
    body.discountCode.length > 40
  ) {
    throw validationFailed(
      "discountCode",
      "discountCode must be 1 to 40 characters",
    );
  }
  return {
    body: billOf(items, ctx.locale, {
      id: "",
      discountCode: body.discountCode.trim().toUpperCase(),
      email,
      discountEmailToken,
    }),
  };
});

route("GET", "/v1/store/cart", (ctx) => {
  const customer = requireCustomer(ctx);
  return { body: billOf(customer.cart, ctx.locale, customer) };
});

route("POST", "/v1/store/cart/merge", (ctx) => {
  const customer = requireCustomer(ctx);
  const body = objectBody(ctx.body, ["items", "cartKey"]);
  // The record of the visitor's cart becomes the customer's (doc 34).
  linkCartToCustomer(optionalCartKey(body.cartKey), customer.id);
  for (const item of cartItems(body.items, 1)) {
    // Unknown or disabled pack sizes are dropped silently; the larger
    // quantity wins.
    if (!findVariant(item.variantId)?.variant.isEnabled) continue;
    const existing = customer.cart.find((i) => i.variantId === item.variantId);
    if (existing)
      existing.quantity = Math.max(existing.quantity, item.quantity);
    else if (customer.cart.length < CART_MAX_LINES)
      customer.cart.push({ ...item });
  }
  return { body: billOf(customer.cart, ctx.locale, customer) };
});

// The cart of a visitor who allows analytics (doc 34). Never an error of
// the cart: `{ tracked: false }` when nothing was recorded.
route("POST", "/v1/store/cart/track", (ctx) => ({ body: trackCart(ctx.body) }));

// What is known of the visit of a signed-in customer's cart (doc 34, since
// 2026-12-27): where it came from, and that the checkout page was opened.
route("POST", "/v1/store/cart/visit", (ctx) => {
  const customer = requireCustomer(ctx);
  return {
    body: recordCustomerVisit(ctx.body, customer.id, customer.cart.length > 0),
  };
});

function variantIdParam(ctx: Context): string {
  if (!OBJECT_ID.test(ctx.params.variantId)) {
    throw validationFailed("variantId", "The id in the URL is not valid.");
  }
  return ctx.params.variantId;
}

route("PUT", "/v1/store/cart/items/:variantId", (ctx) => {
  const customer = requireCustomer(ctx);
  const variantId = variantIdParam(ctx);
  const body = objectBody(ctx.body, ["quantity"]);
  const quantity = body.quantity;
  if (
    typeof quantity !== "number" ||
    !Number.isInteger(quantity) ||
    quantity < 0 ||
    quantity > 10_000
  ) {
    throw validationFailed(
      "quantity",
      "quantity must be an integer from 0 to 10000",
    );
  }
  const existing = customer.cart.find((i) => i.variantId === variantId);
  if (quantity === 0) {
    customer.cart = customer.cart.filter((i) => i.variantId !== variantId);
  } else if (!findVariant(variantId)?.variant.isEnabled) {
    throw new HttpError(
      404,
      "CART_PRODUCT_NOT_FOUND",
      "No such pack size, or it is switched off.",
    );
  } else if (existing) {
    existing.quantity = quantity;
  } else if (customer.cart.length >= CART_MAX_LINES) {
    throw new HttpError(400, "CART_FULL", "The cart is full.", {
      maximum: CART_MAX_LINES,
    });
  } else {
    customer.cart.push({ variantId, quantity });
  }
  return { body: billOf(customer.cart, ctx.locale, customer) };
});

route("DELETE", "/v1/store/cart/items/:variantId", (ctx) => {
  const customer = requireCustomer(ctx);
  const variantId = variantIdParam(ctx);
  customer.cart = customer.cart.filter((i) => i.variantId !== variantId);
  return { body: billOf(customer.cart, ctx.locale, customer) };
});

route("DELETE", "/v1/store/cart", (ctx) => {
  const customer = requireCustomer(ctx);
  customer.cart = [];
  return { body: billOf(customer.cart, ctx.locale, customer) };
});

// --- 16 Wishlist (doc 16) ---------------------------------------------------

const WISHLIST_MAX = 200;

/** The entries of a preview or a merge: 1 to 200, each product once. */
function wishlistEntries(
  value: unknown,
): { productId: string; variantId: string | null }[] {
  if (
    !Array.isArray(value) ||
    value.length < 1 ||
    value.length > WISHLIST_MAX
  ) {
    throw validationFailed("items", "items must contain 1 to 200 entries");
  }
  const seen = new Set<string>();
  return value.map((entry, index) => {
    const item = objectBody(entry, ["productId", "variantId"]);
    if (typeof item.productId !== "string" || !OBJECT_ID.test(item.productId)) {
      throw validationFailed(
        `items.${index}.productId`,
        "productId must be an id",
      );
    }
    if (
      item.variantId !== undefined &&
      (typeof item.variantId !== "string" || !OBJECT_ID.test(item.variantId))
    ) {
      throw validationFailed(
        `items.${index}.variantId`,
        "variantId must be an id",
      );
    }
    if (seen.has(item.productId)) {
      throw validationFailed("items", "items must not contain a product twice");
    }
    seen.add(item.productId);
    return {
      productId: item.productId,
      variantId: typeof item.variantId === "string" ? item.variantId : null,
    };
  });
}

const WISHLISTS_MAX = 20;
const WISHLIST_NAME_MAX = 40;
const DEFAULT_LIST_NAME = { en: "My Favourites", de: "Meine Favoriten" };

let wishlistSequence = 0;

function newWishlist(
  customer: CustomerRecord,
  name: string,
  isDefault: boolean,
): WishlistListRecord {
  wishlistSequence += 1;
  const now = new Date().toISOString();
  const list: WishlistListRecord = {
    id: `66fa${wishlistSequence.toString(16).padStart(20, "0")}`,
    name,
    isDefault,
    items: [],
    createdAt: now,
    updatedAt: now,
  };
  customer.wishlists.push(list);
  return list;
}

/**
 * The default list (doc 16.2): the one the heart adds to and the old routes
 * address. Without any list, a fresh one appears on the first look.
 */
function defaultWishlist(customer: CustomerRecord): WishlistListRecord {
  const found = customer.wishlists.find((list) => list.isDefault);
  if (found) return found;
  if (customer.wishlists[0]) {
    customer.wishlists[0].isDefault = true;
    return customer.wishlists[0];
  }
  return newWishlist(customer, DEFAULT_LIST_NAME[customer.locale], true);
}

function findWishlist(
  customer: CustomerRecord,
  id: string,
): WishlistListRecord {
  const list = customer.wishlists.find((candidate) => candidate.id === id);
  if (!OBJECT_ID.test(id) || !list) {
    throw new HttpError(404, "WISHLIST_NOT_FOUND", "This list does not exist.");
  }
  return list;
}

/** Products that left the shop are dropped from a stored list (doc 16). */
function tidyWishlist(list: WishlistListRecord): void {
  list.items = list.items.filter((entry) => soldProduct(entry.productId));
}

function wishlistSummaryOf(list: WishlistListRecord) {
  tidyWishlist(list);
  return {
    id: list.id,
    name: list.name,
    isDefault: list.isDefault,
    count: list.items.length,
    createdAt: list.createdAt,
    updatedAt: list.updatedAt,
  };
}

/** The lists, the default first, then by age. */
function wishlistsOf(customer: CustomerRecord) {
  defaultWishlist(customer);
  return [...customer.wishlists].sort(
    (a, b) => Number(b.isDefault) - Number(a.isDefault),
  );
}

function listView(list: WishlistListRecord, locale: Locale) {
  tidyWishlist(list);
  return { body: wishlistView(list.items, locale, wishlistSummaryOf(list)) };
}

/** A list's name as the customer typed it: 1 to 40 characters, unique whatever the case. */
function wishlistNameOf(
  customer: CustomerRecord,
  value: unknown,
  except?: WishlistListRecord,
): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (name.length < 1 || name.length > WISHLIST_NAME_MAX) {
    throw validationFailed("name", "name must be 1 to 40 characters");
  }
  const taken = customer.wishlists.some(
    (list) => list !== except && list.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) {
    throw new HttpError(
      409,
      "WISHLIST_NAME_TAKEN",
      "A list with this name exists already.",
    );
  }
  return name;
}

function makeDefaultWishlist(
  customer: CustomerRecord,
  list: WishlistListRecord,
): void {
  for (const candidate of customer.wishlists) {
    candidate.isDefault = candidate === list;
  }
}

/** Saves a product on a list, or changes its remembered size (doc 16). */
function saveOnWishlist(
  list: WishlistListRecord,
  productId: string,
  rawVariantId: unknown,
): void {
  const product = soldProduct(productId);
  if (!product) {
    throw new HttpError(
      404,
      "PRODUCT_NOT_FOUND",
      "No such product, or it is not in the shop.",
    );
  }
  let variantId: string | null = null;
  if (rawVariantId !== undefined) {
    if (typeof rawVariantId !== "string" || !OBJECT_ID.test(rawVariantId)) {
      throw validationFailed("variantId", "variantId must be an id");
    }
    if (!enabledVariants(product).some((v) => v.id === rawVariantId)) {
      throw new HttpError(
        404,
        "PRODUCT_VARIANT_NOT_FOUND",
        "The pack size is not one of this product's, or is switched off.",
      );
    }
    variantId = rawVariantId;
  }
  const existing = list.items.find((e) => e.productId === productId);
  if (existing) {
    existing.variantId = variantId;
  } else if (list.items.length >= WISHLIST_MAX) {
    throw new HttpError(400, "WISHLIST_FULL", "The wishlist is full.", {
      maximum: WISHLIST_MAX,
    });
  } else {
    list.items.unshift({
      productId,
      variantId,
      addedAt: new Date().toISOString(),
    });
  }
  list.updatedAt = new Date().toISOString();
}

route("POST", "/v1/store/wishlist/preview", (ctx) => {
  const body = objectBody(ctx.body, ["items"]);
  const entries = wishlistEntries(body.items).map((entry) => ({
    ...entry,
    addedAt: null,
  }));
  return { body: wishlistView(entries, ctx.locale) };
});

route("GET", "/v1/store/wishlist", (ctx) => {
  const customer = requireCustomer(ctx);
  return listView(defaultWishlist(customer), ctx.locale);
});

function productIdParam(ctx: Context): string {
  if (!OBJECT_ID.test(ctx.params.productId)) {
    throw validationFailed("productId", "The id in the URL is not valid.");
  }
  return ctx.params.productId;
}

route("PUT", "/v1/store/wishlist/items/:productId", (ctx) => {
  const customer = requireCustomer(ctx);
  const body = objectBody(ctx.body, ["variantId"]);
  const list = defaultWishlist(customer);
  saveOnWishlist(list, productIdParam(ctx), body.variantId);
  return listView(list, ctx.locale);
});

route("DELETE", "/v1/store/wishlist/items/:productId", (ctx) => {
  const customer = requireCustomer(ctx);
  const productId = productIdParam(ctx);
  const list = defaultWishlist(customer);
  list.items = list.items.filter((e) => e.productId !== productId);
  return listView(list, ctx.locale);
});

route("DELETE", "/v1/store/wishlist", (ctx) => {
  const customer = requireCustomer(ctx);
  const list = defaultWishlist(customer);
  list.items = [];
  return listView(list, ctx.locale);
});

route("POST", "/v1/store/wishlist/merge", (ctx) => {
  const customer = requireCustomer(ctx);
  const body = objectBody(ctx.body, ["items"]);
  const list = defaultWishlist(customer);
  // The visitor's list is newest first: taken in reverse, each new product
  // lands at the front, so the order stays. Saved products keep their
  // size; a full list drops the rest silently.
  for (const entry of wishlistEntries(body.items).reverse()) {
    const product = soldProduct(entry.productId);
    if (!product) continue;
    if (list.items.some((e) => e.productId === entry.productId)) continue;
    if (list.items.length >= WISHLIST_MAX) break;
    const sold = enabledVariants(product).some((v) => v.id === entry.variantId);
    list.items.unshift({
      productId: entry.productId,
      variantId: sold ? entry.variantId : null,
      addedAt: new Date().toISOString(),
    });
  }
  return listView(list, ctx.locale);
});

// --- 16.2 Several named lists (doc 16.2, CUSTOMER_ACCOUNTS 6) --------------

route("GET", "/v1/store/wishlists", (ctx) => ({
  body: { items: wishlistsOf(requireCustomer(ctx)).map(wishlistSummaryOf) },
}));

route("POST", "/v1/store/wishlists", (ctx) => {
  const customer = requireCustomer(ctx);
  const body = objectBody(ctx.body, ["name", "isDefault"]);
  defaultWishlist(customer);
  if (customer.wishlists.length >= WISHLISTS_MAX) {
    throw new HttpError(
      400,
      "WISHLIST_LIMIT_REACHED",
      "You can have up to 20 lists.",
    );
  }
  const name = wishlistNameOf(customer, body.name);
  if (body.isDefault !== undefined && typeof body.isDefault !== "boolean") {
    throw validationFailed("isDefault", "isDefault must be a boolean value");
  }
  const list = newWishlist(customer, name, false);
  if (body.isDefault === true) makeDefaultWishlist(customer, list);
  return { status: 201, body: { wishlist: wishlistSummaryOf(list) } };
});

route("GET", "/v1/store/wishlists/:id", (ctx) => {
  const customer = requireCustomer(ctx);
  return listView(findWishlist(customer, ctx.params.id), ctx.locale);
});

route("PATCH", "/v1/store/wishlists/:id", (ctx) => {
  const customer = requireCustomer(ctx);
  const list = findWishlist(customer, ctx.params.id);
  const body = objectBody(ctx.body, ["name", "isDefault"]);
  if (body.name !== undefined) {
    list.name = wishlistNameOf(customer, body.name, list);
  }
  if (body.isDefault !== undefined && typeof body.isDefault !== "boolean") {
    throw validationFailed("isDefault", "isDefault must be a boolean value");
  }
  // `false` is ignored: there is always one default.
  if (body.isDefault === true) makeDefaultWishlist(customer, list);
  list.updatedAt = new Date().toISOString();
  return { body: { wishlist: wishlistSummaryOf(list) } };
});

route("DELETE", "/v1/store/wishlists/:id", (ctx) => {
  const customer = requireCustomer(ctx);
  const list = findWishlist(customer, ctx.params.id);
  customer.wishlists = customer.wishlists.filter((c) => c !== list);
  // The oldest remaining list becomes the default; none: a fresh one appears later.
  if (list.isDefault && customer.wishlists[0]) {
    customer.wishlists[0].isDefault = true;
  }
  return { status: 204 };
});

route("PUT", "/v1/store/wishlists/:id/items/:productId", (ctx) => {
  const customer = requireCustomer(ctx);
  const list = findWishlist(customer, ctx.params.id);
  const body = objectBody(ctx.body, ["variantId"]);
  saveOnWishlist(list, productIdParam(ctx), body.variantId);
  return listView(list, ctx.locale);
});

route("DELETE", "/v1/store/wishlists/:id/items/:productId", (ctx) => {
  const customer = requireCustomer(ctx);
  const list = findWishlist(customer, ctx.params.id);
  const productId = productIdParam(ctx);
  list.items = list.items.filter((e) => e.productId !== productId);
  return listView(list, ctx.locale);
});

route("POST", "/v1/store/wishlists/:id/items/:productId/transfer", (ctx) => {
  const customer = requireCustomer(ctx);
  const list = findWishlist(customer, ctx.params.id);
  const productId = productIdParam(ctx);
  const body = objectBody(ctx.body, ["to", "copy"]);
  if (typeof body.to !== "string" || !OBJECT_ID.test(body.to)) {
    throw validationFailed("to", "to must be an id");
  }
  if (body.copy !== undefined && typeof body.copy !== "boolean") {
    throw validationFailed("copy", "copy must be a boolean value");
  }
  const target = findWishlist(customer, body.to);
  const entry = list.items.find((e) => e.productId === productId);
  if (!entry) {
    throw new HttpError(
      404,
      "PRODUCT_NOT_FOUND",
      "The product is not on this list.",
    );
  }
  // A product that is on the other list already stays as it is there.
  if (!target.items.some((e) => e.productId === productId)) {
    if (target.items.length >= WISHLIST_MAX) {
      throw new HttpError(400, "WISHLIST_FULL", "The wishlist is full.", {
        maximum: WISHLIST_MAX,
      });
    }
    target.items.unshift({ ...entry, addedAt: new Date().toISOString() });
    target.updatedAt = new Date().toISOString();
  }
  if (body.copy !== true) {
    list.items = list.items.filter((e) => e !== entry);
    list.updatedAt = new Date().toISOString();
  }
  return listView(list, ctx.locale);
});

route("DELETE", "/v1/store/wishlists/:id/items", (ctx) => {
  const customer = requireCustomer(ctx);
  const list = findWishlist(customer, ctx.params.id);
  list.items = [];
  list.updatedAt = new Date().toISOString();
  return listView(list, ctx.locale);
});

// --- Order reviews (doc ORDER_REVIEWS) ---------------------------------------

const REVIEW_TEXT_MIN = 10;
const REVIEW_TEXT_MAX = 2000;

/** "Priya S.": the first name and the initial of the last name. */
function authorNameOf(review: ReviewRecord): string {
  const customer = db.customers.get(review.customerId);
  if (!customer) return "Customer";
  const first = customer.firstName ?? "Customer";
  const initial = (customer.lastName ?? "").trim().charAt(0);
  return initial ? `${first} ${initial}.` : first;
}

/**
 * A review as everyone sees it: since 2026-12-28 without a date and
 * without the answer of Radhe Foods (owner).
 */
function publicReviewView(review: ReviewRecord) {
  return {
    id: review.id,
    rating: review.rating,
    text: review.text,
    locale: review.locale,
    authorName: authorNameOf(review),
    verifiedPurchase: true as const,
  };
}

/**
 * A review as its author sees it: the public view with its dates, the
 * answer of Radhe Foods, the order and the status.
 */
function myReviewView(review: ReviewRecord) {
  return {
    ...publicReviewView(review),
    writtenAt: review.writtenAt,
    publishedAt: review.publishedAt,
    reply: review.reply,
    orderNumber: review.orderNumber,
    status: review.status,
    rejectionNote: review.rejectionNote,
  };
}

function reviewOfOrder(orderNumber: string): ReviewRecord | undefined {
  return [...db.reviews.values()].find(
    (review) => review.orderNumber === orderNumber,
  );
}

route("GET", "/v1/store/reviews", (ctx) => {
  const page = intParam(ctx.url, "page", 1, 500) ?? 1;
  const limit = intParam(ctx.url, "limit", 1, 50) ?? 10;
  const rating = intParam(ctx.url, "rating", 1, 5);
  const published = [...db.reviews.values()]
    .filter((review) => review.status === "published")
    .sort((a, b) => Date.parse(b.publishedAt!) - Date.parse(a.publishedAt!));
  const distribution = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
  let sum = 0;
  for (const review of published) {
    distribution[String(review.rating) as keyof typeof distribution] += 1;
    sum += review.rating;
  }
  const filtered =
    rating === undefined
      ? published
      : published.filter((review) => review.rating === rating);
  const total = filtered.length;
  return {
    body: {
      items: filtered
        .slice((page - 1) * limit, page * limit)
        .map(publicReviewView),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      summary: {
        average:
          published.length > 0
            ? Math.round((sum / published.length) * 10) / 10
            : null,
        count: published.length,
        distribution,
      },
    },
  };
});

route("GET", "/v1/store/orders/:orderNumber/review", (ctx) => {
  const customer = requireCustomer(ctx);
  const order = findOrder(customer, ctx.params.orderNumber);
  const review = reviewOfOrder(order.orderNumber);
  return {
    body: {
      review: review ? myReviewView(review) : null,
      canReview: order.delivery.deliveredAt !== null && !review,
    },
  };
});

route("POST", "/v1/store/orders/:orderNumber/review", (ctx) => {
  const customer = requireCustomer(ctx);
  const order = findOrder(customer, ctx.params.orderNumber);
  const body = objectBody(ctx.body, ["rating", "text", "locale"]);
  const rating = body.rating;
  if (
    typeof rating !== "number" ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5
  ) {
    throw validationFailed("rating", "rating must be 1 to 5");
  }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (text.length < REVIEW_TEXT_MIN || text.length > REVIEW_TEXT_MAX) {
    throw validationFailed(
      "text",
      `text must be ${REVIEW_TEXT_MIN} to ${REVIEW_TEXT_MAX} characters`,
    );
  }
  if (order.delivery.deliveredAt === null) {
    throw new HttpError(
      409,
      "REVIEW_NOT_POSSIBLE",
      "The order is not delivered yet.",
      { status: order.status },
    );
  }
  if (reviewOfOrder(order.orderNumber)) {
    throw new HttpError(
      409,
      "REVIEW_ALREADY_WRITTEN",
      "The order has its review.",
    );
  }
  const now = new Date().toISOString();
  const review: ReviewRecord = {
    id: `66fb${randomBytes(10).toString("hex")}`,
    customerId: customer.id,
    orderNumber: order.orderNumber,
    rating,
    text,
    locale:
      body.locale === "de" || body.locale === "en" ? body.locale : ctx.locale,
    status: "pending",
    rejectionNote: null,
    reply: null,
    writtenAt: now,
    updatedAt: now,
    publishedAt: null,
  };
  db.reviews.set(review.id, review);
  return { status: 201, body: { review: myReviewView(review) } };
});

route("GET", "/v1/store/me/reviews", (ctx) => {
  const customer = requireCustomer(ctx);
  const items = [...db.reviews.values()]
    .filter((review) => review.customerId === customer.id)
    .sort((a, b) => Date.parse(b.writtenAt) - Date.parse(a.writtenAt))
    .map(myReviewView);
  return { body: { items } };
});

route("GET", "/v1/store/me/reviews/reviewable", (ctx) => {
  const customer = requireCustomer(ctx);
  const items = ordersOf(customer)
    .filter(
      (order) =>
        order.delivery.deliveredAt !== null &&
        !reviewOfOrder(order.orderNumber),
    )
    .sort(
      (a, b) =>
        Date.parse(b.delivery.deliveredAt!) -
        Date.parse(a.delivery.deliveredAt!),
    )
    .slice(0, 50)
    .map((order) => summaryOf(order, ctx.locale));
  return { body: { items } };
});

// Not part of the real API: the admin's decision on a review, for tests
// and for looking at the shop (`{ orderNumber, action, note?, text? }`).
route("POST", "/__mock/review", (ctx) => {
  const body = objectBody(ctx.body, ["orderNumber", "action", "note", "text"]);
  const review = reviewOfOrder(String(body.orderNumber));
  if (!review) throw validationFailed("orderNumber", "no such review");
  const now = new Date().toISOString();
  switch (body.action) {
    case "approve":
      review.status = "published";
      review.publishedAt = review.publishedAt ?? now;
      review.rejectionNote = null;
      // Coins for the reviewer, once (REWARDS 2).
      grantReview(review);
      break;
    case "reject":
      review.status = "rejected";
      review.rejectionNote = String(body.note ?? "Rejected.");
      revokeReview(review);
      break;
    case "reply":
      review.reply = { text: String(body.text ?? ""), at: now };
      break;
    case "delete":
      db.reviews.delete(review.id);
      revokeReview(review);
      return { status: 204 };
    default:
      throw validationFailed(
        "action",
        "action must be approve, reject, reply or delete",
      );
  }
  review.updatedAt = now;
  return { status: 204 };
});

// --- 23 Problem reports (doc 23, CUSTOMER_ACCOUNTS 9) -------------------------

route("GET", "/v1/store/orders/:orderNumber/issues", (ctx) => {
  const customer = requireCustomer(ctx);
  const order = findOrder(customer, ctx.params.orderNumber);
  return { body: orderIssues(order, ctx.locale) };
});

route("POST", "/v1/store/orders/:orderNumber/issues", (ctx) => {
  const customer = requireCustomer(ctx);
  const order = findOrder(customer, ctx.params.orderNumber);
  return {
    status: 201,
    body: { issue: createIssue(customer, order, ctx.body, ctx.locale) },
  };
});

route("POST", "/v1/store/issues/:issueNumber/images", (ctx) => {
  const customer = requireCustomer(ctx);
  const issue = findIssue(customer, ctx.params.issueNumber);
  const multipart = (ctx.body as { multipart?: MultipartBody } | undefined)
    ?.multipart;
  if (!multipart) {
    throw validationFailed("files", "send the pictures as multipart/form-data");
  }
  return {
    status: 201,
    body: { issue: addIssueImages(issue, multipart.files, ctx.locale) },
  };
});

route("DELETE", "/v1/store/issues/:issueNumber/images/:imageId", (ctx) => {
  const customer = requireCustomer(ctx);
  const issue = findIssue(customer, ctx.params.issueNumber);
  return {
    body: { issue: removeIssueImage(issue, ctx.params.imageId, ctx.locale) },
  };
});

route("GET", "/v1/store/issues", (ctx) => ({
  body: listIssues(requireCustomer(ctx), ctx.locale),
}));

route("GET", "/v1/store/issues/:issueNumber", (ctx) => {
  const customer = requireCustomer(ctx);
  return {
    body: {
      issue: issueView(findIssue(customer, ctx.params.issueNumber), ctx.locale),
    },
  };
});

route("POST", "/v1/store/issues/:issueNumber/cancel", (ctx) => {
  const customer = requireCustomer(ctx);
  return {
    body: {
      issue: cancelIssue(
        findIssue(customer, ctx.params.issueNumber),
        ctx.locale,
      ),
    },
  };
});

/** A customer's photo, as uploaded. */
route("GET", "/media/issues/:id", (ctx) => {
  const image = db.issueImages.get(ctx.params.id);
  if (!image) throw new HttpError(404, "NOT_FOUND", "No such picture.");
  return {
    raw: {
      contentType: image.type,
      content: image.data,
      cacheControl: "public, max-age=60",
    },
  };
});

// Not part of the real API: the admin's decision on a report
// (`{ issueNumber, action: "review" | "resolve" | "reject", note?, resolution?, amount? }`).
route("POST", "/__mock/issue", (ctx) => {
  const body = objectBody(ctx.body, [
    "issueNumber",
    "action",
    "note",
    "resolution",
    "amount",
  ]);
  const issue = db.issues.get(String(body.issueNumber).toUpperCase());
  if (!issue) throw validationFailed("issueNumber", "unknown report");
  decideIssue(issue, ctx.body);
  return { status: 204 };
});

// --- 17 Homepage banners (doc 17) -------------------------------------------

route("GET", "/v1/store/banners", (ctx) => ({
  body: { banners: liveBanners().map((b) => bannerView(b, ctx.locale)) },
  headers: { "Cache-Control": "public, max-age=60" },
}));

// --- 30 Homepage sections (doc 30) ------------------------------------------

route("GET", "/v1/store/homepage", (ctx) => {
  if (db.homepage.failing) {
    throw new HttpError(500, "INTERNAL_ERROR", "Something went wrong.");
  }
  return {
    body: homepageView(ctx.locale),
    headers: { "Cache-Control": "public, max-age=60" },
  };
});

// --- 18 FAQ (doc 18) --------------------------------------------------------

route("GET", "/v1/store/faqs", (ctx) => ({
  body: faqsView(ctx.locale),
  headers: { "Cache-Control": "public, max-age=300" },
}));

// --- 19 Blog (doc 19) -------------------------------------------------------

const BLOG_QUERY_KEYS = ["page", "limit", "category", "tag", "q", "locale"];

route("GET", "/v1/store/blog/posts", (ctx) => {
  for (const key of ctx.url.searchParams.keys()) {
    if (!BLOG_QUERY_KEYS.includes(key)) {
      throw validationFailed(key, `property ${key} should not exist`);
    }
  }
  const q = ctx.url.searchParams.get("q") ?? undefined;
  if (q !== undefined && (q.trim().length < 2 || q.length > 80)) {
    throw validationFailed(
      "q",
      "q must be longer than or equal to 2 characters",
    );
  }
  return {
    body: listBlogPosts(
      {
        category: ctx.url.searchParams.get("category") ?? undefined,
        tag: ctx.url.searchParams.get("tag") ?? undefined,
        q: q?.trim(),
        page: intParam(ctx.url, "page", 1, 500),
        limit: intParam(ctx.url, "limit", 1, 100),
      },
      ctx.locale,
    ),
    headers: { "Cache-Control": "public, max-age=300" },
  };
});

route("GET", "/v1/store/blog/posts/:slug", (ctx) => {
  const post = blogPostView(ctx.params.slug, ctx.locale);
  if (!post) {
    throw new HttpError(
      404,
      "BLOG_POST_NOT_FOUND",
      "This article does not exist.",
    );
  }
  return {
    body: { post },
    headers: { "Cache-Control": "public, max-age=300" },
  };
});

route("GET", "/v1/store/blog/categories", (ctx) => ({
  body: blogCategoriesView(ctx.locale),
  headers: { "Cache-Control": "public, max-age=300" },
}));

route("GET", "/v1/store/blog/tags", () => ({
  body: blogTagsView(),
  headers: { "Cache-Control": "public, max-age=300" },
}));

route("GET", "/media/blog/:id/:file", (ctx) => {
  const svg = blogImageSvg(ctx.params.id, ctx.params.file);
  if (!svg) throw new HttpError(404, "NOT_FOUND", "Not found.");
  return {
    raw: {
      contentType: "image/svg+xml",
      content: svg,
      cacheControl: "public, max-age=31536000, immutable",
    },
  };
});

// --- 3 Addresses ------------------------------------------------------------

route("GET", "/v1/store/me/addresses", (ctx) => ({
  body: addresses.list(requireCustomer(ctx)),
}));

route("POST", "/v1/store/me/addresses", (ctx) => ({
  status: 201,
  body: addresses.create(requireCustomer(ctx), ctx.body),
}));

route("PATCH", "/v1/store/me/addresses/:id", (ctx) => ({
  body: addresses.update(requireCustomer(ctx), ctx.params.id, ctx.body),
}));

route("POST", "/v1/store/me/addresses/:id/default", (ctx) => ({
  body: addresses.setDefault(requireCustomer(ctx), ctx.params.id),
}));

route("DELETE", "/v1/store/me/addresses/:id", (ctx) => ({
  body: addresses.remove(requireCustomer(ctx), ctx.params.id),
}));

// --- 9.6 Discount codes on the checkout page --------------------------------

route("PUT", "/v1/store/checkout/discount", (ctx) => ({
  body: applyDiscount(requireCustomer(ctx), ctx.body, ctx.locale),
}));

route("DELETE", "/v1/store/checkout/discount", (ctx) => ({
  body: removeDiscount(requireCustomer(ctx), ctx.locale),
}));

// A guest confirms the email address, for a code that is for some email
// addresses (discount-codes.md 5.1). Both without a session.
route("POST", "/v1/store/checkout/discount/email-verification", (ctx) => ({
  status: 202,
  body: requestDiscountEmailCode(ctx.body, ctx.locale),
}));

route(
  "POST",
  "/v1/store/checkout/discount/email-verification/confirm",
  (ctx) => ({ body: confirmDiscountEmail(ctx.body) }),
);

// --- 24 Points and rewards (doc/REWARDS.md 5) -------------------------------

route("GET", "/v1/store/rewards/program", () => ({
  body: { program: programView() },
}));

route("GET", "/v1/store/me/rewards", (ctx) => ({
  body: myRewards(requireCustomer(ctx)),
}));

route("GET", "/v1/store/me/rewards/transactions", (ctx) => {
  const customer = requireCustomer(ctx);
  const page = Math.max(1, Number(ctx.url.searchParams.get("page") ?? 1) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number(ctx.url.searchParams.get("limit") ?? 20) || 20),
  );
  return { body: historyOf(customer, page, limit) };
});

route("PUT", "/v1/store/checkout/rewards", (ctx) => ({
  body: applyRewards(requireCustomer(ctx), ctx.body, ctx.locale),
}));

route("DELETE", "/v1/store/checkout/rewards", (ctx) => ({
  body: removeRewards(requireCustomer(ctx), ctx.locale),
}));

// Not part of the real API: the admin changes the rules of the coins
// (parts of the settings document, REWARDS 4) or adjusts a balance
// (`adjust`); time passes for the coins of a customer (`age`: `days`
// later, pending coins can be redeemed and old ones have expired); a
// customer has coins from before 2026-12-30 (`earlier`).
route("POST", "/__mock/rewards", (ctx) => {
  const body = objectBody(ctx.body, ["settings", "adjust", "age", "earlier"]);
  if (body.settings !== undefined) changeRewardsSettings(body.settings);
  if (body.age !== undefined) {
    const age = objectBody(body.age, ["email", "days"]);
    const customer = customerByEmail(String(age.email).toLowerCase());
    if (!customer) throw validationFailed("age.email", "unknown customer");
    if (typeof age.days !== "number" || age.days <= 0) {
      throw validationFailed("age.days", "days must be a positive number");
    }
    ageCoins(customer, age.days);
  }
  if (body.earlier !== undefined) {
    const earlier = objectBody(body.earlier, ["email", "coins"]);
    const customer = customerByEmail(String(earlier.email).toLowerCase());
    if (!customer) throw validationFailed("earlier.email", "unknown customer");
    if (typeof earlier.coins !== "number" || earlier.coins <= 0) {
      throw validationFailed("earlier.coins", "coins must be above 0");
    }
    grantEarlier(customer, earlier.coins);
  }
  if (body.adjust !== undefined) {
    const adjust = objectBody(body.adjust, [
      "email",
      "coins",
      "reason",
      "note",
    ]);
    const customer = customerByEmail(String(adjust.email).toLowerCase());
    if (!customer) throw validationFailed("adjust.email", "unknown customer");
    if (typeof adjust.coins !== "number" || adjust.coins === 0) {
      throw validationFailed("adjust.coins", "coins must be a signed integer");
    }
    adjustCoins(
      customer,
      adjust.coins,
      (adjust.reason as "goodwill" | "correction" | "misuse" | "other") ??
        "goodwill",
      typeof adjust.note === "string" ? adjust.note : null,
    );
  }
  return { status: 204 };
});

// --- 9 Orders and checkout --------------------------------------------------

/** Whether the body of a checkout carries the ticked box (doc 29). */
const wantsNews = (body: unknown): boolean =>
  (body as { marketingOptIn?: unknown } | null)?.marketingOptIn === true;

route("POST", "/v1/store/checkout", (ctx) => {
  const key = ctx.headers["idempotency-key"];
  const customer = requireCustomer(ctx);
  const result = checkout(
    customer,
    typeof key === "string" ? key : undefined,
    ctx.body,
    ctx.locale,
    mockBaseOf(ctx),
  );
  // The box is read only when this call created the order; for the
  // account it counts at once.
  const newsletter =
    result.status === 201 && wantsNews(ctx.body) && settings.newsletter.enabled
      ? subscribeAccount(customer, true, "checkout").body
      : null;
  return { ...result, body: { ...result.body, newsletter } };
});

route("GET", "/v1/store/orders", (ctx) => ({
  body: listOrders(
    requireCustomer(ctx),
    ctx.locale,
    intParam(ctx.url, "limit", 1, 100) ?? 25,
    ctx.url.searchParams.get("cursor") ?? undefined,
  ),
}));

route("GET", "/v1/store/orders/:orderNumber", (ctx) => ({
  body: getOrder(requireCustomer(ctx), ctx.params.orderNumber, ctx.locale),
}));

route("POST", "/v1/store/orders/:orderNumber/cancel", (ctx) => ({
  body: cancelOrder(
    requireCustomer(ctx),
    ctx.params.orderNumber,
    ctx.body,
    ctx.locale,
  ),
}));

// --- 10 Payments ------------------------------------------------------------

route("GET", "/v1/store/orders/:orderNumber/payment", (ctx) => {
  const customer = requireCustomer(ctx);
  return {
    body: orderPayment(customer, findOrder(customer, ctx.params.orderNumber)),
  };
});

route("POST", "/v1/store/orders/:orderNumber/pay", (ctx) => ({
  body: paymentPage(
    findOrder(requireCustomer(ctx), ctx.params.orderNumber),
    mockBaseOf(ctx),
  ),
}));

// The payment page of the mock: stands in for Stripe Checkout. Nothing is
// charged; "pay" settles the order the way Stripe's notification would.
function orderOfPage(orderNumber: string) {
  const order = db.orders.get(orderNumber.toUpperCase());
  if (!order) throw new HttpError(404, "NOT_FOUND", "Not found.");
  return order;
}

/** Whether the page can still be paid: the order waits and the page is not expired. */
function pageIsOpen(order: ReturnType<typeof orderOfPage>): boolean {
  const page = order.payment.checkout;
  return (
    order.status === "pending_payment" &&
    page !== null &&
    Date.parse(page.expiresAt) > Date.now()
  );
}

/**
 * Where Stripe sends the browser afterwards (doc 10.4): the order page of
 * the account, or the guest order page with its token (doc 20).
 */
function backToOrder(
  order: ReturnType<typeof orderOfPage>,
  result: "success" | "cancelled",
): Result {
  const location = order.guestToken
    ? `${SHOP_URL}/guest/orders/${order.orderNumber}?token=${encodeURIComponent(order.guestToken)}&payment=${result}`
    : `${SHOP_URL}/account/orders/${order.orderNumber}?payment=${result}`;
  return { status: 302, headers: { Location: location } };
}

route("GET", "/__mock/stripe/:orderNumber", (ctx) => {
  const order = orderOfPage(ctx.params.orderNumber);
  const base = `/__mock/stripe/${order.orderNumber}`;
  const amount = `${(order.payment.amount / 100).toFixed(2)} EUR`;
  // Stripe's page offers what is switched on in the account (doc 10.6).
  const ways = [
    ["card", "type=card", "Pay by card"],
    ["apple_pay", "type=card&wallet=apple_pay", "Pay with Apple Pay"],
    ["paypal", "type=paypal", "Pay with PayPal"],
    ["klarna", "type=klarna", "Pay with Klarna"],
    ["google_pay", "type=card&wallet=google_pay", "Pay with Google Pay"],
    ["link", "type=card&wallet=link", "Pay with Link"],
  ]
    .filter(([id]) => paymentMethodOffered(id))
    .map(
      ([, query, label]) =>
        `<p><a href="${base}/pay?${query}">${label}</a></p>`,
    )
    .join("");
  const content = pageIsOpen(order)
    ? `<p>Order ${order.orderNumber}: ${amount}</p>${ways}<p><a href="${base}/cancel">Cancel</a></p>`
    : `<p>This payment page is no longer open.</p><p><a href="${base}/cancel">Back to the order</a></p>`;
  return {
    raw: {
      contentType: "text/html; charset=utf-8",
      content: `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Mock payment page</title><body style="font-family:system-ui;max-width:28rem;margin:3rem auto;padding:0 1rem"><h1>Mock payment page</h1><p>This page stands in for Stripe Checkout. Nothing is charged.</p>${content}</body></html>`,
    },
  };
});

route("GET", "/__mock/stripe/:orderNumber/pay", (ctx) => {
  const order = orderOfPage(ctx.params.orderNumber);
  // A closed page (the order was given up, or the page expired) pays nothing.
  if (!pageIsOpen(order)) return backToOrder(order, "cancelled");
  const type = ctx.url.searchParams.get("type");
  const wallet = ctx.url.searchParams.get("wallet");
  if (type === "paypal") {
    // The bank approves now; Stripe's notification comes a moment later.
    settleLater(order);
  } else if (type === "klarna") {
    settlePayment(order, "klarna");
  } else {
    // A card, or a card kept in a wallet (doc 10.1).
    settlePayment(
      order,
      "card",
      wallet === "apple_pay" || wallet === "google_pay" || wallet === "link"
        ? wallet
        : null,
    );
  }
  return backToOrder(order, "success");
});

route("GET", "/__mock/stripe/:orderNumber/cancel", (ctx) =>
  backToOrder(orderOfPage(ctx.params.orderNumber), "cancelled"),
);

// --- 20 Guest checkout ------------------------------------------------------

route("POST", "/v1/store/guest/checkout", (ctx) => {
  const key = ctx.headers["idempotency-key"];
  const result = guestCheckout(
    typeof key === "string" ? key : undefined,
    ctx.body,
    ctx.locale,
    mockBaseOf(ctx),
  );
  // A guest's yes counts at once, for the address of the order, which
  // gets the notice of its subscription (since 2026-12-28).
  let newsletter: NewsletterAnswer | null = null;
  if (
    result.status === 201 &&
    wantsNews(ctx.body) &&
    settings.newsletter.enabled
  ) {
    const email = String((ctx.body as { email: string }).email)
      .trim()
      .toLowerCase();
    subscribeAddress(email, ctx.locale, "checkout");
    newsletter = SUBSCRIBED_NOW;
  }
  return { ...result, body: { ...result.body, newsletter } };
});

// --- 37 Checkout on Stripe's page --------------------------------------------

route("POST", "/v1/store/checkout/sessions", (ctx) => {
  const key = ctx.headers["idempotency-key"];
  const customer = requireCustomer(ctx);
  const result = startCheckout(
    customer,
    typeof key === "string" ? key : undefined,
    ctx.body,
    ctx.locale,
    mockBaseOf(ctx),
    SHOP_URL,
  );
  // The box of a signed-in customer counts from the start call, and only
  // when this call made the page.
  if (
    result.status === 201 &&
    wantsNews(ctx.body) &&
    settings.newsletter.enabled
  ) {
    subscribeAccount(customer, true, "checkout");
  }
  return result;
});

route("POST", "/v1/store/guest/checkout/sessions", (ctx) => {
  const key = ctx.headers["idempotency-key"];
  return startCheckout(
    null,
    typeof key === "string" ? key : undefined,
    ctx.body,
    ctx.locale,
    mockBaseOf(ctx),
    SHOP_URL,
  );
});

route("GET", "/v1/store/checkout/sessions/:checkoutId", (ctx) => ({
  body: getCheckout(
    ctx.params.checkoutId,
    ctx.url.searchParams.get("token"),
    mockBaseOf(ctx),
    SHOP_URL,
  ),
}));

// --- 38 Checkout on the page of the shop --------------------------------------

// The form of the checkout page, whole; with or without a session.
route("PUT", "/v1/store/checkout/sessions/:checkoutId/form", (ctx) => ({
  body: saveCheckoutForm(
    ctx.params.checkoutId,
    ctx.url.searchParams.get("token"),
    ctx.body,
    mockBaseOf(ctx),
    SHOP_URL,
  ),
}));

/**
 * A visitor's address is known only after the payment: the box of the
 * cart then subscribes it at once, and it gets the notice of its
 * subscription (doc 29, since 2026-12-28). On the page of the shop the
 * box travels with the form (doc 38), so an account is subscribed when
 * its order is paid, too; on Stripe's page the start call did that.
 */
function newsAfterPayment(
  record: CheckoutRecord,
  guestEmail: string | null,
): void {
  if (!record.marketingOptIn || !settings.newsletter.enabled) return;
  if (guestEmail) {
    subscribeAddress(guestEmail, record.language, "checkout");
    return;
  }
  const account =
    record.ui === "elements" && record.status === "completed"
      ? db.customers.get(record.customerId ?? "")
      : undefined;
  if (account) subscribeAccount(account, true, "checkout");
}

/** Where Stripe sends the browser afterwards (doc 37): fixed by the API. */
function backFromCheckout(
  record: CheckoutRecord,
  result: "complete" | "cancelled",
): Result {
  const location =
    result === "complete"
      ? `${SHOP_URL}/${record.language}/checkout/complete?checkout=${record.id}&token=${encodeURIComponent(record.token)}`
      : `${SHOP_URL}/${record.language}/cart?checkout=cancelled`;
  return { status: 302, headers: { Location: location } };
}

// The payment page of the mock for a checkout: stands in for Stripe
// Checkout. Nothing is asked and nothing is charged; "pay" makes the
// order the way Stripe's notification would.
route("GET", "/__mock/checkout/:checkoutId", (ctx) => {
  const record = checkoutRecord(ctx.params.checkoutId);
  const base = `/__mock/checkout/${record.id}`;
  const amount = `${(record.total / 100).toFixed(2)} EUR`;
  const content =
    record.status === "open"
      ? `<p>Checkout: ${amount}</p><p><a href="${base}/pay">Pay by card</a></p><p><a href="${base}/pay?slow=1">Pay by card, the order takes a moment</a></p><p><a href="${base}/cancel">Back</a></p>`
      : `<p>This payment page is no longer open.</p><p><a href="${base}/cancel">Back to the shop</a></p>`;
  return {
    raw: {
      contentType: "text/html; charset=utf-8",
      content: `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Mock payment page</title><body style="font-family:system-ui;max-width:28rem;margin:3rem auto;padding:0 1rem"><h1>Mock payment page</h1><p>This page stands in for Stripe Checkout. Nothing is charged.</p>${content}</body></html>`,
    },
  };
});

route("GET", "/__mock/checkout/:checkoutId/pay", (ctx) => {
  const record = checkoutRecord(ctx.params.checkoutId);
  if (record.status !== "open") return backFromCheckout(record, "cancelled");
  const mockBase = mockBaseOf(ctx);
  const pay = () =>
    newsAfterPayment(record, payCheckout(record, mockBase).guestEmail);
  if (ctx.url.searchParams.get("slow") === "1") {
    // Paid, and the order is being made: the page the customer comes
    // back to asks until it is there.
    record.status = "processing";
    setTimeout(() => {
      if (record.status !== "processing") return;
      record.status = "open";
      pay();
    }, ASYNC_SETTLE_MS).unref();
  } else {
    pay();
  }
  return backFromCheckout(record, "complete");
});

route("GET", "/__mock/checkout/:checkoutId/cancel", (ctx) =>
  backFromCheckout(checkoutRecord(ctx.params.checkoutId), "cancelled"),
);

// Not part of the real API: what Stripe.js would know of the session of a
// checkout on the page of the shop, for its stand-in in the browser tests.
route("GET", "/__mock/checkout-session", (ctx) => ({
  body: stripeSessionOf(ctx.url.searchParams.get("clientSecret") ?? ""),
}));

// Not part of the real API: puts a checkout into a state, or pays it.
route("POST", "/__mock/checkout", (ctx) => {
  const { record, guestEmail } = controlCheckout(
    ctx.body,
    mockBaseOf(ctx),
    ASYNC_SETTLE_MS,
    newsAfterPayment,
  );
  newsAfterPayment(record, guestEmail);
  return { status: 204 };
});

/** The token of a guest order: `?token=` or the `X-Order-Token` header (doc 20). */
function guestOrderOf(ctx: Context) {
  const header = ctx.headers["x-order-token"];
  const token =
    ctx.url.searchParams.get("token") ??
    (typeof header === "string" ? header : undefined);
  return findGuestOrder(ctx.params.orderNumber, token);
}

route("GET", "/v1/store/guest/orders/:orderNumber", (ctx) => {
  const order = guestOrderOf(ctx);
  const customer = db.customers.get(order.customerId)!;
  const payment = orderPayment(customer, order);
  return {
    body: {
      order: orderDetail(order, ctx.locale),
      payment: payment.payment,
      documents: payment.documents,
    },
  };
});

route("POST", "/v1/store/guest/orders/:orderNumber/pay", (ctx) => ({
  body: paymentPage(guestOrderOf(ctx), mockBaseOf(ctx)),
}));

route("POST", "/v1/store/guest/orders/:orderNumber/cancel", (ctx) => ({
  body: cancelOrderRecord(guestOrderOf(ctx), ctx.body, ctx.locale),
}));

route(
  "GET",
  "/v1/store/guest/orders/:orderNumber/invoices/:number/pdf",
  (ctx) => {
    const order = guestOrderOf(ctx);
    const customer = db.customers.get(order.customerId)!;
    const document = findInvoice(customer, ctx.params.number);
    if (document.orderNumber !== order.orderNumber) {
      throw new HttpError(
        404,
        "INVOICE_NOT_FOUND",
        "This document does not exist.",
      );
    }
    return {
      raw: {
        contentType: "application/pdf",
        content: invoicePdf(document),
      },
      headers: {
        "Content-Disposition": `attachment; filename="${document.number}.pdf"`,
      },
    };
  },
);

// --- Links in emails: no sign-in, the token is the key (doc 4) ---------------

/** The token of the unsubscribe link: the customer id and a signature. */
function unsubscribeTokenOf(customer: CustomerRecord): string {
  return `${customer.id}.mock-signature-${customer.id.slice(-6)}`;
}

/**
 * The token of the unsubscribe link of an address without an account (doc
 * 29): it begins with `n.` and carries the address itself, so a link of an
 * old email keeps working after the address got an account. The API
 * encrypts the address; the mock only makes it unreadable at a glance, and
 * as long as the API's.
 */
function newsletterTokenOf(email: string): string {
  const address = Buffer.from(email).toString("base64url");
  return `n.${address}.${"mock-signature-".repeat(8)}${address.length}`;
}

/** The address a newsletter token carries, or `null` for one that is not genuine. */
function newsletterAddressOf(token: string): string | null {
  const [mark, address] = token.split(".");
  if (mark !== "n" || !address) return null;
  const email = Buffer.from(address, "base64url").toString();
  return newsletterTokenOf(email) === token ? email : null;
}

route("POST", "/v1/unsubscribe/:token", (ctx) => {
  // Both kinds of link are answered the same (doc 29).
  const address = newsletterAddressOf(ctx.params.token);
  const subscriber = address === null ? undefined : db.newsletter.get(address);
  const owner = address === null ? undefined : customerByEmail(address);
  // A request that still waits for its link is deleted by a no.
  if (address !== null) db.newsletterAccountRequests.delete(address);
  if (subscriber && owner?.kind !== "registered") {
    if (subscriber.status === "pending") db.newsletter.delete(subscriber.email);
    else subscriber.status = "unsubscribed";
    return { body: { email: subscriber.email, marketingOptIn: false } };
  }
  const customer =
    owner ??
    [...db.customers.values()].find(
      (candidate) => unsubscribeTokenOf(candidate) === ctx.params.token,
    );
  if (!customer) {
    throw new HttpError(404, "CUSTOMER_NOT_FOUND", "This link is not valid.");
  }
  // News is switched off; emails about the customer's own orders keep coming.
  if (customer.communication.marketingOptIn) {
    customer.communication.marketingOptIn = false;
    customer.communication.marketingOptOutAt = new Date().toISOString();
  }
  return { body: { email: customer.email, marketingOptIn: false } };
});

// --- 26 Back-in-stock emails ("Notify me", doc 26) ---------------------------

/** The token of a link: 20 to 200 characters, as the API validates it. */
function linkTokenOf(value: unknown): string {
  // 800 since 2026-12-26: the link that takes a request back carries it.
  if (typeof value !== "string" || value.length < 20 || value.length > 800) {
    throw validationFailed("token", "token must be 20 to 800 characters");
  }
  return value;
}

function packSizeIdOf(value: unknown): string {
  if (typeof value !== "string" || !OBJECT_ID.test(value)) {
    throw validationFailed("variantId", "variantId must be a mongodb id");
  }
  return value;
}

route("POST", "/v1/store/stock-alerts", (ctx) => {
  const body = objectBody(ctx.body, [
    "variantId",
    "email",
    "consent",
    "locale",
  ]);
  // Every refused field is named at once, as the API does.
  const problems: { field: string; problems: string[] }[] = [];
  if (typeof body.variantId !== "string" || !OBJECT_ID.test(body.variantId)) {
    problems.push({
      field: "variantId",
      problems: ["variantId must be a mongodb id"],
    });
  }
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL.test(email) || email.length > 254) {
    problems.push({ field: "email", problems: ["email must be an email"] });
  }
  if (body.consent !== true) {
    problems.push({
      field: "consent",
      problems: ["consent must be true: the customer agrees to get the email"],
    });
  }
  if (problems.length > 0) {
    throw new HttpError(
      400,
      "VALIDATION_FAILED",
      "The request contains invalid data.",
      problems,
    );
  }
  return {
    status: 202,
    body: askAsGuest({
      variantId: String(body.variantId),
      email,
      locale: optionalLocale(body.locale, ctx.locale),
    }),
  };
});

route("POST", "/v1/store/stock-alerts/confirm", (ctx) => {
  const body = objectBody(ctx.body, ["token"]);
  const alert = confirmAlert(linkTokenOf(body.token));
  return {
    body: {
      alert: guestAlertView(alert),
      // Whoever holds the link of the email holds the address.
      unsubscribeToken: stockAlertToken("unsubscribe", alert),
    },
  };
});

route("POST", "/v1/store/stock-alerts/unsubscribe", (ctx) => {
  const body = objectBody(ctx.body, ["token", "all"]);
  if (body.all !== undefined && typeof body.all !== "boolean") {
    throw validationFailed("all", "all must be a boolean value");
  }
  const result = unsubscribeAlert(linkTokenOf(body.token), body.all === true);
  return {
    body: {
      alert: guestAlertView(result.alert),
      cancelled: result.cancelled,
      waiting: result.waiting,
    },
  };
});

route("GET", "/v1/store/me/stock-alerts", (ctx) => {
  const customer = requireCustomer(ctx);
  return {
    body: {
      items: alertsOf(customer).map((alert) => ownAlertView(alert, ctx.locale)),
    },
  };
});

route("POST", "/v1/store/me/stock-alerts", (ctx) => {
  const customer = requireCustomer(ctx);
  const body = objectBody(ctx.body, ["variantId", "locale"]);
  const variantId = packSizeIdOf(body.variantId);
  // The emails come in the language of the request, else of the account.
  const result = askAsCustomer(
    customer,
    variantId,
    optionalLocale(body.locale, customer.locale),
  );
  return {
    status: result.created ? 201 : 200,
    body: {
      alert: ownAlertView(
        result.alert,
        optionalLocale(body.locale, ctx.locale),
      ),
      created: result.created,
    },
  };
});

route("DELETE", "/v1/store/me/stock-alerts/:id", (ctx) => {
  const customer = requireCustomer(ctx);
  if (!OBJECT_ID.test(ctx.params.id)) {
    throw validationFailed("id", "The id in the URL is not valid.");
  }
  return {
    body: {
      alert: ownAlertView(cancelOwn(customer, ctx.params.id), ctx.locale),
    },
  };
});

// Not part of the real API: the admin's switches for "Notify me".
route("POST", "/__mock/stock-alerts", (ctx) => {
  const body = objectBody(ctx.body, ["enabled", "guestConfirmation"]);
  for (const key of ["enabled", "guestConfirmation"] as const) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== "boolean") {
      throw validationFailed(key, `${key} must be true or false`);
    }
    // Always `true` since 2026-12-26, whatever is sent: a visitor
    // confirms the address by a link first.
    if (key === "enabled") settings.stockAlerts.enabled = body[key] === true;
  }
  return { body: { ...settings.stockAlerts } };
});

// Not part of the real API: the requests of an address, each with the
// tokens its emails would carry, for tests.
route("GET", "/__mock/stock-alerts", (ctx) => {
  const email = (ctx.url.searchParams.get("email") ?? "").toLowerCase();
  return {
    body: {
      items: [...db.stockAlerts.values()]
        .filter((alert) => alert.email === email)
        .map((alert) => ({
          variantId: alert.variantId,
          status: alert.status,
          locale: alert.locale,
          cycle: alert.cycle,
          confirmToken: stockAlertToken("confirm", alert),
          unsubscribeToken: stockAlertToken("unsubscribe", alert),
        })),
    },
  };
});

// Not part of the real API: the run that tells the customers who wait for
// a pack size that can be ordered again (every five minutes in the API).
route("POST", "/__mock/stock-alerts/run", () => ({
  body: { run: runStockAlerts() },
}));

// --- 29 Newsletter sign-up for visitors (doc 29) -----------------------------

/** `409 NEWSLETTER_DISABLED` while the shop takes no sign-ups. */
function requireNewsletter(): void {
  if (!settings.newsletter.enabled) {
    throw new HttpError(
      409,
      "NEWSLETTER_DISABLED",
      "The newsletter sign-up is not offered at the moment.",
    );
  }
}

/**
 * The yes of an account in the footer: switches its news on, as the switch
 * in the profile does. `signedIn` is kept with a yes that switches them
 * on; one in force keeps its first record.
 */
function subscribeAccount(
  customer: CustomerRecord,
  signedIn: boolean,
  source: "footer" | "checkout" = "footer",
): { body: NewsletterAnswer } {
  db.newsletter.delete(customer.email);
  db.newsletterAccountRequests.delete(customer.email);
  const alreadySubscribed = customer.communication.marketingOptIn;
  if (!alreadySubscribed) {
    customer.communication.marketingOptIn = true;
    customer.communication.marketingOptInAt = new Date().toISOString();
    customer.marketingConsent = { source, signedIn };
  }
  return {
    body: { subscribed: true, alreadySubscribed, confirmationRequired: false },
  };
}

/** The answer of the newsletter calls and of a checkout with the box (doc 29). */
interface NewsletterAnswer {
  subscribed: boolean;
  alreadySubscribed: boolean;
  confirmationRequired: boolean;
}

/**
 * What every visitor is answered (since 2026-12-28), whether the address
 * is new, is subscribed already or belongs to an account: nobody finds
 * out by typing an address whether it gets the news.
 */
const SUBSCRIBED_NOW: NewsletterAnswer = {
  subscribed: true,
  alreadySubscribed: false,
  confirmationRequired: false,
};

/**
 * A yes without a sign-in to the account of the address (the footer, a
 * guest's box): it counts at once since 2026-12-28. The address of an
 * account has the news of that account switched on, kept as a guest's
 * yes; any other address is subscribed. A blocked account gets nothing.
 * The address gets one notice by email when this switched the news on,
 * with an unsubscribe link; typing an address that gets the news already
 * sends nothing.
 */
function subscribeAddress(
  email: string,
  locale: Locale,
  source: "footer" | "checkout" = "footer",
): void {
  const account = customerByEmail(email);
  let switchedOn: boolean;
  if (account?.kind === "registered") {
    if (account.blocked) return;
    switchedOn = !account.communication.marketingOptIn;
    subscribeAccount(account, false, source);
  } else {
    const before = db.newsletter.get(email);
    switchedOn = before?.status !== "subscribed";
    if (switchedOn) {
      db.newsletter.set(email, {
        email,
        locale,
        status: "subscribed",
        subscribedAt: new Date().toISOString(),
      });
    }
  }
  if (switchedOn) {
    console.log(
      `[mock] notice of a subscription (${locale}) to ${email}: /unsubscribe/${newsletterTokenOf(email)}`,
    );
  }
}

/**
 * The token of the link in the confirmation email: it carries the
 * address, as the API's does (encrypted there, only unreadable at a
 * glance here).
 */
function newsletterConfirmTokenOf(email: string): string {
  const address = Buffer.from(email).toString("base64url");
  return `c.${address}.${"mock-signature-".repeat(3)}${address.length}`;
}

function newsletterConfirmAddressOf(token: string): string | null {
  const [mark, address] = token.split(".");
  if (mark !== "c" || !address) return null;
  const email = Buffer.from(address, "base64url").toString();
  return newsletterConfirmTokenOf(email) === token ? email : null;
}

/**
 * A request of 2026-12-26 to 2026-12-28, when a yes counted after the
 * link of an email: no such email is sent any more, and only
 * `POST /__mock/newsletter/pending` makes one, for the page that still
 * serves those links. An address that is subscribed already stays as it
 * is; the address of an account waits beside the account, and the link
 * switches the account on.
 */
function requestNewsletter(email: string, locale: Locale): void {
  const account = customerByEmail(email);
  if (account?.kind === "registered") {
    if (account.communication.marketingOptIn) return;
    db.newsletterAccountRequests.add(email);
  } else {
    if (db.newsletter.get(email)?.status === "subscribed") return;
    db.newsletter.set(email, {
      email,
      locale,
      status: "pending",
      subscribedAt: new Date().toISOString(),
    });
  }
  console.log(
    `[mock] newsletter confirmation email (${locale}) to ${email}: /newsletter/confirm?token=${newsletterConfirmTokenOf(email)}`,
  );
}

/**
 * The customer a call is signed in as, if it is. On an open route a
 * missing or expired session is no error: the sign-up is a guest's then.
 */
function sessionCustomer(ctx: Context): CustomerRecord | null {
  try {
    return requireCustomer(ctx);
  } catch {
    return null;
  }
}

route("POST", "/v1/store/newsletter", (ctx) => {
  const body = objectBody(ctx.body, ["email", "consent", "locale"]);
  // Every refused field is named at once, as the API does.
  const problems: { field: string; problems: string[] }[] = [];
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL.test(email) || email.length > 254) {
    problems.push({ field: "email", problems: ["email must be an email"] });
  }
  if (body.consent !== true) {
    problems.push({
      field: "consent",
      problems: [
        "consent must be true: the visitor agrees to get the newsletter",
      ],
    });
  }
  if (
    body.locale !== undefined &&
    body.locale !== "en" &&
    body.locale !== "de"
  ) {
    problems.push({
      field: "locale",
      problems: ["locale must be one of the following values: en, de"],
    });
  }
  if (problems.length > 0) {
    throw new HttpError(
      400,
      "VALIDATION_FAILED",
      "The request contains invalid data.",
      problems,
    );
  }
  requireNewsletter();
  // Signed in to the account of the address: the one case without a
  // notice by email, the code of the sign-up proved the address and the
  // session shows who asks. This route cannot renew a session that ran
  // out.
  const customer = customerByEmail(email);
  if (customer && sessionCustomer(ctx)?.id === customer.id) {
    return subscribeAccount(customer, true);
  }
  // Everybody else is subscribed at once and told so by email (since
  // 2026-12-28), whoever the address belongs to, and is answered the same.
  subscribeAddress(email, optionalLocale(body.locale, ctx.locale));
  return { body: SUBSCRIBED_NOW };
});

// The page behind the link of a confirmation email of 2026-12-26 to
// 2026-12-28 (no such email is sent any more): the address is subscribed
// from this moment. Using the link twice says the same; a link that is
// not genuine, whose request is gone or whose address unsubscribed
// meanwhile answers 404.
route("POST", "/v1/store/newsletter/confirm", (ctx) => {
  const body = objectBody(ctx.body, ["token"]);
  if (
    typeof body.token !== "string" ||
    body.token.length < 20 ||
    body.token.length > 800
  ) {
    throw validationFailed("token", "token must be 20 to 800 characters");
  }
  const invalid = () =>
    new HttpError(
      404,
      "NEWSLETTER_TOKEN_INVALID",
      "This link is not valid any more.",
    );
  const email = newsletterConfirmAddressOf(body.token);
  if (email === null) throw invalid();
  const account = customerByEmail(email);
  if (account?.kind === "registered") {
    if (
      !db.newsletterAccountRequests.has(email) &&
      !account.communication.marketingOptIn
    ) {
      throw invalid();
    }
    subscribeAccount(account, false);
    return { body: { subscribed: true, email: maskEmail(email) } };
  }
  const record = db.newsletter.get(email);
  if (!record || record.status === "unsubscribed") throw invalid();
  record.status = "subscribed";
  return { body: { subscribed: true, email: maskEmail(email) } };
});

// The signed-in customer, with the address of the account (2026-12-20).
// Without a session `401 AUTH_TOKEN_INVALID`, which makes the shop's client
// renew the session and repeat the call: the yes is known to be given
// signed in.
route("POST", "/v1/store/me/newsletter", (ctx) => {
  const customer = requireCustomer(ctx);
  const body = objectBody(ctx.body, ["consent"]);
  if (body.consent !== true) {
    throw validationFailed(
      "consent",
      "consent must be true: the customer agrees to get the newsletter",
    );
  }
  requireNewsletter();
  return subscribeAccount(customer, true);
});

// Not part of the real API: the admin's switch for the newsletter sign-up.
route("POST", "/__mock/newsletter", (ctx) => {
  const body = objectBody(ctx.body, ["enabled"]);
  if (typeof body.enabled !== "boolean") {
    throw validationFailed("enabled", "enabled must be true or false");
  }
  settings.newsletter.enabled = body.enabled;
  return { body: { ...settings.newsletter } };
});

// Not part of the real API: a request of 2026-12-26 to 2026-12-28 that
// still waits for the link of its confirmation email, for the tests of
// the page behind that link. `GET /__mock/newsletter` answers its token.
route("POST", "/__mock/newsletter/pending", (ctx) => {
  const body = objectBody(ctx.body, ["email", "locale"]);
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL.test(email)) {
    throw validationFailed("email", "email must be an email");
  }
  requestNewsletter(email, optionalLocale(body.locale, ctx.locale));
  return { status: 204 };
});

// Not part of the real API: the footer as the admin keeps it in the panel
// (footer.md). Each part is optional, and a part that is left out stays:
// `company` takes any of `name`, `email`, `phone` (`null` states none) and
// `addressLines`, and keeps the fields it does not name; `openingDays` and
// `openingHours` are `null` or `{ en, de? }`; `socialLinks` is the whole
// list in display order, each `{ network, url, isActive? }` (on unless
// said). `answered: false` leaves `footer` out of the settings, as an API
// older than 2026-12-20 would.
route("POST", "/__mock/footer", (ctx) => {
  const body = objectBody(ctx.body, [
    "answered",
    "company",
    "openingDays",
    "openingHours",
    "socialLinks",
  ]);
  const footer = settings.footer;
  if (body.answered !== undefined) {
    if (typeof body.answered !== "boolean") {
      throw validationFailed("answered", "answered must be true or false");
    }
    footer.answered = body.answered;
  }
  if (body.company !== undefined) {
    const company = objectBody(body.company, [
      "name",
      "email",
      "phone",
      "addressLines",
    ]);
    if (company.name !== undefined) {
      if (typeof company.name !== "string") {
        throw validationFailed("company.name", "name must be a text");
      }
      footer.company.name = company.name;
    }
    for (const key of ["email", "phone"] as const) {
      const value = company[key];
      if (value === undefined) continue;
      if (value !== null && typeof value !== "string") {
        throw validationFailed(
          `company.${key}`,
          `${key} must be a text or null`,
        );
      }
      footer.company[key] = value;
    }
    if (company.addressLines !== undefined) {
      const lines = company.addressLines;
      if (
        !Array.isArray(lines) ||
        lines.some((line) => typeof line !== "string")
      ) {
        throw validationFailed(
          "company.addressLines",
          "addressLines must be a list of texts",
        );
      }
      footer.company.addressLines = [...(lines as string[])];
    }
  }
  for (const key of ["openingDays", "openingHours"] as const) {
    const value = body[key];
    if (value === undefined) continue;
    if (value === null) {
      footer[key] = null;
      continue;
    }
    const text = objectBody(value, ["en", "de"]);
    if (typeof text.en !== "string" || text.en === "") {
      throw validationFailed(`${key}.en`, "the English text is required");
    }
    if (text.de != null && typeof text.de !== "string") {
      throw validationFailed(`${key}.de`, "de must be a text or null");
    }
    footer[key] = { en: text.en, de: (text.de as string | null) ?? null };
  }
  if (body.socialLinks !== undefined) {
    if (!Array.isArray(body.socialLinks)) {
      throw validationFailed("socialLinks", "socialLinks must be a list");
    }
    footer.socialLinks = body.socialLinks.map((entry) => {
      const link = objectBody(entry, ["network", "url", "isActive"]);
      if (typeof link.network !== "string" || typeof link.url !== "string") {
        throw validationFailed("socialLinks", "a link needs network and url");
      }
      return {
        network: link.network,
        url: link.url,
        isActive: link.isActive !== false,
      };
    });
  }
  return { body: structuredClone(footer) };
});

// Not part of the real API: what is recorded for an address, and the token
// the unsubscribe link of its emails would carry, for tests. `account` is
// what the admin's list would read from the account of the address: whether
// its news are on, and how the yes in force was given.
route("GET", "/__mock/newsletter", (ctx) => {
  const email = (ctx.url.searchParams.get("email") ?? "").toLowerCase();
  const subscriber = db.newsletter.get(email);
  const customer = customerByEmail(email);
  return {
    body: {
      subscriber: subscriber ? { ...subscriber } : null,
      account: customer
        ? {
            marketingOptIn: customer.communication.marketingOptIn,
            consent: customer.marketingConsent
              ? { ...customer.marketingConsent }
              : null,
          }
        : null,
      unsubscribeToken: newsletterTokenOf(email),
      // The token the confirmation email of the address carries.
      confirmToken: newsletterConfirmTokenOf(email),
      // The address of an account waits for its link.
      accountRequest: db.newsletterAccountRequests.has(email),
    },
  };
});

// Not part of the real API: the tokens the emails would carry, for tests.
// `passwordReset` is the open link of the password reset email, or null;
// `signupCode` the code of a sign-up that waits, or null;
// `discountEmailCode` the code that confirms the address for a discount
// code (discount-codes.md 5.1), or null. That one is sent to addresses
// without a customer too.
route("GET", "/__mock/tokens", (ctx) => {
  const email = (ctx.url.searchParams.get("email") ?? "").toLowerCase();
  const customer = customerByEmail(email);
  const pending = pendingSignupOf(email);
  const discountEmailCode = discountEmailCodeOf(email);
  if (!customer && !pending && !discountEmailCode)
    throw validationFailed("email", "unknown customer");
  const passwordReset =
    (customer &&
      [...db.passwordResets].find(
        ([, reset]) => reset.customerId === customer.id,
      )?.[0]) ??
    null;
  return {
    body: {
      unsubscribe: customer ? unsubscribeTokenOf(customer) : null,
      passwordReset,
      signupCode: pending?.code ?? null,
      discountEmailCode,
      referralCode: customer?.referralCode ?? null,
    },
  };
});

// Not part of the real API: the two hours of every proof of an email
// address are over (discount-codes.md 5.1), as if the guest had waited.
route("POST", "/__mock/discount-email-proofs/expire", () => ({
  body: { expired: expireEmailProofs() },
}));

// --- 11 Invoices and credit notes -------------------------------------------

route("GET", "/v1/store/invoices", (ctx) => ({
  body: listInvoices(
    requireCustomer(ctx),
    ctx.url.searchParams.get("orderNumber") ?? undefined,
    intParam(ctx.url, "limit", 1, 100) ?? 25,
    ctx.url.searchParams.get("cursor") ?? undefined,
  ),
}));

route("GET", "/v1/store/invoices/:number", (ctx) => ({
  body: { invoice: findInvoice(requireCustomer(ctx), ctx.params.number) },
}));

route("GET", "/v1/store/invoices/:number/pdf", (ctx) => {
  const document = findInvoice(requireCustomer(ctx), ctx.params.number);
  return {
    raw: {
      contentType: "application/pdf",
      content: invoicePdf(document),
      cacheControl: "private, no-store",
    },
    headers: {
      "Content-Disposition": `inline; filename="${document.number}.pdf"`,
    },
  };
});

// --- 12 Returns -------------------------------------------------------------

route("GET", "/v1/store/orders/:orderNumber/returns", (ctx) => ({
  body: orderReturns(findOrder(requireCustomer(ctx), ctx.params.orderNumber)),
}));

route("POST", "/v1/store/orders/:orderNumber/returns", (ctx) => {
  const body = ctx.body as { locale?: unknown } | undefined;
  const locale =
    body?.locale === "en" || body?.locale === "de" ? body.locale : ctx.locale;
  return {
    status: 201,
    body: createReturn(
      findOrder(requireCustomer(ctx), ctx.params.orderNumber),
      ctx.body,
      locale,
    ),
  };
});

route("GET", "/v1/store/returns/:returnNumber", (ctx) => ({
  body: { return: findReturn(requireCustomer(ctx), ctx.params.returnNumber) },
}));

route("POST", "/v1/store/returns/:returnNumber/cancel", (ctx) => ({
  body: cancelReturn(findReturn(requireCustomer(ctx), ctx.params.returnNumber)),
}));

// --- Placeholder pictures and test controls ---------------------------------

route("GET", "/media/products/:pictureId/:file", (ctx) => {
  const sizes: Record<string, number> = {
    "small.svg": 320,
    "medium.svg": 800,
    "large.svg": 1600,
  };
  const size = sizes[ctx.params.file];
  const svg = size ? placeholderSvg(ctx.params.pictureId, size) : null;
  if (!svg) throw new HttpError(404, "NOT_FOUND", "Not found.");
  return {
    raw: {
      contentType: "image/svg+xml",
      content: svg,
      cacheControl: "public, max-age=31536000, immutable",
    },
  };
});

route("GET", "/media/categories/:id/:file", (ctx) => {
  const svg = categorySvg(ctx.params.id, ctx.params.file);
  if (!svg) throw new HttpError(404, "NOT_FOUND", "Not found.");
  return {
    raw: {
      contentType: "image/svg+xml",
      content: svg,
      cacheControl: "public, max-age=31536000, immutable",
    },
  };
});

route("GET", "/media/banners/:id/:file", (ctx) => {
  const svg = bannerSvg(ctx.params.id, ctx.params.file);
  if (!svg) throw new HttpError(404, "NOT_FOUND", "Not found.");
  return {
    raw: {
      contentType: "image/svg+xml",
      content: svg,
      cacheControl: "public, max-age=31536000, immutable",
    },
  };
});

// Not part of the real API: no banner at all, for the empty home page.
route("POST", "/__mock/banners", (ctx) => {
  const body = objectBody(ctx.body, ["enabled"]);
  db.bannersEnabled = body.enabled !== false;
  return { status: 204 };
});

// Not part of the real API: the homepage as the admin arranges it (doc 30).
// `enabled` is the switch of the page, off at the start. `sections`
// replaces the sections, in display order: each needs `title` (a text, or
// `{ en, de }`) and `type`, and takes `source`, `items`, `categoryId` or
// `category` (a slug), `salesPeriodDays`, `maxItems`, `displayLayout`
// (`horizontal_scroll` unless said, `full_grid`, or any other text, to
// play an API that knows a later layout), `bestsellerTag` (the admin's
// switch of the mark of a bestseller: off unless said, `true` only for a
// section of products as in the API, or `null` to play an API that does
// not send the field yet), `hideSoldOut`, `showSeeAll`,
// `seeAllUrl` and `isActive` (on unless said). `failing` lets the call
// answer an error, as an API that is away would. `sold` says how many
// units of which product were sold, by product id (`{ "<id>": 3 }`),
// beside the paid orders: what a "Bestsellers" section then shows. It
// replaces what was said before; `{}` takes it back.
route("POST", "/__mock/homepage", (ctx) => {
  const body = objectBody(ctx.body, ["enabled", "failing", "sections", "sold"]);
  if (body.sold !== undefined) {
    const sold = body.sold as Record<string, unknown> | null;
    if (
      typeof sold !== "object" ||
      sold === null ||
      Array.isArray(sold) ||
      !Object.values(sold).every(
        (units) => typeof units === "number" && units > 0,
      )
    ) {
      throw validationFailed("sold", "sold must be units by product id");
    }
    db.homepage.sold = { ...(sold as Record<string, number>) };
  }
  for (const key of ["enabled", "failing"] as const) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== "boolean") {
      throw validationFailed(key, `${key} must be true or false`);
    }
    db.homepage[key] = body[key];
  }
  if (body.sections !== undefined) {
    if (!Array.isArray(body.sections)) {
      throw validationFailed("sections", "sections must be a list");
    }
    db.homepage.sections = body.sections.map((entry, index) => {
      const input = objectBody(entry, [
        "title",
        "type",
        "source",
        "items",
        "categoryId",
        "category",
        "salesPeriodDays",
        "maxItems",
        "displayLayout",
        "bestsellerTag",
        "hideSoldOut",
        "showSeeAll",
        "seeAllUrl",
        "isActive",
      ]);
      const { title, type, category, ...fields } = input;
      if (type !== "products" && type !== "categories" && type !== "brands") {
        throw validationFailed("type", "unknown type of a section");
      }
      const tag = fields.bestsellerTag;
      if (tag !== undefined && tag !== null && typeof tag !== "boolean") {
        throw validationFailed(
          "bestsellerTag",
          "bestsellerTag must be true, false or null",
        );
      }
      // As the API (homepage.md 1.5): only a section of products can
      // switch the mark on.
      if (tag === true && type !== "products") {
        throw validationFailed(
          "bestsellerTag",
          "only a section of products can carry the bestseller tag",
        );
      }
      const named =
        typeof title === "string" ? { en: title } : (title as { en: string });
      if (typeof named?.en !== "string" || named.en === "") {
        throw validationFailed("title", "a section needs a title");
      }
      const record: HomepageSectionRecord = {
        ...HOMEPAGE_SECTION_DEFAULTS,
        isActive: true,
        ...(fields as Partial<HomepageSectionRecord>),
        id: `6765${(index + 1).toString(16).padStart(20, "0")}`,
        title: named,
        type,
      };
      if (typeof category === "string") {
        record.categoryId = categoryBySlug(category)?.id ?? null;
      }
      return record;
    });
  }
  return {
    body: { enabled: db.homepage.enabled, sections: db.homepage.sections },
  };
});

// Not part of the real API: the admin sets the stock of a pack size.
route("POST", "/__mock/stock", (ctx) => {
  const body = objectBody(ctx.body, ["variantId", "quantity"]);
  const found = findVariant(String(body.variantId));
  const quantity = body.quantity;
  if (
    !found ||
    typeof quantity !== "number" ||
    !Number.isInteger(quantity) ||
    quantity < 0
  ) {
    throw validationFailed("variantId", "unknown pack size or quantity");
  }
  found.variant.stock = quantity;
  return { body: { variantId: found.variant.id, stock: found.variant.stock } };
});

// Not part of the real API: a new version of a legal text is published.
route("POST", "/__mock/legal/republish", (ctx) => {
  const body = objectBody(ctx.body, ["type"]);
  const document = legalDocuments.find((d) => d.type === body.type);
  if (!document) throw validationFailed("type", "unknown legal type");
  document.version += 1;
  return { body: { type: document.type, version: document.version } };
});

// Not part of the real API: the admin publishes a legal page that was a
// draft, or the page is taken back to a draft (which the real panel cannot
// do: there, a published version stays).
route("POST", "/__mock/legal/publish", (ctx) => {
  const body = objectBody(ctx.body, ["type", "published"]);
  const document = legalDocuments.find((d) => d.type === body.type);
  if (!document) throw validationFailed("type", "unknown legal type");
  document.published = body.published !== false;
  return { body: { type: document.type, published: document.published } };
});

// Not part of the real API: the admin changes the price of a pack size.
route("POST", "/__mock/price", (ctx) => {
  const body = objectBody(ctx.body, ["variantId", "price"]);
  const found = findVariant(String(body.variantId));
  if (!found || typeof body.price !== "number") {
    throw validationFailed("variantId", "unknown pack size or price");
  }
  found.variant.regularPrice = body.price;
  found.variant.salePrice = null;
  return {
    body: { variantId: found.variant.id, price: found.variant.regularPrice },
  };
});

// Not part of the real API: the admin puts a brand or a category on an
// automatic discount (automatic-discounts.md 1 and 2): `percent` with
// `brand` or `category` (a slug) or both, `exclude` (pack sizes the rule
// leaves out) and `priorPrices` (by pack size, the lowest price of the 30
// days before, where it is not the regular price). One rule at a time; a
// body without `percent` takes every automatic discount away.
route("POST", "/__mock/automatic-discount", (ctx) => {
  const body = objectBody(ctx.body ?? {}, [
    "percent",
    "brand",
    "category",
    "exclude",
    "priorPrices",
  ]);
  if (body.percent === undefined) {
    setAutomaticDiscount(null);
    return { body: { variantIds: [] } };
  }
  const percent = body.percent;
  if (
    typeof percent !== "number" ||
    !Number.isInteger(percent) ||
    percent < 1 ||
    percent > 99
  ) {
    throw validationFailed(
      "percent",
      "percent must be a whole number, 1 to 99",
    );
  }
  if (typeof body.brand !== "string" && typeof body.category !== "string") {
    throw validationFailed("brand", "name a brand or a category");
  }
  const variantIds = setAutomaticDiscount({
    percent,
    brand: typeof body.brand === "string" ? body.brand : undefined,
    categorySlug: typeof body.category === "string" ? body.category : undefined,
    exclude: Array.isArray(body.exclude) ? body.exclude.map(String) : [],
    priorPrices:
      body.priorPrices && typeof body.priorPrices === "object"
        ? (body.priorPrices as Record<string, number>)
        : {},
  });
  return { body: { variantIds } };
});

// Not part of the real API: the admin's shipping rules and the shipping
// weights of pack sizes (doc/BOX_BASED_SHIPPING.md, 5 and 3). A field that
// is left out stays as it is. `weights` sets what the admin entered for a
// pack size: its weight in grams (`null` takes it off again, and the weight
// is estimated) and whether every pack travels as a parcel of its own.
const SHIPPING_FIELDS = [
  "enabled",
  "freeThresholdPerBox",
  "maxBoxWeight",
  "boxTareWeight",
  "feeTiers",
  "countries",
  "overweight",
  "estimate",
  "weights",
];
const isCents = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0;
route("POST", "/__mock/shipping", (ctx) => {
  const body = objectBody(ctx.body, SHIPPING_FIELDS);
  const rules = settings.shipping;
  if (body.enabled !== undefined) {
    if (typeof body.enabled !== "boolean") {
      throw validationFailed("enabled", "enabled must be true or false");
    }
    rules.enabled = body.enabled;
  }
  if (body.freeThresholdPerBox !== undefined) {
    if (
      body.freeThresholdPerBox !== null &&
      !(isCents(body.freeThresholdPerBox) && body.freeThresholdPerBox > 0)
    ) {
      throw validationFailed(
        "freeThresholdPerBox",
        "freeThresholdPerBox must be whole cents above 0, or null",
      );
    }
    rules.freeThresholdPerBox = body.freeThresholdPerBox;
  }
  const maxBoxWeight = body.maxBoxWeight ?? rules.maxBoxWeight;
  const boxTareWeight = body.boxTareWeight ?? rules.boxTareWeight;
  if (!isCents(maxBoxWeight) || maxBoxWeight < 1) {
    throw validationFailed("maxBoxWeight", "maxBoxWeight must be grams");
  }
  if (!isCents(boxTareWeight) || boxTareWeight >= maxBoxWeight) {
    throw validationFailed(
      "boxTareWeight",
      "boxTareWeight must be grams, and the empty box lighter than a full one",
    );
  }
  rules.maxBoxWeight = maxBoxWeight;
  rules.boxTareWeight = boxTareWeight;
  if (body.feeTiers !== undefined) {
    const tiers = Array.isArray(body.feeTiers) ? body.feeTiers : [];
    const valid =
      tiers.length >= 1 &&
      tiers.length <= 10 &&
      tiers.every(
        (tier) =>
          tier &&
          typeof tier === "object" &&
          isCents(tier.fee) &&
          (tier.upTo === null || isCents(tier.upTo)),
      ) &&
      // Exactly one tier without an upper limit, no two ending alike.
      tiers.filter((tier) => tier.upTo === null).length === 1 &&
      new Set(tiers.map((tier) => tier.upTo)).size === tiers.length;
    if (!valid) {
      throw validationFailed(
        "feeTiers",
        "feeTiers must be 1 to 10 tiers, exactly one of them with upTo: null",
      );
    }
    rules.feeTiers = tiers.map((tier) => ({ upTo: tier.upTo, fee: tier.fee }));
  }
  if (body.countries !== undefined) {
    if (
      !Array.isArray(body.countries) ||
      !body.countries.every((country) => typeof country === "string")
    ) {
      throw validationFailed("countries", "countries must be country codes");
    }
    rules.countries = [...body.countries];
  }
  if (body.overweight !== undefined) {
    if (
      body.overweight !== "own_parcel" &&
      body.overweight !== "not_orderable"
    ) {
      throw validationFailed(
        "overweight",
        "overweight must be own_parcel or not_orderable",
      );
    }
    rules.overweight = body.overweight;
  }
  if (body.estimate !== undefined) {
    const estimate = objectBody(body.estimate, [
      "packagingPercent",
      "defaultWeight",
    ]);
    if (
      typeof estimate.packagingPercent !== "number" ||
      estimate.packagingPercent < 0 ||
      !isCents(estimate.defaultWeight) ||
      estimate.defaultWeight < 1
    ) {
      throw validationFailed("estimate", "estimate is not valid");
    }
    rules.estimate = {
      packagingPercent: estimate.packagingPercent,
      defaultWeight: estimate.defaultWeight,
    };
  }
  if (body.weights !== undefined) {
    if (!Array.isArray(body.weights)) {
      throw validationFailed("weights", "weights must be a list");
    }
    for (const [index, entry] of body.weights.entries()) {
      const item = objectBody(entry, [
        "variantId",
        "shippingWeight",
        "shipsSeparately",
      ]);
      const found = findVariant(String(item.variantId));
      const weight = item.shippingWeight;
      if (
        !found ||
        (weight !== undefined &&
          weight !== null &&
          !(isCents(weight) && weight >= 1 && weight <= 1_000_000)) ||
        (item.shipsSeparately !== undefined &&
          typeof item.shipsSeparately !== "boolean")
      ) {
        throw validationFailed(
          `weights.${index}`,
          "unknown pack size, or a weight that cannot be one",
        );
      }
      const marks = { ...shippingMarks.get(found.variant.id) };
      if (weight !== undefined) marks.shippingWeight = weight;
      if (typeof item.shipsSeparately === "boolean") {
        marks.shipsSeparately = item.shipsSeparately;
      }
      shippingMarks.set(found.variant.id, marks);
    }
  }
  return { body: { shipping: rules } };
});

// Not part of the real API: Radhe Foods blocks or unblocks a customer.
route("POST", "/__mock/customer", (ctx) => {
  const body = objectBody(ctx.body, ["email", "blocked"]);
  const customer = customerByEmail(String(body.email));
  if (!customer) throw validationFailed("email", "unknown customer");
  if (typeof body.blocked === "boolean") customer.blocked = body.blocked;
  return { status: 204 };
});

// --- 35 Reminder emails of abandoned carts ------------------------------------

/**
 * The cart the button of a reminder email leads back to. The answer names
 * nobody: for the cart of an account it says only that signing in shows
 * it, for the cart of a guest the pack sizes to put into the browser.
 */
route("GET", "/v1/store/cart-recovery/:token", (ctx) => {
  const record = db.cartRecoveries.get(ctx.params.token);
  if (!record) {
    throw new HttpError(
      404,
      "CART_RECOVERY_LINK_INVALID",
      "This link is not valid any more.",
    );
  }
  const ready = record.status === "ready";
  const guest = record.customerType === "guest";
  return {
    body: {
      recovery: {
        status: record.status,
        customerType: record.customerType,
        signInRequired: ready && !guest,
        items: ready && guest ? record.items.map((item) => ({ ...item })) : [],
      },
    },
  };
});

// --- 36 AI chatbot ------------------------------------------------------------
// Five public routes. A signed-in customer is recognised by the session;
// a missing or expired session is no error, the chat is then a visitor's.
// The mock's assistant is a script (`chat.ts`).

/** The customer of the call, or nobody: the chat routes refuse no session. */
function chatCustomer(ctx: Context): CustomerRecord | null {
  try {
    return requireCustomer(ctx);
  } catch {
    return null;
  }
}

route("GET", "/v1/store/chat", (ctx) => {
  const locale = ctx.url.searchParams.get("locale");
  if (locale !== null && locale !== "en" && locale !== "de") {
    throw validationFailed("locale", "locale must be en or de");
  }
  return { body: chatView(ctx.locale) };
});

/**
 * The four `POST` routes list no query field: the language of the page
 * comes as `Accept-Language` (or in the body of a message), and the key
 * of a conversation never stands in an address.
 */
function noQuery(ctx: Context): void {
  for (const key of ctx.url.searchParams.keys()) {
    throw validationFailed(key, `property ${key} should not exist`);
  }
}

route("POST", "/v1/store/chat/messages", (ctx) => {
  noQuery(ctx);
  return { body: sendChatMessage(ctx.body, ctx.locale, chatCustomer(ctx)) };
});

route("POST", "/v1/store/chat/history", (ctx) => {
  noQuery(ctx);
  return { body: chatHistory(ctx.body, chatCustomer(ctx)) };
});

route("POST", "/v1/store/chat/end", (ctx) => {
  noQuery(ctx);
  endChat(ctx.body, chatCustomer(ctx));
  return { status: 204 };
});

route("POST", "/v1/store/chat/feedback", (ctx) => {
  noQuery(ctx);
  rateChatReply(ctx.body, chatCustomer(ctx));
  return { status: 204 };
});

// Not part of the real API: switches the assistant and how it behaves
// (`controlChat` names the fields), and shows what is kept, for tests.
route("POST", "/__mock/chatbot", (ctx) => ({ body: controlChat(ctx.body) }));
route("GET", "/__mock/chatbot", () => ({ body: { items: chatRecords() } }));

// Not part of the real API: a reminder email went out. Answers the token
// its button "Back to my cart" carries. `items` are pack sizes of the
// catalogue (`variantId`, `quantity`); `status` and `customerType` default
// to a guest's cart that is ready.
let cartRecoverySequence = 0;
route("POST", "/__mock/cart-recovery", (ctx) => {
  const body = objectBody(ctx.body, ["status", "customerType", "items"]);
  const status = body.status ?? "ready";
  if (status !== "ready" && status !== "ordered" && status !== "empty") {
    throw validationFailed("status", "status must be ready, ordered or empty");
  }
  const customerType = body.customerType ?? "guest";
  if (customerType !== "guest" && customerType !== "registered") {
    throw validationFailed(
      "customerType",
      "customerType must be guest or registered",
    );
  }
  const wanted = body.items ?? [];
  if (!Array.isArray(wanted)) {
    throw validationFailed("items", "items must be a list");
  }
  const items = wanted.map((entry: unknown) => {
    const { variantId, quantity } = (entry ?? {}) as Record<string, unknown>;
    const found =
      typeof variantId === "string" ? findVariant(variantId) : undefined;
    if (!found) throw validationFailed("items", "unknown pack size");
    if (
      typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      throw validationFailed("items", "quantity must be a whole number");
    }
    return {
      productId: found.product.id,
      variantId: found.variant.id,
      quantity,
    };
  });
  cartRecoverySequence += 1;
  const token = `mock-recovery-${cartRecoverySequence}.${randomUUID()}`;
  db.cartRecoveries.set(token, { status, customerType, items });
  return { status: 201, body: { token } };
});

// Not part of the real API: the admin moves an order along.
const ORDER_ACTIONS: OrderAction[] = [
  "process",
  "dispatch",
  "deliver",
  "refund",
];
route("POST", "/__mock/order", (ctx) => {
  const body = objectBody(ctx.body, ["orderNumber", "actions", "method"]);
  const order = db.orders.get(String(body.orderNumber).toUpperCase());
  if (!order) throw validationFailed("orderNumber", "unknown order");
  if (body.method === "dhl" || body.method === "hermes") {
    order.delivery.method = body.method;
  }
  const actions = Array.isArray(body.actions) ? body.actions : [];
  for (const action of actions) {
    if (!ORDER_ACTIONS.includes(action)) {
      throw validationFailed("actions", `unknown action ${String(action)}`);
    }
    advanceOrder(order, action);
  }
  return { status: 204 };
});

// Not part of the real API: what Stripe would report about a payment page.
route("POST", "/__mock/payment", (ctx) => {
  const body = objectBody(ctx.body, ["orderNumber", "action"]);
  const order = db.orders.get(String(body.orderNumber).toUpperCase());
  if (!order) throw validationFailed("orderNumber", "unknown order");
  switch (body.action) {
    case "settle":
      settlePayment(
        order,
        order.payment.checkout?.completesAt ? "paypal" : "card",
      );
      break;
    case "fail":
      failPayment(order);
      break;
    case "expire":
      expirePaymentPage(order);
      break;
    default:
      throw validationFailed(
        "action",
        "action must be one of: settle, fail, expire",
      );
  }
  return { status: 204 };
});

// Not part of the real API: the switches of the cookie banner (doc 33) and
// of the record of carts (doc 34). `enabled: false` switches the banner
// off; `kinds` is the whole list of the kinds that are offered (a kind
// that is switched on raises the version); `askAgain: true` raises the
// version; `answering: false` makes every call fail; `recording: false`
// makes only the recording of a decision fail; `tracking: false` switches
// the record of carts off.
route("POST", "/__mock/cookie-consent", (ctx) => {
  controlCookieConsent(ctx.body);
  return { status: 204 };
});

// Not part of the real API: the decisions and the carts the mock recorded.
route("GET", "/__mock/consent", () => ({ body: consentRecords() }));

// Not part of the real API: the ways of paying that are switched on in the
// Stripe account (doc 10.6). `methods` is the whole list of ids that are on
// (`card`, `apple_pay`, `paypal`, `klarna`, `google_pay`); cards are always
// offered, as in the API. `answering: false` makes the call fail, as while
// the API is away; `true` lets it answer again.
route("POST", "/__mock/payment-methods", (ctx) => {
  const body = objectBody(ctx.body, ["methods", "answering"]);
  if (body.methods !== undefined) {
    const ids = body.methods;
    if (
      !Array.isArray(ids) ||
      !ids.every((id) => PAYMENT_METHOD_IDS.includes(id))
    ) {
      throw validationFailed(
        "methods",
        `methods must be a list of: ${PAYMENT_METHOD_IDS.join(", ")}`,
      );
    }
    offerPaymentMethods(ids as string[]);
  }
  if (body.answering !== undefined) {
    if (typeof body.answering !== "boolean") {
      throw validationFailed("answering", "answering must be true or false");
    }
    answerPaymentMethods(body.answering);
  }
  return {
    body: { answering: paymentMethodsAnswering(), ...paymentMethodsView() },
  };
});

// Not part of the real API: the admin decides about a return.
route("POST", "/__mock/return", (ctx) => {
  const body = objectBody(ctx.body, ["returnNumber", "action"]);
  const request = db.returns.get(String(body.returnNumber).toUpperCase());
  if (!request) throw validationFailed("returnNumber", "unknown return");
  if (
    body.action !== "approve" &&
    body.action !== "reject" &&
    body.action !== "complete"
  ) {
    throw validationFailed("action", "unknown action");
  }
  decideReturn(request, body.action);
  return { status: 204 };
});

// --- 31 Withdrawal from the contract (doc 31) -------------------------------

/** A declaration as the status page and the order page are told. */
function withdrawalView(record: WithdrawalRecord) {
  const settledByReturn = record.settlement === "return";
  const accepted =
    record.status === "accepted" || record.status === "completed";
  // 14 days from the declaration, as days of the shop's calendar.
  const due = new Date(Date.parse(record.receivedAt) + 14 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return {
    name: record.name,
    orderNumber: record.orderNumber,
    items: record.items,
    receivedAt: record.receivedAt,
    status: record.status,
    decidedAt: record.decidedAt,
    reason: record.reason,
    note: record.note,
    settlement: record.settlement,
    // The mock opens no return for an accepted withdrawal.
    return: null,
    returnDueOn: accepted && settledByReturn ? due : null,
    refundDueOn: accepted ? due : null,
    completedAt: record.completedAt,
  };
}

/** The token of the status link: the id of the declaration and a signature. */
function withdrawalTokenOf(record: WithdrawalRecord): string {
  return `${record.id}.${"mock-withdrawal-".repeat(2)}`;
}

/** The same declaration, word for word, within ten minutes: the first one. */
function sameDeclaration(
  input: Pick<WithdrawalRecord, "name" | "orderNumber" | "email" | "items">,
): WithdrawalRecord | undefined {
  const since = Date.now() - 10 * 60_000;
  return db.withdrawals.find(
    (record) =>
      Date.parse(record.receivedAt) >= since &&
      record.name === input.name &&
      record.orderNumber === input.orderNumber &&
      record.email === input.email &&
      record.items === input.items,
  );
}

function recordWithdrawal(
  input: Pick<
    WithdrawalRecord,
    "name" | "orderNumber" | "email" | "items" | "customerId"
  >,
  locale: Locale,
): WithdrawalRecord {
  const known = sameDeclaration(input);
  if (known) return known;
  const record: WithdrawalRecord = {
    ...input,
    id: `66b2${(db.withdrawals.length + 1).toString(16).padStart(20, "0")}`,
    receivedAt: new Date().toISOString(),
    status: "received",
    decidedAt: null,
    reason: null,
    note: null,
    settlement: null,
    completedAt: null,
  };
  db.withdrawals.push(record);
  console.log(
    `[mock] confirmation of receipt (${locale}) to ${record.email}: /withdrawal/status?token=${withdrawalTokenOf(record)}`,
  );
  return record;
}

// The public form: the answer is the same whether or not an order was
// found, and there is no field for a reason.
route("POST", "/v1/store/withdrawals", (ctx) => {
  const body = objectBody(ctx.body, [
    "name",
    "orderNumber",
    "email",
    "items",
    "locale",
  ]);
  const text = (value: unknown) =>
    typeof value === "string" ? value.trim() : "";
  const problems: { field: string; problems: string[] }[] = [];
  const name = text(body.name);
  if (name.length < 1 || name.length > 120) {
    problems.push({
      field: "name",
      problems: ["name must be 1 to 120 characters"],
    });
  }
  const orderNumber = text(body.orderNumber);
  if (orderNumber.length < 1 || orderNumber.length > 40) {
    problems.push({
      field: "orderNumber",
      problems: ["orderNumber must be 1 to 40 characters"],
    });
  }
  const email = text(body.email).toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) {
    problems.push({ field: "email", problems: ["email must be an email"] });
  }
  if (
    body.items !== undefined &&
    (typeof body.items !== "string" || body.items.length > 2000)
  ) {
    problems.push({
      field: "items",
      problems: ["items must be shorter than or equal to 2000 characters"],
    });
  }
  if (
    body.locale !== undefined &&
    body.locale !== "en" &&
    body.locale !== "de"
  ) {
    problems.push({
      field: "locale",
      problems: ["locale must be one of the following values: en, de"],
    });
  }
  if (problems.length > 0) {
    throw new HttpError(
      400,
      "VALIDATION_FAILED",
      "The request contains invalid data.",
      problems,
    );
  }
  // Linked to its order when the number and the address fit one.
  const order = db.orders.get(orderNumber.toUpperCase());
  const owner = order ? db.customers.get(order.customerId) : undefined;
  const linked = order && owner?.email === email ? order : undefined;
  const record = recordWithdrawal(
    {
      name,
      orderNumber: linked?.orderNumber ?? orderNumber,
      email,
      items: text(body.items) || null,
      customerId: linked && owner?.kind === "registered" ? owner.id : null,
    },
    optionalLocale(body.locale, ctx.locale),
  );
  return {
    status: 201,
    body: { received: true, receivedAt: record.receivedAt },
  };
});

/** An order number as customers write it: "RF-1084", "rf 1084", "#RF-1084". */
const WRITTEN_ORDER_NUMBER = /^#?\s*RF[\s-]*(\d+)$/i;

// A hint for the public form while it is filled in (2026-12-28): whether
// an order has this number, and whether the address belongs to it. It
// says nothing else about an order and decides nothing: the route above
// takes every declaration.
route("POST", "/v1/store/withdrawals/check", (ctx) => {
  const body = objectBody(ctx.body, ["orderNumber", "email"]);
  const problems: { field: string; problems: string[] }[] = [];
  const written =
    typeof body.orderNumber === "string" ? body.orderNumber.trim() : "";
  if (written.length < 1 || written.length > 40) {
    problems.push({
      field: "orderNumber",
      problems: ["orderNumber must be 1 to 40 characters"],
    });
  }
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : null;
  if (
    body.email !== undefined &&
    (email === null || !EMAIL.test(email) || email.length > 254)
  ) {
    problems.push({ field: "email", problems: ["email must be an email"] });
  }
  if (problems.length > 0) {
    throw new HttpError(
      400,
      "VALIDATION_FAILED",
      "The request contains invalid data.",
      problems,
    );
  }
  const digits = WRITTEN_ORDER_NUMBER.exec(written)?.[1];
  if (digits === undefined) {
    return { body: { orderNumber: "invalid", email: "not_checked" } };
  }
  const order = db.orders.get(`RF-${digits}`);
  if (!order) {
    return { body: { orderNumber: "not_found", email: "not_checked" } };
  }
  if (email === null) {
    return { body: { orderNumber: "found", email: "not_checked" } };
  }
  const owner = db.customers.get(order.customerId);
  return {
    body: {
      orderNumber: "found",
      email: owner?.email === email ? "match" : "no_match",
    },
  };
});

route("GET", "/v1/store/withdrawals/status", (ctx) => {
  const token = ctx.url.searchParams.get("token") ?? "";
  if (token.length < 30 || token.length > 200) {
    throw validationFailed(
      "token",
      "token must be longer than or equal to 30 characters",
    );
  }
  const record = db.withdrawals.find(
    (candidate) => withdrawalTokenOf(candidate) === token,
  );
  if (!record) {
    throw new HttpError(
      404,
      "WITHDRAWAL_TOKEN_INVALID",
      "This link is not valid.",
    );
  }
  return { body: { withdrawal: withdrawalView(record) } };
});

/** An own order of the signed-in customer, or `404 ORDER_NOT_FOUND`. */
function ownOrderOf(ctx: Context) {
  const customer = requireCustomer(ctx);
  const order = db.orders.get(ctx.params.orderNumber.toUpperCase());
  if (!order || order.customerId !== customer.id) {
    throw new HttpError(404, "ORDER_NOT_FOUND", "This order does not exist.");
  }
  return { customer, order };
}

/**
 * The withdrawal period of an order and its declarations, newest first.
 * The period is a help for the page: a declaration can be sent in any
 * case, and the shop decides whether it holds.
 */
function orderWithdrawals(order: {
  orderNumber: string;
  status: string;
  delivery: { deliveredAt: string | null };
}) {
  const delivered = order.delivery.deliveredAt;
  let endsOn: string | null = null;
  if (delivered) {
    const end = new Date(Date.parse(delivered) + 14 * 86_400_000);
    // A Saturday or Sunday moves to the next working day.
    while (end.getUTCDay() === 6 || end.getUTCDay() === 0) {
      end.setUTCDate(end.getUTCDate() + 1);
    }
    endsOn = end.toISOString().slice(0, 10);
  }
  const today = new Date().toISOString().slice(0, 10);
  return {
    period: {
      deliveredOn: delivered ? delivered.slice(0, 10) : null,
      endsOn,
      running:
        order.status !== "cancelled" && (endsOn === null || today <= endsOn),
    },
    items: db.withdrawals
      .filter(
        (record) =>
          record.customerId !== null &&
          record.orderNumber === order.orderNumber,
      )
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
      .map(withdrawalView),
  };
}

route("GET", "/v1/store/orders/:orderNumber/withdrawals", (ctx) => ({
  body: orderWithdrawals(ownOrderOf(ctx).order),
}));

// The button of the order page: the same declaration as the public form,
// with the name and the address of the account.
route("POST", "/v1/store/orders/:orderNumber/withdrawals", (ctx) => {
  const { customer, order } = ownOrderOf(ctx);
  const body = objectBody(ctx.body, ["confirm", "items", "locale"]);
  if (body.confirm !== true) {
    throw validationFailed("confirm", "confirm must be true");
  }
  if (
    body.items !== undefined &&
    (typeof body.items !== "string" || body.items.length > 2000)
  ) {
    throw validationFailed(
      "items",
      "items must be shorter than or equal to 2000 characters",
    );
  }
  const record = recordWithdrawal(
    {
      name: `${customer.firstName} ${customer.lastName}`.trim(),
      orderNumber: order.orderNumber,
      email: customer.email,
      items: (body.items as string | undefined)?.trim() || null,
      customerId: customer.id,
    },
    optionalLocale(body.locale, ctx.locale),
  );
  return {
    status: 201,
    body: {
      received: true,
      receivedAt: record.receivedAt,
      ...orderWithdrawals(order),
    },
  };
});

// Not part of the real API: the declarations of an address with the
// tokens of their status links, for tests.
route("GET", "/__mock/withdrawals", (ctx) => {
  const email = (ctx.url.searchParams.get("email") ?? "").toLowerCase();
  return {
    body: {
      items: db.withdrawals
        .filter((record) => record.email === email)
        .map((record) => ({
          id: record.id,
          token: withdrawalTokenOf(record),
          ...withdrawalView(record),
        })),
    },
  };
});

// Not part of the real API: the shop decides about a declaration.
route("POST", "/__mock/withdrawal", (ctx) => {
  const body = objectBody(ctx.body, [
    "id",
    "action",
    "settlement",
    "reason",
    "note",
  ]);
  const record = db.withdrawals.find((candidate) => candidate.id === body.id);
  if (!record) throw validationFailed("id", "unknown declaration");
  const now = new Date().toISOString();
  if (body.action === "accept") {
    record.status = "accepted";
    record.decidedAt = now;
    record.settlement =
      body.settlement === "order_cancelled" || body.settlement === "manual"
        ? body.settlement
        : "return";
  } else if (body.action === "reject") {
    record.status = "rejected";
    record.decidedAt = now;
    record.reason =
      body.reason === "excluded_goods" ||
      body.reason === "order_not_found" ||
      body.reason === "not_a_consumer_contract" ||
      body.reason === "other"
        ? body.reason
        : "period_expired";
  } else if (body.action === "complete") {
    record.status = "completed";
    record.completedAt = now;
  } else {
    throw validationFailed("action", "unknown action");
  }
  if (typeof body.note === "string") record.note = body.note.trim() || null;
  return { body: withdrawalView(record) };
});

// Not part of the real API: online payment configured or not.
route("POST", "/__mock/stripe", (ctx) => {
  const body = objectBody(ctx.body, ["enabled"]);
  stripe.enabled = body.enabled === true;
  return { status: 204 };
});

route("POST", "/__mock/reset", () => {
  resetState();
  resetFixtures();
  resetRewards();
  resetPaymentMethods();
  resetCookieConsent();
  resetChat();
  resetCheckouts();
  stripe.enabled = process.env.MOCK_STRIPE !== "off";
  return { status: 204 };
});

// --- The server -------------------------------------------------------------

export interface MockServerOptions {
  /** Origins that may call with cookies. Default: http://localhost:3001 */
  allowedOrigins?: string[];
  /** Wait this long before every answer, to see loading states. */
  latencyMs?: number;
  /** Print one line per request. */
  log?: boolean;
}

async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const raw = Buffer.concat(chunks);
  // The photos of a problem report come as multipart/form-data (doc 23).
  const boundary = boundaryOf(request.headers["content-type"]);
  if (boundary) return { multipart: parseMultipart(raw, boundary) };
  const text = raw.toString("utf8");
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "BAD_REQUEST", "The body is not valid JSON.");
  }
}

export function createMockServer(options: MockServerOptions = {}): Server {
  const allowedOrigins = options.allowedOrigins ?? ["http://localhost:3001"];
  const latencyMs = options.latencyMs ?? 0;

  return createServer(
    async (request: IncomingMessage, response: ServerResponse) => {
      const requestId = String(request.headers["x-request-id"] ?? randomUUID());
      const origin = request.headers.origin;
      const method = request.method ?? "GET";
      const url = new URL(request.url ?? "/", `http://${request.headers.host}`);

      response.setHeader("x-request-id", requestId);
      response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      if (origin && allowedOrigins.includes(origin)) {
        response.setHeader("Access-Control-Allow-Origin", origin);
        response.setHeader("Access-Control-Allow-Credentials", "true");
        response.setHeader("Access-Control-Expose-Headers", "X-Request-Id");
        response.setHeader("Vary", "Origin");
      }

      const send = (status: number, result: Result = {}) => {
        for (const [name, value] of Object.entries(result.headers ?? {})) {
          response.setHeader(name, value);
        }
        if (result.setCookies?.length) {
          response.setHeader("Set-Cookie", result.setCookies);
        }
        if (result.raw) {
          response.writeHead(status, {
            "Content-Type": result.raw.contentType,
            "Cache-Control": result.raw.cacheControl ?? "no-store",
          });
          response.end(result.raw.content);
        } else if (result.body === undefined) {
          response.writeHead(status).end();
        } else {
          response.writeHead(status, {
            "Content-Type": "application/json; charset=utf-8",
          });
          response.end(JSON.stringify(result.body));
        }
        if (options.log)
          console.log(`[mock] ${method} ${url.pathname} ${status}`);
      };

      try {
        if (method === "OPTIONS") {
          // `Idempotency-Key` must be allowed, or browsers cannot place orders.
          response.setHeader(
            "Access-Control-Allow-Methods",
            "GET, POST, PATCH, PUT, DELETE, OPTIONS",
          );
          response.setHeader(
            "Access-Control-Allow-Headers",
            "Content-Type, Authorization, X-Request-Id, Idempotency-Key, X-Order-Token",
          );
          response.setHeader("Access-Control-Max-Age", "600");
          return send(204);
        }
        if (latencyMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, latencyMs));
        }
        // CSRF protection of the API: a browser request that changes something
        // must come from an allowed origin. Server-side calls carry no Origin.
        if (method !== "GET" && origin && !allowedOrigins.includes(origin)) {
          throw new HttpError(
            403,
            "ORIGIN_NOT_ALLOWED",
            "This origin is not allowed.",
          );
        }

        for (const candidate of routes) {
          if (candidate.method !== method) continue;
          const match = candidate.pattern.exec(url.pathname);
          if (!match) continue;
          const params: Record<string, string> = {};
          candidate.keys.forEach((key, index) => {
            params[key] = decodeURIComponent(match[index + 1]);
          });
          const result = await candidate.handler({
            method,
            url,
            params,
            locale: localeOf(url, request.headers),
            body: method === "GET" ? undefined : await readBody(request),
            cookies: parseCookies(request.headers.cookie),
            headers: request.headers,
          });
          return send(result.status ?? 200, result);
        }
        throw new HttpError(
          404,
          "NOT_FOUND",
          `Cannot ${method} ${url.pathname}`,
        );
      } catch (error) {
        const known = error instanceof HttpError ? error : null;
        if (!known) console.error("[mock] unexpected error", error);
        send(known?.status ?? 500, {
          setCookies: known?.setCookies,
          body: {
            error: {
              code: known?.code ?? "INTERNAL_ERROR",
              message: known?.message ?? "Something went wrong.",
              ...(known?.details !== undefined && { details: known.details }),
            },
            requestId,
          },
        });
      }
    },
  );
}

// Started directly (`node mocks/server.ts`), not imported by a test.
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const port = Number(process.env.MOCK_PORT || process.env.PORT || 3000);
  const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:3001")
    .split(",")
    .map((origin) => origin.trim());
  setMediaBase(`http://localhost:${port}`);
  createMockServer({
    allowedOrigins,
    latencyMs: Number(process.env.MOCK_LATENCY_MS || 0),
    log: true,
  }).listen(port, () => {
    console.log(`[mock] Radhe Foods mock API on http://localhost:${port}`);
    console.log(`[mock] allowed origins: ${allowedOrigins.join(", ")}`);
    console.log(`[mock] demo account: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  });
}

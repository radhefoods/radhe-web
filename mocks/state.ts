// Everything the mock API remembers, in memory. A restart forgets it all.

import { createHash, randomBytes } from "node:crypto";
import type {
  Address,
  DeliveryMethod,
  InvoiceDetail,
  OrderAddress,
  OrderAdjustment,
  OrderCancellation,
  OrderDiscount,
  OrderRewards,
  OrderShipping,
  OrderStatus,
  PaymentMethod,
  PaymentWallet,
  PaymentStatus,
  ReturnRequest,
  Totals,
} from "../src/lib/api/types.ts";
import type { Translated } from "./data/catalogue.ts";
import {
  homepageSections,
  type HomepageSectionRecord,
} from "./data/homepage.ts";
import { SHIPPING_DEFAULTS } from "./shipping.ts";

export type Locale = "en" | "de";

export const TIMEZONE = "Europe/Berlin";

const STOCK_ALERT_DEFAULTS = { enabled: false, guestConfirmation: true };

/** A text of the footer in English and, optionally, German. */
export type FooterText = { en: string; de?: string | null };

export interface FooterRecord {
  /** `false`: the settings carry no `footer`, as an API older than 2026-12-20. */
  answered: boolean;
  /** The four fields of the company details the footer shows. */
  company: {
    name: string;
    email: string | null;
    phone: string | null;
    /** Street, postcode and city, without the country. */
    addressLines: string[];
  };
  openingDays: FooterText | null;
  openingHours: FooterText | null;
  /** Every link, switched on or not, in display order. */
  socialLinks: { network: string; url: string; isActive: boolean }[];
}

/**
 * The footer as the admin keeps it (footer.md): the defaults of the API
 * for the links and the opening times, and invented company details.
 */
const FOOTER_DEFAULTS: FooterRecord = {
  answered: true,
  company: {
    name: "Radhe Foods",
    email: "info@radhefoods.de",
    phone: "+49 155 12345678",
    addressLines: ["Hauptstraße 1", "67655 Kaiserslautern"],
  },
  openingDays: { en: "Monday to Friday", de: "Montag bis Freitag" },
  openingHours: { en: "9:00 to 17:00", de: "9:00 bis 17:00 Uhr" },
  socialLinks: [
    {
      network: "instagram",
      url: "https://www.instagram.com/radhefoods.de/",
      isActive: true,
    },
    {
      network: "facebook",
      url: "https://www.facebook.com/profile.php?id=61594678580069",
      isActive: true,
    },
    { network: "x", url: "https://x.com/radhefoods_de", isActive: true },
    {
      network: "reddit",
      url: "https://www.reddit.com/user/radhefoods/",
      isActive: true,
    },
  ],
};

// --- Settings (doc 6) -------------------------------------------------------

export const settings = {
  deliveryFee: {
    tiers: [
      { minOrderValue: 0, fee: 499 },
      { minOrderValue: 5000, fee: 0 },
    ],
  },
  /**
   * Delivery by the box (doc/BOX_BASED_SHIPPING.md): off until a test or a
   * developer switches it on with `POST /__mock/shipping`, like the API is
   * off until the admin switches it on.
   */
  shipping: structuredClone(SHIPPING_DEFAULTS),
  delivery: {
    estimate: { en: "2 to 4 working days", de: "2 bis 4 Werktage" },
  },
  returns: { windowDays: 14, issueWindowDays: 14 },
  /**
   * "Notify me" (doc 26): off until a test or a developer switches it on
   * with `POST /__mock/stock-alerts`, like the API is off until the admin
   * switches it on. `guestConfirmation`: a visitor confirms the address by
   * a link first; always `true` since 2026-12-26, and no longer read.
   */
  stockAlerts: { ...STOCK_ALERT_DEFAULTS },
  /**
   * The newsletter field of the footer (doc 29): on from the start, as in
   * the API; `POST /__mock/newsletter` switches it.
   */
  newsletter: { enabled: true },
  /**
   * The heading and the words of the box for marketing emails (doc 29),
   * the same at the sign-up, in the cart and in the account. Version 3
   * since 2026-12-28, the owner's words; every yes in force allows every
   * marketing email, the reminder of a cart included (doc 35).
   */
  marketingConsent: {
    version: 3,
    label: {
      en: "Marketing emails",
      de: "Marketing-E-Mails",
    },
    text: {
      en: "I agree to receive exclusive deals and special promotions. I can unsubscribe at any time.",
      de: "Ich stimme zu, exklusive Angebote und Sonderaktionen zu erhalten. Ich kann mich jederzeit abmelden.",
    },
  },
  /**
   * What the footer says about the company (footer.md): the contact
   * details, the opening times and the social media links.
   * `POST /__mock/footer` changes them, as the admin would in the panel.
   */
  footer: structuredClone(FOOTER_DEFAULTS),
  /** How long a payment page stays open, in minutes (`payments.checkoutMinutes`). */
  checkoutMinutes: 60,
};

/**
 * What the admin entered for a pack size, by its id: the shipping weight in
 * grams, and whether every pack travels as a parcel of its own. A pack
 * size without an entry is estimated from its stated quantity.
 */
export const shippingMarks = new Map<
  string,
  { shippingWeight?: number | null; shipsSeparately?: boolean }
>();

// --- Legal pages (doc 6, `doc/LEGAL_PAGES.md`) --------------------------------

/**
 * The seven legal pages, in the order the API answers them. The shipping
 * information and the refund policy were two more until 2027-01-01
 * (store-api.md 40): the API answers `404` for their keys.
 */
export const LEGAL_TYPES = [
  "imprint",
  "terms",
  "privacy",
  "withdrawal",
  // Since 2026-12-24.
  "guarantee",
  "accessibility",
  // Since 2026-12-31, and the last in every list.
  "cookies",
] as const;
export type LegalType = (typeof LEGAL_TYPES)[number];

/** The texts accepted at checkout; the other five inform. */
export const CONSENT_TYPES = ["terms", "privacy"] as const;

/** The address of each page in both languages, as the API has it by default. */
export const LEGAL_SLUGS: Record<LegalType, Translated> = {
  imprint: { en: "imprint", de: "impressum" },
  terms: { en: "terms", de: "agb" },
  privacy: { en: "privacy", de: "datenschutz" },
  withdrawal: { en: "withdrawal", de: "widerruf" },
  guarantee: { en: "guarantee", de: "garantie" },
  accessibility: { en: "accessibility", de: "barrierefreiheit" },
  cookies: { en: "cookies", de: "cookies" },
};

/** A text in one or both languages, as the admin may leave one out. */
type MaybeTranslated = Partial<Translated>;

export interface LegalRecord {
  type: LegalType;
  version: number;
  /** The German title is optional; the English one stands in. */
  title: { en: string; de?: string };
  /** A text may exist in one language only. */
  content: MaybeTranslated;
  publishedAt: string;
  /**
   * Whether the admin has published a version. A page without one does not
   * exist for customers: not in the list, `404` by its type or address.
   */
  published: boolean;
  /** What the admin wrote for search engines; it belongs to the page. */
  seo?: { title?: MaybeTranslated; description?: MaybeTranslated };
}

const SAMPLE_NOTE = {
  en: "_Sample text of the mock API. The real text is entered in the admin panel._",
  de: "_Beispieltext der Mock-API. Der echte Text wird im Admin-Bereich gepflegt._",
};

// As the live shop since 2027-01-01: all seven pages are published. The
// right of withdrawal is the one text in German only, with texts for
// search engines (until 2027-01-01 the shipping information was that
// page); the cookie policy is in its second version. A test that needs a
// page without a published text takes one back with
// `POST /__mock/legal/publish`. Until 2027-01-01 the imprint, the legal
// guarantee and the accessibility statement were drafts here, for the
// files of the shop that stood in for them.
export const legalDocuments: LegalRecord[] = [
  {
    type: "imprint",
    version: 1,
    title: { en: "Imprint", de: "Impressum" },
    content: {
      en: `${SAMPLE_NOTE.en}\n\n## Provider\n\nRadhe Foods, Musterstraße 1, 60311 Frankfurt am Main.`,
      de: `${SAMPLE_NOTE.de}\n\n## Anbieter\n\nRadhe Foods, Musterstraße 1, 60311 Frankfurt am Main.`,
    },
    publishedAt: "2026-11-11T08:00:00.000Z",
    published: true,
  },
  {
    type: "terms",
    version: 3,
    title: {
      en: "Terms and Conditions",
      de: "Allgemeine Geschäftsbedingungen",
    },
    content: {
      en: `${SAMPLE_NOTE.en}\n\n## 1. Scope\n\nThese terms apply to all orders placed in the Radhe Foods online shop.\n\n## 2. Conclusion of contract\n\nBy clicking "Buy now" you place a binding order for the goods in your cart. The contract is concluded when your payment is confirmed.\n\n## 3. Prices and payment\n\nAll prices include VAT. Delivery fees are shown before you order. You pay at checkout, with the payment methods shown there.`,
      de: `${SAMPLE_NOTE.de}\n\n## 1. Geltungsbereich\n\nDiese Bedingungen gelten für alle Bestellungen im Onlineshop von Radhe Foods.\n\n## 2. Vertragsschluss\n\nMit dem Klick auf „Zahlungspflichtig bestellen“ geben Sie eine verbindliche Bestellung der Waren in Ihrem Warenkorb ab. Der Vertrag kommt mit der Bestätigung Ihrer Zahlung zustande.\n\n## 3. Preise und Zahlung\n\nAlle Preise enthalten die Mehrwertsteuer. Lieferkosten werden vor der Bestellung angezeigt. Sie zahlen an der Kasse, mit den dort angezeigten Zahlungsarten.`,
    },
    publishedAt: "2026-09-01T08:00:00.000Z",
    published: true,
  },
  {
    type: "privacy",
    version: 2,
    title: { en: "Privacy Policy", de: "Datenschutzerklärung" },
    content: {
      en: `${SAMPLE_NOTE.en}\n\n## What we store\n\nYour email address, your delivery addresses and your orders.\n\n## Your rights\n\nYou can ask for access, correction and deletion of your data at any time.`,
      de: `${SAMPLE_NOTE.de}\n\n## Was wir speichern\n\nIhre E-Mail-Adresse, Ihre Lieferadressen und Ihre Bestellungen.\n\n## Ihre Rechte\n\nSie können jederzeit Auskunft, Berichtigung und Löschung Ihrer Daten verlangen.`,
    },
    publishedAt: "2026-09-01T08:00:00.000Z",
    published: true,
  },
  {
    type: "withdrawal",
    version: 1,
    title: { en: "Right of withdrawal", de: "Widerrufsbelehrung" },
    // In German only, and with a tag somebody pasted: the shop shows the
    // text on the English page too and renders no HTML.
    content: {
      de: `${SAMPLE_NOTE.de}\n\n## Widerrufsrecht\n\nSie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.\n\n<script>window.pasted = true</script>`,
    },
    publishedAt: "2026-11-11T08:30:00.000Z",
    published: true,
    seo: {
      title: {
        en: "Withdrawal | Radhe Foods",
        de: "Widerruf | Radhe Foods",
      },
      description: { de: "So widerrufen Sie einen Kauf bei Radhe Foods." },
    },
  },
  {
    type: "guarantee",
    version: 1,
    title: { en: "Legal guarantee", de: "Gewährleistung" },
    content: {
      en: `${SAMPLE_NOTE.en}\n\n## Your rights\n\nThe statutory rights for defects apply.`,
      de: `${SAMPLE_NOTE.de}\n\n## Ihre Rechte\n\nEs gelten die gesetzlichen Mängelrechte.`,
    },
    publishedAt: "2026-12-26T08:00:00.000Z",
    published: true,
  },
  {
    type: "accessibility",
    version: 1,
    title: {
      en: "Accessibility statement",
      de: "Erklärung zur Barrierefreiheit",
    },
    content: {
      en: `# Accessibility statement\n\n${SAMPLE_NOTE.en}\n\n## Open points\n\nThe statement lists what is not accessible yet.`,
      de: `# Erklärung zur Barrierefreiheit\n\n${SAMPLE_NOTE.de}\n\n## Offene Punkte\n\nDie Erklärung nennt, was noch nicht barrierefrei ist.`,
    },
    publishedAt: "2026-12-26T08:00:00.000Z",
    published: true,
  },
  {
    type: "cookies",
    version: 2,
    title: { en: "Cookie Policy", de: "Cookie-Richtlinie" },
    content: {
      en: `${SAMPLE_NOTE.en}\n\n## What the shop stores\n\n| Name | Purpose | Kept for |\n| --- | --- | --- |\n| rf_customer_access | Keeps you signed in | 15 minutes |\n| rf.cookie-consent.v1 | Your cookie choice | 12 months |\n\n## Your choice\n\nYou can change your choice at any time under "Cookie settings".`,
      de: `${SAMPLE_NOTE.de}\n\n## Was der Shop speichert\n\n| Name | Zweck | Dauer |\n| --- | --- | --- |\n| rf_customer_access | Hält Sie angemeldet | 15 Minuten |\n| rf.cookie-consent.v1 | Ihre Cookie-Auswahl | 12 Monate |\n\n## Ihre Auswahl\n\nSie können Ihre Auswahl jederzeit unter „Cookie-Einstellungen“ ändern.`,
    },
    publishedAt: "2026-12-31T18:22:29.000Z",
    published: true,
  },
];

// --- Customers, sessions, carts (doc 1, 2, 8) --------------------------------

/** One product on a wishlist (doc 16), with the size it was saved from. */
export interface WishlistRecord {
  productId: string;
  variantId: string | null;
  addedAt: string;
}

/** One of a customer's lists (doc 16.2); the default is the heart's list. */
export interface WishlistListRecord {
  id: string;
  name: string;
  isDefault: boolean;
  /** Newest first, at most 200. */
  items: WishlistRecord[];
  createdAt: string;
  updatedAt: string;
}

/**
 * A sign-up that waits for its code (doc 1). The code is kept as typed:
 * this is a mock, and the tests read it from `GET /__mock/tokens`.
 */
export interface PendingSignupRecord {
  email: string;
  firstName: string;
  lastName: string;
  locale: Locale;
  passwordHash: string;
  referralCode: string | null;
  /** The box "news and offers by email" was ticked (doc 29). */
  marketingOptIn: boolean;
  code: string;
  expiresAt: number;
  attemptsLeft: number;
  /** How many more codes went out for this sign-up. */
  resends: number;
  lastSentAt: number;
}

/** A customer's review of a delivered order (doc ORDER_REVIEWS); shown once published. */
export interface ReviewRecord {
  id: string;
  customerId: string;
  orderNumber: string;
  rating: number;
  text: string;
  locale: Locale;
  status: "pending" | "published" | "rejected";
  rejectionNote: string | null;
  reply: { text: string; at: string } | null;
  writtenAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

/** A problem report after a delivery (doc 23). */
export interface IssueRecord {
  /** "RF-1084-P1". */
  issueNumber: string;
  orderNumber: string;
  customerId: string;
  status: "open" | "in_review" | "resolved" | "rejected" | "cancelled";
  reportedAt: string;
  decidedAt: string | null;
  items: {
    productId: string;
    variantId: string;
    sku: string;
    name: Translated;
    packValue: number;
    packUnit: "g" | "kg" | "ml" | "l" | "pcs";
    quantity: number;
    refundedQuantity: number;
    unitPrice: number;
  }[];
  problems: (
    "damaged" | "missing" | "wrong_item" | "not_fresh" | "late" | "other"
  )[];
  description: string;
  /** The photos, by id in `db.issueImages`. */
  imageIds: string[];
  preferredResolution: "refund" | "replacement" | "none";
  resolution: {
    type: "refund" | "replacement" | "none";
    amount: number;
    note: string | null;
    at: string;
  } | null;
  history: {
    status: IssueRecord["status"];
    at: string;
    by: "customer" | "admin" | "system";
    note: string | null;
  }[];
  locale: Locale;
}

/** One person invited by another (doc 21). */
export interface ReferralRecord {
  id: string;
  code: string;
  referrerId: string;
  referredId: string;
  status: "registered" | "qualified" | "void";
  registeredAt: string;
  orderNumber: string | null;
  qualifiedAt: string | null;
  voidReason: "refunded" | null;
  voidAt: string | null;
}

export interface CustomerRecord {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  locale: Locale;
  /**
   * The password, hashed; the mock never keeps it as typed. `null` for a
   * guest record (doc 20), which cannot sign in.
   */
  passwordHash: string | null;
  /** A record made by a guest checkout, until the person signs up (doc 20). */
  kind: "registered" | "guest";
  emailVerifiedAt: string | null;
  /** The code of the referral link (doc 21); `null` for a guest record. */
  referralCode: string | null;
  /** Closed for good (CUSTOMER_ACCOUNTS 3): everything personal is gone. */
  deletedAt: string | null;
  /** Blocked by Radhe Foods: cannot sign in or check out. */
  blocked: boolean;
  communication: {
    whatsappNumber: string | null;
    whatsappOptIn: boolean;
    whatsappOptInAt: string | null;
    marketingOptIn: boolean;
    marketingOptInAt: string | null;
    marketingOptOutAt: string | null;
  };
  /**
   * What the API keeps for the yes that switched the news on (doc 29,
   * `communication.marketingConsent`): where it was given, and whether it
   * was given signed in to this account. `null` before the first yes. No
   * route of the shop answers it; `GET /__mock/newsletter` does, for tests.
   */
  marketingConsent: {
    source: "footer" | "profile" | "registration" | "checkout";
    signedIn: boolean;
  } | null;
  createdAt: string;
  /** One line per pack size. */
  cart: { variantId: string; quantity: number }[];
  /** The discount code kept with the cart (doc 9.6), upper case, or `null`. */
  discountCode: string | null;
  /**
   * The coins chosen on the checkout page (REWARDS 5): a number, `null`
   * inside for "as many as allowed"; `null` while nothing was chosen.
   */
  rewardCoins: { requested: number | null } | null;
  addresses: Address[];
  /** Up to 20 lists; the default one is made on first use. */
  wishlists: WishlistListRecord[];
}

/** A request to be told when a pack size can be ordered again (doc 26). */
/** An address that gets the news without an account (doc 29). */
export interface NewsletterRecord {
  email: string;
  /** The language of the emails. */
  locale: Locale;
  /**
   * `pending`: a request of 2026-12-26 to 2026-12-28 that still waits for
   * the link of its confirmation email; nothing is sent to it. Since
   * 2026-12-28 a sign-up is `subscribed` at once, and only
   * `POST /__mock/newsletter/pending` makes a request that waits.
   */
  status: "pending" | "subscribed" | "unsubscribed";
  /** The sign-up in force, or the request that waits. */
  subscribedAt: string;
}

/** A declaration of a withdrawal from a contract (doc 31). */
export interface WithdrawalRecord {
  id: string;
  name: string;
  /** As the customer wrote it, or the number of the linked order. */
  orderNumber: string;
  email: string;
  items: string | null;
  /** The account the linked order belongs to, or `null`. */
  customerId: string | null;
  receivedAt: string;
  status: "received" | "accepted" | "rejected" | "completed";
  decidedAt: string | null;
  reason:
    | "period_expired"
    | "excluded_goods"
    | "order_not_found"
    | "not_a_consumer_contract"
    | "other"
    | null;
  note: string | null;
  settlement: "order_cancelled" | "return" | "manual" | null;
  completedAt: string | null;
}

export interface StockAlertRecord {
  id: string;
  productId: string;
  variantId: string;
  /** Lower case; one request per address and pack size. */
  email: string;
  /** The account that asked, or took the request of its address over. */
  customerId: string | null;
  /** The language of the emails. */
  locale: Locale;
  status: "unconfirmed" | "active" | "notified" | "cancelled" | "expired";
  requestedAt: string;
  /** The round: asking again after the email went out is a new one. */
  cycle: number;
}

export interface SessionRecord {
  customerId: string;
  accessToken: string;
  accessExpiresAt: number;
  refreshToken: string;
  refreshExpiresAt: number;
}

/** The open payment page of an order, played by the mock itself. */
export interface PaymentPageRecord {
  url: string;
  expiresAt: string;
  /** Set when the customer paid with PayPal: the "webhook" settles at this moment. */
  completesAt: string | null;
}

/** The payment of an order (doc 10.1), as stored. */
export interface PaymentRecord {
  /** The total to pay, agreed at checkout. */
  amount: number;
  paidAmount: number;
  creditedAmount: number;
  refundedAmount: number;
  method: PaymentMethod | null;
  /** The wallet a card payment came from (doc 10.1). */
  wallet: PaymentWallet | null;
  paidAt: string | null;
  receiptUrl: string | null;
  invoiceNumber: string | null;
  invoiceIssuedAt: string | null;
  checkout: PaymentPageRecord | null;
  /** How many payment pages were opened. */
  attempts: number;
  lastFailure: string | null;
  /** The stock of the items was taken off the shelf. */
  stockTaken: boolean;
}

/** An order as stored: snapshots, never references to the catalogue. */
export interface OrderRecord {
  orderNumber: string;
  customerId: string;
  idempotencyKey: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  placedAt: string;
  language: Locale;
  items: {
    productId: string;
    variantId: string;
    sku: string;
    name: Translated;
    packValue: number;
    packUnit: "g" | "kg" | "ml" | "l" | "pcs";
    quantity: number;
    unitPrice: number;
    regularUnitPrice: number | null;
    lineTotal: number;
    vatRate: number;
    vatAmount: number;
    /** The item's share of the discount code; `0` without one. */
    discountAmount: number;
    /** The item's share of the redeemed coins; `0` without any (REWARDS 4). */
    rewardAmount: number;
    deliveredQuantity: number;
    returnedQuantity: number;
    /** Grams of one pack when the order was placed under the box rules. */
    unitWeight?: number;
    weightEstimated?: boolean;
  }[];
  totals: Totals;
  /** The discount code of the order, or `null` (doc 9.6). */
  discount: OrderDiscount | null;
  /** The coins redeemed on the order, or `null` (REWARDS 4). */
  rewards: OrderRewards | null;
  /**
   * The rules the order was placed with (REWARDS 3): the coins per euro
   * paid, the days until its coins can be redeemed and the validity of
   * its coins (`null`: they do not expire). Absent on a guest's order.
   */
  coinTerms?: {
    rate: number;
    pendingDays: number;
    validityDays: number | null;
  } | null;
  /**
   * The boxes the order was placed with; absent or `null` on an order that
   * paid the flat fee. A later change of the rules leaves it as it is.
   */
  shipping?: OrderShipping | null;
  deliveryAddress: OrderAddress;
  /**
   * Only on an order with a billing address of its own (doc 32); absent,
   * the delivery address is the billing address.
   */
  billingAddress?: OrderAddress;
  note: string | null;
  consent: {
    at: string;
    documents: { type: LegalType; version: number }[];
    /** The other published pages in the versions in force at that moment. */
    applicable: { type: LegalType; version: number }[];
  };
  cancellation: OrderCancellation | null;
  delivery: {
    method: DeliveryMethod;
    trackingNumber: string | null;
    dispatchedAt: string | null;
    deliveredAt: string | null;
  };
  adjustments: OrderAdjustment[];
  payment: PaymentRecord;
  /** When the cleanup gives an unpaid order up; `null` once paid or cancelled. */
  pendingUntil: string | null;
  /** The key that opens a guest order (doc 20); `null` for an account's order. */
  guestToken: string | null;
}

/** Order numbers continue after this one: the first order is RF-1085. */
const FIRST_ORDER_SEQUENCE = 1084;

/** An open link of the password reset email (doc 1), by its token. */
export interface PasswordResetRecord {
  customerId: string;
  createdAt: number;
  expiresAt: number;
}

/** The coins of one customer (REWARDS 4): the sums of the ledger. */
export interface RewardAccountRecord {
  customerId: string;
  /** Can be redeemed now; below zero after coins were taken back. */
  available: number;
  /** Credited, not redeemable yet. */
  pending: number;
  /** Held by orders that wait for their payment. */
  reserved: number;
  earned: number;
  redeemed: number;
  lastActivityAt: string | null;
}

/** One movement of the ledger, written once, with its key. */
export interface RewardTransactionRecord {
  id: string;
  customerId: string;
  type:
    | "welcome"
    | "order"
    | "referral_inviter"
    | "referral_invitee"
    | "review"
    | "redeem"
    | "redeem_return"
    | "reversal"
    | "adjustment"
    | "expiry";
  coins: number;
  state: "done" | "reserved" | "spent" | "released";
  key: string;
  orderNumber: string | null;
  reference: string | null;
  rate: number | null;
  reason: string | null;
  note: string | null;
  at: string;
  /**
   * On a row that gave coins (a credit): the day they can be redeemed
   * (`null`: at once), whether they wait for that day still, the day they
   * expire (`null`: never), and how many of them are still the customer's.
   */
  availableAt?: string | null;
  pending?: boolean;
  expiresAt?: string | null;
  remaining?: number;
  /** On a `redeem` row: the credits the coins were taken from. */
  lots?: { id: string; coins: number; expiresAt: string | null }[];
}

/** The cart behind the link of a reminder email (doc 35). */
export interface CartRecoveryRecord {
  status: "ready" | "ordered" | "empty";
  customerType: "registered" | "guest";
  items: { productId: string; variantId: string; quantity: number }[];
}

export const db = {
  customers: new Map<string, CustomerRecord>(),
  sessions: new Set<SessionRecord>(),
  /** Sign-ups that wait for their code, by email (doc 1). */
  pendingSignups: new Map<string, PendingSignupRecord>(),
  /** Who invited whom (doc 21). */
  referrals: [] as ReferralRecord[],
  /** Reviews by id (doc ORDER_REVIEWS). */
  reviews: new Map<string, ReviewRecord>(),
  /** Problem reports by number (doc 23), and their photos by id. */
  issues: new Map<string, IssueRecord>(),
  issueImages: new Map<string, { type: string; data: Buffer }>(),
  /** Open links of the password reset email, by token. */
  passwordResets: new Map<string, PasswordResetRecord>(),
  /** When each customer asked for a link, for the limit of three per hour. */
  passwordResetRequests: new Map<string, number[]>(),
  /** By order number. Insertion order is the order of placement. */
  orders: new Map<string, OrderRecord>(),
  orderSequence: FIRST_ORDER_SEQUENCE,
  /** Invoices and credit notes by number, as the API shows them. */
  invoices: new Map<string, InvoiceDetail>(),
  invoiceSequence: 122,
  creditSequence: 6,
  /** Returns by return number. */
  returns: new Map<string, ReturnRequest>(),
  /** A test control: `false` answers no banners at all (doc 17). */
  bannersEnabled: true,
  /**
   * The homepage of the admin (doc 30): its switch, off at the start, and
   * its sections in display order. `failing` is a test control: the call
   * answers an error, as an API that is away would.
   */
  homepage: {
    enabled: false,
    failing: false,
    sections: structuredClone(homepageSections) as HomepageSectionRecord[],
    /**
     * Units sold of a product beside the paid orders, by product id: what
     * a test says was sold, so that a "Bestsellers" section has something
     * to show without an order being placed and paid first.
     */
    sold: {} as Record<string, number>,
  },
  /** The coins (REWARDS 4): one account per customer, and the ledger. */
  rewardAccounts: new Map<string, RewardAccountRecord>(),
  rewardTransactions: [] as RewardTransactionRecord[],
  /** Back-in-stock requests by id (doc 26). */
  stockAlerts: new Map<string, StockAlertRecord>(),
  stockAlertSequence: 0,
  /** Newsletter addresses without an account, by address (doc 29). */
  newsletter: new Map<string, NewsletterRecord>(),
  /**
   * Addresses of accounts that asked for the news without their session
   * from 2026-12-26 to 2026-12-28 and still wait for the link (doc 29):
   * the link switches the account on.
   */
  newsletterAccountRequests: new Set<string>(),
  /**
   * The carts the button of a reminder email leads back to (doc 35), by
   * the token of the link. `POST /__mock/cart-recovery` makes one.
   */
  cartRecoveries: new Map<string, CartRecoveryRecord>(),
  /** Declarations of a withdrawal from a contract, oldest first (doc 31). */
  withdrawals: [] as WithdrawalRecord[],
};

/** Signing in with this address answers `CUSTOMER_BLOCKED`. */
export const BLOCKED_EMAIL = "blocked@example.com";

export const ACCESS_TTL_SECONDS = Number(
  process.env.MOCK_ACCESS_TTL_SECONDS || 900,
);
export const REFRESH_TTL_SECONDS = 30 * 24 * 3600;
/** A password reset link is valid this long and works once (doc 1). */
export const RESET_TTL_SECONDS = 3600;
export const RESET_MAX_PER_HOUR = 3;

/** Eight letters and digits without the ones that look alike (doc 21). */
export function makeReferralCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(
    randomBytes(8),
    (byte) => alphabet[byte % alphabet.length],
  ).join("");
}

/** The way the mock keeps passwords: never as typed, like the real API. */
export function hashPassword(password: string): string {
  return createHash("sha256").update(password).digest("hex");
}

const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "passwort1",
  "12345678",
  "123456789",
  "1234567890",
  "qwertyui",
  "qwertyuiop",
  "iloveyou",
  "letmein1",
  "welcome1",
  "admin123",
  "abcd1234",
]);

/**
 * Too easy to guess (doc 1, `PASSWORD_TOO_WEAK`): a common password, one
 * character repeated, or the customer's own address or its name part.
 */
export function isWeakPassword(password: string, email: string): boolean {
  const lower = password.toLowerCase();
  const name = email.split("@")[0].toLowerCase();
  return (
    COMMON_PASSWORDS.has(lower) ||
    /^(.)\1*$/.test(password) ||
    lower === email.toLowerCase() ||
    (name.length >= 3 && lower.includes(name))
  );
}

let customerSequence = 0;
export function newCustomer(input: {
  email: string;
  locale: Locale;
  firstName: string;
  lastName: string;
  /** `null` makes a guest record (doc 20). */
  passwordHash: string | null;
}): CustomerRecord {
  customerSequence += 1;
  const now = new Date().toISOString();
  const customer: CustomerRecord = {
    id: `66f1${customerSequence.toString(16).padStart(20, "0")}`,
    email: input.email,
    firstName: input.firstName,
    lastName: input.lastName,
    phone: null,
    locale: input.locale,
    passwordHash: input.passwordHash,
    kind: input.passwordHash === null ? "guest" : "registered",
    emailVerifiedAt: input.passwordHash === null ? null : now,
    referralCode: input.passwordHash === null ? null : makeReferralCode(),
    deletedAt: null,
    blocked: false,
    communication: {
      whatsappNumber: null,
      whatsappOptIn: false,
      whatsappOptInAt: null,
      marketingOptIn: false,
      marketingOptInAt: null,
      marketingOptOutAt: null,
    },
    marketingConsent: null,
    createdAt: now,
    cart: [],
    discountCode: null,
    rewardCoins: null,
    addresses: [],
    wishlists: [],
  };
  db.customers.set(customer.id, customer);
  return customer;
}

export function customerByEmail(email: string): CustomerRecord | undefined {
  for (const customer of db.customers.values()) {
    if (customer.email === email) return customer;
  }
  return undefined;
}

/** Back to the state after start. Used by tests through `POST /__mock/reset`. */
export function resetState(): void {
  db.customers.clear();
  db.sessions.clear();
  db.pendingSignups.clear();
  db.referrals = [];
  db.reviews.clear();
  db.issues.clear();
  db.issueImages.clear();
  db.passwordResets.clear();
  db.passwordResetRequests.clear();
  db.orders.clear();
  db.orderSequence = FIRST_ORDER_SEQUENCE;
  db.invoices.clear();
  db.invoiceSequence = 122;
  db.creditSequence = 6;
  db.returns.clear();
  db.bannersEnabled = true;
  db.homepage = {
    enabled: false,
    failing: false,
    sections: structuredClone(homepageSections),
    sold: {},
  };
  db.rewardAccounts.clear();
  db.rewardTransactions = [];
  db.stockAlerts.clear();
  db.stockAlertSequence = 0;
  settings.stockAlerts = { ...STOCK_ALERT_DEFAULTS };
  db.newsletter.clear();
  db.newsletterAccountRequests.clear();
  db.cartRecoveries.clear();
  db.withdrawals = [];
  settings.newsletter = { enabled: true };
  settings.footer = structuredClone(FOOTER_DEFAULTS);
  customerSequence = 0;
  settings.shipping = structuredClone(SHIPPING_DEFAULTS);
  shippingMarks.clear();
}

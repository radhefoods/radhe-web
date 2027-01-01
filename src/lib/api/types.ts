// The shapes of the Radhe Foods store API, written from
// doc/CUSTOMER_WEB_API_DOCUMENTATION.md (the authority). Section numbers in
// the comments refer to that document. Nothing here is invented: when the API
// changes, this file changes with it.

import type { Locale } from "@/i18n/routing";

// --- 0.7 Data formats -------------------------------------------------------

/** MongoDB ObjectId, 24 hex characters. */
export type Id = string;
/** Integer cents in EUR, VAT included. Never a float. */
export type Cents = number;
/** Whole grams: every weight of the API. */
export type Grams = number;
/** ISO 8601 date-time in UTC. */
export type IsoDateTime = string;
/** Hundredths of a percent: 700 = 7 %. */
export type VatRate = number;

// --- 0.8 Pagination ---------------------------------------------------------

export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

// --- 1, 2 Customer ----------------------------------------------------------

export interface Communication {
  whatsappNumber: string | null;
  whatsappOptIn: boolean;
  whatsappOptInAt: IsoDateTime | null;
  marketingOptIn: boolean;
  marketingOptInAt: IsoDateTime | null;
  marketingOptOutAt: IsoDateTime | null;
  /**
   * Whether the yes to news allows reminders of a cart (35). Since
   * 2026-12-28 every yes in force does, so it equals `marketingOptIn`
   * and the shop does not read it. Absent from an older API.
   */
  marketingCoversCartReminders?: boolean;
}

export interface Customer {
  id: Id;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  locale: Locale;
  communication: Communication;
  createdAt: IsoDateTime;
  /**
   * `guest`: a record made by a guest checkout (20), without a password.
   * Absent from an API older than 2026-11-01.
   */
  kind?: "registered" | "guest";
  emailVerifiedAt?: IsoDateTime | null;
}

/**
 * `POST /v1/store/auth/signup` (1): the details are kept aside and a code
 * is emailed; the account is made by `signup/verify`.
 */
export interface SignUpInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  /** Language of the account and its emails; else the request's language. */
  locale?: Locale;
  /** The `ref` of a referral link (21); one that does not count never fails the sign-up. */
  referralCode?: string;
  /**
   * The optional box "news and offers by email" (29), sent only when the
   * customer ticked it. The news are on once the account is made with the
   * code; no extra email follows.
   */
  marketingOptIn?: true;
}

/** The `202` of `signup`: a code is on its way. */
export interface SignUpStarted {
  email: string;
  validMinutes: number;
  /** "Resend code" is disabled for this long. */
  resendAfterSeconds: number;
}

/** `POST /v1/store/auth/signup/verify` (1). */
export interface SignUpVerifyInput {
  email: string;
  /** Six digits. */
  code: string;
}

/** Why a referral code did not count at the sign-up (21). */
export type ReferralFailReason =
  "unknown_code" | "own_code" | "already_customer" | "already_referred";

/** The `201` of `signup/verify`: signed in, and whether the referral counted. */
export interface SignUpVerified extends SessionResult {
  referral: { applied: boolean; reason: ReferralFailReason | null };
  /** The coins the sign-up gave (24); absent from an older API. */
  rewards?: { welcomeCoins: number };
}

/** `POST /v1/store/auth/login` (1). */
export interface LoginInput {
  email: string;
  password: string;
}

/** The answer of `signup`, `login` and `refresh`: the cookies carry the session. */
export interface SessionResult {
  customer: Customer;
  accessTokenExpiresInSeconds: number;
}

export interface UpdateProfileInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
  locale?: Locale;
}

export interface UpdateCommunicationInput {
  whatsappNumber?: string | null;
  whatsappOptIn?: boolean;
  marketingOptIn?: boolean;
}

/** `GET /v1/store/me/overview` (2): the account at a glance. */
export interface AccountOverview {
  customer: Customer;
  memberSince: IsoDateTime;
  counts: {
    /** The orders the customer sees. */
    orders: number;
    /** Confirmed, processing or dispatched. */
    openOrders: number;
    invoices: number;
    wishlists: number;
    /** Products over every list. */
    wishlistItems: number;
    addresses: number;
    openIssues: number;
  };
  defaultAddress: Address | null;
  referral: {
    code: string;
    link: string;
    counts: { registered: number; qualified: number };
  };
  /** The coins, for the tile (24); absent from an older API. */
  rewards?: { enabled: boolean; available: number };
  locale: Locale;
}

/** `POST /v1/store/me/delete` (2): closes the account for good. */
export interface DeleteAccountInput {
  password: string;
  confirm: true;
}

// --- 3 Addresses ------------------------------------------------------------

export interface Address {
  id: Id;
  /** The customer's own word for it ("Home", "Work"), up to 30 characters, or `null`. */
  label: string | null;
  firstName: string;
  lastName: string;
  company: string | null;
  street: string;
  houseNumber: string;
  additionalLine: string | null;
  postalCode: string;
  city: string;
  countryCode: "DE";
  phone: string | null;
  isDefault: boolean;
}

export interface AddressInput {
  /** `null` removes it. */
  label?: string | null;
  firstName: string;
  lastName: string;
  company?: string | null;
  street: string;
  houseNumber: string;
  additionalLine?: string | null;
  postalCode: string;
  city: string;
  countryCode?: "DE";
  phone?: string | null;
  isDefault?: boolean;
}

export interface AddressList {
  items: Address[];
}

// --- 4 Unsubscribe ----------------------------------------------------------

export interface UnsubscribeResult {
  email: string;
  marketingOptIn: false;
}

// --- 6 Settings and legal texts ---------------------------------------------

export interface DeliveryFeeTier {
  minOrderValue: Cents;
  fee: Cents;
}

/**
 * What one paid box costs, by the value of the goods
 * (doc/BOX_BASED_SHIPPING_WEB_INTEGRATION.md, 3.1).
 */
export interface BoxFeeTier {
  /** The highest value of goods of the tier, included; `null` on the last tier. */
  upTo: Cents | null;
  fee: Cents;
}

/**
 * Delivery by the box, as the settings state it. With `boxBased: false` the
 * flat `deliveryFee` is charged and the four rule fields are `null`.
 */
export interface ShopShipping {
  boxBased: boolean;
  /** Where the shop delivers. */
  countries: string[];
  /** Goods per free box; `null`: no box is free by value. */
  freeThresholdPerBox: Cents | null;
  /** What one box may weigh. */
  maxBoxWeight: Grams | null;
  /** The goods one box holds (the box itself taken off). */
  boxCapacity: Grams | null;
  feeTiers: BoxFeeTier[] | null;
}

export interface ShopSettings {
  currency: "EUR";
  timezone: string;
  /**
   * The flat fee; under the box rules the same rules for an order of one
   * box, so "free delivery from …" stays right.
   */
  deliveryFee: {
    tiers: DeliveryFeeTier[];
    freeFrom: Cents | null;
  };
  /** Delivery by the box. Absent from an API older than 2026-11-20. */
  shipping?: ShopShipping;
  /** How long delivery takes, as Radhe Foods words it, in both languages. */
  delivery: { estimate: Record<Locale, string> };
  /** Days after delivery for a return; `0` switches returns off. */
  returns: {
    windowDays: number;
    /** Days after delivery for a problem report (23). Absent from an API older than 2026-11-01. */
    issueWindowDays?: number;
  };
  /**
   * "Notify me" for pack sizes that cannot be ordered (26): offered only
   * while `enabled` is `true`. Absent from an API older than 2026-11-25,
   * which is the same as switched off.
   */
  stockAlerts?: { enabled: boolean };
  /**
   * The chat of the AI assistant (36): the chat button shows only while
   * `enabled` is `true` (switched on in the panel, and the server can
   * reach the model). Absent from an API older than 2026-12-28, which is
   * the same as switched off.
   */
  chatbot?: { enabled: boolean };
  /**
   * The newsletter field of the footer (29): left out while `enabled`
   * is `false`. Absent from an API older than 2026-12-18; the shop shows
   * the field then too (`newsletterOffered`).
   */
  newsletter?: { enabled: boolean };
  /**
   * The heading and the words of the box for marketing emails (29), the
   * same at the sign-up, in the cart and in the account. The shop shows
   * them as they are and has no words of its own for the box: the proof
   * of every yes records these. Absent from an API older than 2026-12-26;
   * the box is then not shown.
   */
  marketingConsent?: MarketingConsentWords;
  /**
   * What the footer says about the company (footer.md 4), as the admin
   * keeps it in the panel. Absent from an API older than 2026-12-20: the
   * footer then shows no contact rows and no profiles (`footerContact`).
   */
  footer?: ShopFooter;
}

/** `marketingConsent` of the settings (29). */
export interface MarketingConsentWords {
  version: number;
  /**
   * The heading above the box ("Marketing emails"): it says what the box
   * is about. Absent from an API older than 2026-12-28.
   */
  label?: Record<Locale, string>;
  /** The words beside the box, shown exactly as they come. */
  text: Record<Locale, string>;
}

/** The sites the shop has a mark for (`SocialLinks`). */
export type SocialNetwork =
  "instagram" | "facebook" | "x" | "reddit" | "youtube";

/** The `footer` of the settings (footer.md 4). */
export interface ShopFooter {
  company: {
    name: string;
    /** `null` while none is set: no row. */
    email: string | null;
    /** The number as it is printed; `null`: the company states none. */
    phone: string | null;
    /** Street, postcode and city, one line each, without the country. */
    addressLines: string[];
  };
  /** "Monday to Friday", in both languages; `null`: none stated. */
  openingDays: Record<Locale, string> | null;
  /** "9:00 to 17:00", in both languages; `null`: none stated. */
  openingHours: Record<Locale, string> | null;
  /**
   * The profiles that are switched on, in the order to show them.
   * `network` is one of `SocialNetwork` today; a later one the shop has
   * no mark for is left out.
   */
  socialLinks: { network: string; url: string }[];
}

/**
 * The legal pages the admin writes and publishes, in the order the API
 * answers them. Until 2026-11-11 the API knew `terms` and `privacy` only;
 * the legal guarantee and the accessibility statement came on 2026-12-24.
 * `terms` and `privacy` are accepted at checkout (`requiresConsent`) and
 * must be published before any order can be placed; the others inform.
 * The shipping information (`shipping`) and the refund policy (`refund`)
 * were types until 2027-01-01, when the owner removed both pages
 * (store-api.md 40). The cookie policy (`cookies`) is a type of the API
 * since 2026-12-31 and read by the shop since 2027-01-01; it is the last
 * in every list.
 */
export type LegalType =
  | "imprint"
  | "terms"
  | "privacy"
  | "withdrawal"
  | "guarantee"
  | "accessibility"
  | "cookies";

/**
 * A legal page in one of its published versions, as an order names it.
 * The type is the API's word: an order keeps the pages that were in force
 * when it was placed, so it may name one the shop has no page for (a
 * removed one, `shipping` or `refund`, or one that is new to the shop).
 */
export interface LegalVersionRef {
  type: LegalType | (string & {});
  version: number;
}

/** One published legal page, in the version that applies now. */
export interface LegalSummary {
  type: LegalType;
  /** Sent back at checkout for the texts with `requiresConsent`. */
  version: number;
  title: string;
  publishedAt: IsoDateTime;
  /** The address of the page in the language of the answer. Absent from an API older than 2026-11-11. */
  slug?: string;
  /** The address in both languages; the admin can change it. Absent from an older API. */
  slugs?: LocalizedSlugs;
  /** True for the texts accepted at checkout. Absent from an older API. */
  requiresConsent?: boolean;
}

export interface LegalDocument extends LegalSummary {
  /** Plain text or Markdown, exactly as the admin entered it: never rendered as HTML. */
  content: string;
  /**
   * The language the text is really in: a text may exist in one language
   * only and is then answered for both. Absent from an older API.
   */
  contentLanguage?: Locale;
  /**
   * For search engines: the admin's title, else the title of the text;
   * the description is `null` when the admin wrote none. Absent from an
   * older API.
   */
  seo?: { title: string; description: string | null };
  /**
   * Whether this is the version that applies now: `false` only for an
   * earlier version asked for with `?version=`. Absent from an API older
   * than 2026-12-26, which answers the current version only.
   */
  isCurrent?: boolean;
  /** From when this version applies: the moment it was published. */
  validFrom?: IsoDateTime | null;
  /** Until when it applied; `null` while it still does. */
  validUntil?: IsoDateTime | null;
}

// --- 7 Catalogue ------------------------------------------------------------

export type BasePriceUnit = "kg" | "l" | "pcs";

export interface PriceView {
  currency: "EUR";
  price: Cents;
  regularPrice: Cents;
  salePrice: Cents | null;
  onSale: boolean;
  discountPercent: number;
  discountAmount: Cents;
  /**
   * The lowest price of the 30 days before an automatic discount began
   * (§ 11 PAngV, since 2026-12-14); `null` without one, absent from an
   * older API. Shown on the product page where it is below `regularPrice`.
   */
  lowestPriorPrice?: Cents | null;
  vatIncluded: boolean;
  vatRate: VatRate;
  vatPercent: number;
  vatAmount: Cents;
  basePrice: { amount: Cents; per: BasePriceUnit };
}

export type PackUnit = "g" | "kg" | "ml" | "l" | "pcs";

export interface PackSize {
  value: number;
  unit: PackUnit;
  /** Localized, for example "0,5 kg". */
  label: string;
}

export interface ImageVariant {
  url: string;
  width: number;
  height: number;
}

export interface ApiImage {
  id: Id;
  alt: string;
  isPrimary: boolean;
  /** The largest variant. */
  url: string;
  sizes: {
    small: ImageVariant;
    medium: ImageVariant;
    large: ImageVariant;
  };
}

/**
 * `product_unavailable`: Radhe Foods switched the product off for ordering.
 * `sold_out`: the stock does not cover the smallest order.
 */
export type OrderingReason = "product_unavailable" | "sold_out";

/**
 * Whether a product can be put in an order at this moment (7.1). `canOrder`
 * is the state of the add-to-cart button. `maxQuantity` is the product's
 * limit per order capped by the stock, `0` when sold out. `remaining` is the
 * stock; nothing is reserved before a payment goes through, so it can still
 * change.
 */
export interface Ordering {
  canOrder: boolean;
  reason: OrderingReason | null;
  minQuantity: number;
  maxQuantity: number;
  remaining: number;
}

export interface Seo {
  title: string | null;
  description: string | null;
}

export interface LocalizedSlugs {
  en: string;
  de: string;
}

export interface Category {
  id: Id;
  slug: string;
  slugs: LocalizedSlugs;
  name: string;
  tagline: string | null;
  description: string | null;
  parentId: Id | null;
  level: 1 | 2 | 3;
  /**
   * How `GET /v1/store/products?category=` lists the category when the
   * request sends no `view` (doc PRODUCT_DISPLAY_ORDER); the admin sets it.
   */
  listingView: ListingView;
  image: ApiImage | null;
  productCount: number;
  seo: Seo;
  children: Category[];
}

export interface Breadcrumb {
  id: Id;
  slug: string;
  name: string;
}

export interface CategoryDetail extends Category {
  /**
   * The long description the admin wrote in a rich text editor (doc
   * category-descriptions): HTML in the language of the request, cleaned
   * by the API, or `null` when the category has none in that language. A
   * text of the other language never stands in its place. Only
   * `GET /v1/store/categories/{slug}` carries it; an API from before
   * 2026-12-24 sends no such field, which reads as none.
   */
  richDescription: string | null;
  breadcrumbs: Breadcrumb[];
}

export type StorageType = "ambient" | "chilled" | "frozen";

export interface QuantityLimits {
  min: number;
  max: number | null;
}

/**
 * One pack size of a product (7.1): its own id (the `variantId` of the cart
 * and the orders), article number, URL, price, stock, ordering state and
 * pictures (doc VARIANT_IMAGES). `variants` holds only enabled sizes,
 * smallest first; exactly one is selected (the one a list entry or a
 * product page shows).
 */
export interface ProductVariant {
  id: Id;
  sku: string;
  /** The URL of this size in the requested language (`basmati-rice-1kg`). */
  slug: string;
  packSize: PackSize;
  /** The name with the pack label: "Basmati Rice (1 kg)". */
  displayName: string;
  pricing: PriceView;
  /** `null` inside a cart line's product: use the line's own `ordering`. */
  ordering: Ordering | null;
  /** The size that stands for the product in lists. */
  isDefault: boolean;
  isSelected: boolean;
  /**
   * The main picture of this size; `null`: it has none, and the shop
   * shows its placeholder, never the picture of another size.
   */
  image: ApiImage | null;
  /**
   * The gallery of this size, main picture first, `[]` without pictures.
   * On the product detail only; a list entry carries `image` alone.
   */
  images?: ApiImage[];
}

/**
 * One product, shown as one of its pack sizes: `variantId`, `sku`, `slug`,
 * `displayName`, `packSize`, `pricing`, `ordering` and `image` belong to
 * the shown size (the one with `isSelected` in `variants`); `name`, the
 * texts, `quantity` and `storageType` are the product's and apply to every
 * size.
 */
export interface ProductSummary {
  id: Id;
  variantId: Id;
  sku: string;
  slug: string;
  /** The product name without the size. */
  name: string;
  /** The title of the card: the name with the pack label. */
  displayName: string;
  subtitle: string | null;
  shortDescription: string | null;
  brand: string | null;
  category: { id: Id; slug: string; name: string } | null;
  packSize: PackSize;
  pricing: PriceView;
  /** The admin's switch for the whole product; use `ordering` for the button. */
  isAvailable: boolean;
  isFeatured: boolean;
  /** The product's own limit per order, the same for every size. */
  quantity: QuantityLimits;
  /** Of the shown size. `null` inside a cart line: use the line's own `ordering`. */
  ordering: Ordering | null;
  storageType: StorageType;
  tags: string[];
  /** The main picture of the shown size; `null`: show the placeholder. */
  image: ApiImage | null;
  /** Every enabled size, smallest first, the shown one included. */
  variants: ProductVariant[];
  variantCount: number;
  /**
   * When the product last changed. The detail always carries it; a list
   * entry did not on 2026-11-16 (asked of the backend for the sitemap's
   * `lastmod`), so a reader of lists has to do without.
   */
  updatedAt?: IsoDateTime;
}

/** The product page, opened on one size: the list entry plus the texts. */
export interface ProductDetail extends ProductSummary {
  /** The URL of the selected size in both languages. */
  slugs: LocalizedSlugs;
  /** Of the selected size. */
  gtin: string | null;
  description: string | null;
  highlights: string[];
  uses: string[];
  /** The gallery of the selected size, main picture first; `[]` for none. */
  images: ApiImage[];
  breadcrumbs: Breadcrumb[];
  food: {
    ingredients: string | null;
    allergens: string | null;
    nutrition: string | null;
    storageInstructions: string | null;
    origin: string | null;
    manufacturer: string | null;
  };
  seo: Seo;
  publishedAt: IsoDateTime | null;
  updatedAt: IsoDateTime;
}

/**
 * `relevance` (doc 28.2): the best answer of a search first. A search
 * without `sort` is ordered so already, and without a search it means
 * `recommended`, so the shop never has to send it.
 */
export type ProductSort =
  | "recommended"
  | "relevance"
  | "newest"
  | "price_asc"
  | "price_desc"
  | "discount"
  | "name";

/**
 * What one entry of a product list is (doc PRODUCT_DISPLAY_ORDER, section 4):
 * a product as its default size, or one pack size per card, the sizes of a
 * product together (`variants_by_product`) or in rounds of ascending size,
 * the smallest size of every product first (`variants_by_size`).
 */
export type ListingView =
  "product" | "variants_by_product" | "variants_by_size";

export interface ProductQuery {
  category?: string;
  q?: string;
  /** Labels, any of them. */
  tag?: string[];
  /** Brands, any of them. */
  brand?: string[];
  /** Any of them. */
  storageType?: StorageType[];
  /**
   * Value and unit without a space (`500g`, `1kg`, `0.5l`, `6pcs`), any of
   * them. A product is listed when one of its sizes matches, shown as the
   * smallest matching size.
   */
  packSize?: string[];
  onSale?: boolean;
  available?: boolean;
  /** `true`: only products that can be ordered now (switched on, in stock). */
  orderable?: boolean;
  featured?: boolean;
  minPrice?: Cents;
  maxPrice?: Cents;
  sort?: ProductSort;
  /**
   * Left out: the `listingView` of the category, or `product` without one.
   * In the two `variants_*` views the filters that concern a size hold per
   * card, and `price_*` and `discount` order the cards one by one.
   */
  view?: ListingView;
  page?: number;
  limit?: number;
}

/**
 * A page of the product list (doc 7) with the view that was applied. In the
 * two `variants_*` views `total` and `totalPages` count pack sizes, not
 * products; `GET /v1/store/products/facets` keeps counting products.
 */
export interface ProductList extends Page<ProductSummary> {
  view: ListingView;
  /** Only with `q`, and only from an API that has the search of 2026-12-14. */
  search?: SearchInfo;
}

// --- 28 Product search --------------------------------------------------------

/**
 * A part of a text that answers a search: the characters from `start` up
 * to, not including, `end` (`text.slice(start, end)`). The ranges of one
 * text come in order and never overlap.
 */
export type HighlightRange = readonly [start: number, end: number];

/** How the API read the words of a search (doc 28.3). */
export interface SearchInfo {
  /** The search as it was typed, trimmed. */
  query: string;
  /**
   * The search with its slips put right. `applied`: the typed words find
   * nothing of their own and the products are those of `query` ("Showing
   * results for …"); else the typed words find products too ("Did you
   * mean …?").
   */
  correction: { query: string; applied: boolean } | null;
  /** Only when nothing is found: shorter searches that find something. */
  alternatives: { query: string; total: number }[];
  /** The pack size the search names; `key` has the form of the filter. */
  packSize: { key: string; label: string } | null;
}

export interface SuggestedTerm {
  text: string;
  highlight: HighlightRange[];
}

export interface SuggestedCategory {
  id: Id;
  slug: string;
  name: string;
  parent: { id: Id; slug: string; name: string } | null;
  /** 1 for a top category. */
  level: number;
  /** Products the shop offers in it and below it. */
  productCount: number;
  /** How many of the products found are among them. */
  matchCount: number;
  highlight: HighlightRange[];
}

export interface SuggestedBrand {
  /** What goes into the `brand` filter of the list. */
  name: string;
  /** How many of the products found carry it. */
  productCount: number;
  highlight: HighlightRange[];
}

/** A product entry of the list, with the parts of it that answer the search. */
export interface SuggestedProduct extends ProductSummary {
  /** Of `name` (they fit `displayName` too) and of `brand`. */
  highlight: { name: HighlightRange[]; brand: HighlightRange[] };
}

/**
 * How many entries of each kind to answer at most (doc 28.1): `limit`
 * products (0 to 12), and 0 to 10 of each other kind.
 */
export interface SuggestLimits {
  limit: number;
  terms: number;
  categories: number;
  brands: number;
}

export interface SuggestQuery extends Partial<SuggestLimits> {
  q: string;
}

/**
 * Everything the dropdown of the search field shows for the words typed
 * (`GET /v1/store/search/suggest`), each kind in the order to show it. A
 * kind with nothing relevant is an empty list.
 */
export interface SearchSuggestions {
  search: SearchInfo;
  terms: SuggestedTerm[];
  categories: SuggestedCategory[];
  brands: SuggestedBrand[];
  /** `total`: every product the search finds, the number of the results page. */
  products: { items: SuggestedProduct[]; total: number };
}

/** One value of a facet and how many products choosing it would leave. */
export interface FacetCount<T> {
  value: T;
  count: number;
}

export interface PackSizeFacet extends FacetCount<string> {
  /** The size to show; `value` is what goes into `packSize`. */
  packSize: PackSize;
}

/** A fixed price band in cents, both ends inclusive; `max` is `null` for the last. */
export interface PriceBand {
  min: Cents;
  max: Cents | null;
  count: number;
}

/**
 * The counts behind the filters (`GET /v1/store/products/facets`). Each
 * facet is counted without its own filter and with all the others, so a
 * count says what choosing that value would leave. `total` is the total
 * of the list with every filter.
 */
export interface ProductFacets {
  total: number;
  brands: FacetCount<string>[];
  tags: FacetCount<string>[];
  storageTypes: FacetCount<StorageType>[];
  packSizes: PackSizeFacet[];
  priceBands: PriceBand[];
  /** The cheapest and the dearest product under the other filters. */
  price: { min: Cents; max: Cents } | null;
  onSale: FacetCount<boolean>[];
  orderable: FacetCount<boolean>[];
}

// --- 8 Cart -----------------------------------------------------------------

/**
 * Why a line cannot be ordered as it is. `quantity_above_maximum` also
 * means "more than in stock". `too_heavy` (box-based shipping): one pack is
 * heavier than a box may be, and the shop does not send such packs.
 */
export type CartLineIssue =
  | OrderingReason
  | "product_not_found"
  | "quantity_below_minimum"
  | "quantity_above_maximum"
  | "too_heavy";

export interface VatGroup {
  vatRate: VatRate;
  /** Present on the bill; absent on order and invoice totals. */
  vatPercent?: number;
  gross: Cents;
  net: Cents;
  vat: Cents;
}

export interface Totals {
  currency: "EUR";
  /**
   * The goods at the prices they are sold at, before the discount code:
   * `regularSubtotal − productDiscount`.
   */
  subtotal: Cents;
  /**
   * The goods at their regular prices: the first row of the bill (8.1,
   * 9.2, since 2026-12-26). Absent from an older API.
   */
  regularSubtotal?: Cents;
  /**
   * What reduced prices (sale prices and automatic discounts) take off
   * the regular ones; `0` when nothing is reduced. It is in `subtotal`
   * already. Absent from an older API.
   */
  productDiscount?: Cents;
  /** What the discount code takes off the goods; `0` without one (9.6). */
  discount: Cents;
  /**
   * What the redeemed coins take off the goods; `0` without any (24).
   * Absent from an API older than 2026-11-02.
   */
  rewards?: Cents;
  deliveryFee: Cents;
  /** `subtotal − discount − rewards + deliveryFee`. */
  total: Cents;
  netTotal: Cents;
  vatTotal: Cents;
  vat: VatGroup[];
}

/** A cart line is one pack size (8). */
export interface BillLine {
  variantId: Id;
  /** `null` when the pack size is not in the shop any more. */
  productId: Id | null;
  quantity: number;
  unitPrice: Cents;
  /** Units × unit price, less the line's share of the discount. */
  lineTotal: Cents;
  vatRate: VatRate;
  vatAmount: Cents;
  /** What the discount code takes off this line; `0` without one (9.6). */
  discountAmount: Cents;
  /** What the redeemed coins take off this line; `0` without any (24). */
  rewardAmount?: Cents;
  /**
   * What the line weighs as it is shipped. `null` while the flat fee is
   * charged and for a line whose product is gone; absent from an API older
   * than 2026-11-20.
   */
  weight?: LineWeight | null;
  issue: CartLineIssue | null;
  /** Of this pack size; `null` when the line is `product_not_found`. */
  ordering: Ordering | null;
  /** The list entry with this size selected; `null` when it is gone. */
  product: ProductSummary | null;
}

/** One pack, all packs of the line, and whether the weight is an estimate. */
export interface LineWeight {
  unit: Grams;
  total: Grams;
  estimated: boolean;
}

/** One box of an order (doc/BOX_BASED_SHIPPING_WEB_INTEGRATION.md, 4.3). */
export interface ShippingBox {
  /** 1 for the first box. */
  number: number;
  /** The goods in it and the box itself. */
  weight: Grams;
  /** Goods that still fit; 0 for a parcel that travels alone. */
  remaining: Grams;
  /** How full it is, in whole percent of what a box may weigh, at most 100. */
  utilization: number;
  /** A pack that travels as a parcel of its own, not a box that is filled. */
  separate: boolean;
  /** Heavier than a box may be. */
  overweight: boolean;
  /** Delivered free. */
  free: boolean;
  /** What its delivery costs; 0 when free. */
  fee: Cents;
}

/**
 * The delivery of a cart under the box rules (4.1 to 4.3): the boxes it
 * needs, which are free, what the others cost and what is missing for the
 * next free one. Every figure is the API's; the shop only prints them.
 */
export interface BillShipping {
  /** The goods the rules looked at: after the code and the coins, without the delivery. */
  orderValue: Cents;
  weight: {
    goods: Grams;
    /** The boxes themselves; 0 unless the admin set a box weight. */
    packaging: Grams;
    total: Grams;
    /** At least one product has no exact weight on record. */
    estimated: boolean;
  };
  box: { maxWeight: Grams; tareWeight: Grams; capacity: Grams };
  /** The first 50 boxes; `requiredBoxes` counts them all. */
  boxes: ShippingBox[];
  requiredBoxes: number;
  /** Boxes the value of the goods would make free; can be more than needed. */
  unlockedFreeBoxes: number;
  freeBoxes: number;
  paidBoxes: number;
  /** Goods per free box; `null`: no box is free by value. */
  freeThresholdPerBox: Cents | null;
  /** Goods missing for one more free box. */
  missingForNextFreeBox: Cents | null;
  /** Goods missing until every box is free; 0 when the delivery is free. */
  missingForFreeDelivery: Cents | null;
  feePerPaidBox: Cents;
  /** The same as `totals.deliveryFee`. */
  fee: Cents;
  /** What the delivery would cost without a free-delivery code. */
  regularFee: Cents;
  /** A free-delivery code made every box free. */
  freeByCode: boolean;
  /** The box the next goods go into; `null` when every pack travels alone. */
  currentBox: Pick<
    ShippingBox,
    "number" | "weight" | "remaining" | "utilization"
  > | null;
}

/**
 * The answer of every cart endpoint (8.1). `canOrder` is `true` only when
 * the cart is not empty and every line is free of issues: the state of the
 * checkout button.
 */
export interface Bill {
  canOrder: boolean;
  lines: BillLine[];
  totals: Totals;
  delivery: {
    fee: Cents;
    freeFrom: Cents | null;
    /** Counts what is paid for the goods after the discount. */
    missingForFree: Cents | null;
  };
  /**
   * Delivery by the box. `null` while the shop charges the flat fee
   * (`delivery` says everything then); absent from an API older than
   * 2026-11-20, which is the same to the shop.
   */
  shipping?: BillShipping | null;
  /** The discount code of the checkout page; `null` while none is entered. */
  discount: BillDiscount | null;
  /**
   * The coins of the customer on this bill (24); `null` for a visitor or a
   * guest, absent from an API older than 2026-11-02.
   */
  rewards?: BillRewards | null;
}

// --- 9.6 Discount codes -----------------------------------------------------

/** Why a code cannot be applied, or stopped applying. */
export type DiscountReason =
  | "not_found"
  | "inactive"
  | "not_started"
  | "expired"
  | "exhausted"
  | "already_used"
  | "below_minimum"
  | "nothing_eligible"
  /** Since 2026-12-14: the cart has none of the products the code is for. */
  | "no_matching_products"
  // Since 2026-12-24, who a code is for (discount-codes.md 2.2).
  /** For customers with an account, and nobody is signed in. */
  | "sign_in_required"
  /** For some email addresses, and the guest gave none yet. */
  | "email_required"
  /** For some email addresses, and the guest's is not confirmed (5.1). */
  | "email_verification_required"
  /** For some email addresses, and the confirmed one is not one of them. */
  | "email_not_eligible";

/**
 * The text of a refusal in the languages of the shop (since 2026-12-24):
 * `details.messages` of `DISCOUNT_NOT_APPLICABLE` and of
 * `DISCOUNT_EMAIL_CODE_INVALID`. Absent from an older API.
 */
export type RefusalMessages = Partial<Record<Locale, string>>;

/**
 * `free_delivery` (since 2026-11-20) takes nothing off the goods (`value`
 * and `amount` are 0) and makes the delivery of the order free.
 */
export type DiscountType = "percent" | "fixed" | "free_delivery";

/**
 * What a code is for (since 2026-12-14): products of these categories, of
 * these brands, or, with both lists filled, of one of the brands in one of
 * the categories. The names come in the language of the request.
 */
export interface DiscountScope {
  categories: { id: Id; slug: string; name: string }[];
  brands: string[];
}

/**
 * The code kept with the cart. A code that was applied and later stopped
 * applying stays with `applied: false`, `amount: 0` and a `reason`; the
 * checkout then refuses it and removes it.
 */
export interface BillDiscount {
  /** Upper case, as stored. */
  code: string;
  type: DiscountType;
  /** A whole percent, or cents. */
  value: number;
  amount: Cents;
  applied: boolean;
  reason: DiscountReason | null;
  /**
   * The text for `reason` in the language of the request, ready to show
   * (since 2026-12-24); `null` for a code that is applied, absent from an
   * older API. While `reason` is `below_minimum` it says the amount to add
   * (since 2026-12-29): "Add €10.50 more to your cart to use this discount
   * code."
   */
  message?: string | null;
  /**
   * What the cart lacks for the minimum of the code (since 2026-12-29):
   * the goods value the code requires, and what the goods in the cart are
   * short of it. Both are set only while `reason` is `below_minimum`, and
   * worked out with every bill. The shop shows `message` and computes
   * nothing from them. Absent from an older API.
   */
  minOrderValue?: Cents | null;
  missingAmount?: Cents | null;
  /** `null`: for all products; absent from an API older than 2026-12-14. */
  scope?: DiscountScope | null;
}

// A guest confirms the email address, for a code that is for some email
// addresses (discount-codes.md 5.1). Both calls need no session.

/** Body of `POST /v1/store/checkout/discount/email-verification`. */
export interface DiscountEmailCodeInput {
  discountCode: string;
  email: string;
}

/**
 * Its answer (`202`), the same whatever happened: a code is emailed only
 * to an address the discount code is for, and nobody learns which.
 */
export interface DiscountEmailCodeRequested {
  accepted: true;
  validMinutes: number;
  resendAfterSeconds: number;
}

/** Body of `POST /v1/store/checkout/discount/email-verification/confirm`. */
export interface DiscountEmailConfirmInput {
  email: string;
  /** The six digits of the email. */
  verificationCode: string;
}

/** The proof of the address: counts for two hours, for this address only. */
export interface DiscountEmailConfirmed {
  discountEmailToken: string;
  expiresAt: IsoDateTime;
}

/** The code of an order: one use is reserved until paid, then counted. */
export interface OrderDiscount {
  code: string;
  type: DiscountType;
  value: number;
  amount: Cents;
  state: "reserved" | "used" | "released";
}

export interface CartItemInput {
  /** `variants[].id` of the chosen pack size. */
  variantId: Id;
  quantity: number;
}

/** `POST /v1/store/cart/preview` (8): a visitor's cart priced, with a code since 20. */
export interface CartPreviewInput {
  items: CartItemInput[];
  discountCode?: string;
  /** With a code: the guest's address, for a code for some email addresses (9.6). */
  email?: string;
  /** The proof that `email` was confirmed (`DiscountEmailConfirmed`). */
  discountEmailToken?: string;
  /**
   * The key of the visitor's recorded cart (34), only while analytics are
   * allowed: a code that was tried and a sold-out pack size are noted on
   * the record. The answer is the same with and without it.
   */
  cartKey?: string;
}

// --- 9 Orders and checkout --------------------------------------------------

/**
 * `pending_payment` waits for the payment; the payment confirms the order.
 * Radhe Foods can step one status back to correct a mistake (13).
 */
export type OrderStatus =
  | "pending_payment"
  | "confirmed"
  | "processing"
  | "dispatched"
  | "delivered"
  | "returned"
  | "cancelled";

/**
 * `authorized` lasts moments: the bank approved, the API takes the stock
 * and captures. `failed`: the last attempt did not go through; a new page
 * sets it back to `pending`. Partial refunds keep `paid`.
 */
export type PaymentStatus =
  "pending" | "authorized" | "paid" | "failed" | "refunded";

/** Chosen by Radhe Foods, never by the customer. */
export type DeliveryMethod = "radhe_delivery" | "dhl" | "hermes";

/**
 * There is no promised date: the delivery estimate comes from the
 * settings (6). `trackingUrl` is `null` for `radhe_delivery`.
 */
export interface OrderDelivery {
  method: DeliveryMethod;
  trackingNumber: string | null;
  trackingUrl: string | null;
  dispatchedAt: IsoDateTime | null;
  deliveredAt: IsoDateTime | null;
}

export interface OrderSummary {
  orderNumber: string;
  /** Placed without an account (20). Absent from an API older than 2026-11-01. */
  isGuest?: boolean;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  /** When the checkout started. */
  placedAt: IsoDateTime;
  /** The agreed bill. */
  total: Cents;
  /** The bill after corrections and returns. */
  finalTotal: Cents;
  currency: "EUR";
  itemCount: number;
  preview: { name: string; imageUrl: string | null }[];
  delivery: OrderDelivery;
}

/** One pack size of the order, named by `variantId` (the key for returns). */
export interface OrderItem {
  productId: Id;
  variantId: Id;
  sku: string;
  /** The product name without the size. */
  name: string;
  /** The name with the size, as ordered. */
  displayName: string;
  packSize: PackSize;
  imageUrl: string | null;
  quantity: number;
  unitPrice: Cents;
  regularUnitPrice: Cents | null;
  lineTotal: Cents;
  vatRate: VatRate;
  vatPercent: number;
  vatAmount: Cents;
  /** The item's share of the discount code; `0` without one. */
  discountAmount: Cents;
  /** The item's share of the redeemed coins; `0` without any (24). */
  rewardAmount?: Cents;
  deliveredQuantity: number;
  returnedQuantity: number;
  finalLineTotal: Cents;
  /** One pack as it was shipped; `null` on an order that paid the flat fee. */
  unitWeight?: Grams | null;
  weightEstimated?: boolean;
}

/**
 * The delivery an order was placed with under the box rules
 * (doc/BOX_BASED_SHIPPING_WEB_INTEGRATION.md, 10). It does not change when
 * the shop changes its rules.
 */
export interface OrderShipping {
  orderValue: Cents;
  weight: { goods: Grams; packaging: Grams; total: Grams; estimated: boolean };
  requiredBoxes: number;
  freeBoxes: number;
  paidBoxes: number;
  feePerPaidBox: Cents;
  regularFee: Cents;
  fee: Cents;
  freeByCode: boolean;
  boxes: Omit<ShippingBox, "remaining" | "utilization">[];
}

export type AdjustmentReason =
  "missing" | "damaged" | "wrong_item" | "customer_complaint" | "other";

export interface OrderAdjustment {
  productId: Id;
  variantId: Id;
  sku: string;
  from: number;
  to: number;
  reason: AdjustmentReason;
  at: IsoDateTime;
}

/** `company`, `additionalLine`, `phone` are absent when they were not set. */
export interface OrderAddress {
  firstName: string;
  lastName: string;
  company?: string;
  street: string;
  houseNumber: string;
  additionalLine?: string;
  postalCode: string;
  city: string;
  countryCode: "DE";
  phone?: string;
}

/** The reasons the shop sends (`by: "customer"`). */
export type CustomerCancellationReason =
  | "changed_mind"
  | "ordered_by_mistake"
  | "wrong_items"
  | "delivery_too_late"
  | "other";

/** Every reason an order can carry, by who cancelled it (13). */
export type CancellationReason =
  | CustomerCancellationReason
  // by Radhe Foods
  | "customer_request"
  | "product_unavailable"
  | "duplicate_order"
  | "suspected_misuse"
  // by the API
  | "payment_not_completed"
  | "sold_out";

export interface OrderCancellation {
  reason: CancellationReason;
  /** Only shown when `by` is `customer`. */
  text?: string | null;
  by: "customer" | "admin" | "system";
  at: IsoDateTime;
}

export interface OrderDetail extends OrderSummary {
  language: Locale;
  items: OrderItem[];
  totals: Totals;
  finalTotals: Totals;
  /** The discount code of the order; `null` without one (9.6). */
  discount: OrderDiscount | null;
  /** The coins redeemed on the order; `null` without any (24). */
  rewards?: OrderRewards | null;
  /**
   * The boxes the order was placed with; `null` for an order that paid the
   * flat fee, absent from an API older than 2026-11-20.
   */
  shipping?: OrderShipping | null;
  adjustments: OrderAdjustment[];
  /** Where the goods go. */
  deliveryAddress: OrderAddress;
  /**
   * Who the invoice is made out to (32): always an address, the one typed
   * at the checkout (without `phone`) or the delivery address again where
   * there is no other. Absent from an API older than 2026-12-25.
   */
  billingAddress?: OrderAddress;
  /**
   * `true` when the order has one address, which is both. Absent from an
   * API older than 2026-12-25, whose orders all have one address.
   */
  billingSameAsDelivery?: boolean;
  note: string | null;
  payment: PaymentBlock;
  /** Always while `pending_payment`; for a paid order by the shop's rule (9.5). */
  canCancel: boolean;
  returns: { possible: boolean; until: IsoDateTime | null };
  cancellation: OrderCancellation | null;
  acceptedTerms: {
    at: IsoDateTime;
    /** The versions the customer accepted at the checkout. */
    documents: LegalVersionRef[];
    /**
     * The versions of the other legal pages that were in force at that
     * moment. Empty on an order of before 2026-12-26, absent from an older
     * API.
     */
    applicable?: LegalVersionRef[];
  };
}

export type ConsentVersions = Partial<Record<LegalType, number>>;

/**
 * Who the invoice of an order is made out to, when that is not the
 * delivery address (32): the fields of a delivery address without `label`,
 * `isDefault` and `phone`, which the API refuses here.
 */
export type BillingAddressInput = Omit<
  AddressInput,
  "label" | "isDefault" | "phone"
>;

/** Body of `POST /v1/store/checkout`; the `Idempotency-Key` travels as a header. */
export interface CheckoutInput {
  /** One of the customer's saved addresses: where the goods go. */
  addressId: Id;
  /**
   * Left out or `null`: the invoice goes to the delivery address ("Billing
   * address is the same as shipping address" is ticked). An object: the
   * invoice goes to this address, which is kept with the order alone (32).
   */
  billingAddress?: BillingAddressInput | null;
  /** `totals.total` of the bill the customer saw. */
  expectedTotal: Cents;
  consent: { accepted: true; versions: ConsentVersions };
  /**
   * The optional box "news and offers by email" (29), sent only when the
   * customer ticked it. Apart from `consent`; read only when this call
   * creates the order, and it never fails one.
   */
  marketingOptIn?: true;
  note?: string;
  language?: Locale;
}

/** `created` is `false` when the same key was seen before. */
export interface CheckoutResult {
  created: boolean;
  order: OrderDetail;
  checkout: CheckoutSession;
  /**
   * What became of the box "news and offers by email": `null` when it was
   * empty, the order existed already or nothing could be recorded. Absent
   * from an API older than 2026-12-26.
   */
  newsletter?: NewsletterSubscribed | null;
}

// --- 20 Guest checkout ------------------------------------------------------

/** The address of a guest order: a saved address without `label` and `isDefault`. */
export type GuestAddressInput = Omit<AddressInput, "label" | "isDefault">;

/** Body of `POST /v1/store/guest/checkout`; the `Idempotency-Key` travels as a header. */
export interface GuestCheckoutInput {
  email: string;
  items: CartItemInput[];
  /** Where the goods go. */
  address: GuestAddressInput;
  /** As in `CheckoutInput`: left out or `null`, the invoice goes to `address` (32). */
  billingAddress?: BillingAddressInput | null;
  discountCode?: string;
  /** Next to a code for some email addresses: the proof that `email` was confirmed (9.6). */
  discountEmailToken?: string;
  /** `totals.total` of the preview the visitor saw. */
  expectedTotal: Cents;
  consent: { accepted: true; versions: ConsentVersions };
  /** As in `CheckoutInput`. A guest confirms the address by a link first. */
  marketingOptIn?: true;
  note?: string;
  language?: Locale;
  /** The key of the browser's cart, so that its record follows it to the order (34). */
  cartKey?: string;
}

/** The order and, once, the token that opens it afterwards. Keep the token. */
export interface GuestCheckoutResult extends CheckoutResult {
  token: string;
}

// --- 37 Checkout on Stripe's page --------------------------------------------

/**
 * How a checkout on Stripe's page stands (37). `open`: not paid;
 * `processing`: paid, the order is being made; `completed`: the order
 * exists and is paid; `failed`: the shop could not accept the order and
 * nothing was charged; `expired`, `replaced`: the page closed unpaid, or a
 * newer checkout took its place.
 */
export type HostedCheckoutStatus =
  "open" | "processing" | "completed" | "failed" | "expired" | "replaced";

/** Why the shop could not accept a paid checkout (37). The API may name more. */
export type HostedCheckoutFailureReason =
  | "discount_unavailable"
  | "rewards_unavailable"
  | "sold_out"
  | "customer_blocked"
  | "address_unusable"
  | "email_mismatch"
  | "terms_not_accepted"
  | "amount_mismatch"
  | "no_payment"
  | "payment_failed"
  | (string & {});

/** The order a checkout on Stripe's page came to (37). */
export interface HostedCheckoutOrder {
  orderNumber: string;
  /** `true`: opened with `token`, not with the session of an account. */
  isGuest: boolean;
  /** Guest orders only: what opens the order. */
  token?: string | null;
  /** The address the emails use; the shop builds its own from its routes. */
  url?: string | null;
}

/**
 * Where a checkout happens (38): `hosted` on Stripe's page (37), `elements`
 * on the checkout page of the shop, in fields Stripe.js draws inside it.
 */
export type CheckoutUi = "hosted" | "elements";

/**
 * A checkout: the answer of the start call, of the status call and of the
 * form call (37, 38). The same record whether the customer pays on
 * Stripe's page or on the page of the shop; `ui` says which.
 */
export interface HostedCheckout {
  checkoutId: Id;
  /** A signature of the id: what the status call is asked with. */
  token: string;
  /** Absent from an API older than 2026-12-30, whose checkouts are all on Stripe's page. */
  ui?: CheckoutUi;
  status: HostedCheckoutStatus;
  /**
   * The page at Stripe while a checkout of Stripe's page is open; `null`
   * once it was paid, and always `null` for a checkout on the page of the
   * shop.
   */
  url: string | null;
  /**
   * What Stripe.js opens the session with (38), while a checkout on the
   * page of the shop is open; `null` afterwards and for Stripe's page. It
   * stays in the memory of the page: never in an address, a log or
   * analytics.
   */
  clientSecret?: string | null;
  /**
   * The publishable key of the Stripe account of the server (38), which is
   * no secret; `null` when the server does not have it: the shop then uses
   * the key of its own configuration.
   */
  publishableKey?: string | null;
  expiresAt: IsoDateTime;
  /** Whether Stripe's page has a field for a discount code; always `false` on the page of the shop. */
  codeField: boolean;
  order: HostedCheckoutOrder | null;
  failure: { reason: HostedCheckoutFailureReason } | null;
}

/** `created` is `false` when the same key came again. */
export interface HostedCheckoutStarted {
  created: boolean;
  checkout: HostedCheckout;
}

/**
 * Body of `POST /v1/store/checkout/sessions` (37); the `Idempotency-Key`
 * travels as a header. No address, no phone number and no consent: Stripe
 * asks for them.
 */
export interface HostedCheckoutInput {
  /**
   * `elements`: the checkout happens on the page of the shop (38), and the
   * answer leads on with `clientSecret`. Left out: on Stripe's page (37).
   */
  ui?: CheckoutUi;
  /** `totals.total` of the bill the customer saw. */
  expectedTotal: Cents;
  /** The language of the website: Stripe's page, the order and its emails follow it. */
  language?: Locale;
  /** A note for Radhe Foods, up to 500 characters. */
  note?: string;
  /** The optional box "news and offers by email" (29), sent only when ticked. */
  marketingOptIn?: true;
}

/** Body of `POST /v1/store/guest/checkout/sessions` (37). */
export interface GuestHostedCheckoutInput extends HostedCheckoutInput {
  /** The cart of the browser, as in the preview. */
  items: CartItemInput[];
  /** The key of the browser's recorded cart (34), only while analytics are allowed. */
  cartKey?: string;
  discountCode?: string;
  /** Only with a code for some email addresses (9.6): the address and its proof. */
  email?: string;
  discountEmailToken?: string;
}

/**
 * Body of `PUT /v1/store/checkout/sessions/{checkoutId}/form` (38): the
 * form of the checkout page of the shop, whole, as it stands. The order is
 * made of what was sent last.
 */
export interface CheckoutFormInput {
  /**
   * Where the order emails go: a visitor's address. Not looked at for a
   * signed-in customer and for a visitor who confirmed an address for a
   * discount code, so it is left out for them.
   */
  email?: string;
  /** The delivery address, with the rules of a saved address (3). */
  address: GuestAddressInput;
  /**
   * Who the invoice is made out to, when that is not the delivery address
   * (32). `null` while "Billing address is the same as shipping address"
   * is ticked.
   */
  billingAddress: BillingAddressInput | null;
  /** The box for marketing emails as it stands (29); left out while the page has no box. */
  marketingOptIn?: boolean;
  /** The note for Radhe Foods as it stands; `null` takes it off. */
  note: string | null;
}

/** A name and an address as Stripe.js takes them (38): one name, one street line. */
export interface StripeContact {
  name: string | null;
  address: {
    line1: string | null;
    line2: string | null;
    city: string | null;
    postal_code: string | null;
    country: string;
  };
}

/**
 * The form in the shape Stripe.js takes it (38). The shop hands these
 * values to Stripe.js exactly as they are: the API knows the form again by
 * them when the payment arrives.
 */
export interface CheckoutFormForStripe {
  /** The address the order will have: for a signed-in customer the one of the account. */
  email: string | null;
  shipping: StripeContact;
  billing: StripeContact;
}

/** Answer of the form call (38). */
export interface CheckoutFormSaved {
  checkout: HostedCheckout;
  stripe: CheckoutFormForStripe;
}

/** `GET /v1/store/guest/orders/{orderNumber}`: the order, its payment and documents in one. */
export interface GuestOrder {
  order: OrderDetail;
  payment: PaymentBlock;
  /** The invoice and its credit notes; `pdfPath` needs `?token=` appended. */
  documents: InvoiceSummary[];
}

// --- 10 Payments ------------------------------------------------------------

/**
 * The way of paying of a paid order, as Stripe names it. The API may name
 * one the shop does not know yet: it is then shown as it is.
 */
export type PaymentMethod = "card" | "paypal" | "klarna" | (string & {});

/** The wallet a card payment came from (10.1, since 2026-12-25). */
export type PaymentWallet = "apple_pay" | "google_pay" | "link" | (string & {});

/**
 * One way of paying the payment page offers now (10.6). `id` is one of
 * `card`, `apple_pay`, `klarna`, `google_pay`, `paypal`, `link` today
 * (`link` and this order since 2026-12-26); an id the
 * shop has no mark for is left out of the marks.
 */
export interface PaymentWay {
  id: string;
  /** For sentences and for the text alternative of a mark. */
  name: { en: string; de: string };
  kind: "card" | "wallet" | "redirect" | (string & {});
  /** Cards only: the networks whose marks stand for cards. */
  brands?: string[];
}

/** `GET /v1/store/payment-methods` (10.6): what is offered now, in the order to show it. */
export interface PaymentWays {
  methods: PaymentWay[];
}

/** A payment page: the answer of the checkout and of `POST …/pay`. */
export interface CheckoutSession {
  url: string;
  expiresAt: IsoDateTime;
}

/** `order.payment`, and the `payment` of `GET …/payment` (10.1). */
export interface PaymentBlock {
  status: PaymentStatus;
  /** The total to pay, agreed at checkout. */
  amount: Cents;
  paidAmount: Cents;
  /** Sum of the credit notes issued after the invoice, the cancellation invoice included. */
  creditedAmount: Cents;
  /** Sum of the refunds Radhe Foods completed. */
  refundedAmount: Cents;
  method: PaymentMethod | null;
  /**
   * Set when a card payment came from a wallet: shown in place of the
   * method. Missing on an API from before 2026-12-25.
   */
  wallet?: PaymentWallet | null;
  paidAt: IsoDateTime | null;
  receiptUrl: string | null;
  /** Once paid. `pdfPath` is relative to the API base URL and needs the session. */
  invoice: { number: string; issuedAt: IsoDateTime; pdfPath: string } | null;
  /** While a payment page is open and not expired. */
  checkout: CheckoutSession | null;
  /** Show "Pay now" only when `true`. */
  canPayOnline: boolean;
  /** English, for developers; the shop shows a generic message. */
  lastFailure: string | null;
}

export interface OrderPayment {
  orderNumber: string;
  status: OrderStatus;
  payment: PaymentBlock;
  /** The invoice and its credit notes, oldest first; empty while not paid. */
  documents: InvoiceSummary[];
}

// --- 11 Invoices and credit notes -------------------------------------------

/** Why a credit note was issued ("Credit note reasons", doc 13). */
export type CreditReason = "return" | "adjustment" | "cancellation";

export interface InvoiceSummary {
  id: Id;
  number: string;
  type: "invoice" | "credit_note";
  orderNumber: string;
  issuedAt: IsoDateTime;
  /** An invoice is paid when it is issued; `null` on a credit note. */
  paidAt: IsoDateTime | null;
  total: Cents;
  currency: "EUR";
  language: Locale;
  /** On a credit note: the invoice it corrects. */
  invoiceNumber: string | null;
  /**
   * `cancellation` is the cancellation invoice of a paid order that was
   * cancelled (since 2026-12-17): it takes back all that was left of the
   * invoice.
   */
  creditReason: CreditReason | null;
}

export interface InvoiceDetail extends InvoiceSummary {
  orderId: Id;
  customerId: Id;
  /**
   * On a credit note: the return number, the corrected product with the
   * reason, or the order number for a cancellation.
   */
  creditReference: string | null;
  seller: {
    name: string;
    addressLines: string[];
    email: string | null;
    phone: string | null;
    website: string | null;
    vatId: string | null;
    taxNumber: string | null;
    registration: string | null;
  };
  /** Who the document is made out to: the billing address of the order. */
  customer: {
    name: string;
    company: string | null;
    addressLines: string[];
    email: string;
  };
  /**
   * Where the goods went, on a document of an order with a billing address
   * of its own (32); `null` when they went to the address of `customer`.
   * Absent from an API older than 2026-12-25.
   */
  deliveryAddress?: {
    name: string;
    company: string | null;
    addressLines: string[];
  } | null;
  lines: {
    description: string;
    sku: string;
    quantity: number;
    unitPrice: Cents;
    vatRate: VatRate;
    vatPercent: number;
    lineTotal: Cents;
  }[];
  totals: Totals;
  footer: string | null;
}

// --- 12 Returns -------------------------------------------------------------

export type ReturnStatus =
  "requested" | "approved" | "rejected" | "completed" | "cancelled";

export type ReturnReason =
  | "damaged"
  | "wrong_item"
  | "quality"
  | "not_as_described"
  | "changed_mind"
  | "other";

export interface ReturnItem {
  productId: Id;
  variantId: Id;
  sku: string;
  name: string;
  packSize: PackSize;
  quantity: number;
  approvedQuantity: number | null;
  unitPrice: Cents;
  reason: ReturnReason;
  comment: string | null;
}

export interface ReturnRequest {
  returnNumber: string;
  orderNumber: string;
  status: ReturnStatus;
  requestedAt: IsoDateTime;
  decidedAt: IsoDateTime | null;
  completedAt: IsoDateTime | null;
  items: ReturnItem[];
  comment: string | null;
  answer: string | null;
  creditAmount: Cents | null;
  canCancel: boolean;
  /**
   * `true` for a return the shop opened because it accepted a withdrawal
   * from the contract (31): it reads "Return for your withdrawal". Absent
   * from an API older than 2026-12-26.
   */
  fromWithdrawal?: boolean;
}

export interface OrderReturns {
  items: ReturnRequest[];
  /** One row per order item (pack size); `available` can be 0. */
  returnable: {
    productId: Id;
    variantId: Id;
    sku: string;
    available: number;
  }[];
}

export interface CreateReturnInput {
  items: {
    /** The `variantId` of an item of the order. */
    variantId: Id;
    quantity: number;
    reason: ReturnReason;
    comment?: string;
  }[];
  comment?: string;
  locale?: Locale;
}

// --- 16 Wishlist ------------------------------------------------------------

/** One entry as the shop keeps it: the product, and the size it was saved from. */
export interface WishlistEntryInput {
  productId: Id;
  /** The pack size the customer had open; a preference only. */
  variantId?: Id;
}

export interface WishlistItem {
  productId: Id;
  /** `null` when no size is remembered or the remembered size is gone. */
  variantId: Id | null;
  /** `null` in a preview. */
  addedAt: IsoDateTime | null;
  /** The list entry of section 7, with the remembered size selected. */
  product: ProductSummary;
}

/** One of the customer's lists (16.2); the default is the one the heart adds to. */
export interface WishlistSummary {
  id: Id;
  name: string;
  isDefault: boolean;
  count: number;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

/** The whole list at this moment, newest first: the answer of every wishlist endpoint. */
export interface Wishlist {
  /** Which list this is. Absent from an API older than 2026-11-01. */
  wishlist?: WishlistSummary;
  items: WishlistItem[];
  count: number;
}

export interface WishlistInput {
  /** Up to 40 characters, unique per customer whatever the case. */
  name?: string;
  /** `true` makes it the default; `false` is ignored. */
  isDefault?: boolean;
}

/** `POST …/items/{productId}/transfer`: move, or copy, the product to list `to`. */
export interface WishlistTransferInput {
  to: Id;
  copy?: boolean;
}

// --- 21 Referrals -----------------------------------------------------------

export type ReferralStatus = "registered" | "qualified" | "void";

export interface ReferralInvitee {
  /** `null` once the invited person closed the account. */
  name: string | null;
  /** Masked ("ra***@example.com"), or `null`. */
  email: string | null;
  status: ReferralStatus;
  registeredAt: IsoDateTime;
  qualifiedAt: IsoDateTime | null;
}

/**
 * `GET /v1/store/referral-codes/{code}` (21, added 2026-11-02): the code
 * belongs to an active account, and who invites with it. Anything else is
 * `404 REFERRAL_CODE_UNKNOWN`.
 */
export interface ReferralCodeCheck {
  valid: true;
  inviter: { firstName: string | null };
}

/** `GET /v1/store/me/referral`: the code, the link and who used it. */
export interface Referral {
  code: string;
  link: string;
  counts: { registered: number; qualified: number };
  invitees: ReferralInvitee[];
}

// --- Order reviews (doc ORDER_REVIEWS) ---------------------------------------

export interface ReviewReply {
  text: string;
  at: IsoDateTime;
}

/**
 * A published review of a delivered order, as everyone sees it: the name,
 * the stars, the text and the mark "Verified order". Since 2026-12-28 it
 * carries no date and no answer of Radhe Foods (owner); the API sends the
 * list newest first.
 */
export interface Review {
  id: Id;
  /** 1 to 5. */
  rating: number;
  text: string;
  locale: Locale;
  /** The first name and the initial of the last name ("Priya S."). */
  authorName: string;
  /** Always true: every review belongs to a delivered order. */
  verifiedPurchase: true;
}

export interface ReviewSummary {
  /** One decimal; `null` without any review. */
  average: number | null;
  count: number;
  /** How many reviews gave each star, `"1"` to `"5"`. */
  distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
}

/** `GET /v1/store/reviews`: the published reviews, newest first; the summary counts all of them. */
export interface ReviewPage extends Page<Review> {
  summary: ReviewSummary;
}

export interface ReviewQuery {
  page?: number;
  /** Up to 50. */
  limit?: number;
  /** Only reviews with this many stars. */
  rating?: number;
}

export type ReviewStatus = "pending" | "published" | "rejected";

/**
 * The customer's own review of an order, whatever its status: the public
 * review with its dates, the answer of Radhe Foods, the order and the
 * status.
 */
export interface MyReview extends Review {
  writtenAt: IsoDateTime;
  publishedAt: IsoDateTime | null;
  /** The answer of Radhe Foods; `null` without one. */
  reply: ReviewReply | null;
  orderNumber: string;
  status: ReviewStatus;
  /** The admin's note when rejected. */
  rejectionNote: string | null;
}

/** `GET /v1/store/orders/{orderNumber}/review`. */
export interface OrderReviewState {
  review: MyReview | null;
  /** Delivered, and no review yet. */
  canReview: boolean;
}

/** `POST /v1/store/orders/{orderNumber}/review`: written once. */
export interface WriteReviewInput {
  /** 1 to 5. */
  rating: number;
  /** 10 to 2000 characters. */
  text: string;
  locale?: Locale;
}

// --- 23 Problem reports -----------------------------------------------------

export type IssueProblem =
  "damaged" | "missing" | "wrong_item" | "not_fresh" | "late" | "other";

/** What the customer would like: a refund, a replacement, or just to tell. */
export type IssueResolutionType = "refund" | "replacement" | "none";

/**
 * `open`: nobody looked yet (can be taken back, photos can be added).
 * `in_review`: Radhe Foods is on it. `resolved`: see `resolution`.
 * `rejected`: see the note. `cancelled`: taken back.
 */
export type IssueStatus =
  "open" | "in_review" | "resolved" | "rejected" | "cancelled";

export interface IssueItem {
  productId: Id;
  variantId: Id;
  sku: string;
  name: string;
  packSize: PackSize;
  quantity: number;
  refundedQuantity: number;
  unitPrice: Cents;
}

/** A customer's photo, stored like a product picture. */
export interface IssueImage {
  id: Id;
  url: string;
  sizes: {
    small: ImageVariant;
    medium: ImageVariant;
    large: ImageVariant;
  };
}

export interface IssueHistoryEntry {
  status: IssueStatus;
  at: IsoDateTime;
  by: "customer" | "admin" | "system";
  note: string | null;
}

export interface Issue {
  /** "RF-1084-P1". */
  issueNumber: string;
  orderNumber: string;
  status: IssueStatus;
  reportedAt: IsoDateTime;
  decidedAt: IsoDateTime | null;
  items: IssueItem[];
  problems: IssueProblem[];
  description: string;
  images: IssueImage[];
  preferredResolution: IssueResolutionType;
  resolution: {
    type: IssueResolutionType;
    /** Cents credited. */
    amount: Cents;
    note: string | null;
    at: IsoDateTime;
  } | null;
  history: IssueHistoryEntry[];
  canCancel: boolean;
  canAddImages: boolean;
}

/** `GET /v1/store/orders/{orderNumber}/issues`: the reports, the window, what can be named. */
export interface OrderIssues {
  items: Issue[];
  window: { possible: boolean; until: IsoDateTime | null };
  /** One row per order item; `available` = delivered and kept. */
  reportable: {
    productId: Id;
    variantId: Id;
    sku: string;
    available: number;
  }[];
}

export interface CreateIssueInput {
  /** Left out for a problem with the delivery as a whole. */
  items?: { variantId: Id; quantity: number }[];
  problems: IssueProblem[];
  /** 10 to 2000 characters. */
  description: string;
  preferredResolution: IssueResolutionType;
  locale?: Locale;
}

// --- 17 Homepage banners ----------------------------------------------------

/** One upload in three widths of the same ratio, never cropped. */
export interface BannerImage {
  id: Id;
  /** For screen readers; `null` when the admin gave none. */
  alt: string | null;
  url: string;
  sizes: {
    small: ImageVariant;
    medium: ImageVariant;
    large: ImageVariant;
  };
  /** Of the largest size. */
  width: number;
  height: number;
}

export interface Banner {
  id: Id;
  image: BannerImage;
  /** A path of the shop or an `https://` address; `null` when not clickable. */
  linkUrl: string | null;
  isExternal: boolean;
}

// --- 30 Homepage sections (doc 30, homepage.md) ------------------------------

/** A category as an entry of a list: everything but its sub-categories. */
export type CategoryEntry = Omit<Category, "children">;

/**
 * A brand of a section. A brand is a text on a product, so its picture is
 * the picture of one product of the brand, or `null`.
 */
export interface HomepageBrand {
  name: string;
  productCount: number;
  image: Omit<ApiImage, "isPrimary"> | null;
}

/** How a section lays its items out (homepage.md 1.4). */
export type HomepageLayout = "horizontal_scroll" | "full_grid";

/** The list behind a section, where the admin named no address. */
export type HomepageSeeAllTarget =
  "products" | "deals" | "new_arrivals" | "category" | "categories";

export interface HomepageSeeAll {
  /** A path of the shop or an `https://` address; `null`: the list of `target`. */
  linkUrl: string | null;
  isExternal: boolean;
  target: HomepageSeeAllTarget;
}

interface HomepageSectionBase {
  id: Id;
  /**
   * Where the admin's section takes its content from (`manual`,
   * `bestsellers`, `deals`, `new_arrivals`, `featured`, `category`, `main`,
   * `all`). Information only: the items arrive ready.
   */
  source: string;
  /** The heading, in the language of the answer. */
  title: string;
  /**
   * How the items are laid out (homepage.md 1.4): `horizontal_scroll`, one
   * row that moves sideways, or `full_grid`, every item at once in rows.
   * Absent from an API older than 2026-12-20, and any other value, is the
   * row (`sectionLayout`).
   */
  displayLayout?: string;
  /**
   * `true`: every product card of this section carries the mark of a
   * bestseller (homepage.md 1.5, since 2026-12-27): the admin switched it
   * on, or the section has `source: "bestsellers"`. `false` for every
   * other section, always for categories and brands. Absent from an API
   * older than that day, which reads as `false` (`marksBestsellers`).
   */
  bestsellerTag?: boolean;
  /** `null`: the section offers no "See all". */
  seeAll: HomepageSeeAll | null;
  /** The category of a section with `source: "category"`, else `null`. */
  category: { id: Id; slug: string; name: string } | null;
}

/**
 * One section of the homepage as the admin arranged it: what it shows
 * (`type`) and its `items` in the order to show them, already limited,
 * ordered and cleared of what the shop does not offer.
 */
export type HomepageSection =
  | (HomepageSectionBase & { type: "products"; items: ProductSummary[] })
  | (HomepageSectionBase & { type: "categories"; items: CategoryEntry[] })
  | (HomepageSectionBase & { type: "brands"; items: HomepageBrand[] });

export interface Homepage {
  /** `false`: the admin's homepage is switched off and `sections` is empty. */
  enabled: boolean;
  /** The sections that are live and have something to show, in display order. */
  sections: HomepageSection[];
}

// --- 18 FAQ (doc 18, doc/FAQ.md) -------------------------------------------

export interface FaqItem {
  id: Id;
  question: string;
  /** Plain text or Markdown, as the admin entered it. */
  answer: string;
}

export interface FaqGroup {
  /** `null` for the questions without a group, which come last. */
  id: Id | null;
  name: string | null;
  items: FaqItem[];
}

export interface Faqs {
  /** Visible groups with published questions, in the admin's order. */
  groups: FaqGroup[];
}

// --- 19 Blog (doc 19, doc/BLOG.md) -----------------------------------------

export interface BlogCategoryRef {
  id: Id;
  slug: string;
  name: string;
}

/** A post as a list entry: everything but its text. */
export interface BlogPostSummary {
  id: Id;
  /** In the requested language. */
  slug: string;
  title: string;
  summary: string | null;
  /** Its `alt` falls back to the title. */
  featuredImage: ApiImage | null;
  author: string;
  publishedAt: IsoDateTime;
  readingMinutes: number;
  category: BlogCategoryRef | null;
  tags: string[];
  /**
   * The last edit. The post itself always carries it; a list entry did not
   * on 2026-11-16 (asked of the backend, as for the products).
   */
  updatedAt?: IsoDateTime;
}

export interface BlogPost extends BlogPostSummary {
  /** Markdown, in the requested language or the other one. */
  content: string;
  /** Which language the text is in; `null` when there is no text at all. */
  contentLocale: Locale | null;
  /** Ready to use: the SEO fields, else the title and the summary. */
  seo: { title: string; description: string | null };
  /** The slug in each language, for the language switch and `hreflang`. */
  alternates: LocalizedSlugs;
  updatedAt: IsoDateTime;
  /** The newest other posts of the same category, then of the blog; up to three. */
  related: BlogPostSummary[];
}

export interface BlogCategory {
  id: Id;
  slug: string;
  name: string;
  description: string | null;
  /** Published posts. */
  postCount: number;
  seo: Seo;
  alternates: LocalizedSlugs;
}

export interface BlogTag {
  tag: string;
  count: number;
}

export interface BlogQuery {
  page?: number;
  /** 1 to 100, default 24. */
  limit?: number;
  /** The slug of a category in either language. */
  category?: string;
  tag?: string;
  /** Words of the title, the summary or the tags, by their beginning. */
  q?: string;
}

// --- 24 Points and rewards (reference/backend/rewards.md) -------------------
//
// The rules of 2026-12-30: an order earns coins with its payment, on what
// was paid (delivery included); those coins are pending for some days and
// can be redeemed after them; a coin has a fixed value in cents; every
// credit has its own expiry date.

/** Why coins cannot be redeemed on a bill, or stopped applying (REWARDS 7). */
export type RewardsReason =
  | "disabled"
  | "no_coins"
  | "below_min_coins"
  | "below_min_order"
  | "below_min_value"
  | "code_applied"
  | "too_small"
  | "insufficient";

/**
 * The coins on a customer's bill (REWARDS 5): what the chosen coins take
 * off, or why not; `available` and `availableAmount` the coins the
 * customer can redeem now and their value (pending coins do not count);
 * `maxCoins` and `maxAmount` the most this cart allows right now; `earn`
 * the coins the order will bring with its payment as the rules stand now.
 * `applied: false` with `reason: null` means nothing was chosen yet.
 */
export interface BillRewards {
  /** Coins asked for; `null` for "as many as allowed"; `0` for none yet. */
  requested: number | null;
  coins: number;
  amount: Cents;
  applied: boolean;
  reason: RewardsReason | null;
  maxCoins: number;
  maxAmount: Cents;
  /** Coins that can be redeemed now. */
  available: number;
  /** What they are worth. */
  availableAmount: Cents;
  earn: number;
}

/**
 * The coins of an order: held until paid, then used. One of
 * `centsPerCoin` and `percentPerCoin` is `null`: an order since 2026-12-30
 * says what a coin was worth in cents, an order from before the percent of
 * the goods one coin took off.
 */
export interface OrderRewards {
  coins: number;
  amount: Cents;
  /** The value of one coin in cents; `null` on an order from before 2026-12-30. */
  centsPerCoin: number | null;
  /** Percent of the goods one coin took off; `null` on an order since 2026-12-30. */
  percentPerCoin: number | null;
  state: "reserved" | "used" | "released";
}

/**
 * `GET /v1/store/rewards/program`: the rules as the admin set them; a rule
 * that is switched off is `null`. Caps and minimums are cents.
 */
export interface RewardsProgram {
  enabled: boolean;
  earning: {
    /**
     * What an order earns: `percent` is the reward in percent of what is
     * paid (50: 50 coins for a payment of 100 euros), `coinsPerEuro` the
     * same as coins per euro paid, `pendingDays` the days after the
     * payment until the coins of an order can be redeemed.
     */
    order: {
      coinsPerEuro: number;
      percent: number;
      pendingDays: number;
    } | null;
    welcome: number | null;
    referral: { inviter: number | null; invitee: number | null };
    review: number | null;
    campaign: {
      name: string | null;
      multiplier: number;
      startsAt: IsoDateTime | null;
      endsAt: IsoDateTime | null;
      /** Whether the multiplier applies right now. */
      active: boolean;
    } | null;
  };
  redemption: {
    /** The value of one coin in cents: 1 means 100 coins are one euro. */
    centsPerCoin: number;
    /** Always `null` since 2026-12-30; before, the percent of the goods per coin. */
    percentPerCoin: number | null;
    minCoins: number | null;
    minRedeemValue: Cents | null;
    minOrderValue: Cents | null;
    maxCoinsPerOrder: number | null;
    maxDiscount: Cents | null;
    combinableWithDiscountCodes: boolean;
  } | null;
  /** Coins expire `validityDays` after the day they are credited; `null`: they do not expire. */
  expiry: { validityDays: number } | null;
}

/**
 * The coins of one credit, as far as they are still the customer's
 * (`account.coins[]`). Coins that were credited before 2026-12-30 are one
 * entry without `id`, `type` and dates.
 */
export interface RewardsCredit {
  id?: Id | null;
  type?: RewardTransactionType | null;
  orderNumber?: string | null;
  /** What is left of the credit. */
  coins: number;
  /** Its value. */
  amount: Cents;
  creditedAt?: IsoDateTime | null;
  /** The day the coins can be redeemed; `null`: at once. */
  availableAt?: IsoDateTime | null;
  /** The day the coins expire; `null`: never. */
  expiresAt?: IsoDateTime | null;
  state: "pending" | "available";
}

/** The coins of the customer: `available` is never below 0, `balance` is exact. */
export interface RewardsAccount {
  /** Coins that can be redeemed now. */
  available: number;
  /** What they are worth. */
  availableAmount: Cents;
  balance: number;
  /** Coins that were credited and cannot be redeemed yet. */
  pending: number;
  /** What they will be worth. */
  pendingAmount: Cents;
  /** Held by orders that wait for their payment. */
  reserved: number;
  earnedTotal: number;
  redeemedTotal: number;
  lastActivityAt: IsoDateTime | null;
  /** The day the next pending coins can be redeemed. */
  nextAvailableAt: IsoDateTime | null;
  /** The next day on which coins expire; `null` when none do. */
  expiresAt: IsoDateTime | null;
  /** How many expire that day; `0` when none do. */
  expiringCoins: number;
  /**
   * The coins by credit: the pending ones first, by the day they become
   * redeemable, then the available ones, by the day they expire.
   */
  coins: RewardsCredit[];
}

/** `GET /v1/store/me/rewards`. */
export interface MyRewards {
  account: RewardsAccount;
  /** Whether redeeming is offered for this balance at all. */
  canRedeem: boolean;
  reason: "disabled" | "no_coins" | "below_min_coins" | null;
  program: RewardsProgram;
}

export type RewardTransactionType =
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

/**
 * One movement of the history (`GET /v1/store/me/rewards/transactions`).
 * `availableAt`, `expiresAt` and `pending` are set on rows that gave coins.
 */
export interface RewardTransaction {
  id: Id;
  type: RewardTransactionType;
  /** Signed: negative when coins left the balance. */
  coins: number;
  /** `reserved` while the order waits for its payment, else `spent` or `done`. */
  state: "done" | "reserved" | "spent" | "released";
  orderNumber: string | null;
  reference: string | null;
  /** Of an adjustment by Radhe Foods. */
  reason: string | null;
  /** The day the coins of this row can be redeemed; `null`: at once. */
  availableAt?: IsoDateTime | null;
  /** The day the coins of this row expire; `null`: never. */
  expiresAt?: IsoDateTime | null;
  /** Whether the coins of this row cannot be redeemed yet. */
  pending?: boolean | null;
  at: IsoDateTime;
}

// --- 26 Back-in-stock emails ("Notify me", doc 26) --------------------------

/**
 * How a request to be told about a pack size stands. `unconfirmed`: a
 * visitor asked and has not used the link of the confirmation email yet;
 * `active`: waiting; `notified`: the email is on its way; `cancelled` and
 * `expired`: closed.
 */
export type StockAlertStatus =
  "unconfirmed" | "active" | "notified" | "cancelled" | "expired";

/** `POST /v1/store/stock-alerts`: a visitor asks, and agrees to the one email. */
export interface StockAlertInput {
  /** The pack size: a request is never for a product as a whole. */
  variantId: Id;
  email: string;
  /** Must be `true`: the form says what is sent. */
  consent: true;
  /** The language of the emails. */
  locale?: Locale;
}

/**
 * The answer to a visitor's request (202), the same whether or not the
 * address was waiting already: nobody learns what another person waits for.
 */
export interface StockAlertAsked {
  variantId: Id;
  productId: Id;
  /** True: the address gets an email with a link, and the request counts once the link is used. */
  confirmationRequired: boolean;
}

/** A visitor's request as the link pages are told about it: never its id. */
export interface GuestStockAlert {
  variantId: Id;
  productId: Id;
  status: StockAlertStatus;
  /** Most of it hidden: `gi***@example.com`. */
  email: string;
  requestedAt: IsoDateTime;
}

/** `POST /v1/store/stock-alerts/confirm`. */
export interface StockAlertConfirmed {
  alert: GuestStockAlert;
  /** Takes the request back again (`unsubscribeStockAlert`). */
  unsubscribeToken: string;
}

/** `POST /v1/store/stock-alerts/unsubscribe`. */
export interface StockAlertUnsubscribed {
  alert: GuestStockAlert;
  /** How many requests this call took back. */
  cancelled: number;
  /** How many requests of the same address still wait. */
  waiting: number;
}

/** A request of the signed-in customer (`/v1/store/me/stock-alerts`). */
export interface OwnStockAlert {
  id: Id;
  variantId: Id;
  productId: Id;
  status: StockAlertStatus;
  requestedAt: IsoDateTime;
  /** The pack size as listings show it; `null` when it left the shop. */
  product: ProductSummary | null;
}

// --- 29 Newsletter and marketing consent ------------------------------------

/** `POST /v1/store/newsletter`: an address asks for the news. */
export interface NewsletterInput {
  email: string;
  /** Must be `true`: the visitor pressed "Subscribe" under what is agreed to. */
  consent: true;
  /** The language of the emails. */
  locale?: Locale;
}

/**
 * `POST /v1/store/me/newsletter`: the signed-in customer signs up. The
 * address is the one of the account, and the emails come in its language:
 * neither is sent.
 */
export interface AccountNewsletterInput {
  /** Must be `true`: the customer pressed "Subscribe" under what is agreed to. */
  consent: true;
}

/**
 * The answer of both calls (200), and `newsletter` of a checkout. Since
 * 2026-12-28 a yes counts at once, in every place: there is no
 * confirmation link any more. An address signed up without a sign-in to
 * its account gets one notice by email, which the shop has nothing to
 * do for.
 */
export interface NewsletterSubscribed {
  /** Always `true` since 2026-12-28: subscribed from this moment. */
  subscribed: boolean;
  /**
   * The news of the account were on before this call, and nothing
   * changed: only with the session of that account. Always `false` for a
   * visitor, so nobody finds out here whether an address is subscribed.
   */
  alreadySubscribed: boolean;
  /** Always `false` since 2026-12-28; the shop does not read it. */
  confirmationRequired?: boolean;
}

/** `POST /v1/store/newsletter/confirm`: the link of the confirmation email was used. */
export interface NewsletterConfirmed {
  subscribed: true;
  /** Most of it hidden: `gi***@example.com`. */
  email: string;
}

// --- 31 Withdrawal from the contract ("Vertrag widerrufen") -----------------

/** `POST /v1/store/withdrawals`: the declaration of the public form. No reason is asked for. */
export interface WithdrawalInput {
  name: string;
  /** As the customer wrote it: any text of 1 to 40 characters. */
  orderNumber: string;
  email: string;
  /** Which goods, in the customer's words; left out: not said. */
  items?: string;
  /** The language of the confirmation of receipt. */
  locale?: Locale;
}

/** The `201` of a declaration, the same whether or not an order was found. */
export interface WithdrawalReceived {
  received: true;
  /** The moment of receipt (UTC): the one the confirmation email names. */
  receivedAt: IsoDateTime;
}

/** Body of `POST /v1/store/withdrawals/check`: what the form holds so far. */
export interface WithdrawalCheckInput {
  /** As the customer wrote it ("RF-1084", "rf 1084", "#RF-1084"). */
  orderNumber: string;
  /** Left out: only the order number is looked at. */
  email?: string;
}

/**
 * The hint for the public form (2026-12-28): whether an order has this
 * number and whether the address belongs to it, and nothing else about
 * an order. It decides nothing: every declaration is taken.
 */
export interface WithdrawalCheck {
  orderNumber: "found" | "not_found" | "invalid";
  /** `not_checked`: no address was sent, or no order was found. */
  email: "match" | "no_match" | "not_checked";
}

export type WithdrawalStatus =
  "received" | "accepted" | "rejected" | "completed";

/** Why the shop says there is no right of withdrawal. */
export type WithdrawalRejection =
  | "period_expired"
  | "excluded_goods"
  | "order_not_found"
  | "not_a_consumer_contract"
  | "other";

/** How an accepted withdrawal is settled. */
export type WithdrawalSettlement = "order_cancelled" | "return" | "manual";

/** A day of the shop's calendar, `YYYY-MM-DD`. */
export type IsoDay = string;

/**
 * A declaration as its status page and the order page show it: no email
 * address, no postal address, no amount.
 */
export interface Withdrawal {
  name: string;
  /** The number of the linked order, else the number as the customer wrote it. */
  orderNumber: string;
  items: string | null;
  receivedAt: IsoDateTime;
  status: WithdrawalStatus;
  /** When the shop decided; `null` while `received`. */
  decidedAt: IsoDateTime | null;
  /** Only with `rejected`. */
  reason: WithdrawalRejection | null;
  /** What the shop wrote with its decision, or `null`. */
  note: string | null;
  /** Only once accepted. */
  settlement: WithdrawalSettlement | null;
  /** The return that was opened for the goods, or `null`. */
  return: { returnNumber: string; status: ReturnStatus } | null;
  /** The day by which the goods are to be sent back; `null` unless settled by a return. */
  returnDueOn: IsoDay | null;
  /** Once accepted: the day by which the money goes back. */
  refundDueOn: IsoDay | null;
  completedAt: IsoDateTime | null;
}

/** `GET /v1/store/orders/{orderNumber}/withdrawals`. */
export interface OrderWithdrawals {
  /**
   * A help for the page, not a verdict: a declaration can be sent in any
   * case, and the shop decides whether it holds.
   */
  period: {
    deliveredOn: IsoDay | null;
    /** The last day of the 14 days from delivery; `null` before delivery. */
    endsOn: IsoDay | null;
    /** True until the end of `endsOn` and before delivery; false for a cancelled order. */
    running: boolean;
  };
  /** The declarations of the order, newest first. */
  items: Withdrawal[];
}

/** Body of `POST /v1/store/orders/{orderNumber}/withdrawals`. */
export interface OrderWithdrawalInput {
  /** The customer pressed the button that confirms the withdrawal. */
  confirm: true;
  /** Which goods, in the customer's words; left out: the whole order. */
  items?: string;
  locale?: Locale;
}

/** Its `201`: the list of the `GET`, the new declaration first. */
export interface OrderWithdrawalReceived
  extends WithdrawalReceived, OrderWithdrawals {}

// --- 33 Cookie consent ------------------------------------------------------

/** The kinds of cookies a visitor can allow; `required` is never a choice. */
export type CookieKind = "personalization" | "marketing" | "analytics";

/** A text of the admin: English always, German where it was written. */
export interface CookieText {
  en: string;
  de?: string | null;
}

/** One kind the banner shows, in the words of the admin. */
export interface CookieCategory {
  id: "required" | CookieKind | (string & {});
  /** `true`: shown as on, without a switch. */
  required: boolean;
  title: CookieText;
  description: CookieText;
}

/** What the visitor allowed. `required` is always `true`. */
export type CookieChoices = { required: true } & Record<CookieKind, boolean>;

export type CookieAction = "accept_all" | "decline_all" | "custom";
export type CookieSource = "banner" | "preferences";

/** A recorded decision, as the API answers it. */
export interface CookieDecision {
  consentId: string;
  version: number;
  action: CookieAction;
  choices: CookieChoices;
  decidedAt: IsoDateTime;
  expiresAt: IsoDateTime;
  /** `false`: the choice is old or was made for another version; ask again. */
  valid: boolean;
}

/** `GET /v1/store/cookie-consent`: what the banner asks. */
export interface CookieConsentSettings {
  /** `false`: no banner, required cookies only. */
  enabled: boolean;
  /** A choice kept for another version is asked again. */
  version: number;
  /** How long a choice lasts. */
  renewAfterDays: number;
  /** What to show, in order. A kind the shop does not use is not in the list. */
  categories: CookieCategory[];
  /** With `consentId` in the query: the newest decision under it. */
  consent: CookieDecision | null;
}

/** Body of `POST /v1/store/cookie-consent`: one button of the banner. */
export interface CookieConsentInput {
  action: CookieAction;
  /** Read for `custom` only; a kind that is left out is refused. */
  choices?: Partial<Record<CookieKind, boolean>>;
  /** Left out the first time; afterwards the id of the first answer. */
  consentId?: string;
  source?: CookieSource;
  locale?: Locale;
}

// --- 34 Recording the cart of a visitor -------------------------------------

/** Body of `POST /v1/store/cart/track`: the whole cart of a visitor. */
export interface CartTrackInput {
  /** Made once by the browser, kept with the cart. */
  cartKey: string;
  /** The id of the cookie choice (33). */
  consentId: string;
  /** Empty when the cart was emptied. */
  items: CartItemInput[];
  /** Where the visit came from and the step it reached; since 2026-12-27. */
  visit?: CartVisitFields;
}

/**
 * What the shop knows of the visit a cart belongs to (34). The source is
 * sent only while the cookie choice allows analytics.
 */
export interface CartVisitFields {
  /** The origin of the page the visitor came from; "" when there was none. */
  referrer?: string;
  /** The `utm_…` tags of the address the visit began with. */
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  /** The checkout page was opened with the cart. */
  step?: "checkout";
}

/** Body of `POST /v1/store/cart/visit`: the visit of a customer's cart. */
export interface CartVisitInput extends CartVisitFields {
  /** The id of the cookie choice: the source is kept only when it allows analytics. */
  consentId?: string;
}

// --- 35 Reminder emails of abandoned carts ----------------------------------

/**
 * `recovery` of `GET /v1/store/cart-recovery/{token}`: the cart the
 * button of a reminder email leads back to. It names no person and no
 * address.
 */
export interface CartRecovery {
  /** `ordered`: paid for meanwhile. `empty`: nothing is left in it. */
  status: "ready" | "ordered" | "empty";
  customerType: "registered" | "guest";
  /** A cart of an account that is `ready`: it shows after signing in. */
  signInRequired: boolean;
  /** Only for the cart of a guest that is `ready`; always empty for an account. */
  items: { productId: Id; variantId: Id; quantity: number }[];
}

// --- 36 AI chatbot ------------------------------------------------------------

/**
 * How to reach a person (`chat.support`, `reply.support`): every detail
 * `null` when the shop does not state it.
 */
export interface ChatSupport {
  name: string;
  email: string | null;
  phone: string | null;
  openingDays: string | null;
  openingHours: string | null;
}

/**
 * `chat` of `GET /v1/store/chat`: what the window shows before the first
 * message, in the language asked for. While the assistant is off the
 * answer is `{ enabled: false }` and nothing else.
 */
export type ChatTexts =
  | { enabled: false }
  | {
      enabled: true;
      /** The name of the assistant, for the header; "AI" stands beside it. */
      name: string;
      /** The first bubble of the assistant. Not part of the conversation. */
      welcome: string;
      /** That an AI answers and what happens to the messages: always shown. */
      notice: string;
      /** Up to 6 questions, as buttons that send their text. */
      suggestions: string[];
      limits: { messageLength: number; messagesPerConversation: number };
      support: ChatSupport;
    };

/** A product a reply speaks of, as a card. Prices are cents with VAT. */
export interface ChatProduct {
  productId: Id;
  variantId: Id;
  /** Of the product page, in the language of the reply. */
  slug: string;
  name: string;
  displayName: string;
  brand: string | null;
  packSize: PackSize;
  pricing: {
    currency: string;
    price: Cents;
    regularPrice: Cents;
    onSale: boolean;
    discountPercent: number;
  };
  /** `false`: sold out. */
  canOrder: boolean;
  /** The picture as every product list gives it. */
  image: ApiImage | null;
}

/** What the customer wrote, as the API kept it (trimmed). */
export interface ChatCustomerMessage {
  /** `null`: nothing was kept (a full conversation). */
  id: string | null;
  role: "customer";
  text: string;
  at: IsoDateTime;
}

/** An answer of the assistant. */
export interface ChatReply {
  /** The id for the rating; `null`: not kept, cannot be rated. */
  id: string | null;
  role: "assistant";
  /** `fallback`: the assistant could not answer; the text points to support. */
  kind: "answer" | "fallback";
  /** Plain text with line breaks. Never HTML. */
  text: string;
  /** Up to 4 products the reply speaks of. */
  products: ChatProduct[];
  /** Set when the reply points to customer support. */
  support: ChatSupport | null;
  /** The rating of the customer; `null` on a new reply. */
  helpful: boolean | null;
  at: IsoDateTime;
}

/** Body of `POST /v1/store/chat/messages`. */
export interface ChatMessageInput {
  message: string;
  /** The key of the conversation; left out for the first message. */
  conversation?: string;
  /** The language of the page. */
  locale?: Locale;
}

/** The answer of `POST /v1/store/chat/messages`. */
export interface ChatAnswer {
  conversation: {
    /** Kept in session storage and sent with every later call. */
    key: string;
    messagesLeft: number;
    /** `true`: full; the next message goes without `conversation`. */
    ended: boolean;
    locale: Locale;
  };
  message: ChatCustomerMessage;
  reply: ChatReply;
}

/** `conversation` of `POST /v1/store/chat/history`. */
export interface ChatHistory {
  messagesLeft: number;
  ended: boolean;
  locale: Locale;
  messages: (ChatCustomerMessage | ChatReply)[];
}

/** Body of `POST /v1/store/chat/feedback`. */
export interface ChatFeedbackInput {
  conversation: string;
  /** The `id` of the reply. */
  messageId: string;
  helpful: boolean;
}

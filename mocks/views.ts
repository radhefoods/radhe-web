// Turns the fixture records into the answers of the store API, in the shapes
// of doc/CUSTOMER_WEB_API_DOCUMENTATION.md. The rules (default pack size,
// ordering block, bill, VAT, delivery fee, search) follow the documentation;
// where it leaves a detail open, the choice made here is noted.

import type {
  ApiImage,
  Banner,
  Bill,
  BillLine,
  CartItemInput,
  CartLineIssue,
  Category,
  CategoryDetail,
  CategoryEntry,
  Customer,
  Homepage,
  HomepageBrand,
  HomepageSection,
  HomepageSeeAllTarget,
  LegalDocument,
  LegalSummary,
  ListingView,
  Ordering,
  PackSize,
  PriceView,
  ProductDetail,
  ProductFacets,
  ProductList,
  ProductQuery,
  ProductSummary,
  ProductVariant,
  SearchInfo,
  SearchSuggestions,
  ShopFooter,
  ShopSettings,
  SuggestLimits,
  Totals,
  VatGroup,
  Wishlist,
  WishlistItem,
} from "../src/lib/api/types.ts";
import { banners, type BannerRecord } from "./data/banners.ts";
import type { HomepageSectionRecord } from "./data/homepage.ts";
import {
  baseQuantity,
  categories,
  products,
  type CategoryRecord,
  type PictureRecord,
  type ProductRecord,
  type Translated,
  type VariantRecord,
} from "./data/catalogue.ts";
import { coinsToEarn, redeemOnBill } from "./rewards.ts";
import { marksOf, namedBy, searchCatalogue, termsOf } from "./search.ts";
import {
  REFUSAL_MESSAGES,
  checkDiscount,
  discountView,
  findDiscount,
  minimumGapOf,
  shareOut,
} from "./discounts.ts";
import {
  boxCapacityOf,
  packWeightOf,
  shippingOf,
  singleBoxTiers,
} from "./shipping.ts";
import {
  CONSENT_TYPES,
  LEGAL_SLUGS,
  TIMEZONE,
  db,
  legalDocuments,
  settings,
  shippingMarks,
  type CustomerRecord,
  type LegalRecord,
  type Locale,
} from "./state.ts";

const pick = (value: Translated, locale: Locale): string =>
  value[locale] || value.en;
const pickOrNull = (value: Translated | null, locale: Locale): string | null =>
  value ? pick(value, locale) : null;

const productById = new Map(products.map((p) => [p.id, p]));
const categoryById = new Map(categories.map((c) => [c.id, c]));
/** A pack size and its product, by the size's id (the `variantId`). */
const variantById = new Map(
  products.flatMap((p) =>
    p.variants.map((v) => [v.id, { product: p, variant: v }] as const),
  ),
);

export function findProduct(id: string): ProductRecord | undefined {
  return productById.get(id);
}

export function findVariant(
  variantId: string,
): { product: ProductRecord; variant: VariantRecord } | undefined {
  return variantById.get(variantId);
}

// --- Settings and legal texts -----------------------------------------------

export function freeDeliveryFrom(): number | null {
  const free = settings.deliveryFee.tiers
    .filter((tier) => tier.fee === 0)
    .map((tier) => tier.minOrderValue);
  return free.length ? Math.min(...free) : null;
}

export function settingsView(): ShopSettings {
  const rules = settings.shipping;
  const boxBased = rules.enabled;
  return {
    currency: "EUR",
    timezone: TIMEZONE,
    // Under the box rules: what they mean for an order of one box.
    deliveryFee: boxBased
      ? {
          tiers: singleBoxTiers(rules),
          freeFrom: rules.freeThresholdPerBox,
        }
      : {
          tiers: [...settings.deliveryFee.tiers].sort(
            (a, b) => a.minOrderValue - b.minOrderValue,
          ),
          freeFrom: freeDeliveryFrom(),
        },
    // Delivery by the box; the rule fields are `null` while it is off.
    shipping: {
      boxBased,
      countries: [...rules.countries],
      freeThresholdPerBox: boxBased ? rules.freeThresholdPerBox : null,
      maxBoxWeight: boxBased ? rules.maxBoxWeight : null,
      boxCapacity: boxBased ? boxCapacityOf(rules) : null,
      feeTiers: boxBased ? rules.feeTiers.map((tier) => ({ ...tier })) : null,
    },
    delivery: { estimate: { ...settings.delivery.estimate } },
    returns: {
      windowDays: settings.returns.windowDays,
      issueWindowDays: settings.returns.issueWindowDays,
    },
    // Whether a customer can ask to be told when a pack size is back (26).
    stockAlerts: { enabled: settings.stockAlerts.enabled },
    // Whether the footer takes newsletter sign-ups (29).
    newsletter: { enabled: settings.newsletter.enabled },
    // The heading and the words of the box for marketing emails (29).
    marketingConsent: {
      version: settings.marketingConsent.version,
      label: { ...settings.marketingConsent.label },
      text: { ...settings.marketingConsent.text },
    },
    // What the footer says about the company (footer.md 4); an API older
    // than 2026-12-20 answers none.
    ...(settings.footer.answered ? { footer: footerView() } : {}),
  };
}

/**
 * The `footer` of the settings (footer.md 4): the company as it is kept,
 * the opening times in both languages (German falls back to English), and
 * the links that are switched on, in display order, without their switch.
 */
function footerView(): ShopFooter {
  const { company, openingDays, openingHours, socialLinks } = settings.footer;
  const both = (text: { en: string; de?: string | null } | null) =>
    text ? { en: text.en, de: text.de || text.en } : null;
  return {
    company: { ...company, addressLines: [...company.addressLines] },
    openingDays: both(openingDays),
    openingHours: both(openingHours),
    socialLinks: socialLinks
      .filter((link) => link.isActive)
      .map(({ network, url }) => ({ network, url })),
  };
}

/** As the API localizes: this language, else English, else German. */
const localized = (
  text: { en?: string; de?: string } | undefined,
  locale: Locale,
): string | null => text?.[locale] || text?.en || text?.de || null;

export function legalSummary(
  record: LegalRecord,
  locale: Locale,
): LegalSummary {
  const slugs = LEGAL_SLUGS[record.type];
  return {
    type: record.type,
    version: record.version,
    title: localized(record.title, locale) ?? record.title.en,
    publishedAt: record.publishedAt,
    slug: slugs[locale],
    slugs: { ...slugs },
    requiresConsent: (CONSENT_TYPES as readonly string[]).includes(record.type),
  };
}

/** Every page with a published version, in the order of the types. */
export function legalList(locale: Locale): { items: LegalSummary[] } {
  return {
    items: legalDocuments
      .filter((record) => record.published)
      .map((record) => legalSummary(record, locale)),
  };
}

/**
 * One page by its type (`terms`) or by its address in either language
 * (`agb`); `null` when the key names no page or the page is not published.
 */
export function legalDocument(
  key: string,
  locale: Locale,
  version?: number,
): LegalDocument | null {
  const record = legalDocuments.find(
    (d) =>
      d.type === key ||
      LEGAL_SLUGS[d.type].en === key ||
      LEGAL_SLUGS[d.type].de === key,
  );
  if (!record?.published) return null;
  // `?version=N` (since 2026-12-26): an earlier published version, the
  // text as it was. The mock keeps the text of the current version only
  // and answers it for every earlier number, a day apart from the next;
  // a number that was never published is no page.
  if (version !== undefined && (version < 1 || version > record.version)) {
    return null;
  }
  const shown = version ?? record.version;
  const isCurrent = shown === record.version;
  const dayOf = (number: number) =>
    new Date(
      Date.parse(record.publishedAt) - (record.version - number) * 86_400_000,
    ).toISOString();
  const summary = {
    ...legalSummary(record, locale),
    version: shown,
    publishedAt: dayOf(shown),
  };
  return {
    ...summary,
    isCurrent,
    validFrom: dayOf(shown),
    validUntil: isCurrent ? null : dayOf(shown + 1),
    // The text in the language asked for, else in the other one.
    content: localized(record.content, locale) ?? "",
    contentLanguage: record.content[locale]
      ? locale
      : record.content.en
        ? "en"
        : "de",
    seo: {
      title: localized(record.seo?.title, locale) ?? summary.title,
      description: localized(record.seo?.description, locale),
    },
  };
}

// --- Pack sizes -------------------------------------------------------------

type PackUnit = VariantRecord["packUnit"];

const UNIT_LABEL: Record<Locale, Record<PackUnit, string>> = {
  en: { g: "g", kg: "kg", ml: "ml", l: "l", pcs: "pcs" },
  de: { g: "g", kg: "kg", ml: "ml", l: "l", pcs: "Stk." },
};

/** A pack size with its localized label ("0,5 kg", "6 Stk."). */
export function packSizeOf(
  value: number,
  unit: PackUnit,
  locale: Locale,
): PackSize {
  const number = new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-GB", {
    maximumFractionDigits: 3,
  }).format(value);
  return { value, unit, label: `${number} ${UNIT_LABEL[locale][unit]}` };
}

export function packSize(v: VariantRecord, locale: Locale): PackSize {
  return packSizeOf(v.packValue, v.packUnit, locale);
}

/** The URL part of a pack (doc 7.1): `1kg`, `1-5kg`, `6pcs`, `6stk` in German. */
function packSlug(v: VariantRecord, locale: Locale): string {
  const unit = v.packUnit === "pcs" && locale === "de" ? "stk" : v.packUnit;
  return `${String(v.packValue).replace(".", "-")}${unit}`;
}

/** The URL of a pack size: the base slug of the product plus the pack. */
export function variantSlug(
  p: ProductRecord,
  v: VariantRecord,
  locale: Locale,
): string {
  return `${pick(p.slug, locale)}-${packSlug(v, locale)}`;
}

/** "Basmati Rice (1 kg)": the name of the product with the pack label. */
export function displayNameOf(
  p: ProductRecord,
  v: VariantRecord,
  locale: Locale,
): string {
  return `${pick(p.name, locale)} (${packSize(v, locale).label})`;
}

export function enabledVariants(p: ProductRecord): VariantRecord[] {
  return p.variants.filter((v) => v.isEnabled);
}

/**
 * The size that stands for the product (doc 7): the smallest enabled size
 * whose stock covers the smallest order, else the smallest enabled one,
 * else the smallest. Never the cheapest.
 */
export function defaultVariant(p: ProductRecord): VariantRecord {
  const enabled = enabledVariants(p);
  return (
    enabled.find((v) => v.stock >= p.minQuantity) ?? enabled[0] ?? p.variants[0]
  );
}

/**
 * What the customer pays (automatic-discounts.md 2): the regular price, a
 * lower sale price, or a lower price of an automatic discount; the lowest
 * of them, never one on top of the other.
 */
function effectivePrice(v: VariantRecord): number {
  return Math.min(
    v.regularPrice,
    v.salePrice ?? v.regularPrice,
    v.automatic?.price ?? v.regularPrice,
  );
}

/** The automatic discount gives the price: it is below the others. */
const automaticGivesPrice = (v: VariantRecord): boolean =>
  v.automatic !== null &&
  v.automatic.price < Math.min(v.regularPrice, v.salePrice ?? v.regularPrice);

/**
 * Not part of the real API: the admin puts a brand or a category (with the
 * categories under it) on an automatic discount, or takes every automatic
 * discount away. The price of the rule is the percentage off the regular
 * price, rounded down to the cent; an excluded pack size keeps its price.
 * `priorPrices` says, by pack size, the lowest price of the 30 days before;
 * without one it is the regular price. Returns the pack sizes it reached.
 */
export function setAutomaticDiscount(
  rule: {
    percent: number;
    brand?: string;
    categorySlug?: string;
    exclude?: string[];
    priorPrices?: Record<string, number>;
  } | null,
): string[] {
  for (const { variant } of variantById.values()) variant.automatic = null;
  if (!rule) return [];
  const category = rule.categorySlug
    ? categoryBySlug(rule.categorySlug)
    : undefined;
  const within = category ? new Set(descendantIds(category.id)) : null;
  const reached: string[] = [];
  for (const { product, variant } of variantById.values()) {
    if (rule.brand !== undefined && product.brand !== rule.brand) continue;
    if (rule.categorySlug !== undefined && !within?.has(product.categoryId)) {
      continue;
    }
    if (rule.exclude?.includes(variant.id)) continue;
    variant.automatic = {
      price: Math.floor((variant.regularPrice * (100 - rule.percent)) / 100),
      priorPrice: rule.priorPrices?.[variant.id] ?? variant.regularPrice,
    };
    reached.push(variant.id);
  }
  return reached;
}

/** VAT inside a gross amount: `round(gross × rate / (10000 + rate))`. */
export function vatOf(gross: number, vatRate: number): number {
  return Math.round((gross * vatRate) / (10_000 + vatRate));
}

function priceView(p: ProductRecord, v: VariantRecord): PriceView {
  const price = effectivePrice(v);
  const onSale = price < v.regularPrice;
  // The price per kilogram, litre or piece (German price-indication rule).
  const per =
    v.packUnit === "g" || v.packUnit === "kg"
      ? "kg"
      : v.packUnit === "ml" || v.packUnit === "l"
        ? "l"
        : "pcs";
  const amountInBase =
    v.packUnit === "g" || v.packUnit === "ml"
      ? v.packValue / 1000
      : v.packValue;
  return {
    currency: "EUR",
    price,
    regularPrice: v.regularPrice,
    salePrice: onSale ? price : null,
    onSale,
    discountPercent: onSale
      ? Math.floor(((v.regularPrice - price) * 100) / v.regularPrice)
      : 0,
    discountAmount: v.regularPrice - price,
    // Kept for automatic discounts only; a sale price typed on the size
    // is the admin's own statement (automatic-discounts.md 4).
    lowestPriorPrice: automaticGivesPrice(v) ? v.automatic!.priorPrice : null,
    vatIncluded: true,
    vatRate: p.vatRate,
    vatPercent: p.vatRate / 100,
    vatAmount: vatOf(price, p.vatRate),
    basePrice: { amount: Math.round(price / amountInBase), per },
  };
}

/**
 * Whether a pack size can be ordered right now (doc 7.1): the product and
 * the size are switched on, and the stock of the size covers the smallest
 * order. `maxQuantity` is the product's limit per order capped by the size's
 * stock, 0 when sold out. Nothing is reserved before a payment, so
 * `remaining` is what everyone sees.
 */
export function orderingOf(p: ProductRecord, v: VariantRecord): Ordering {
  const remaining = v.stock;
  const cap =
    p.maxQuantity === null ? remaining : Math.min(p.maxQuantity, remaining);
  if (!p.isAvailable || !v.isEnabled) {
    return {
      canOrder: false,
      reason: "product_unavailable",
      minQuantity: p.minQuantity,
      maxQuantity: cap,
      remaining,
    };
  }
  if (remaining < p.minQuantity) {
    return {
      canOrder: false,
      reason: "sold_out",
      minQuantity: p.minQuantity,
      maxQuantity: 0,
      remaining,
    };
  }
  return {
    canOrder: true,
    reason: null,
    minQuantity: p.minQuantity,
    maxQuantity: cap,
    remaining,
  };
}

// --- Products ---------------------------------------------------------------

/** The address of the mock itself, for the placeholder pictures. */
let mediaBase = "http://localhost:3000";
/** Where the pictures of the mock live: the mock itself. */
export function getMediaBase(): string {
  return mediaBase;
}
export function setMediaBase(url: string): void {
  mediaBase = url;
}

// A picture belongs to one pack size (doc VARIANT_IMAGES): `image` and
// `images` of an entry are those of the size it shows, every entry of
// `variants` carries its own, and a size without pictures answers `null`
// and `[]`, never the picture of another size.

/** The address of a picture of the mock in one of its three widths. */
function pictureUrl(pictureId: string, size: string): string {
  return `${mediaBase}/media/products/${pictureId}/${size}.svg`;
}

/**
 * The picture of an order line (doc 9.2): the small main picture of the
 * pack size that was ordered, `null` when it has none.
 */
export function variantImageUrl(variantId: string): string | null {
  const main = findVariant(variantId)?.variant.pictures[0];
  return main ? pictureUrl(main.id, "small") : null;
}

/**
 * A picture as the shop is told about it. Without a description of its
 * own it is described by what it shows: "Basmati Rice (5 kg)".
 */
function imageView(
  p: ProductRecord,
  v: VariantRecord,
  picture: PictureRecord,
  locale: Locale,
): ApiImage {
  return {
    id: picture.id,
    alt: picture.alt ? pick(picture.alt, locale) : displayNameOf(p, v, locale),
    isPrimary: picture === v.pictures[0],
    url: pictureUrl(picture.id, "large"),
    sizes: {
      small: { url: pictureUrl(picture.id, "small"), width: 320, height: 320 },
      medium: {
        url: pictureUrl(picture.id, "medium"),
        width: 800,
        height: 800,
      },
      large: {
        url: pictureUrl(picture.id, "large"),
        width: 1600,
        height: 1600,
      },
    },
  };
}

/** The main picture of a pack size, or `null`: the shop's placeholder. */
function mainImage(
  p: ProductRecord,
  v: VariantRecord,
  locale: Locale,
): ApiImage | null {
  const main = v.pictures[0];
  return main ? imageView(p, v, main, locale) : null;
}

/** The gallery of a pack size, the main picture first. */
function galleryOf(
  p: ProductRecord,
  v: VariantRecord,
  locale: Locale,
): ApiImage[] {
  return v.pictures.map((picture) => imageView(p, v, picture, locale));
}

function variantView(
  p: ProductRecord,
  v: VariantRecord,
  locale: Locale,
  selected: VariantRecord,
  withOrdering: boolean,
): ProductVariant {
  return {
    id: v.id,
    sku: v.sku,
    slug: variantSlug(p, v, locale),
    packSize: packSize(v, locale),
    displayName: displayNameOf(p, v, locale),
    pricing: priceView(p, v),
    ordering: withOrdering ? orderingOf(p, v) : null,
    isDefault: v.id === defaultVariant(p).id,
    isSelected: v.id === selected.id,
    image: mainImage(p, v, locale),
  };
}

/**
 * The list entry of a product (doc 7): the product shown as one of its pack
 * sizes, the default one unless another is asked for.
 */
export function productSummary(
  p: ProductRecord,
  locale: Locale,
  options: { selected?: VariantRecord; withOrdering?: boolean } = {},
): ProductSummary {
  const selected = options.selected ?? defaultVariant(p);
  const withOrdering = options.withOrdering ?? true;
  const category = categoryById.get(p.categoryId);
  const variants = enabledVariants(p).map((v) =>
    variantView(p, v, locale, selected, withOrdering),
  );
  return {
    id: p.id,
    variantId: selected.id,
    sku: selected.sku,
    slug: variantSlug(p, selected, locale),
    name: pick(p.name, locale),
    displayName: displayNameOf(p, selected, locale),
    subtitle: pickOrNull(p.subtitle, locale),
    shortDescription: pickOrNull(p.shortDescription, locale),
    brand: p.brand,
    category: category
      ? {
          id: category.id,
          slug: pick(category.slug, locale),
          name: pick(category.name, locale),
        }
      : null,
    packSize: packSize(selected, locale),
    pricing: priceView(p, selected),
    isAvailable: p.isAvailable,
    isFeatured: p.isFeatured,
    quantity: { min: p.minQuantity, max: p.maxQuantity },
    ordering: withOrdering ? orderingOf(p, selected) : null,
    storageType: p.storageType,
    tags: p.tags,
    image: mainImage(p, selected, locale),
    variants,
    variantCount: variants.length,
  };
}

function ancestorsOf(category: CategoryRecord): CategoryRecord[] {
  const chain: CategoryRecord[] = [category];
  let parent = category.parentId ? categoryById.get(category.parentId) : null;
  while (parent) {
    chain.unshift(parent);
    parent = parent.parentId ? categoryById.get(parent.parentId) : null;
  }
  return chain;
}

function breadcrumbsOf(category: CategoryRecord | undefined, locale: Locale) {
  if (!category) return [];
  return ancestorsOf(category).map((c) => ({
    id: c.id,
    slug: pick(c.slug, locale),
    name: pick(c.name, locale),
  }));
}

/** The product page, opened on one pack size (doc 7). */
export function productDetail(
  p: ProductRecord,
  v: VariantRecord,
  locale: Locale,
): ProductDetail {
  const summary = productSummary(p, locale, { selected: v });
  return {
    ...summary,
    slugs: { en: variantSlug(p, v, "en"), de: variantSlug(p, v, "de") },
    gtin: v.gtin,
    description: pickOrNull(p.description, locale),
    highlights: p.highlights.map((h) => pick(h, locale)),
    uses: p.uses.map((u) => pick(u, locale)),
    images: galleryOf(p, v, locale),
    // Every size with its own gallery, so that the page changes the
    // pictures with the size without asking again.
    variants: enabledVariants(p).map((size) => ({
      ...variantView(p, size, locale, v, true),
      images: galleryOf(p, size, locale),
    })),
    breadcrumbs: breadcrumbsOf(categoryById.get(p.categoryId), locale),
    food: {
      ingredients: pickOrNull(p.food.ingredients, locale),
      allergens: pickOrNull(p.food.allergens, locale),
      nutrition: pickOrNull(p.food.nutrition, locale),
      storageInstructions: pickOrNull(p.food.storageInstructions, locale),
      origin: pickOrNull(p.food.origin, locale),
      manufacturer: p.food.manufacturer,
    },
    seo: {
      title: summary.displayName,
      description: pickOrNull(p.shortDescription, locale),
    },
    publishedAt: p.publishedAt,
    updatedAt: p.updatedAt,
  };
}

/**
 * The product and the pack size a URL names (doc 7): the URL of a size in
 * either language, or the base slug of the product, which selects the default
 * size. The URL of a disabled size answers nothing, like the API's 404.
 */
export function productBySlug(
  slug: string,
): { product: ProductRecord; variant: VariantRecord } | undefined {
  for (const product of products) {
    for (const variant of product.variants) {
      if (
        variantSlug(product, variant, "en") === slug ||
        variantSlug(product, variant, "de") === slug
      ) {
        return variant.isEnabled ? { product, variant } : undefined;
      }
    }
    if (product.slug.en === slug || product.slug.de === slug) {
      return { product, variant: defaultVariant(product) };
    }
  }
  return undefined;
}

// --- Categories -------------------------------------------------------------

function descendantIds(id: string): string[] {
  const children = categories.filter((c) => c.parentId === id);
  return [id, ...children.flatMap((c) => descendantIds(c.id))];
}

function categoryView(record: CategoryRecord, locale: Locale): Category {
  const ids = new Set(descendantIds(record.id));
  const name = pick(record.name, locale);
  const tagline = pickOrNull(record.tagline, locale);
  return {
    id: record.id,
    slug: pick(record.slug, locale),
    slugs: { en: record.slug.en, de: record.slug.de },
    name,
    tagline,
    description: pickOrNull(record.description, locale),
    parentId: record.parentId,
    level: ancestorsOf(record).length as 1 | 2 | 3,
    listingView: record.listingView,
    image: categoryImageView(record, locale),
    productCount: products.filter((p) => ids.has(p.categoryId)).length,
    seo: { title: name, description: tagline },
    children: categories
      .filter((c) => c.parentId === record.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((c) => categoryView(c, locale)),
  };
}

/** The widths of a category picture, 4:3 like a photograph of the shelf. */
const CATEGORY_WIDTHS = { small: 320, medium: 800, large: 1600 } as const;

function categoryImageView(
  record: CategoryRecord,
  locale: Locale,
): ApiImage | null {
  if (record.tint === null) return null;
  const size = (name: keyof typeof CATEGORY_WIDTHS) => ({
    url: `${mediaBase}/media/categories/${record.id}/${name}.svg`,
    width: CATEGORY_WIDTHS[name],
    height: (CATEGORY_WIDTHS[name] * 3) / 4,
  });
  return {
    id: `${record.id.slice(0, 20)}0img`,
    alt: pick(record.name, locale),
    isPrimary: true,
    url: size("large").url,
    sizes: {
      small: size("small"),
      medium: size("medium"),
      large: size("large"),
    },
  };
}

/** The placeholder picture of a category in one of its widths, or `null`. */
export function categorySvg(categoryId: string, file: string): string | null {
  const record = categories.find((c) => c.id === categoryId);
  const name = file.replace(/\.svg$/, "") as keyof typeof CATEGORY_WIDTHS;
  if (!record || record.tint === null || !(name in CATEGORY_WIDTHS)) {
    return null;
  }
  const width = CATEGORY_WIDTHS[name];
  const height = (width * 3) / 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 400 300"><rect width="400" height="300" fill="${record.tint}"/><circle cx="200" cy="140" r="80" fill="#ffffff" fill-opacity="0.55"/><text x="200" y="158" font-family="Georgia, serif" font-size="52" text-anchor="middle" fill="#020E43" fill-opacity="0.7">${record.name.en}</text><text x="200" y="272" font-family="Arial, sans-serif" font-size="16" text-anchor="middle" fill="#020E43" fill-opacity="0.5">mock picture</text></svg>`;
}

export function categoryTree(locale: Locale): { items: Category[] } {
  return {
    items: categories
      .filter((c) => c.parentId === null)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((c) => categoryView(c, locale)),
  };
}

export function categoryBySlug(slug: string): CategoryRecord | undefined {
  return categories.find((c) => c.slug.en === slug || c.slug.de === slug);
}

export function categoryDetail(
  record: CategoryRecord,
  locale: Locale,
): CategoryDetail {
  return {
    ...categoryView(record, locale),
    // The text of the language asked for, or none: never the other one.
    richDescription: record.richDescription?.[locale] ?? null,
    breadcrumbs: breadcrumbsOf(record, locale),
  };
}

// --- Product listing --------------------------------------------------------

/** The value of the `packSize` parameter for a size: `500g`, `1kg`. */
const PACK_KEY = (v: VariantRecord): string => `${v.packValue}${v.packUnit}`;

const isOnSale = (p: ProductRecord, v: VariantRecord) => priceView(p, v).onSale;
const isOrderable = (p: ProductRecord, v: VariantRecord) =>
  orderingOf(p, v).canOrder;

/** The filters of a list, without its paging and sorting. */
type Filters = Omit<ProductQuery, "sort" | "page" | "limit">;
/** A facet is counted without its own filter: the one to leave out. */
type Skipped =
  | "tag"
  | "brand"
  | "storageType"
  | "packSize"
  | "onSale"
  | "orderable"
  | "price";

/**
 * Every product that passes the filters, in catalogue order (doc 7). A size
 * filter matches when one enabled size matches; the offer and the ordering
 * filters when some enabled size is reduced or can be ordered; the price
 * filters use the default size.
 */
function filterRecords(
  query: Filters,
  locale: Locale,
  skip: Skipped | null = null,
): ProductRecord[] | { error: "CATEGORY_NOT_FOUND" } {
  let list = [...products];
  const on = (key: Skipped) => key !== skip;

  if (query.category) {
    const category = categoryBySlug(query.category);
    if (!category) return { error: "CATEGORY_NOT_FOUND" };
    const ids = new Set(descendantIds(category.id));
    list = list.filter((p) => ids.has(p.categoryId));
  }
  if (query.q) {
    // The search decides which products are listed (doc 28).
    const found = new Set(searchCatalogue(query.q).found.map(({ p }) => p.id));
    list = list.filter((p) => found.has(p.id));
  }
  // The values of one parameter are "any of them"; parameters narrow down.
  if (on("tag") && query.tag?.length) {
    const tags = query.tag;
    list = list.filter((p) => tags.some((tag) => p.tags.includes(tag)));
  }
  if (on("brand") && query.brand?.length) {
    const brands = query.brand;
    list = list.filter((p) => p.brand !== null && brands.includes(p.brand));
  }
  if (on("storageType") && query.storageType?.length) {
    const types = query.storageType;
    list = list.filter((p) => types.includes(p.storageType));
  }
  if (on("packSize") && query.packSize?.length) {
    const sizes = query.packSize;
    list = list.filter((p) =>
      enabledVariants(p).some((v) => sizes.includes(PACK_KEY(v))),
    );
  }
  if (on("onSale") && query.onSale !== undefined) {
    list = list.filter(
      (p) => enabledVariants(p).some((v) => isOnSale(p, v)) === query.onSale,
    );
  }
  if (query.available !== undefined) {
    list = list.filter((p) => p.isAvailable === query.available);
  }
  if (on("orderable") && query.orderable !== undefined) {
    list = list.filter(
      (p) =>
        enabledVariants(p).some((v) => isOrderable(p, v)) === query.orderable,
    );
  }
  if (query.featured !== undefined) {
    list = list.filter((p) => p.isFeatured === query.featured);
  }
  if (on("price") && query.minPrice !== undefined) {
    list = list.filter(
      (p) => effectivePrice(defaultVariant(p)) >= query.minPrice!,
    );
  }
  if (on("price") && query.maxPrice !== undefined) {
    list = list.filter(
      (p) => effectivePrice(defaultVariant(p)) <= query.maxPrice!,
    );
  }
  return list;
}

/**
 * The size a list entry shows: the default size, or, with a pack-size
 * filter, the smallest enabled size that was asked for.
 */
function shownVariant(p: ProductRecord, query: Filters): VariantRecord {
  if (query.packSize?.length) {
    const sizes = query.packSize;
    const match = enabledVariants(p).find((v) => sizes.includes(PACK_KEY(v)));
    if (match) return match;
  }
  return defaultVariant(p);
}

/**
 * The rank of every category in the display order of the tree: a main
 * category, then its sub-categories in their order, then the next main
 * category (doc PRODUCT_DISPLAY_ORDER, section 3).
 */
const categoryRank = new Map<string, number>();
(function rank(parentId: string | null): void {
  for (const c of categories
    .filter((c) => c.parentId === parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder)) {
    categoryRank.set(c.id, categoryRank.size);
    rank(c.id);
  }
})(null);

/** The view of a list: the one asked for, else the category's, else one card per product. */
function viewOf(query: ProductQuery): ListingView {
  if (query.view) return query.view;
  const category = query.category ? categoryBySlug(query.category) : undefined;
  return category?.listingView ?? "product";
}

/**
 * The sizes of a product that pass the filters that concern a size (doc
 * PRODUCT_DISPLAY_ORDER, section 7): the asked pack sizes, the offer and
 * the ordering state, and the price of the size itself. Smallest first.
 */
function passingVariants(p: ProductRecord, query: Filters): VariantRecord[] {
  return enabledVariants(p).filter(
    (v) =>
      (!query.packSize?.length || query.packSize.includes(PACK_KEY(v))) &&
      (query.onSale === undefined || isOnSale(p, v) === query.onSale) &&
      (query.orderable === undefined ||
        isOrderable(p, v) === query.orderable) &&
      (query.minPrice === undefined || effectivePrice(v) >= query.minPrice) &&
      (query.maxPrice === undefined || effectivePrice(v) <= query.maxPrice),
  );
}

/** One entry of a list: a product shown as one of its sizes. */
interface Entry {
  p: ProductRecord;
  v: VariantRecord;
}

/**
 * The product list in one of the three views (doc 7 and
 * PRODUCT_DISPLAY_ORDER): one entry per product, or one per pack size, the
 * sizes of a product together or in rounds of ascending size. The
 * recommended order is the admin's: the categories in display order, within
 * a category the positions, among equals the newest first. `name` and
 * `newest` keep the grouping and the rounds; the price and discount orders
 * sort the entries one by one (by the default size in the `product` view).
 */
export function listProducts(
  query: ProductQuery,
  locale: Locale,
): ProductList | { error: "CATEGORY_NOT_FOUND" } {
  const view = viewOf(query);
  // In the pack-size views the price filters hold per size, below.
  const records = filterRecords(
    query,
    locale,
    view === "product" ? null : "price",
  );
  if ("error" in records) return records;
  const list = [...records];

  const rankOf = (p: ProductRecord) =>
    categoryRank.get(p.categoryId) ?? Number.MAX_SAFE_INTEGER;
  const newest = (a: ProductRecord, b: ProductRecord) =>
    b.publishedAt.localeCompare(a.publishedAt);
  const byProduct: Record<
    string,
    (a: ProductRecord, b: ProductRecord) => number
  > = {
    recommended: (a, b) =>
      rankOf(a) - rankOf(b) || a.sortOrder - b.sortOrder || newest(a, b),
    newest,
    name: (a, b) =>
      pick(a.name, locale).localeCompare(pick(b.name, locale), locale),
  };
  const sort = query.sort ?? "recommended";
  list.sort(byProduct[sort] ?? byProduct.recommended);

  // A search without a sorting of the customer's: the best answer first,
  // among equals the products that offer the pack size the search names
  // (doc 28.2). Such a product is shown as that size, and in the pack-size
  // views only as that size; a `packSize` filter decides instead.
  const search = query.q ? searchCatalogue(query.q) : null;
  const named = query.packSize?.length ? null : (search?.info.packSize ?? null);
  const offers = (p: ProductRecord) =>
    named !== null && enabledVariants(p).some((v) => PACK_KEY(v) === named.key);
  const sized = (p: ProductRecord): ProductQuery =>
    named !== null && offers(p) ? { ...query, packSize: [named.key] } : query;
  if (search && ["recommended", "relevance"].includes(sort)) {
    const rank = new Map(search.found.map(({ p, rank }) => [p.id, rank]));
    list.sort(
      (a, b) =>
        (rank.get(a.id) ?? 9) - (rank.get(b.id) ?? 9) ||
        Number(offers(b)) - Number(offers(a)),
    );
  }

  let entries: Entry[];
  if (view === "product") {
    entries = list.map((p) => ({ p, v: shownVariant(p, sized(p)) }));
  } else {
    const products = list
      .map((p) => ({ p, sizes: passingVariants(p, sized(p)) }))
      .filter(({ sizes }) => sizes.length > 0);
    if (view === "variants_by_product") {
      entries = products.flatMap(({ p, sizes }) =>
        sizes.map((v) => ({ p, v })),
      );
    } else {
      // Rounds: the smallest size of every product, then the second size
      // of every product that has one, and so on.
      entries = [];
      const rounds = Math.max(0, ...products.map(({ sizes }) => sizes.length));
      for (let round = 0; round < rounds; round += 1) {
        for (const { p, sizes } of products) {
          const v = sizes[round];
          if (v) entries.push({ p, v });
        }
      }
    }
  }

  const priced = (e: Entry) => (view === "product" ? defaultVariant(e.p) : e.v);
  const price = (e: Entry) => effectivePrice(priced(e));
  const discount = (e: Entry) => priceView(e.p, priced(e)).discountPercent;
  const byEntry: Record<string, (a: Entry, b: Entry) => number> = {
    price_asc: (a, b) => price(a) - price(b),
    price_desc: (a, b) => price(b) - price(a),
    discount: (a, b) => discount(b) - discount(a),
  };
  // A stable sort: equals keep the order of the products above.
  if (byEntry[sort]) entries.sort(byEntry[sort]);

  const page = query.page ?? 1;
  const limit = query.limit ?? 24;
  const total = entries.length;
  return {
    items: entries
      .slice((page - 1) * limit, page * limit)
      .map(({ p, v }) => productSummary(p, locale, { selected: v })),
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    view,
    ...(search ? { search: searchInfoOf(search.info, locale) } : {}),
  };
}

/** `search` of an answer, the pack size labelled in the language asked. */
function searchInfoOf(info: SearchInfo, locale: Locale): SearchInfo {
  if (!info.packSize) return info;
  const [, value, unit] = /^([\d.]+)(\D+)$/.exec(info.packSize.key) ?? [];
  const number = locale === "de" ? value.replace(".", ",") : value;
  const label = unit === "pcs" && locale === "de" ? "Stk." : unit;
  return {
    ...info,
    packSize: { ...info.packSize, label: `${number} ${label}` },
  };
}

/**
 * What the search field shows while the customer types (doc 28.1): each
 * kind at most as many as asked, and none where nothing is relevant.
 */
export function suggestSearch(
  q: string,
  locale: Locale,
  limits: SuggestLimits,
): SearchSuggestions {
  const { items, total, search } = listProducts(
    { q, view: "product", limit: Math.max(1, limits.limit) },
    locale,
  ) as ProductList;
  const { found, words } = searchCatalogue(q);
  const records = found.map(({ p }) => p);
  // A large share of the products found: half of them, and not one alone.
  const share = (count: number) => count >= 2 && count * 2 >= records.length;

  const names = records.flatMap((p) => [pick(p.name, locale), ...p.keywords]);
  const inCategory = countBy(records, (p) => [p.categoryId]);
  const suggestedCategories = categories
    .map((record) => ({
      record,
      name: pick(record.name, locale),
      matchCount: inCategory.find((e) => e.value === record.id)?.count ?? 0,
    }))
    .map((entry) => ({ ...entry, named: namedBy(entry.name, words) }))
    .filter(
      (entry) =>
        entry.named || (entry.matchCount > 0 && share(entry.matchCount)),
    )
    .sort(
      (a, b) =>
        Number(b.named) - Number(a.named) || b.matchCount - a.matchCount,
    )
    .slice(0, limits.categories)
    .map(({ record, name, matchCount }) => {
      const parent = record.parentId
        ? categories.find((c) => c.id === record.parentId)
        : undefined;
      const ids = new Set(descendantIds(record.id));
      return {
        id: record.id,
        slug: pick(record.slug, locale),
        name,
        parent: parent
          ? {
              id: parent.id,
              slug: pick(parent.slug, locale),
              name: pick(parent.name, locale),
            }
          : null,
        level: ancestorsOf(record).length,
        productCount: products.filter((p) => ids.has(p.categoryId)).length,
        matchCount,
        highlight: marksOf(name, words),
      };
    });

  const carried = countBy(records, (p) => (p.brand ? [p.brand] : [])).map(
    (entry) => ({ ...entry, named: namedBy(entry.value, words) }),
  );
  const anyNamed = carried.some((entry) => entry.named);
  const suggestedBrands = carried
    .filter((entry) => entry.named || (!anyNamed && share(entry.count)))
    .sort((a, b) => Number(b.named) - Number(a.named) || b.count - a.count)
    .slice(0, limits.brands)
    .map(({ value, count }) => ({
      name: value,
      productCount: count,
      highlight: marksOf(value, words),
    }));

  return {
    search: search!,
    terms: found.length > 0 ? termsOf(names, words, q, limits.terms) : [],
    categories: suggestedCategories,
    brands: suggestedBrands,
    products: {
      items: (limits.limit > 0 ? items : []).map((item) => ({
        ...item,
        highlight: {
          name: marksOf(item.name, words),
          brand: item.brand ? marksOf(item.brand, words) : [],
        },
      })),
      total,
    },
  };
}

/** Fixed price bands in cents, both ends inclusive; the last one is open. */
const PRICE_BANDS: [number, number | null][] = [
  [0, 199],
  [200, 499],
  [500, 999],
  [1000, 1999],
  [2000, 4999],
  [5000, null],
];
const UNIT_RANK: Record<PackUnit, number> = {
  g: 0,
  kg: 0,
  ml: 1,
  l: 1,
  pcs: 2,
};

/** Counts per value over the products, most first. */
function countBy<T extends string>(
  list: ProductRecord[],
  valuesOf: (p: ProductRecord) => T[],
): { value: T; count: number }[] {
  const counts = new Map<T, number>();
  for (const p of list) {
    for (const value of valuesOf(p)) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/**
 * The counts behind the filters (doc `GET /v1/store/products/facets`): each
 * facet without its own filter and with all the others, so a count is what
 * the list would show with that value chosen. A product counts once, except
 * in `packSizes`, where each of its enabled sizes counts; the price facets
 * use the default size, like the price filter.
 */
export function productFacets(
  query: Filters,
  locale: Locale,
): ProductFacets | { error: "CATEGORY_NOT_FOUND" } {
  const all = filterRecords(query, locale);
  if ("error" in all) return all;
  const without = (skip: Skipped): ProductRecord[] => {
    const records = filterRecords(query, locale, skip);
    return "error" in records ? [] : records;
  };
  const flag = (
    list: ProductRecord[],
    test: (p: ProductRecord) => boolean,
  ): { value: boolean; count: number }[] => [
    { value: true, count: list.filter(test).length },
    { value: false, count: list.filter((p) => !test(p)).length },
  ];

  const sizes = new Map<string, { sample: VariantRecord; count: number }>();
  for (const p of without("packSize")) {
    for (const v of enabledVariants(p)) {
      const key = PACK_KEY(v);
      const entry = sizes.get(key);
      if (entry) entry.count += 1;
      else sizes.set(key, { sample: v, count: 1 });
    }
  }
  const priced = without("price");
  const prices = priced.map((p) => effectivePrice(defaultVariant(p)));

  return {
    total: all.length,
    brands: countBy(without("brand"), (p) => (p.brand ? [p.brand] : [])),
    tags: countBy(without("tag"), (p) => p.tags),
    storageTypes: countBy(without("storageType"), (p) => [p.storageType]),
    packSizes: [...sizes]
      .map(([value, { sample, count }]) => ({
        value,
        packSize: packSize(sample, locale),
        count,
        rank: UNIT_RANK[sample.packUnit],
        amount: baseQuantity(sample.packValue, sample.packUnit),
      }))
      .sort((a, b) => a.rank - b.rank || a.amount - b.amount)
      .map(({ value, packSize, count }) => ({ value, packSize, count })),
    priceBands: PRICE_BANDS.map(([min, max]) => ({
      min,
      max,
      count: prices.filter(
        (price) => price >= min && (max === null || price <= max),
      ).length,
    })),
    price: prices.length
      ? { min: Math.min(...prices), max: Math.max(...prices) }
      : null,
    onSale: flag(without("onSale"), (p) =>
      enabledVariants(p).some((v) => isOnSale(p, v)),
    ),
    orderable: flag(without("orderable"), (p) =>
      enabledVariants(p).some((v) => isOrderable(p, v)),
    ),
  };
}

// --- The bill (doc 8.1) -----------------------------------------------------

function deliveryFeeFor(subtotal: number): number {
  // The highest tier whose minimum the value of the goods reaches.
  const tier = [...settings.deliveryFee.tiers]
    .sort((a, b) => b.minOrderValue - a.minOrderValue)
    .find((t) => subtotal >= t.minOrderValue);
  return tier ? tier.fee : 0;
}

/**
 * The totals of the lines (doc 8.1, 9.6): `subtotal` is the goods before the
 * discount, `discount` what the code takes off, and VAT is computed on what
 * is paid (`lineTotal` already carries the line's share). Free delivery is
 * reached with what is paid for the goods.
 *
 * @param fee the delivery fee of the bill, where it is not the flat one: by
 *   the box, or free with a code
 */
export function totalsOf(lines: BillLine[], fee?: number): Totals {
  const orderable = lines.filter((line) => line.issue === null);
  const discount = orderable.reduce(
    (sum, line) => sum + line.discountAmount,
    0,
  );
  const rewards = orderable.reduce(
    (sum, line) => sum + (line.rewardAmount ?? 0),
    0,
  );
  const paid = orderable.reduce((sum, line) => sum + line.lineTotal, 0);
  const subtotal = paid + discount + rewards;
  // The start of the bill (doc 8.1, since 2026-12-26): the goods at their
  // regular prices, and what reduced prices take off them.
  const productDiscount = orderable.reduce((sum, line) => {
    const regular = line.product?.pricing.regularPrice ?? line.unitPrice;
    return sum + Math.max(0, regular - line.unitPrice) * line.quantity;
  }, 0);
  // Nothing to deliver, nothing to charge for delivery.
  const deliveryFee = fee ?? (orderable.length ? deliveryFeeFor(paid) : 0);

  // Goods per VAT rate; the delivery fee is shared across the rates by the
  // net value of the goods, the last rate takes the rounding rest.
  const goods = new Map<number, number>();
  for (const line of orderable) {
    goods.set(line.vatRate, (goods.get(line.vatRate) ?? 0) + line.lineTotal);
  }
  const rates = [...goods.keys()].sort((a, b) => a - b);
  const netOfGoods = rates.map(
    (rate) => goods.get(rate)! - vatOf(goods.get(rate)!, rate),
  );
  const netSum = netOfGoods.reduce((a, b) => a + b, 0);
  let feeLeft = deliveryFee;
  const vat: VatGroup[] = rates.map((rate, index) => {
    const share =
      index === rates.length - 1
        ? feeLeft
        : Math.round((deliveryFee * netOfGoods[index]) / (netSum || 1));
    feeLeft -= share;
    const gross = goods.get(rate)! + share;
    const vatAmount = vatOf(gross, rate);
    return {
      vatRate: rate,
      vatPercent: rate / 100,
      gross,
      net: gross - vatAmount,
      vat: vatAmount,
    };
  });

  return {
    currency: "EUR",
    subtotal,
    regularSubtotal: subtotal + productDiscount,
    productDiscount,
    discount,
    rewards,
    deliveryFee,
    total: paid + deliveryFee,
    netTotal: vat.reduce((sum, group) => sum + group.net, 0),
    vatTotal: vat.reduce((sum, group) => sum + group.vat, 0),
    vat,
  };
}

/** A cart line is one pack size (doc 8). */
function lineOf(item: CartItemInput, locale: Locale): BillLine {
  const found = findVariant(item.variantId);
  if (!found) {
    return {
      variantId: item.variantId,
      productId: null,
      quantity: item.quantity,
      unitPrice: 0,
      lineTotal: 0,
      vatRate: 0,
      vatAmount: 0,
      discountAmount: 0,
      rewardAmount: 0,
      weight: null,
      issue: "product_not_found",
      ordering: null,
      product: null,
    };
  }
  const { product: p, variant: v } = found;
  const ordering = orderingOf(p, v);
  // Weights matter only when delivery is priced by the box.
  const rules = settings.shipping;
  const weight = rules.enabled
    ? packWeightOf(
        {
          shippingWeight: shippingMarks.get(v.id)?.shippingWeight,
          packSize: {
            unit: v.packUnit,
            baseQuantity: baseQuantity(v.packValue, v.packUnit),
          },
        },
        rules.estimate,
      )
    : null;
  let issue: CartLineIssue | null = null;
  if (!ordering.canOrder) issue = ordering.reason;
  else if (item.quantity < ordering.minQuantity)
    issue = "quantity_below_minimum";
  else if (item.quantity > ordering.maxQuantity) {
    issue = "quantity_above_maximum";
  } else if (
    weight &&
    rules.overweight === "not_orderable" &&
    weight.weight > rules.maxBoxWeight
  ) {
    // One pack is heavier than a box may be, and the shop sends no such packs.
    issue = "too_heavy";
  }
  const unitPrice = effectivePrice(v);
  const lineTotal = unitPrice * item.quantity;
  return {
    variantId: v.id,
    productId: p.id,
    quantity: item.quantity,
    unitPrice,
    lineTotal,
    vatRate: p.vatRate,
    vatAmount: vatOf(lineTotal, p.vatRate),
    discountAmount: 0,
    rewardAmount: 0,
    weight: weight && {
      unit: weight.weight,
      total: weight.weight * item.quantity,
      estimated: weight.estimated,
    },
    issue,
    ordering,
    // Inside a line the product's own `ordering` fields are always null.
    product: productSummary(p, locale, { selected: v, withOrdering: false }),
  };
}

/**
 * The bill of a cart. With a customer, the discount code kept with the cart
 * is checked against the lines (doc 9.6): applied, each eligible line
 * carries its share and `lineTotal` is what is paid; no longer applicable,
 * the code stays on the bill with `applied: false` and nothing is taken off.
 * A registered customer's coins come after the code (REWARDS 3): the bill
 * says what they take off, or why not, and what the order will earn.
 */
export function billOf(
  items: CartItemInput[],
  locale: Locale,
  /** The customer, or for a visitor's preview with a code just that (doc 20). */
  customer?: Pick<CustomerRecord, "id" | "discountCode"> &
    Partial<Pick<CustomerRecord, "kind" | "rewardCoins" | "email">> & {
      /** A guest's proof of `email`, for a code for some addresses (9.6). */
      discountEmailToken?: string | null;
    },
): Bill {
  const lines = items.map((item) => lineOf(item, locale));
  let discount: Bill["discount"] = null;
  if (customer?.discountCode) {
    const record = findDiscount(customer.discountCode);
    if (!record) {
      discount = {
        code: customer.discountCode,
        type: "percent",
        value: 0,
        amount: 0,
        applied: false,
        reason: "not_found",
        message: REFUSAL_MESSAGES.not_found[locale],
        minOrderValue: null,
        missingAmount: null,
        scope: null,
      };
    } else {
      const reason = checkDiscount(record, lines, customer);
      if (reason) {
        // Under the minimum the bill says what is missing (2026-12-29).
        discount = discountView(
          record,
          0,
          reason,
          locale,
          reason === "below_minimum" ? minimumGapOf(record, lines) : null,
        );
      } else {
        const shares = shareOut(record, lines);
        let amount = 0;
        for (const line of lines) {
          const share = shares.get(line.variantId) ?? 0;
          if (share === 0) continue;
          amount += share;
          line.discountAmount = share;
          line.lineTotal -= share;
          line.vatAmount = vatOf(line.lineTotal, line.vatRate);
        }
        discount = discountView(record, amount, null, locale);
      }
    }
  }
  // Guests and visitors have no coins (REWARDS 1).
  const rewards =
    customer?.kind === "registered"
      ? redeemOnBill(
          { id: customer.id, rewardCoins: customer.rewardCoins ?? null },
          lines,
          discount?.applied ?? false,
        )
      : null;
  if (rewards?.applied) {
    for (const line of lines) {
      line.vatAmount = vatOf(line.lineTotal, line.vatRate);
    }
  }
  // Free delivery counts what is really paid for the goods: after the code
  // and after the coins (doc/BOX_BASED_SHIPPING.md, 2).
  const orderable = lines.filter((line) => line.issue === null);
  const paidForGoods = orderable.reduce((sum, line) => sum + line.lineTotal, 0);
  // A code that makes the delivery free, whatever the order weighs.
  const freeByCode = Boolean(
    discount?.applied && discount.type === "free_delivery",
  );
  // By the box when that is switched on, else the flat tiers.
  const rules = settings.shipping;
  const shipping = rules.enabled
    ? shippingOf(
        {
          lines: orderable.map((line) => ({
            quantity: line.quantity,
            unitWeight: line.weight?.unit ?? 0,
            estimated: line.weight?.estimated ?? false,
            separate:
              shippingMarks.get(line.variantId)?.shipsSeparately ?? false,
          })),
          orderValue: paidForGoods,
          freeByCode,
        },
        rules,
      )
    : null;
  const fee = shipping
    ? shipping.fee
    : orderable.length > 0 && !freeByCode
      ? deliveryFeeFor(paidForGoods)
      : 0;
  const totals = totalsOf(lines, fee);
  // What the order will bring with its payment: counted on the total,
  // delivery included (rewards.md 3, since 2026-12-30).
  if (rewards) rewards.earn = coinsToEarn(totals.total);
  // The value of goods at which this cart is delivered free: under the box
  // rules, the threshold once for every box it needs.
  const freeFrom = shipping
    ? shipping.freeThresholdPerBox === null
      ? null
      : shipping.freeThresholdPerBox * Math.max(1, shipping.requiredBoxes)
    : freeDeliveryFrom();
  return {
    // The checkout button: a cart with products and no issue on any line.
    canOrder: lines.length > 0 && lines.every((line) => line.issue === null),
    lines,
    totals,
    delivery: {
      fee,
      freeFrom,
      missingForFree: freeByCode
        ? 0
        : freeFrom === null
          ? null
          : Math.max(0, freeFrom - paidForGoods),
    },
    shipping,
    discount,
    rewards,
  };
}

// --- Customer ---------------------------------------------------------------

/**
 * `communication` as the API answers it (doc 2): what is stored, and
 * whether the yes to news allows reminders of a cart (doc 35). Since
 * 2026-12-28 every yes in force does: the field equals `marketingOptIn`.
 */
export function communicationView(
  record: CustomerRecord,
): Customer["communication"] {
  return {
    ...record.communication,
    marketingCoversCartReminders: record.communication.marketingOptIn,
  };
}

export function customerView(record: CustomerRecord): Customer {
  return {
    id: record.id,
    email: record.email,
    firstName: record.firstName,
    lastName: record.lastName,
    phone: record.phone,
    locale: record.locale,
    communication: communicationView(record),
    createdAt: record.createdAt,
    kind: record.kind,
    emailVerifiedAt: record.emailVerifiedAt,
  };
}

/**
 * A picture of the mock, drawn when it is asked for: its tint, the
 * initials of the product and the pack it shows, so that the sizes of one
 * product can be told apart; a further picture of a gallery says which
 * one it is.
 */
export function placeholderSvg(pictureId: string, size: number): string | null {
  for (const p of products) {
    for (const v of p.variants) {
      const index = v.pictures.findIndex(({ id }) => id === pictureId);
      if (index < 0) continue;
      const initials = p.name.en
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase();
      const pack = packSize(v, "en").label;
      const caption =
        index === 0
          ? "mock picture"
          : `mock picture ${index + 1} of ${v.pictures.length}`;
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 400 400"><rect width="400" height="400" fill="${v.pictures[index].tint}"/><circle cx="200" cy="180" r="96" fill="#ffffff" fill-opacity="0.55"/><text x="200" y="202" font-family="Georgia, serif" font-size="64" text-anchor="middle" fill="#020E43" fill-opacity="0.7">${initials}</text><text x="200" y="318" font-family="Arial, sans-serif" font-size="30" font-weight="bold" text-anchor="middle" fill="#020E43" fill-opacity="0.7">${pack}</text><text x="200" y="360" font-family="Arial, sans-serif" font-size="18" text-anchor="middle" fill="#020E43" fill-opacity="0.5">${caption}</text></svg>`;
    }
  }
  return null;
}

// --- Wishlist (doc 16) ------------------------------------------------------

/** A product that is still in the shop with at least one sold pack size. */
export function soldProduct(productId: string): ProductRecord | undefined {
  const p = findProduct(productId);
  return p && enabledVariants(p).length > 0 ? p : undefined;
}

/**
 * The list as every wishlist endpoint answers it: each product as the
 * list entry of section 7, shown as the remembered size while it is still
 * sold, else as the size listings show, with `variantId` then `null`.
 * Products that left the shop are left out.
 */
export function wishlistView(
  entries: {
    productId: string;
    variantId: string | null;
    addedAt: string | null;
  }[],
  locale: Locale,
  /** Which list this is (doc 16.2); none for a visitor's preview. */
  summary?: Wishlist["wishlist"],
): Wishlist {
  const items: WishlistItem[] = [];
  for (const entry of entries) {
    const p = soldProduct(entry.productId);
    if (!p) continue;
    const remembered =
      enabledVariants(p).find((v) => v.id === entry.variantId) ?? null;
    items.push({
      productId: p.id,
      variantId: remembered?.id ?? null,
      addedAt: entry.addedAt,
      product: productSummary(
        p,
        locale,
        remembered ? { selected: remembered } : {},
      ),
    });
  }
  return {
    ...(summary && { wishlist: { ...summary, count: items.length } }),
    items,
    count: items.length,
  };
}

// --- Homepage sections (doc 30, homepage.md) ---------------------------------

/** A category as an entry of a section: without its sub-categories. */
function categoryEntry(record: CategoryRecord, locale: Locale): CategoryEntry {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { children, ...entry } = categoryView(record, locale);
  return entry;
}

/** The products of a list of the shop, every page of it; none for an unknown category. */
function everyProduct(query: ProductQuery, locale: Locale): ProductSummary[] {
  const list = listProducts({ ...query, limit: 1000 }, locale);
  return "error" in list ? [] : list.items;
}

/**
 * The products of a section before its limit (homepage.md 1.3 and 2): what
 * the admin picked, or what the source reads from the catalogue.
 */
function sectionProducts(
  s: HomepageSectionRecord,
  locale: Locale,
): ProductSummary[] {
  const shown = (p: ProductRecord, v: VariantRecord) =>
    productSummary(p, locale, { selected: v });
  const offered = products.filter((p) => enabledVariants(p).length > 0);
  switch (s.source) {
    case "manual":
      return s.items.flatMap((item) => {
        const p = item.productId ? productById.get(item.productId) : undefined;
        if (!p || enabledVariants(p).length === 0) return [];
        if (!item.variantId) return [shown(p, defaultVariant(p))];
        // A picked pack size that is gone or switched off is left out; the
        // other sizes of the product are not shown in its place.
        const v = enabledVariants(p).find((size) => size.id === item.variantId);
        return v ? [shown(p, v)] : [];
      });
    case "bestsellers": {
      // Units of all pack sizes of a product count together, over the paid
      // orders of the period (the mock counts from when an order was placed).
      const since = Date.now() - s.salesPeriodDays * 86_400_000;
      // What a test says was sold (`POST /__mock/homepage`, `sold`).
      const units = new Map<string, number>(Object.entries(db.homepage.sold));
      for (const order of db.orders.values()) {
        if (order.paymentStatus !== "paid" || order.status === "cancelled") {
          continue;
        }
        if (Date.parse(order.placedAt) < since) continue;
        for (const item of order.items) {
          units.set(
            item.productId,
            (units.get(item.productId) ?? 0) + item.quantity,
          );
        }
      }
      return offered
        .filter((p) => units.has(p.id))
        .sort((a, b) => units.get(b.id)! - units.get(a.id)!)
        .map((p) => shown(p, defaultVariant(p)));
    }
    case "deals":
      // Each product as its most reduced pack size, the largest reduction first.
      return offered
        .flatMap((p) => {
          const reduced = enabledVariants(p)
            .map((v) => shown(p, v))
            .filter((entry) => entry.pricing.onSale)
            .sort(
              (a, b) => b.pricing.discountPercent - a.pricing.discountPercent,
            );
          return reduced.slice(0, 1);
        })
        .sort((a, b) => b.pricing.discountPercent - a.pricing.discountPercent);
    case "new_arrivals":
      return [...offered]
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
        .map((p) => shown(p, defaultVariant(p)));
    case "featured":
      return everyProduct({ featured: true }, locale);
    case "category": {
      // Exactly as the page of the category lists them, in its view.
      const category = s.categoryId ? categoryById.get(s.categoryId) : null;
      return category
        ? everyProduct({ category: category.slug.en }, locale)
        : [];
    }
    default:
      return [];
  }
}

function sectionCategories(
  s: HomepageSectionRecord,
  locale: Locale,
): CategoryEntry[] {
  // In the order of the tree: a main category, then what is under it.
  const tree = (parentId: string | null): CategoryRecord[] =>
    categories
      .filter((c) => c.parentId === parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .flatMap((c) => [c, ...tree(c.id)]);
  switch (s.source) {
    case "manual":
      // A picked category is shown even while it holds no product.
      return s.items.flatMap((item) => {
        const record = item.categoryId
          ? categoryById.get(item.categoryId)
          : undefined;
        return record ? [categoryEntry(record, locale)] : [];
      });
    case "main":
    case "all":
      return tree(null)
        .filter((c) => s.source === "all" || c.parentId === null)
        .map((c) => categoryEntry(c, locale))
        .filter((c) => c.productCount > 0);
    default:
      return [];
  }
}

/** A brand with a picture of its first product that has one; none without a product. */
function sectionBrands(
  s: HomepageSectionRecord,
  locale: Locale,
): HomepageBrand[] {
  if (s.source !== "manual") return [];
  return s.items.flatMap((item) => {
    const name = item.brand;
    const offered = name ? everyProduct({ brand: [name] }, locale) : [];
    if (!name || offered.length === 0) return [];
    const image = offered.find((p) => p.image)?.image ?? null;
    return [
      {
        name,
        productCount: offered.length,
        image: image && {
          id: image.id,
          url: image.url,
          sizes: image.sizes,
          alt: name,
        },
      },
    ];
  });
}

/** The list behind a section, where the admin named no address (homepage.md 4.2). */
function seeAllTargetOf(s: HomepageSectionRecord): HomepageSeeAllTarget {
  if (s.type === "categories") return "categories";
  if (s.type === "brands") return "products";
  switch (s.source) {
    case "deals":
    case "new_arrivals":
    case "category":
      return s.source;
    default:
      return "products";
  }
}

/** Shown once, at the first place: two entries can name the same thing. */
function once<T>(items: T[], keyOf: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = keyOf(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function sectionView(
  s: HomepageSectionRecord,
  locale: Locale,
): HomepageSection {
  const category =
    s.source === "category" && s.categoryId
      ? categoryById.get(s.categoryId)
      : undefined;
  const base = {
    id: s.id,
    source: s.source,
    title: s.title[locale] || s.title.en,
    // Filled in when read: a section stored before the layout carries none.
    displayLayout: s.displayLayout || "horizontal_scroll",
    // The mark of a bestseller (homepage.md 1.5): the admin's switch of a
    // section of products, and always on for the source `bestsellers`;
    // never on for categories and brands. `null` is the mock's own way to
    // play an API older than 2026-12-27: the field is then left out.
    ...(s.bestsellerTag === null
      ? {}
      : {
          bestsellerTag:
            s.type === "products" &&
            (s.bestsellerTag === true || s.source === "bestsellers"),
        }),
    seeAll: s.showSeeAll
      ? {
          linkUrl: s.seeAllUrl,
          isExternal: s.seeAllUrl?.startsWith("https://") ?? false,
          target: seeAllTargetOf(s),
        }
      : null,
    category: category
      ? {
          id: category.id,
          slug: pick(category.slug, locale),
          name: pick(category.name, locale),
        }
      : null,
  };
  // An entry that is left out does not use up a place of the limit.
  switch (s.type) {
    case "products":
      return {
        ...base,
        type: "products",
        items: once(sectionProducts(s, locale), (p) => p.variantId)
          .filter((p) => !s.hideSoldOut || p.ordering?.canOrder === true)
          .slice(0, s.maxItems),
      };
    case "categories":
      return {
        ...base,
        type: "categories",
        items: once(sectionCategories(s, locale), (c) => c.id).slice(
          0,
          s.maxItems,
        ),
      };
    case "brands":
      return {
        ...base,
        type: "brands",
        items: once(sectionBrands(s, locale), (b) => b.name).slice(
          0,
          s.maxItems,
        ),
      };
  }
}

/**
 * What `GET /v1/store/homepage` answers (homepage.md 4.1): while the page
 * is switched off, nothing; else the sections that are switched on and
 * have something to show, in display order. A period per section is not
 * played by the mock.
 */
export function homepageView(locale: Locale): Homepage {
  if (!db.homepage.enabled) return { enabled: false, sections: [] };
  return {
    enabled: true,
    sections: db.homepage.sections
      .filter((s) => s.isActive)
      .map((s) => sectionView(s, locale))
      .filter((s) => s.items.length > 0),
  };
}

// --- Homepage banners (doc 17) ----------------------------------------------

/** The banners that are switched on and inside their period, in display order. */
export function liveBanners(now = Date.now()): BannerRecord[] {
  if (!db.bannersEnabled) return [];
  return banners
    .filter(
      (b) =>
        b.isActive &&
        (b.startsAt === null || Date.parse(b.startsAt) <= now) &&
        (b.endsAt === null || Date.parse(b.endsAt) > now),
    )
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/** The three stored widths of a banner's picture: 768, 1536 and 2560, never enlarged. */
function bannerWidths(
  b: BannerRecord,
): Record<"small" | "medium" | "large", number> {
  return {
    small: Math.min(768, b.width),
    medium: Math.min(1536, b.width),
    large: Math.min(2560, b.width),
  };
}

export function bannerView(b: BannerRecord, locale: Locale): Banner {
  const widths = bannerWidths(b);
  const size = (name: "small" | "medium" | "large") => ({
    url: `${mediaBase}/media/banners/${b.id}/${name}.svg`,
    width: widths[name],
    height: Math.round((widths[name] * b.height) / b.width),
  });
  const large = size("large");
  return {
    id: b.id,
    image: {
      id: `${b.id.slice(0, 20)}0img`,
      alt: b.alt ? pick(b.alt, locale) : null,
      url: large.url,
      sizes: { small: size("small"), medium: size("medium"), large },
      width: large.width,
      height: large.height,
    },
    linkUrl: b.linkUrl,
    isExternal: b.linkUrl?.startsWith("https://") ?? false,
  };
}

/** The placeholder picture of a banner in one of its widths, or `null`. */
export function bannerSvg(bannerId: string, file: string): string | null {
  const b = banners.find((record) => record.id === bannerId);
  const name = file.replace(/\.svg$/, "") as "small" | "medium" | "large";
  if (!b || !["small", "medium", "large"].includes(name)) return null;
  const width = bannerWidths(b)[name];
  const height = Math.round((width * b.height) / b.width);
  const [from, to] = b.tint;
  const fontSize = Math.round(b.height / 9);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${b.width} ${b.height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="${b.width}" height="${b.height}" fill="url(#g)"/><rect x="${Math.round(b.width * 0.15)}" y="${Math.round(b.height * 0.15)}" width="${Math.round(b.width * 0.7)}" height="${Math.round(b.height * 0.7)}" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-dasharray="24 16" stroke-width="4"/><text x="${b.width / 2}" y="${Math.round(b.height / 2 + fontSize / 3)}" font-family="Georgia, serif" font-size="${fontSize}" text-anchor="middle" fill="#ffffff">${b.headline}</text></svg>`;
}

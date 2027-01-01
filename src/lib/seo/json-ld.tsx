import { env } from "@/config/env";
import type { Locale } from "@/i18n/routing";
import type {
  BlogPost,
  Breadcrumb,
  Ordering,
  ProductDetail,
  ProductSummary,
  ProductVariant,
} from "@/lib/api/types";
import { galleryOf, packSizesOf } from "@/lib/catalogue/pictures";
import { centsToDecimalString } from "@/lib/format/money";
import { absoluteUrl, pageUrl } from "./alternates";
import { LEGAL_NAME } from "@/lib/legal/pages";
import { FORMER_SITE_NAME, SITE_NAME } from "./title";
import {
  brandOf,
  formatProductName,
  productTitle,
} from "@/lib/format/product-name";

// Structured data for search engines (schema.org as JSON-LD).

type JsonLdObject = Record<string, unknown>;

/** Renders one JSON-LD block. `<` is escaped so text cannot close the tag. */
export function JsonLd({ data }: { data: JsonLdObject | JsonLdObject[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}

const ORGANIZATION_ID = `${env.siteUrl}/#organization`;

/**
 * The name a search engine shows above the address of a result ("site
 * name"), and the spelling it may fall back to. Google reads them from the
 * `WebSite` block of the home page before anything else.
 */
export { SITE_NAME };
// The name the shop bore until 2026-12-25, which its address still spells,
// so that a search engine reads the two names as one shop.
const SITE_ALTERNATE_NAMES = [FORMER_SITE_NAME, "RadheFoods"];

/** The home of the site as a whole: the domain's root, not a language. */
const SITE_HOME = `${env.siteUrl}/`;

/**
 * The shop as an organisation. Its email address is the one of the
 * settings (`footer.company.email`), which the imprint names too; until
 * 2027-01-01 the home page took it from a variable of the host, which
 * said another address. None stated: no `email`.
 */
export function organizationJsonLd(
  description: string,
  email: string | null = null,
): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAMES,
    url: SITE_HOME,
    logo: absoluteUrl("/brand/radhe-logo-480.webp"),
    description,
    areaServed: { "@type": "Country", name: "DE" },
    ...(email && { email }),
  };
}

/**
 * The page "About us": the page itself, and as its subject the company
 * with what the admin's settings say about it (how to reach it, its
 * profiles on other sites). A detail the settings do not hold is left out;
 * none is written into the shop.
 */
export function aboutPageJsonLd(
  locale: Locale,
  page: { name: string; description: string },
  company: {
    description: string;
    email: string | null;
    telephone: string | null;
    sameAs: string[];
  },
): JsonLdObject {
  const { "@context": context, ...organization } = organizationJsonLd(
    company.description,
  );
  return {
    "@context": context,
    "@type": "AboutPage",
    url: pageUrl("/about-us", locale),
    name: page.name,
    description: page.description,
    inLanguage: locale,
    isPartOf: { "@id": `${env.siteUrl}/#website` },
    mainEntity: {
      ...organization,
      ...(company.email && { email: company.email }),
      ...(company.telephone && { telephone: company.telephone }),
      ...(company.sameAs.length > 0 && { sameAs: company.sameAs }),
    },
  };
}

/**
 * The site itself, the same in both languages but for the language and the
 * search: `url` is the domain's root (which leads to a language), because a
 * site has one name and one home, and Google asks for exactly that.
 */
export function websiteJsonLd(locale: Locale): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${env.siteUrl}/#website`,
    name: SITE_NAME,
    alternateName: SITE_ALTERNATE_NAMES,
    url: SITE_HOME,
    inLanguage: locale,
    publisher: { "@id": ORGANIZATION_ID },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${pageUrl("/products", locale)}?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbJsonLd(
  locale: Locale,
  homeName: string,
  categories: Breadcrumb[],
  last?: { name: string; url: string },
): JsonLdObject {
  const items = [
    { name: homeName, url: pageUrl("/", locale) },
    ...categories.map((category) => ({
      name: category.name,
      url: pageUrl(
        { pathname: "/category/[slug]", params: { slug: category.slug } },
        locale,
      ),
    })),
    ...(last ? [last] : []),
  ];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

function productUrl(slug: string, locale: Locale): string {
  return pageUrl({ pathname: "/products/[slug]", params: { slug } }, locale);
}

/**
 * The offer of a pack size: in stock when it can be ordered now, out of
 * stock otherwise (switched off, or sold out). From the ordering block
 * (doc 7.1).
 */
function availability(ordering: Ordering | null): string {
  return ordering?.canOrder
    ? "https://schema.org/InStock"
    : "https://schema.org/OutOfStock";
}

/** The pack as schema.org knows it: a weight for grams and kilograms. */
function packOf(variant: ProductVariant): JsonLdObject {
  const { value, unit, label } = variant.packSize;
  if (unit === "g" || unit === "kg") {
    return {
      weight: {
        "@type": "QuantitativeValue",
        value,
        unitCode: unit === "g" ? "GRM" : "KGM",
      },
    };
  }
  return { size: label };
}

/**
 * A product with its pack sizes (doc 7) as a `ProductGroup` with one
 * `Product` per size, each with its own address, item number, offer and
 * pictures (doc VARIANT_IMAGES): a size without a picture has no `image`,
 * never that of another size. The group carries what the sizes share and
 * the pictures of the size the page shows. Only that size comes with its
 * GTIN; the API gives no other.
 */
export function productJsonLd(
  product: ProductDetail,
  locale: Locale,
): JsonLdObject {
  const url = productUrl(product.slug, locale);
  const picturesOf = (variant: ProductVariant) =>
    galleryOf(product, variant).map((image) => image.sizes.large.url);
  // `product.images` is the gallery of the size the page shows.
  const images = product.images.map((image) => image.sizes.large.url);
  const variants = packSizesOf(product);
  return {
    "@context": "https://schema.org",
    "@type": "ProductGroup",
    "@id": `${url}#product`,
    productGroupID: product.id,
    name: formatProductName(product.name),
    url,
    ...(brandOf(product.brand) && {
      brand: { "@type": "Brand", name: brandOf(product.brand) },
    }),
    ...(product.category && { category: product.category.name }),
    description:
      product.seo.description ??
      product.shortDescription ??
      product.description ??
      formatProductName(product.name),
    ...(images.length > 0 && { image: images }),
    variesBy: "https://schema.org/size",
    hasVariant: variants.map((variant) => {
      const variantUrl = productUrl(variant.slug, locale);
      const pictures = picturesOf(variant);
      return {
        "@type": "Product",
        "@id": `${variantUrl}#size`,
        name: productTitle(product.name, variant.packSize),
        url: variantUrl,
        ...(pictures.length > 0 && { image: pictures }),
        sku: variant.sku,
        ...(variant.id === product.variantId &&
          product.gtin && { gtin: product.gtin }),
        ...packOf(variant),
        offers: {
          "@type": "Offer",
          url: variantUrl,
          priceCurrency: variant.pricing.currency,
          price: centsToDecimalString(variant.pricing.price),
          availability: availability(variant.ordering),
          itemCondition: "https://schema.org/NewCondition",
          seller: { "@id": ORGANIZATION_ID },
          eligibleRegion: { "@type": "Country", name: "DE" },
        },
      };
    }),
  };
}

/**
 * Questions with their answers as plain words: those of the FAQ (doc 18),
 * and the four of the page "About us".
 */
export function faqPageJsonLd(
  items: { question: string; answer: string }[],
): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
}

/** An article of the blog (doc 19) with its author, dates and picture. */
export function articleJsonLd(post: BlogPost, locale: Locale): JsonLdObject {
  const url = pageUrl(
    { pathname: "/blog/[slug]", params: { slug: post.slug } },
    locale,
  );
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    headline: post.title,
    ...(post.seo.description && { description: post.seo.description }),
    url,
    mainEntityOfPage: url,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    author: { "@type": "Person", name: post.author },
    // Named in full: the organization's own block is on the home page only.
    publisher: {
      "@type": "Organization",
      "@id": ORGANIZATION_ID,
      name: SITE_NAME,
      url: env.siteUrl,
      logo: absoluteUrl("/brand/radhe-logo-480.webp"),
    },
    ...(post.featuredImage && {
      image: [post.featuredImage.sizes.large.url],
    }),
    inLanguage: post.contentLocale ?? locale,
    ...(post.category && { articleSection: post.category.name }),
    ...(post.tags.length > 0 && { keywords: post.tags.join(", ") }),
  };
}

/**
 * A page of text of the shop (a legal page): what it is, the language its
 * text is in and when it was last changed. The shop and the organization
 * are named in full: their own blocks are on the home page only. They
 * carry the name the business has in its legal texts (`LEGAL_NAME`), which
 * the blocks of the home page give as the other name of the same shop.
 */
export function webPageJsonLd(page: {
  url: string;
  name: string;
  description?: string;
  /** The language of the text, which may differ from the page's. */
  language: Locale;
  /** When the version that is shown was published. */
  modified?: string;
}): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${page.url}#webpage`,
    url: page.url,
    name: page.name,
    ...(page.description && { description: page.description }),
    inLanguage: page.language,
    ...(page.modified && { dateModified: page.modified }),
    isPartOf: {
      "@type": "WebSite",
      "@id": `${env.siteUrl}/#website`,
      name: LEGAL_NAME,
      url: env.siteUrl,
    },
    publisher: {
      "@type": "Organization",
      "@id": ORGANIZATION_ID,
      name: LEGAL_NAME,
      url: env.siteUrl,
    },
  };
}

export function itemListJsonLd(
  name: string,
  products: ProductSummary[],
  locale: Locale,
): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: products.length,
    itemListElement: products.map((product, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: productTitle(product.name, product.packSize),
      url: productUrl(product.slug, locale),
    })),
  };
}

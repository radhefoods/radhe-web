import type { MetadataRoute } from "next";
import { defaultLocale, locales, type Locale } from "@/i18n/routing";
import type {
  ApiImage,
  Category,
  IsoDateTime,
  LegalType,
  LocalizedSlugs,
} from "@/lib/api/types";
import { LEGAL_HREF, isLegalType } from "@/lib/legal/pages";
import { pageUrl } from "./alternates";

type Href = Parameters<typeof pageUrl>[0];

/**
 * Pages that exist without the API, the same in every language. Of the
 * legal pages the shop's own are among them (the cookie page, the legal
 * guarantee, the accessibility statement, the page that withdraws from a
 * contract): the other six are listed when the admin has published them
 * (`SitemapLegal`).
 */
export const STATIC_PAGES: { href: Href; priority: number }[] = [
  { href: "/", priority: 1 },
  { href: "/products", priority: 0.9 },
  { href: "/categories", priority: 0.7 },
  { href: "/about-us", priority: 0.6 },
  { href: "/how-it-works", priority: 0.6 },
  { href: "/delivery-and-payment", priority: 0.6 },
  { href: "/faq", priority: 0.5 },
  { href: "/reviews", priority: 0.5 },
  { href: "/blog", priority: 0.6 },
  { href: "/legal/cookies", priority: 0.1 },
  { href: "/legal/guarantee", priority: 0.1 },
  { href: "/legal/accessibility", priority: 0.1 },
  { href: "/withdraw-from-contract", priority: 0.2 },
];

/** A page whose content comes from the API and may not be there yet. */
export type SitemapPage = "/faq" | "/reviews";

/**
 * A published legal page as the sitemap needs it (`GET /v1/store/legal`).
 * A page without a published text is left out: it answers 404, or, for
 * the imprint and the right of withdrawal, shows a template of the
 * shop that is not for search engines.
 */
export interface SitemapLegal {
  type: LegalType;
  /** When the version that applies was published: the last change of the page. */
  publishedAt: IsoDateTime;
}

/**
 * What the API knows about a page beyond its address. Both are left out
 * when the API does not say: a date the shop made up would teach a search
 * engine not to trust any of them.
 */
export interface SitemapExtras {
  /** The address of the page's main picture, for the picture search. */
  image?: string | null;
  /** When the page last changed. */
  lastModified?: IsoDateTime | null;
}

/** A pack size as the sitemap needs it: its slug in each language. */
export interface SitemapProduct extends SitemapExtras {
  /** The id of the size (`variantId`). */
  id: string;
  slugs: LocalizedSlugs;
}

/** The blog as the sitemap needs it: the slugs of the posts and categories. */
export interface SitemapBlog {
  posts: ({ id: string; slugs: LocalizedSlugs } & SitemapExtras)[];
  categories: { id: string; slugs: LocalizedSlugs }[];
}

const NO_BLOG: SitemapBlog = { posts: [], categories: [] };

/**
 * The address of a picture as the sitemap names it: its largest file, the
 * one the structured data of the page names too.
 */
export function sitemapImage(
  image: ApiImage | null | undefined,
): string | null {
  return image ? image.sizes.large.url : null;
}

/**
 * Next.js writes the addresses into the XML as they are. A page's address
 * is built from slugs; a picture's comes from the API and may carry a
 * query, whose `&` would break the file.
 */
function xmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** The entry's picture and date, each only when there is one. */
function extras({
  image,
  lastModified,
}: SitemapExtras): Pick<
  MetadataRoute.Sitemap[number],
  "images" | "lastModified"
> {
  return {
    ...(image && { images: [xmlText(image)] }),
    ...(lastModified && { lastModified }),
  };
}

/**
 * One page of the shop in every language: an entry per language, each
 * naming all the others (`hreflang`), with English as `x-default`.
 */
function localized(
  hrefOf: (locale: Locale) => Href,
  options: Pick<
    MetadataRoute.Sitemap[number],
    "priority" | "changeFrequency" | "lastModified" | "images"
  >,
): MetadataRoute.Sitemap {
  const languages: Record<string, string> = {};
  for (const locale of locales) {
    languages[locale] = pageUrl(hrefOf(locale), locale);
  }
  languages["x-default"] = languages[defaultLocale];
  return locales.map((locale) => ({
    url: languages[locale],
    alternates: { languages },
    ...options,
  }));
}

function flatten(categories: Category[]): Category[] {
  return categories.flatMap((category) => [
    category,
    ...flatten(category.children),
  ]);
}

/**
 * Joins the pack sizes of the two languages by id. The list of the API
 * carries the slug of one language only, so the catalogue is read once per
 * language; a size missing in one list is left out. The picture and the
 * date are the same in both languages and are taken from the English list.
 */
export function joinProductSlugs(
  english: ({ id: string; slug: string } & SitemapExtras)[],
  german: { id: string; slug: string }[],
): SitemapProduct[] {
  const germanSlug = new Map(
    german.map((product) => [product.id, product.slug]),
  );
  return english.flatMap(({ id, slug, image, lastModified }) => {
    const de = germanSlug.get(id);
    if (!de) return [];
    return [
      {
        id,
        slugs: { en: slug, de },
        ...(image && { image }),
        ...(lastModified && { lastModified }),
      },
    ];
  });
}

/**
 * Every indexable address of the shop: static pages, the published legal
 * pages (doc 6), categories, products, the posts and categories of the
 * blog (doc 19; the tag pages are views of the list and stay out). A
 * category, a pack size and a post name their picture; a page carries a
 * date when the API gives one.
 *
 * A page with nothing on it yet is left out, as it says `noindex` itself:
 * the blog without a post, and the pages named in `empty` (the FAQ without
 * a question, the reviews without a review).
 */
export function buildSitemap(
  categories: Category[],
  products: SitemapProduct[],
  blog: SitemapBlog = NO_BLOG,
  legal: SitemapLegal[] = [],
  empty: readonly SitemapPage[] = [],
): MetadataRoute.Sitemap {
  const without = new Set<Href>(empty);
  if (blog.posts.length === 0) without.add("/blog");
  return [
    ...STATIC_PAGES.filter(({ href }) => !without.has(href)).flatMap(
      ({ href, priority }) =>
        localized(() => href, {
          priority,
          changeFrequency: priority >= 0.9 ? "daily" : "monthly",
        }),
    ),
    ...legal
      // A type this shop has no page for is not an address of it (the
      // shipping information and the refund policy since 2027-01-01). A page
      // that always shows a text (the legal guarantee, the accessibility
      // statement: the API's text, else the shop's file) is listed with
      // the static pages already, and not twice.
      .filter(
        ({ type }) =>
          isLegalType(type) &&
          !STATIC_PAGES.some(({ href }) => href === LEGAL_HREF[type]),
      )
      .flatMap(({ type, publishedAt }) =>
        localized(() => LEGAL_HREF[type], {
          priority: 0.2,
          changeFrequency: "monthly",
          lastModified: publishedAt,
        }),
      ),
    // The shop shows no category without products (`shopCategories`).
    ...flatten(categories)
      .filter((category) => category.productCount > 0)
      .flatMap((category) =>
        localized(
          (locale) => ({
            pathname: "/category/[slug]",
            params: { slug: category.slugs[locale] },
          }),
          {
            priority: 0.8,
            changeFrequency: "daily",
            ...extras({ image: sitemapImage(category.image) }),
          },
        ),
      ),
    ...products.flatMap((product) =>
      localized(
        (locale) => ({
          pathname: "/products/[slug]",
          params: { slug: product.slugs[locale] },
        }),
        { priority: 0.7, changeFrequency: "daily", ...extras(product) },
      ),
    ),
    ...blog.categories.flatMap((category) =>
      localized(
        (locale) => ({
          pathname: "/blog/category/[slug]",
          params: { slug: category.slugs[locale] },
        }),
        { priority: 0.5, changeFrequency: "weekly" },
      ),
    ),
    ...blog.posts.flatMap((post) =>
      localized(
        (locale) => ({
          pathname: "/blog/[slug]",
          params: { slug: post.slugs[locale] },
        }),
        { priority: 0.6, changeFrequency: "monthly", ...extras(post) },
      ),
    ),
  ];
}

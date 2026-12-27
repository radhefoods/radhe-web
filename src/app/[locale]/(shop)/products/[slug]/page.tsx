import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { BestsellerTag } from "@/components/catalogue/bestseller-tag";
import { Breadcrumbs } from "@/components/catalogue/breadcrumbs";
import { CategoryTiles } from "@/components/catalogue/category-tiles";
import { ProductCard } from "@/components/catalogue/product-card";
import {
  Facts,
  Nutrition,
  ProductInformation,
  Texts,
  type InfoSection,
} from "@/components/catalogue/product-information";
import {
  PackSizeGallery,
  PackSizeHeadline,
  PackSizeNote,
  PackSizePicker,
  PackSizePrice,
  PackSizeSku,
  PackSizes,
  ProductPurchase,
} from "@/components/catalogue/product-purchase";
import { PurchaseInfo } from "@/components/catalogue/purchase-info";
import { ProductRow, ProductRowItem } from "@/components/home/product-row";
import { getPaymentWays } from "@/features/payments/data";
import {
  getCategories,
  getProduct,
  getSettings,
  listProducts,
} from "@/features/catalogue/data";
import {
  catalogueQuery,
  featuredQuery,
  popularProducts,
} from "@/features/catalogue/home";
import { Link, permanentRedirect } from "@/i18n/navigation";
import { localeOf } from "@/i18n/locale";
import type { Locale } from "@/i18n/routing";
import type {
  LocalizedSlugs,
  ProductDetail,
  ProductSummary,
} from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { markdownToText } from "@/lib/format/markdown";
import { alternates, pageUrl } from "@/lib/seo/alternates";
import { sharedOpenGraph } from "@/lib/seo/open-graph";
import { JsonLd, breadcrumbJsonLd, productJsonLd } from "@/lib/seo/json-ld";
import { productPageTitle, titleOnce } from "@/lib/seo/title";
import {
  brandOf,
  formatProductName,
  productTitle,
} from "@/lib/format/product-name";

type Props = PageProps<"/[locale]/products/[slug]">;

export const revalidate = 300;

// No product page is built ahead of time; each one is rendered at its first
// visit and then served from the cache, refreshed every five minutes.
export function generateStaticParams() {
  return [];
}

/** How many related products the row under the product holds at most. */
const RELATED_SIZE = 12;

const productHref = (slug: string) => ({
  pathname: "/products/[slug]" as const,
  params: { slug },
});

const hrefsOf = (slugs: LocalizedSlugs) => ({
  en: productHref(slugs.en),
  de: productHref(slugs.de),
});

/** A card of a row: two and a sliver on phones, then three, four, five. */
const cardSizes =
  "(min-width: 1344px) 228px, (min-width: 1280px) 18vw, (min-width: 1024px) 22vw, (min-width: 640px) 30vw, 44vw";

/** The first words of a description, for the snippet of a search result. */
function excerptOf(description: string): string | undefined {
  const text = markdownToText(description).replace(/\s+/g, " ").trim();
  if (text.length <= 160) return text || undefined;
  const cut = text.slice(0, 160);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 80))}…`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await localeOf(params);
  const { slug } = await params;
  const product = await getProduct(slug, locale);
  if (!product) return {};
  const t = await getTranslations("catalogue");
  // The title names the pack size the address stands for: the admin's title
  // belongs to the product, and two sizes with one title are one page to a
  // search engine.
  const title = productPageTitle(product, product.packSize);
  // A product the admin has not described yet still says what the page is.
  const description =
    product.seo.description ||
    product.shortDescription ||
    (product.description ? excerptOf(product.description) : undefined) ||
    t("productDescription", {
      name: productTitle(product.name, product.packSize),
    });
  // The main picture of the size the address stands for; a size without
  // one keeps the picture of the shop, never that of another size.
  const picture = product.images[0] ?? product.image;
  const image = picture?.sizes.large;
  return {
    title: titleOnce(title),
    description,
    alternates: alternates(locale, hrefsOf(product.slugs)),
    openGraph: {
      type: "website",
      ...(await sharedOpenGraph(locale)),
      title,
      description,
      url: pageUrl(productHref(product.slug), locale),
      ...(image && {
        images: [
          {
            url: image.url,
            width: image.width,
            height: image.height,
            alt: picture?.alt,
          },
        ],
      }),
    },
    // Without pictures of its own, so that the card shows the one above
    // (the layout's would be the logo on every product).
    twitter: { card: "summary_large_image" },
  };
}

/**
 * Other products near this one: from its own category, or, when that holds
 * nothing else, from the top-level category above it. Up to `RELATED_SIZE`
 * for the row; the category itself is the way to all of them. One card per
 * product with the size chooser (`view=product`), whatever the category's
 * own listing view (doc PRODUCT_DISPLAY_ORDER, section 8).
 */
async function relatedProducts(
  product: ProductDetail,
  locale: Locale,
): Promise<{ name: string; slug: string; items: ProductSummary[] } | null> {
  const candidates = [product.breadcrumbs.at(-1), product.breadcrumbs[0]];
  const tried = new Set<string>();
  for (const category of candidates) {
    if (!category || tried.has(category.slug)) continue;
    tried.add(category.slug);
    try {
      const page = await listProducts(
        { category: category.slug, view: "product", limit: RELATED_SIZE + 1 },
        locale,
      );
      const items = page.items
        .filter((other) => other.id !== product.id)
        .slice(0, RELATED_SIZE);
      if (items.length > 0) {
        return { name: category.name, slug: category.slug, items };
      }
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * "Popular items": the popular products of the home page, which are the
 * products the admin marked featured, or, while none is, the first of the
 * catalogue; without the product of this page. Empty when the catalogue does not answer: the page
 * stands without the row.
 */
async function popular(
  product: ProductDetail,
  locale: Locale,
): Promise<ProductSummary[]> {
  try {
    const featured = (await listProducts(featuredQuery, locale)).items;
    const catalogue =
      featured.length > 0
        ? []
        : (await listProducts(catalogueQuery, locale)).items;
    return popularProducts(featured, catalogue).filter(
      (other) => other.id !== product.id,
    );
  } catch {
    return [];
  }
}

/**
 * The product page (redesigned 2026-10-19; since 2026-11-30 after the
 * product page design the owner chose in the lab, "Shop Card"). Two
 * columns from `md`: on the left the pictures of the chosen size (doc
 * VARIANT_IMAGES) in a glass box of their own, its top level with the
 * product information, kept in view under the header while that column
 * scrolls and let go where it ends; on the right, open on the page and
 * read top to bottom: the name with the chosen size in a quieter tone (no
 * chips above it: the category is in the breadcrumbs and the brand in the
 * details), the subtitle; the price with the regular price and the
 * discount when reduced, and "Tax included." beside it (owner,
 * 2026-10-28); the pack sizes as capsules with the price per unit in each;
 * one line with the stock, "Best value" and the delivery estimate; the
 * buying row (the number, the button, the heart); then delivery and
 * payment as one card, and under that card the texts of the product as
 * drawers that fold open, each by itself, all shut when the page opens
 * (owner, 2026-12-25; from 2026-11-30 until then they
 * were tabs over one large pane under both columns): about the product, ingredients and allergens,
 * nutrition, product details; a drawer without a text is left out. Facts
 * stand as tables whose rows are by turns tinted and plain, the nutrition
 * too where the admin's text is a list (`nutritionTable`). The pictures
 * stay in view beside the drawers for as long as the column is longer
 * than the screen, and never leave the product's own section: what sticks
 * is held by the cell it stands in, which ends with that column. On a
 * phone the columns stack and nothing sticks. (The highlights are not
 * shown any more, owner, 2026-10-28.) Under all
 * that three rows, each with a large heading and a pill that leads to the
 * full list (owner, 2026-11-30): more products of the same category, the
 * popular products, and the popular categories as the home page shows
 * them.
 */
export default async function ProductPage({ params }: Props) {
  const locale = await localeOf(params);
  const { slug } = await params;
  const product = await getProduct(slug, locale);
  if (!product) notFound();
  // The API answers to the slug of either language and to the base slug of
  // the product; the page of a size has one address.
  if (product.slug !== slug) {
    permanentRedirect({ href: productHref(product.slug), locale });
  }

  const [
    t,
    tNav,
    tCommon,
    tHome,
    related,
    popularItems,
    settings,
    categories,
    paymentWays,
  ] = await Promise.all([
    getTranslations("product"),
    getTranslations("nav"),
    getTranslations("common"),
    getTranslations("home"),
    relatedProducts(product, locale),
    popular(product, locale),
    getSettings(),
    getCategories(locale),
    getPaymentWays(),
  ]);
  const brand = brandOf(product.brand);
  const shopCategories = categories.filter(
    (category) => category.productCount > 0,
  );
  const rowLabels = { back: tHome("rowBack"), forward: tHome("rowForward") };
  const subtitle = product.subtitle ?? product.shortDescription;

  // The texts of the product, one drawer each; a drawer without a text is
  // left out. The item number belongs to the chosen size and follows it.
  const { food } = product;
  const sections: InfoSection[] = [];
  if (product.description || product.uses.length > 0) {
    sections.push({
      key: "about",
      title: t("description"),
      body: (
        <>
          {product.description && (
            <p className="text-ink-muted text-[0.96875rem] leading-[1.65] whitespace-pre-line">
              {product.description}
            </p>
          )}
          {product.uses.length > 0 && (
            <div className={cn(product.description && "mt-[1.125rem]")}>
              <h3 className="text-ink-subtle text-xs font-bold tracking-[0.1em] uppercase">
                {t("uses")}
              </h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {product.uses.map((use) => (
                  <li
                    key={use}
                    className="rounded-full bg-white px-3 py-[0.3125rem] text-[0.84375rem] font-semibold shadow-[0_0_0_1px_rgb(23_33_27/0.09)]"
                  >
                    {use}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ),
    });
  }
  if (food.ingredients || food.allergens) {
    sections.push({
      key: "ingredients",
      title: t("ingredientsAndAllergens"),
      body: (
        <Texts
          parts={[
            [t("ingredients"), food.ingredients],
            [t("allergens"), food.allergens],
          ]}
        />
      ),
    });
  }
  if (food.nutrition) {
    sections.push({
      key: "nutrition",
      title: t("nutrition"),
      body: <Nutrition text={food.nutrition} label={t("nutrition")} />,
    });
  }
  sections.push({
    key: "details",
    title: t("details"),
    body: (
      <Facts
        label={t("details")}
        rows={[
          [t("storage"), food.storageInstructions],
          [t("origin"), food.origin],
          [t("manufacturer"), brandOf(food.manufacturer) ?? brand],
          [t("sku"), <PackSizeSku key="sku" />],
        ]}
      />
    ),
  });

  return (
    <div className="container-page py-5 sm:py-6">
      <JsonLd
        data={[
          productJsonLd(product, locale),
          breadcrumbJsonLd(locale, tNav("home"), product.breadcrumbs, {
            name: formatProductName(product.name),
            url: pageUrl(productHref(product.slug), locale),
          }),
        ]}
      />
      <Breadcrumbs
        categories={product.breadcrumbs}
        current={formatProductName(product.name)}
      />

      <PackSizes product={product}>
        <div className="mt-4 grid gap-5 md:grid-cols-[minmax(0,1.04fr)_minmax(0,1fr)] md:gap-7 lg:gap-12 xl:gap-16">
          {/* The cell is as tall as the column beside it: the box of the
              pictures stays under the header until that column ends, so
              it is beside an open drawer however long that is, and never
              over what follows the product. */}
          <div className="min-w-0">
            <PackSizeGallery
              fallbackLabel={t("noPicture")}
              className="md:top-header md:sticky"
            />
          </div>

          {/* The column of the decision, open on the page: the name, the
              price, the sizes, the buying row, delivery and payment, and
              then the texts of the product as drawers. */}
          <div className="flex min-w-0 flex-col gap-4 md:gap-[1.125rem] md:self-start">
            {/* The tag of a bestseller, over the name; nothing for a
                product that is none. */}
            <BestsellerTag productId={product.id} className="self-start" />
            {/* A name, not a banner (owner, 2026-12-25): smaller than the
                price under it, with the room between its lines that type
                of this size needs. */}
            <PackSizeHeadline className="font-display text-ink text-[1.375rem] leading-[1.2] text-balance sm:text-2xl sm:leading-[1.2] lg:text-[1.75rem] lg:leading-[1.15] xl:text-[1.875rem]" />
            {subtitle && (
              <p className="text-ink-muted max-w-[56ch] text-base leading-[1.55] lg:text-[1.03125rem]">
                {subtitle}
              </p>
            )}

            <PackSizePrice
              note={
                <Link
                  href="/delivery-and-payment"
                  className="hover:text-ink rounded-xs underline underline-offset-4"
                >
                  {tCommon("priceNote")}
                </Link>
              }
            />

            <div className="grid gap-[0.5625rem]">
              <PackSizePicker />
              <PackSizeNote
                deliveryEstimate={settings?.delivery.estimate[locale] ?? null}
              />
            </div>

            <ProductPurchase />

            <PurchaseInfo
              settings={settings}
              paymentWays={paymentWays}
              locale={locale}
            />

            <ProductInformation label={t("tabs")} sections={sections} />
          </div>
        </div>
      </PackSizes>

      {related && (
        <div className="mt-12 lg:mt-[3.625rem]">
          <ProductRow
            id="product-related"
            title={t("related", { category: related.name })}
            href={{
              pathname: "/category/[slug]",
              params: { slug: related.slug },
            }}
            link={tCommon("viewAll")}
            linkLabel={t("relatedAll", { category: related.name })}
            labels={rowLabels}
            linkLook="pill"
          >
            {related.items.map((item) => (
              <ProductRowItem key={item.variantId}>
                <ProductCard product={item} imageSizes={cardSizes} />
              </ProductRowItem>
            ))}
          </ProductRow>
        </div>
      )}

      {popularItems.length > 0 && (
        <div className="mt-[2.125rem] lg:mt-[2.875rem]">
          <ProductRow
            id="product-popular"
            title={t("popularTitle")}
            href="/products"
            link={tCommon("viewAll")}
            linkLabel={tHome("featuredAll")}
            labels={rowLabels}
            linkLook="pill"
          >
            {popularItems.map((item) => (
              <ProductRowItem key={item.variantId}>
                <ProductCard product={item} imageSizes={cardSizes} />
              </ProductRowItem>
            ))}
          </ProductRow>
        </div>
      )}

      {shopCategories.length > 0 && (
        <div className="mt-[2.125rem] lg:mt-[2.875rem]">
          <CategoryTiles
            id="product-categories"
            title={tHome("categoriesTitle")}
            categories={shopCategories}
            href="/categories"
            link={tHome("seeAll")}
            linkLabel={tHome("categoriesAll")}
            labels={rowLabels}
            linkLook="pill"
          />
        </div>
      )}

      {/* Room for the add-to-cart bar that is fixed above the tab bar. */}
      <div aria-hidden="true" className="h-12 md:hidden" />
    </div>
  );
}

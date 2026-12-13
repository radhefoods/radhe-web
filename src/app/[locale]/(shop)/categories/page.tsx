import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CategoryDirectory } from "@/components/catalogue/category-directory";
import { shopCategories } from "@/features/catalogue/categories";
import { loadCategories } from "@/features/catalogue/data";
import { localeOf } from "@/i18n/locale";
import { alternates, sameHref } from "@/lib/seo/alternates";

type Props = PageProps<"/[locale]/categories">;

// The categories come from the catalogue's cache (five minutes); the page
// itself is kept as long, like a product page.
export const revalidate = 300;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations("catalogue");
  return {
    title: t("categoriesTitle"),
    description: t("categoriesDescription"),
    alternates: alternates(locale, sameHref("/categories")),
  };
}

/**
 * Every category of the shop on one page (owner, 2026-10-24: "See all"
 * beside the popular categories of the home page leads here), as a
 * directory since 2026-12-13 (`CategoryDirectory`): the parent categories
 * in the groups of the header's bar, each a card of one build with its
 * sub-categories as tiles of one width. Only categories with products are
 * shown; the order is the admin's.
 */
export default async function CategoriesPage({ params }: Props) {
  const locale = await localeOf(params);
  const [t, categories] = await Promise.all([
    getTranslations("catalogue"),
    loadCategories(locale).then(shopCategories),
  ]);

  return (
    <div className="container-page space-y-6 py-6 sm:space-y-7 sm:py-8">
      <header className="space-y-1.5">
        <h1 className="font-display text-ink text-3xl sm:text-4xl">
          {t("categoriesTitle")}
        </h1>
        <p className="text-ink-muted max-w-2xl">{t("categoriesIntro")}</p>
      </header>

      {categories.length === 0 ? (
        <p className="glass text-ink-muted rounded-3xl px-5 py-8 text-center">
          {t("categoriesEmpty")}
        </p>
      ) : (
        <CategoryDirectory categories={categories} />
      )}
    </div>
  );
}

import { Grid2x2 } from "lucide-react";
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
 * beside the popular categories of the home page leads here), since
 * 2026-12-20 as one grid of picture cards (`CategoryDirectory`): the
 * parent categories, each a card with its picture, its name and its
 * tagline, without its sub-categories and without a count of its products
 * (owner, 2026-12-25). Beside the
 * title a pill of glass says how many categories there are. Only
 * categories with products are shown; the order is the admin's.
 */
export default async function CategoriesPage({ params }: Props) {
  const locale = await localeOf(params);
  const [t, categories] = await Promise.all([
    getTranslations("catalogue"),
    loadCategories(locale).then(shopCategories),
  ]);

  return (
    <div className="container-page space-y-6 py-6 sm:space-y-7 sm:py-8">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="space-y-1.5">
          <h1 className="font-display text-ink text-3xl sm:text-4xl">
            {t("categoriesTitle")}
          </h1>
          <p className="text-ink-muted max-w-2xl">{t("categoriesIntro")}</p>
        </div>
        {categories.length > 0 && (
          <p className="glass-soft text-ink inline-flex h-10 items-center gap-2 rounded-full pr-4 pl-3 text-sm font-semibold tabular-nums">
            <Grid2x2
              aria-hidden="true"
              className="text-leaf-600 size-[1.0625rem] shrink-0"
            />
            {t("categoriesCount", { count: categories.length })}
          </p>
        )}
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

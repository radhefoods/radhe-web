import { getTranslations } from "next-intl/server";
import { CategoryCard } from "@/components/catalogue/category-card";
import { ProductRow, ProductRowItem } from "@/components/home/product-row";
import { SectionGrid, SectionGridItem } from "@/components/home/section-grid";
import type { StandInPictures } from "@/features/catalogue/categories";
import type { CategoryEntry } from "@/lib/api/types";
import type { ShopLink } from "@/lib/navigation/shop-link";
import type { ComponentProps } from "react";

/**
 * The categories of the shop as a row of cards (`CategoryCard`) that
 * scrolls and turns like the product rows: right under the hero of the
 * home page since 2026-10-24, and as the last row of a product page
 * (there since 2026-10-19 as "Shop by category"; named and linked like
 * the home page's since 2026-11-30). "Popular categories", the link leads
 * to the page of all categories. The order is the admin's, as in the header: the API knows
 * no popularity. `standIns` gives the categories without a picture the
 * picture of their first product. As a section of the admin's homepage
 * (doc 30) the row shows the categories of the section, without stand-ins,
 * its "See all" can be missing (`href: null`), the first pictures of
 * the first section load at once (`eager`), an arrow moves the row by one
 * card (`step`), and with `grid` the cards all show at once in rows
 * (`SectionGrid`) instead of in a row.
 */
export async function CategoryTiles({
  id,
  title,
  categories,
  href = "/products",
  link,
  linkLabel,
  labels,
  standIns = {},
  linkLook,
  eager = 0,
  step,
  grid = false,
}: {
  id: string;
  title: string;
  categories: CategoryEntry[];
  /**
   * Where the link beside the heading leads; all products unless told,
   * and no link at all with `null`.
   */
  href?: ShopLink | null;
  link: string;
  linkLabel: string;
  labels: { back: string; forward: string };
  standIns?: StandInPictures;
  /** Passed on to the row: the product page shows the link as a pill. */
  linkLook?: ComponentProps<typeof ProductRow>["linkLook"];
  /** How many of the first pictures load at once instead of lazily. */
  eager?: number;
  /** Passed on to the row: how far an arrow moves it. */
  step?: ComponentProps<typeof ProductRow>["step"];
  /** Every card at once in rows, without arrows, instead of the row. */
  grid?: boolean;
}) {
  const t = await getTranslations("product");
  // A card of a row: two and a sliver on phones, then three, four, five.
  const sizes =
    "(min-width: 1344px) 228px, (min-width: 1280px) 18vw, (min-width: 1024px) 22vw, (min-width: 640px) 30vw, 44vw";

  const head = { id, title, href, link, linkLabel, linkLook };
  const Item = grid ? SectionGridItem : ProductRowItem;
  const cards = categories.map((category, index) => (
    <Item key={category.id}>
      <CategoryCard
        category={category}
        standIn={standIns[category.id] ?? null}
        sizes={sizes}
        eager={index < eager}
        countLabel={t("productCount", { count: category.productCount })}
      />
    </Item>
  ));

  return grid ? (
    <SectionGrid {...head}>{cards}</SectionGrid>
  ) : (
    <ProductRow {...head} labels={labels} step={step}>
      {cards}
    </ProductRow>
  );
}

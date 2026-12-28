import type { ComponentType, ReactNode } from "react";
import { BrandCard } from "@/components/catalogue/brand-card";
import { CategoryCard } from "@/components/catalogue/category-card";
import { ProductCard } from "@/components/catalogue/product-card";
import { marksBestsellers } from "@/features/catalogue/homepage";
import type { HomepageSection } from "@/lib/api/types";

/**
 * The items of a section of the admin's homepage (doc 30) as cards, in
 * the order answered: products as the cards of the lists (a sold-out one
 * as the lists show it), categories as the category cards, brands as the
 * same card with the brand's name, linked to the product list of the
 * brand. One card per item of the answer: nothing is sorted, filtered,
 * cut or filled up, and no picture stands in for a category without one.
 *
 * Every product card of a section the API marks (`bestsellerTag`,
 * homepage.md 1.5) carries the mark of a bestseller, in a row as in a
 * grid, and no card of any other section does; the cards of categories
 * and of brands have no such mark.
 *
 * Used by a section of the home page (`HomepageSections`) and by the page
 * of one section (`/selection/[id]`), so a card is the same in both.
 *
 * @param Item         what wraps a card: the item of a row or of a grid
 * @param imageSizes   the `sizes` of the picture of a card
 * @param eager        how many of the first pictures load at once
 * @param headingLevel the heading of a product card: under an `h1`, `h2`
 */
export function SectionCards({
  section,
  Item,
  imageSizes,
  eager = 0,
  headingLevel,
}: {
  section: HomepageSection;
  Item: ComponentType<{ children: ReactNode }>;
  imageSizes: string;
  eager?: number;
  headingLevel?: "h2" | "h3";
}) {
  switch (section.type) {
    case "products": {
      const bestseller = marksBestsellers(section);
      return section.items.map((product, index) => (
        // Two cards of a section can be one product (doc 7); the size is unique.
        <Item key={product.variantId}>
          <ProductCard
            product={product}
            imageSizes={imageSizes}
            headingLevel={headingLevel}
            priority={index < eager ? "eager" : false}
            bestseller={bestseller}
          />
        </Item>
      ));
    }
    case "categories":
      return section.items.map((category, index) => (
        <Item key={category.id}>
          <CategoryCard
            category={category}
            sizes={imageSizes}
            eager={index < eager}
          />
        </Item>
      ));
    case "brands":
      return section.items.map((brand, index) => (
        <Item key={brand.name}>
          <BrandCard brand={brand} sizes={imageSizes} eager={index < eager} />
        </Item>
      ));
  }
}

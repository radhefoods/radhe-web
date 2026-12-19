import { getTranslations } from "next-intl/server";
import { BrandCard } from "@/components/catalogue/brand-card";
import { CategoryTiles } from "@/components/catalogue/category-tiles";
import { ProductCard } from "@/components/catalogue/product-card";
import { seeAllLink } from "@/features/catalogue/homepage";
import type { HomepageSection } from "@/lib/api/types";
import { ProductRow, ProductRowItem } from "./product-row";

/** How many pictures of the first section load at once, as "Popular right now" does. */
const EAGER = 4;

/**
 * The home page as the admin arranged it (doc 30): one region per section
 * in the order answered, each with its title as the heading, "See all"
 * where the section offers one, and every item in the order answered.
 * Products are the cards of the lists (a sold-out one as the lists show
 * it), categories the category cards, brands the same card with the
 * brand's name, linked to the product list of the brand.
 *
 * The limit, the order and what is left out are decided by the API, so
 * nothing is sorted, filtered, cut or filled up here, no picture stands in
 * for a category without one, and a row is complete: the browser asks for
 * no further cards. The first pictures of the first section load at once,
 * the others lazily.
 */
export async function HomepageSections({
  sections,
  imageSizes,
}: {
  sections: HomepageSection[];
  /** The `sizes` of the picture of a card of a row. */
  imageSizes: string;
}) {
  const t = await getTranslations("home");
  const labels = { back: t("rowBack"), forward: t("rowForward") };

  return sections.map((section, place) => {
    const eager = place === 0 ? EAGER : 0;
    const row = {
      id: `home-section-${section.id}`,
      title: section.title,
      href: seeAllLink(section),
      link: t("seeAll"),
      // The title is the admin's and need not name a category: "Deals".
      linkLabel: t("sectionAll", { name: section.title }),
      labels,
    };
    switch (section.type) {
      case "products":
        return (
          <ProductRow key={section.id} {...row}>
            {section.items.map((product, index) => (
              // Two cards of a row can be one product (doc 7); the size is unique.
              <ProductRowItem key={product.variantId}>
                <ProductCard
                  product={product}
                  imageSizes={imageSizes}
                  priority={index < eager ? "eager" : false}
                />
              </ProductRowItem>
            ))}
          </ProductRow>
        );
      case "categories":
        return (
          <CategoryTiles
            key={section.id}
            {...row}
            categories={section.items}
            eager={eager}
          />
        );
      case "brands":
        return (
          <ProductRow key={section.id} {...row}>
            {section.items.map((brand, index) => (
              <ProductRowItem key={brand.name}>
                <BrandCard
                  brand={brand}
                  sizes={imageSizes}
                  eager={index < eager}
                />
              </ProductRowItem>
            ))}
          </ProductRow>
        );
    }
  });
}

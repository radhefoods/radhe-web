import { getTranslations } from "next-intl/server";
import { TileArrow, tileCardStyles } from "./category-card";
import { CategoryPicture } from "./category-picture";
import { IntentLink } from "./intent-link";
import type { Category } from "@/lib/api/types";

/**
 * How wide a card's picture is shown: two to a row, then three, four and
 * five. The page is 1280 px wide at most, so the picture of a card of five
 * never passes 228 px.
 */
const SIZES =
  "(min-width: 1344px) 228px, (min-width: 1280px) 18vw, (min-width: 1024px) 22vw, (min-width: 768px) 30vw, 46vw";

/** The pictures of the first line of a wide screen load at once. */
const EAGER = 5;

/**
 * One category of the page of all categories: the card of the shop's
 * category cards (`tileCardStyles`: white, soft corners, lifting under the
 * pointer), one link. The picture leads, four to three, with the arrow in
 * its corner that turns leaf under the pointer; under the picture the name
 * and the tagline, two lines of it at most, and at the foot of the card a
 * leaf pill that says how many products the category holds. The cards of a
 * line are of one height and their pills stand on one line; the pictures of
 * the page are of one size. From `md` a card is between 228 and 314 px
 * wide at every width of the screen, so its name is set in one size there
 * (17 px; 18 px only on the two wide cards of a small tablet) and its text
 * keeps one inset. Nothing lies on the picture but the arrow: the
 * admin's pictures carry the name of the category along their upper edge,
 * and a pill in that corner covered its first letters.
 *
 * The picture is the one the admin gave the category, cropped to the
 * tile; a category without one shows its icon in a medallion of glass on
 * a wash of leaf (`CategoryPicture` with `fallback="icon"`), so that every
 * tile of the page is of one build. (A product's picture does not stand in
 * here as it does on the cards of a row: a packshot on white beside the
 * photographs looked patched, owner 2026-12-13.)
 */
function DirectoryCard({
  category,
  countLabel,
  eager,
}: {
  category: Category;
  /** "12 products", in the visitor's language. */
  countLabel: string;
  /** The picture loads at once: it is among the first of the page. */
  eager: boolean;
}) {
  return (
    <li className="grid">
      <IntentLink
        href={{ pathname: "/category/[slug]", params: { slug: category.slug } }}
        className={tileCardStyles}
      >
        <CategoryPicture
          category={category}
          sizes={SIZES}
          fallback="icon"
          eager={eager}
          className="aspect-[4/3] rounded-lg"
        >
          <TileArrow />
        </CategoryPicture>
        <span className="flex flex-1 flex-col gap-1 px-2 pt-3 pb-2 sm:max-md:px-2.5 sm:max-md:pt-3.5 sm:max-md:pb-2.5">
          <span className="font-display text-ink group-hover:text-leaf-700 text-[1.0625rem] leading-tight transition-colors duration-200 sm:max-md:text-lg">
            {category.name}
          </span>
          {category.tagline && (
            <span className="text-ink-muted line-clamp-2 text-[0.8125rem] leading-snug sm:max-md:text-sm">
              {category.tagline}
            </span>
          )}
          <span className="mt-auto flex pt-2">
            <span className="bg-leaf-50 text-leaf-800 rounded-full px-2.5 py-1 text-xs leading-4 font-bold tabular-nums">
              {countLabel}
            </span>
          </span>
        </span>
      </IntentLink>
    </li>
  );
}

/**
 * The page of all categories as one grid of picture cards (owner,
 * 2026-12-20: "beautiful, premium category cards", without the
 * sub-categories; a directory of panels with their sub-categories as
 * tiles, group by group, from 2026-12-13 until then): every parent
 * category that has products, in the admin's order, two cards to a line on
 * phones, three from `md`, four from `lg` and five from `xl` (owner,
 * 2026-12-25: five to a line on a desktop; four from `xl` until then), the
 * steps of the shop's product grids, so the page uses its whole width and
 * nineteen categories stand in four lines.
 *
 * The sub-categories are not shown on this page only: they stay in the
 * header's menus, on the page of their category and in the filters. The
 * categories, their order, their names, their pictures and their pages
 * are the API's. Everything is HTML from the server: no script is needed
 * to read or to use the page.
 *
 * @param categories the parent categories to show (those with products)
 */
export async function CategoryDirectory({
  categories,
}: {
  categories: Category[];
}) {
  const t = await getTranslations("product");
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {categories.map((category, index) => (
        <DirectoryCard
          key={category.id}
          category={category}
          countLabel={t("productCount", { count: category.productCount })}
          eager={index < EAGER}
        />
      ))}
    </ul>
  );
}

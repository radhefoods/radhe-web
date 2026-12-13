import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { CategoryIcon } from "./category-icon";
import { CategoryPicture } from "./category-picture";
import { IntentLink } from "./intent-link";
import { shopCategories } from "@/features/catalogue/categories";
import { GROUP_ICON } from "@/features/catalogue/category-icon";
import { navItems, sectionsOf } from "@/features/catalogue/navigation";
import { Link } from "@/i18n/navigation";
import type { Category } from "@/lib/api/types";

function categoryHref(slug: string) {
  return { pathname: "/category/[slug]" as const, params: { slug } };
}

/** The place in the page of a group of the directory. */
const anchorOf = (id: string) => `group-${id}`;

/**
 * One parent category of the directory: a white card whose head is one
 * link to the category (a tile of one size, the name, the tagline and how
 * many products it holds; an arrow that turns leaf under the pointer), and
 * under a hairline its sub-categories as tiles of one width, two to a row
 * and three where the card is wide, each a link. A name that needs it
 * takes a second line, so no name is cut and the tiles of a row stay one
 * height.
 *
 * The tile shows the picture the admin gave the category, and until there
 * is one the category's icon, the one of the header's menus: every tile of
 * the page is then of one kind. (A product's picture does not stand in
 * here as it does on the cards of a row: half the categories had one and
 * half had none, and the page looked patched.)
 */
function CategoryPanel({
  category,
  countLabel,
  subcategoriesLabel,
}: {
  category: Category;
  /** "12 products", in the visitor's language. */
  countLabel: string;
  /** The name of the list of sub-categories, for a screen reader. */
  subcategoriesLabel: string;
}) {
  const children = shopCategories(category.children);
  return (
    <li className="surface @container flex flex-col gap-3 rounded-xl p-3">
      <IntentLink
        href={categoryHref(category.slug)}
        className="group flex items-center gap-3.5 rounded-lg"
      >
        <CategoryPicture
          category={category}
          sizes="80px"
          fallback="icon"
          className="size-16 shrink-0 rounded-lg @md:size-20"
        />
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="font-display text-ink group-hover:text-leaf-700 text-[1.0625rem] leading-tight transition-colors duration-200 @md:text-lg">
            {category.name}
          </span>
          {category.tagline && (
            <span className="text-ink-muted line-clamp-2 text-[0.8125rem] leading-snug">
              {category.tagline}
            </span>
          )}
          <span className="text-ink-subtle text-xs font-semibold tabular-nums">
            {countLabel}
          </span>
        </span>
        <span
          aria-hidden="true"
          className="bg-mist/70 text-leaf-700 ease-glass group-hover:leaf-gradient group-hover:shadow-leaf mr-1 hidden size-9 shrink-0 place-items-center rounded-full transition-[background-color,color,box-shadow,transform] duration-200 group-hover:scale-105 group-hover:text-white @sm:grid"
        >
          <ArrowRight className="size-4" strokeWidth={2.5} />
        </span>
      </IntentLink>
      {children.length > 0 && (
        <ul
          aria-label={subcategoriesLabel}
          className="border-ink/7 grid grid-cols-2 gap-1.5 border-t pt-3 @xl:grid-cols-3"
        >
          {children.map((child) => (
            <li key={child.id} className="grid">
              <Link
                href={categoryHref(child.slug)}
                className="bg-mist/55 text-ink-muted hover:bg-leaf-50 hover:text-leaf-800 ease-glass flex min-h-11 items-center rounded-sm px-3 py-1.5 text-[0.8125rem] leading-tight font-semibold transition-[background-color,color,padding] duration-200 hover:pl-3.5"
              >
                <span className="min-w-0 [overflow-wrap:anywhere] hyphens-auto">
                  {child.name}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * The page of all categories as a directory (owner, 2026-12-13; cards with
 * chips of uneven widths under them before): the parent categories in the
 * groups of the header's bar (`navItems`, so the page and the menus tell
 * one story), each group a heading with its icon over a grid of
 * `CategoryPanel`s, one to a row on phones and two from medium screens. A
 * row of pills above leads to each group. A catalogue the header shows
 * without groups (a handful of categories) is one grid without headings.
 *
 * The categories, their order inside a group, their names and their pages
 * are the API's; only the grouping is the shop's. Everything is HTML from
 * the server: no script is needed to read or to use the page.
 *
 * @param categories the parent categories to show (those with products)
 */
export async function CategoryDirectory({
  categories,
}: {
  categories: Category[];
}) {
  const [t, tNav, tProduct] = await Promise.all([
    getTranslations("catalogue"),
    getTranslations("nav"),
    getTranslations("product"),
  ]);
  const sections = sectionsOf(navItems(categories));
  const grid = "grid gap-3 sm:gap-4 md:grid-cols-2";
  const panels = (own: Category[]) =>
    own.map((category) => (
      <CategoryPanel
        key={category.id}
        category={category}
        countLabel={tProduct("productCount", { count: category.productCount })}
        subcategoriesLabel={tNav("subcategoriesOf", { name: category.name })}
      />
    ));

  const groups = sections.flatMap((section) =>
    section.id === null ? [] : [{ ...section, id: section.id }],
  );
  // One group, or a catalogue without groups, needs no headings.
  if (groups.length < 2) {
    return <ul className={grid}>{panels(categories)}</ul>;
  }

  return (
    <div className="space-y-7 sm:space-y-9">
      <nav aria-label={t("categoriesGroups")} className="-mx-4 sm:mx-0">
        <ul className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-1 sm:flex-wrap sm:overflow-visible sm:px-0">
          {groups.map((group) => (
            <li key={group.id} className="shrink-0">
              <a
                href={`#${anchorOf(group.id)}`}
                className="glass-soft text-ink hover:text-leaf-700 ease-glass inline-flex h-10 items-center gap-2 rounded-full pr-4 pl-3 text-sm font-semibold whitespace-nowrap transition-[background-color,color,transform] duration-200 hover:bg-white/90 active:scale-[0.97]"
              >
                <CategoryIcon
                  name={group.id === "other" ? "tag" : GROUP_ICON[group.id]}
                  className="text-leaf-600 size-[1.0625rem] shrink-0"
                />
                {tNav(`groups.${group.id}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {groups.map((group) => {
        const headId = `${anchorOf(group.id)}-title`;
        return (
          <section
            key={group.id}
            id={anchorOf(group.id)}
            aria-labelledby={headId}
            // A pill leads here; the page itself stops clear of the header
            // (`scroll-padding-top` of the root).
            className="space-y-3 sm:space-y-4"
          >
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="bg-leaf-50 text-leaf-700 grid size-9 shrink-0 place-items-center rounded-full"
              >
                <CategoryIcon
                  name={group.id === "other" ? "tag" : GROUP_ICON[group.id]}
                  className="size-[1.125rem]"
                />
              </span>
              <h2
                id={headId}
                className="font-display text-ink text-xl sm:text-[1.375rem]"
              >
                {tNav(`groups.${group.id}`)}
              </h2>
              <span aria-hidden="true" className="bg-ink/9 h-px flex-1" />
            </div>
            <ul className={grid}>{panels(group.categories)}</ul>
          </section>
        );
      })}
    </div>
  );
}

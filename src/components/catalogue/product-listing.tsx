import { Search, SearchX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ComponentProps } from "react";
import { buttonStyles } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { getProductFacets, listProducts } from "@/features/catalogue/data";
import { mergeFacets, visibleFacets } from "@/features/catalogue/facets";
import { filterLabels } from "@/features/catalogue/filter-labels";
import {
  activeFilters,
  clearedFilters,
  hasFilters,
  toProductQuery,
  toSearchParams,
  type ListingState,
} from "@/features/catalogue/listing-state";
import { AreaMessages } from "@/i18n/area-messages";
import { notFound } from "next/navigation";
import { Link, getPathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";

import { JsonLd, itemListJsonLd } from "@/lib/seo/json-ld";
import { ListingControls } from "./filters/listing-controls";
import { ProductGrid } from "./product-grid";

type Href = ComponentProps<typeof Link>["href"];
type BaseHref =
  "/products" | { pathname: "/category/[slug]"; params: { slug: string } };

/**
 * A list of products with filters, sorting and pages: the body of "All
 * products", of a search and of a category. Its state is the address.
 *
 * The products and the counts behind the filters come from the API in
 * one go; the panel shows only the filters the products of this list
 * support. When nothing is left, the page names the one filter whose
 * removal brings back the most products.
 *
 * "All products" and a search show one card per pack size, the sizes of a
 * product together; a category page shows what the admin set for the
 * category (`toProductQuery`, doc PRODUCT_DISPLAY_ORDER). The list's
 * `total` then counts cards and serves the pages; "N products" takes the
 * facets' `total`, which counts products. That number is no longer on
 * the screen (owner, 2026-12-25): a screen reader hears it after a
 * change of the filters, and the button of the phone's filter sheet
 * names it ("Show 74 products").
 */
export async function ProductListing({
  locale,
  base,
  category,
  state,
  listName,
  emptyText,
}: {
  locale: Locale;
  /** The page this list is on; filters and pages link back to it. */
  base: BaseHref;
  /** Slug of the category the list is limited to. */
  category?: string;
  state: ListingState;
  /** Name of the list for search engines. */
  listName: string;
  /** What to say when the unfiltered list is empty. */
  emptyText: string;
}) {
  const [t, tf] = await Promise.all([
    getTranslations("catalogue"),
    getTranslations("filters"),
  ]);
  const query = toProductQuery(state, category);
  const narrowed = hasFilters(state);
  // The counts under the current filters, and those of the whole list: the
  // panel keeps every filter the list has, so nothing jumps while narrowing.
  const [page, current, scope] = await Promise.all([
    listProducts(query, locale),
    getProductFacets(query, locale),
    narrowed
      ? getProductFacets(
          toProductQuery(clearedFilters(state), category),
          locale,
        )
      : null,
  ]);
  // A page number beyond the last page is not a page of the shop.
  if (state.page > 1 && page.items.length === 0) notFound();
  // How the API read the words of a search (doc 28.3): shown, never
  // worked out here. An API from before 2026-12-14 says nothing.
  const search = state.q ? (page.search ?? null) : null;
  const corrected = search?.correction?.applied
    ? search.correction.query
    : null;
  const instead =
    search?.correction && !search.correction.applied
      ? search.correction.query
      : null;
  const others = page.items.length === 0 ? (search?.alternatives ?? []) : [];
  const facets = scope ? mergeFacets(scope, current) : current;
  const visible = visibleFacets(scope ?? current, state);
  const baseHref = typeof base === "string" ? { pathname: base } : base;
  const hrefOf = (
    next: ListingState,
    overrides?: Partial<ListingState>,
  ): Href => ({ ...baseHref, query: toSearchParams(next, overrides) }) as Href;

  // Nothing left: which one filter, taken off, brings back the most products?
  let suggestion: { name: string; count: number; href: Href } | null = null;
  if (page.total === 0 && narrowed) {
    const active = activeFilters(state);
    const totals = await Promise.all(
      active.map(({ without }) =>
        getProductFacets(toProductQuery(without, category), locale)
          .then((result) => result.total)
          .catch(() => 0),
      ),
    );
    const best = totals.reduce(
      (best, total, index) =>
        total > (best === -1 ? 0 : totals[best]) ? index : best,
      -1,
    );
    if (best !== -1) {
      const labels = filterLabels(tf, locale, facets);
      suggestion = {
        name: labels.active(active[best].filter),
        count: totals[best],
        href: hrefOf(active[best].without),
      };
    }
  }

  return (
    <section aria-label={listName}>
      {corrected !== null && (
        <p className="text-ink-muted -mt-2 mb-4 [overflow-wrap:anywhere]">
          {t.rich("searchShowing", {
            query: corrected,
            b: (chunks) => <b className="text-ink font-bold">{chunks}</b>,
          })}
        </p>
      )}
      {instead !== null && (
        <p className="text-ink-muted -mt-2 mb-4 [overflow-wrap:anywhere]">
          {t.rich("searchDidYouMean", {
            query: instead,
            link: (chunks) => (
              <Link
                href={hrefOf(state, { q: instead, page: 1 })}
                className="text-leaf-700 hover:text-leaf-800 font-bold underline underline-offset-4"
              >
                {chunks}
              </Link>
            ),
          })}
        </p>
      )}
      <AreaMessages area="catalogue">
        <ListingControls
          state={state}
          facets={facets}
          visible={visible}
          total={current.total}
          action={getPathname({ href: base, locale })}
        >
          <div className="pt-2">
            {page.items.length === 0 ? (
              <div className="glass flex flex-col items-center gap-3 rounded-3xl px-6 py-14 text-center">
                <SearchX
                  aria-hidden="true"
                  className="text-ink-subtle size-10"
                />
                <h2 className="font-display text-ink text-2xl">
                  {narrowed ? tf("emptyTitle") : t("emptyTitle")}
                </h2>
                <p className="text-ink-muted max-w-md">
                  {narrowed
                    ? tf("emptyText")
                    : state.q
                      ? others.length > 0
                        ? t("emptySearchAlternatives", { query: state.q })
                        : t("emptySearchText", { query: state.q })
                      : emptyText}
                </p>
                {/* The shorter searches of the API that do find something. */}
                {others.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span className="text-ink-muted text-sm font-semibold">
                      {t("searchTry")}
                    </span>
                    {others.map((other) => (
                      <Link
                        key={other.query}
                        href={hrefOf(state, { q: other.query, page: 1 })}
                        className={buttonStyles({
                          variant: "secondary",
                          size: "sm",
                        })}
                      >
                        <Search aria-hidden="true" className="size-4" />
                        {t("searchAlternative", {
                          query: other.query,
                          total: other.total,
                        })}
                      </Link>
                    ))}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {suggestion && (
                    <Link
                      href={suggestion.href}
                      className={buttonStyles({ size: "sm" })}
                    >
                      {tf("emptySuggestion", {
                        name: suggestion.name,
                        count: suggestion.count,
                      })}
                    </Link>
                  )}
                  {narrowed && (
                    <Link
                      href={hrefOf(clearedFilters(state))}
                      className={buttonStyles({
                        variant: "secondary",
                        size: "sm",
                      })}
                    >
                      {tf("clearAll")}
                    </Link>
                  )}
                  {!narrowed && (state.q || category) && (
                    <Link
                      href="/products"
                      className={buttonStyles({
                        variant: "secondary",
                        size: "sm",
                      })}
                    >
                      {t("showAll")}
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <>
                <ProductGrid products={page.items} headingLevel="h2" wide />
                <JsonLd data={itemListJsonLd(listName, page.items, locale)} />
              </>
            )}

            <Pagination
              page={page.page}
              totalPages={page.totalPages}
              hrefOf={(number) => hrefOf(state, { page: number })}
              labels={{
                pagination: t("pagination"),
                previous: t("previous"),
                next: t("next"),
                pageOf: (number, total) => t("pageOf", { page: number, total }),
              }}
              className="pt-8"
            />
          </div>
        </ListingControls>
      </AreaMessages>
    </section>
  );
}

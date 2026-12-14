import { ApiError } from "@/lib/api/errors";
import type { createStoreApi } from "@/lib/api/store-api";
import type {
  Category,
  HighlightRange,
  ProductSummary,
  SearchSuggestions,
  SuggestLimits,
} from "@/lib/api/types";
import { brandOf, formatProductName } from "@/lib/format/product-name";
import { relevantBrands } from "./brand-search";
import { fold, matchCategories } from "./category-search";

// What the search field shows for the words typed. The search is the
// API's (doc 28): one call, `GET /v1/store/search/suggest`, answers the
// terms, categories, brands and products, each in the order to show them,
// and the shop shows them as they come.
//
// An API from before 2026-12-14 has no such route and answers 404. For
// that API alone the same answer is put together from the calls the field
// used until then, with the rules of then (`suggestionsOfOldCalls`). On
// 2026-12-14 the shop's API was such an API. Once it has the route, the
// second half of this file, `category-search.ts` and `brand-search.ts` go.

type Api = Pick<
  ReturnType<typeof createStoreApi>,
  "suggestSearch" | "listProducts" | "getProductFacets"
>;

/** How long a 404 of the route is believed before it is asked again. */
const ASK_AGAIN_MS = 5 * 60_000;
/** Until when the API is taken to have no suggest route; 0: not known. */
let withoutRouteUntil = 0;

/** The suggestions for `q`, at most as many of each kind as `limits` say. */
export async function searchSuggestions(
  api: Api,
  q: string,
  limits: SuggestLimits,
  tree: readonly Category[],
  signal?: AbortSignal,
): Promise<SearchSuggestions> {
  if (Date.now() >= withoutRouteUntil) {
    try {
      return await api.suggestSearch({ q, ...limits }, { signal });
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
      withoutRouteUntil = Date.now() + ASK_AGAIN_MS;
    }
  }
  return suggestionsOfOldCalls(api, q, limits, tree, signal);
}

// --- For an API without the route ---------------------------------------------

/** How many products the old list call is asked for: their names give the terms. */
const ASKED = 12;

/** The beginnings of the words of a text that a typed word begins. */
function beginnings(text: string, typed: string[]): HighlightRange[] {
  const ranges: HighlightRange[] = [];
  for (const match of text.matchAll(/\S+/g)) {
    const hit = typed.find((word) => fold(match[0]).startsWith(word));
    if (hit) ranges.push([match.index, match.index + hit.length]);
  }
  return ranges;
}

/**
 * The words of the names and brands found that begin with a word typed,
 * the most frequent first, never the words typed themselves.
 */
function termsOf(products: ProductSummary[], q: string): string[] {
  const typed = fold(q).split(/\s+/).filter(Boolean);
  const whole = fold(q);
  const counts = new Map<string, { text: string; n: number }>();
  for (const product of products) {
    const text = `${formatProductName(product.name)} ${brandOf(product.brand) ?? ""}`;
    for (const raw of text.split(/[\s/,()]+/)) {
      const word = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
      const folded = fold(word);
      if (word.length < 3 || folded === whole) continue;
      if (!typed.some((w) => folded.startsWith(w))) continue;
      const entry = counts.get(folded) ?? { text: word, n: 0 };
      entry.n += 1;
      counts.set(folded, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.n - a.n).map((e) => e.text);
}

/**
 * The answer of the suggest route, made from the list and the facets of
 * the same words: the products as the list orders them, the terms from
 * their names, the categories matched against the tree of the header, the
 * brands that stand out among the facets. No corrections, no marks in
 * product names: that API does not know them.
 */
export async function suggestionsOfOldCalls(
  api: Pick<Api, "listProducts" | "getProductFacets">,
  q: string,
  limits: SuggestLimits,
  tree: readonly Category[],
  signal?: AbortSignal,
): Promise<SearchSuggestions> {
  const [list, facets] = await Promise.all([
    api.listProducts({ q, limit: ASKED, view: "product" }, { signal }),
    // Without the facets there are no brands; the rest still shows.
    limits.brands > 0
      ? api.getProductFacets({ q }, { signal }).catch(() => null)
      : null,
  ]);
  const typed = fold(q).split(/\s+/).filter(Boolean);
  const counts = new Map(
    (facets?.brands ?? []).map((brand) => [brandOf(brand.value), brand.count]),
  );
  const found = list.items.length > 0;
  return {
    search: { query: q, correction: null, alternatives: [], packSize: null },
    terms: termsOf(list.items, q)
      .slice(0, limits.terms)
      .map((text) => ({ text, highlight: beginnings(text, typed) })),
    categories: (found ? matchCategories(tree, q, limits.categories) : []).map(
      ({ category, parent }) => ({
        id: category.id,
        slug: category.slug,
        name: category.name,
        parent: parent
          ? { id: parent.id, slug: parent.slug, name: parent.name }
          : null,
        level: category.level,
        productCount: category.productCount,
        matchCount: 0,
        highlight: beginnings(category.name, typed),
      }),
    ),
    brands: (found
      ? relevantBrands(facets?.brands ?? [], q, limits.brands)
      : []
    ).map((name) => ({
      name,
      productCount: counts.get(name) ?? 0,
      highlight: beginnings(name, typed),
    })),
    products: {
      items: list.items
        .slice(0, limits.limit)
        .map((item) => ({ ...item, highlight: { name: [], brand: [] } })),
      total: list.total,
    },
  };
}

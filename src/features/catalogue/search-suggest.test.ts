import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import type {
  Category,
  ProductFacets,
  ProductList,
  ProductSummary,
  SearchSuggestions,
} from "@/lib/api/types";
import { searchSuggestions, suggestionsOfOldCalls } from "./search-suggest";

const LIMITS = { limit: 2, terms: 5, categories: 4, brands: 5 };

const product = (name: string, brand: string | null): ProductSummary =>
  ({ id: name, variantId: `${name}-v`, name, brand }) as ProductSummary;

const category = (
  name: string,
  productCount: number,
  children: Category[] = [],
): Category =>
  ({
    id: name,
    slug: name.toLowerCase().replace(/\W+/g, "-"),
    name,
    level: 1,
    productCount,
    children,
  }) as Category;

const TREE = [
  category("Spices & Masalas", 228, [category("Masala Blends", 74)]),
  category("Rice", 75),
];

const LIST = {
  items: [
    product("Garam Masala", "MDH"),
    product("Kesar Mango", "N/A"),
    product("Masala Chai", "MDH"),
  ],
  total: 9,
} as ProductList;

const FACETS = {
  brands: [
    { value: "MDH", count: 6 },
    { value: "N/A", count: 2 },
    { value: "Tata", count: 1 },
  ],
} as ProductFacets;

const notFound = () =>
  new ApiError({ status: 404, code: "NOT_FOUND", message: "Cannot GET" });

describe("searchSuggestions", () => {
  it("shows what the API answers, and asks nothing else", async () => {
    const answer = { search: { query: "ma" } } as SearchSuggestions;
    const api = {
      suggestSearch: vi.fn().mockResolvedValue(answer),
      listProducts: vi.fn(),
      getProductFacets: vi.fn(),
    };
    const signal = new AbortController().signal;
    await expect(
      searchSuggestions(api, "ma", LIMITS, TREE, signal),
    ).resolves.toBe(answer);
    expect(api.suggestSearch).toHaveBeenCalledWith(
      { q: "ma", ...LIMITS },
      { signal },
    );
    expect(api.listProducts).not.toHaveBeenCalled();
    expect(api.getProductFacets).not.toHaveBeenCalled();
  });

  it("passes on every failure but the missing route", async () => {
    const busy = new ApiError({
      status: 429,
      code: "RATE_LIMITED",
      message: "Too many requests",
    });
    const api = {
      suggestSearch: vi.fn().mockRejectedValue(busy),
      listProducts: vi.fn(),
      getProductFacets: vi.fn(),
    };
    await expect(searchSuggestions(api, "ma", LIMITS, TREE)).rejects.toBe(busy);
    expect(api.listProducts).not.toHaveBeenCalled();
  });

  // Last: from here on this module takes the API to be without the route.
  it("an API without the route is asked the old calls, and not for the route again at once", async () => {
    const api = {
      suggestSearch: vi.fn().mockRejectedValue(notFound()),
      listProducts: vi.fn().mockResolvedValue(LIST),
      getProductFacets: vi.fn().mockResolvedValue(FACETS),
    };
    const first = await searchSuggestions(api, "ma", LIMITS, TREE);
    expect(first.products.total).toBe(9);
    await searchSuggestions(api, "mas", LIMITS, TREE);
    expect(api.suggestSearch).toHaveBeenCalledTimes(1);
    expect(api.listProducts).toHaveBeenCalledTimes(2);
  });
});

describe("suggestionsOfOldCalls", () => {
  const api = {
    listProducts: vi.fn().mockResolvedValue(LIST),
    getProductFacets: vi.fn().mockResolvedValue(FACETS),
  };

  it("puts the answer of the suggest route together from the list and the facets", async () => {
    const answer = await suggestionsOfOldCalls(api, "ma", LIMITS, TREE);
    expect(api.listProducts).toHaveBeenCalledWith(
      { q: "ma", limit: 12, view: "product" },
      { signal: undefined },
    );
    expect(answer.search).toEqual({
      query: "ma",
      correction: null,
      alternatives: [],
      packSize: null,
    });
    // The words of the names found that begin with the typed word.
    expect(answer.terms).toEqual([
      { text: "Masala", highlight: [[0, 2]] },
      { text: "Mango", highlight: [[0, 2]] },
    ]);
    expect(
      answer.categories.map((entry) => [entry.name, entry.parent?.name]),
    ).toEqual([
      ["Masala Blends", "Spices & Masalas"],
      ["Spices & Masalas", undefined],
    ]);
    expect(answer.categories[1].highlight).toEqual([[9, 11]]);
    // A placeholder is no brand; one product is not enough to stand out.
    expect(answer.brands).toEqual([
      { name: "MDH", productCount: 6, highlight: [] },
    ]);
    expect(answer.products.items.map((item) => item.name)).toEqual([
      "Garam Masala",
      "Kesar Mango",
    ]);
    expect(answer.products.items[0].highlight).toEqual({ name: [], brand: [] });
    expect(answer.products.total).toBe(9);
  });

  it("shows the products without brands when the facets fail", async () => {
    const answer = await suggestionsOfOldCalls(
      {
        listProducts: vi.fn().mockResolvedValue(LIST),
        getProductFacets: vi.fn().mockRejectedValue(new Error("down")),
      },
      "ma",
      LIMITS,
      TREE,
    );
    expect(answer.brands).toEqual([]);
    expect(answer.products.items).toHaveLength(2);
  });

  it("suggests nothing beside no products", async () => {
    const answer = await suggestionsOfOldCalls(
      {
        listProducts: vi.fn().mockResolvedValue({ items: [], total: 0 }),
        getProductFacets: vi.fn().mockResolvedValue({ brands: [] }),
      },
      "rice xyz",
      LIMITS,
      TREE,
    );
    expect(answer).toMatchObject({
      terms: [],
      categories: [],
      brands: [],
      products: { items: [], total: 0 },
    });
  });
});

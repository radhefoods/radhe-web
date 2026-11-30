"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpLeft, Search, SearchX, Tag, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { CategoryIcon } from "@/components/catalogue/category-icon";
import { ProductImage } from "@/components/catalogue/product-image";
import { Spinner } from "@/components/ui/spinner";
import { fewLeft, orderingReason } from "@/features/catalogue/availability";
import { categoryIconKey } from "@/features/catalogue/category-icon";
import {
  fold,
  matchCategories,
  type CategoryMatch,
} from "@/features/catalogue/category-search";
import { getPathname, Link, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import type { Category, ProductSummary } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatBasePrice, formatMoney } from "@/lib/format/money";
import {
  brandOf,
  formatPackSize,
  formatProductName,
} from "@/lib/format/product-name";

/** How long typing is left alone before the API is asked. */
const SUGGEST_DELAY_MS = 250;
/** How many products the panel shows for the words typed. */
const PRODUCTS = 4;
/** How many search terms, categories and brands stand beside them. */
const TERMS = 4;
const CATEGORIES = 3;
const BRANDS = 3;
/** The products of the empty field: the featured ones, and the popular. */
const RECOMMENDED = 4;
const POPULAR = 4;
/** The categories of the empty field, as chips; and those to browse. */
const POPULAR_CATEGORIES = 6;
const BROWSE = 3;
/** The limits of `q` (doc 7.2). */
const MIN_QUERY = 2;
const MAX_QUERY = 80;
/** How long the old content fades before the next takes its place. */
const FADE_MS = 150;
/** How long the panel takes to fold up before it leaves the page. */
const EXIT_MS = 220;

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/**
 * The two moments of something that unfolds and folds up: `present` is
 * true while it is open and for `exitMs` longer once it closed, the time
 * its closing takes; `entered` turns true one painted frame after it
 * opened, so that the first frame is painted folded and the opening runs
 * as a transition, and is false at once when it closes.
 */
function useUnfolding(
  open: boolean,
  exitMs: number,
): { present: boolean; entered: boolean } {
  const [seen, setSeen] = useState(open);
  const [lingering, setLingering] = useState(false);
  const [raised, setRaised] = useState(false);
  // The change of `open` is noticed in the render that brings it, so that
  // nothing is painted in between.
  if (seen !== open) {
    setSeen(open);
    if (open) setRaised(false);
    else setLingering(true);
  }
  useEffect(() => {
    if (!lingering) return;
    const timer = window.setTimeout(() => setLingering(false), exitMs);
    return () => window.clearTimeout(timer);
  }, [lingering, exitMs]);
  useEffect(() => {
    if (!open) return;
    let second = 0;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => setRaised(true));
    });
    return () => {
      window.cancelAnimationFrame(first);
      window.cancelAnimationFrame(second);
    };
  }, [open]);
  return { present: open || lingering, entered: open && raised };
}

/** The height of an element, kept up to date as its content changes. */
function useMeasuredHeight(): [
  (element: HTMLDivElement | null) => void | (() => void),
  number,
] {
  const [height, setHeight] = useState(0);
  const ref = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setHeight(element.getBoundingClientRect().height),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, height];
}

/**
 * The content on show follows the content wanted, one fade behind: when
 * the key of the wanted content changes, the old content stays `leaving`
 * for `ms`, then the content wanted at that moment takes its place. The
 * same key with new data is shown at once, without a fade.
 */
function useCrossfade<T extends { key: string }>(
  target: T | null,
  ms: number,
): { content: T | null; leaving: boolean } {
  const [shown, setShown] = useState<T | null>(null);
  const latest = useRef<T | null>(null);
  useEffect(() => {
    latest.current = target;
  }, [target]);
  const stale = target !== null && (shown === null || shown.key !== target.key);
  const first = shown === null;
  useEffect(() => {
    if (!stale) return;
    const timer = window.setTimeout(
      () => setShown(latest.current),
      first ? 0 : ms,
    );
    return () => window.clearTimeout(timer);
  }, [stale, first, ms]);
  const content =
    shown !== null && target !== null && shown.key === target.key
      ? target
      : shown;
  return { content, leaving: stale && shown !== null };
}

/**
 * The words of the names and brands found that begin with a word typed:
 * the search terms the customer may have meant, the most frequent first,
 * never the words typed themselves.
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
  return [...counts.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, TERMS)
    .map((entry) => entry.text);
}

/** The text with the beginnings that match a word typed marked. */
function highlight(text: string, q: string): ReactNode {
  const typed = fold(q).split(/\s+/).filter(Boolean);
  if (typed.length === 0) return text;
  return text.split(/(\s+)/).map((part, index) => {
    const hit = typed.find((w) => fold(part).startsWith(w));
    if (!hit || part.trim() === "") {
      return <Fragment key={index}>{part}</Fragment>;
    }
    return (
      <Fragment key={index}>
        <mark className="bg-prism-lilac/60 rounded-[0.25rem] px-px font-bold text-inherit">
          {part.slice(0, hit.length)}
        </mark>
        {part.slice(hit.length)}
      </Fragment>
    );
  });
}

/** The address of the full results, as Enter sends it. */
const resultsHref = (q: string) =>
  ({ pathname: "/products", query: { q } }) as const;
const brandHref = (brand: string) =>
  ({ pathname: "/products", query: { brand } }) as const;
const productHref = (product: ProductSummary) =>
  ({ pathname: "/products/[slug]", params: { slug: product.slug } }) as const;
const categoryHref = (category: Category) =>
  ({ pathname: "/category/[slug]", params: { slug: category.slug } }) as const;

type Href =
  | ReturnType<typeof resultsHref>
  | ReturnType<typeof brandHref>
  | ReturnType<typeof productHref>
  | ReturnType<typeof categoryHref>;

/** What the panel shows: one of these, keyed so that a change fades. */
type Content =
  | { kind: "loading"; key: string }
  | {
      kind: "default";
      key: string;
      /** The right column: the featured products, or the popular without any. */
      lead: ProductSummary[];
      featured: boolean;
      /** The left column: the popular products beside featured ones. */
      popular: ProductSummary[];
      categories: Category[];
    }
  | {
      kind: "results";
      key: string;
      q: string;
      terms: string[];
      categories: CategoryMatch[];
      brands: string[];
      products: ProductSummary[];
      total: number;
    }
  | { kind: "nothing"; key: string; q: string; browse: Category[] }
  | { kind: "error"; key: string; q: string };

/**
 * The addresses the arrow keys can stand on, in the order the entries are
 * drawn: the left column, then the right one.
 */
function entriesOf(content: Content): Href[] {
  switch (content.kind) {
    case "default":
      return [
        ...content.popular.map(productHref),
        ...content.categories.map(categoryHref),
        ...content.lead.map(productHref),
      ];
    case "results": {
      const { q, terms, categories, brands, products, total } = content;
      const entries: Href[] = [];
      if (terms.length === 0) entries.push(resultsHref(q));
      for (const term of terms) entries.push(resultsHref(term));
      for (const match of categories) {
        entries.push(categoryHref(match.category));
      }
      for (const brand of brands) entries.push(brandHref(brand));
      for (const product of products) entries.push(productHref(product));
      if (total > products.length) entries.push(resultsHref(q));
      return entries;
    }
    case "nothing":
      return content.browse.map(categoryHref);
    default:
      return [];
  }
}

const optionId = (id: string, index: number) => `${id}-option-${index}`;

const eyebrow =
  "reveal-stagger text-ink-subtle flex min-h-7 items-center gap-1.5 px-3 pt-1 pb-0.5 text-[0.71875rem] leading-4 font-bold tracking-[0.09em] uppercase";

const beatOf = (beat: number) => ({ "--i": beat }) as CSSProperties;

/* A key of the keyboard, drawn: the "/" in the field, the arrows of the hint. */
const keycap =
  "text-ink-muted grid h-6 min-w-6 shrink-0 place-items-center rounded-[0.4375rem] bg-white/60 px-[0.4375rem] font-sans text-xs leading-none font-semibold shadow-[inset_0_0_0_1px_rgb(23_33_27/0.09),0_1px_0_rgb(23_33_27/0.09)]";

/**
 * The product search (owner, 2026-11-30: "Prism Edge", design 12 of the
 * Glass System Lab): a field of glass with softly rounded corners whose
 * rim carries a band of colour that wakes and flows while the focus is in
 * it; the icon at its start, and at its end the key that leads to it ("/"),
 * the cross that empties it and the leaf button that sends it. A plain
 * form that leads to the product list with `?q=`, so it works before any
 * script has loaded; Enter and the button both send it.
 *
 * With the focus in the field the page behind dims and a panel of glass
 * unfolds under the field, flush with its two edges (owner, 2026-10-28
 * and 2026-10-29), with the same rim and a light that follows the
 * pointer. While the field is empty: the popular products and the first
 * categories of the shop on the left, the products the admin marked as
 * featured on the right. From two characters on: on the left the search
 * terms the words so far lead to, the categories whose names they begin
 * (matched in the browser against the tree the header has anyway) and the
 * brands from the facets of the same words; on the right up to four
 * products the API finds (`GET /v1/store/products?q=…`, one request per
 * pause of 250 ms) and the way to all of them. Words that find nothing
 * offer three categories to browse instead.
 *
 * Each change of content fades out, the panel glides to its new height,
 * and the new entries appear one beat after another; a click outside,
 * Escape and every way out of it fold the panel up again. Arrow keys walk
 * the entries, Enter opens the chosen one, "/" anywhere on the page leads
 * to the field; the reduced-motion preference stills it all. Only the
 * newest answer is ever shown: the answers are keyed by the words they
 * were asked for.
 *
 * Not kept: what a customer searched for before. The shop stores nothing
 * in the browser that it does not need.
 */
export function SearchForm({
  defaultValue,
  id,
  className,
  categories = [],
}: {
  defaultValue?: string;
  /** Ids must be unique on a page. */
  id: string;
  className?: string;
  /** The category tree, for the categories the panel suggests. */
  categories?: Category[];
}) {
  const t = useTranslations("common");
  const tProduct = useTranslations("product");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const wrapper = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue ?? "");
  const [open, setOpen] = useState(false);
  /** The entry the arrow keys stand on, for the content it was chosen in. */
  const [chosen, setChosen] = useState<{ key: string; index: number } | null>(
    null,
  );

  const q = useDebounced(value.trim(), SUGGEST_DELAY_MS);
  const asked = open && q.length >= MIN_QUERY && q.length <= MAX_QUERY;
  const results = useQuery({
    queryKey: ["search-suggestions", locale, q],
    // One entry per product, as the default size (doc 7.2 `view`); the
    // answer's `total` tells whether there is more to see.
    queryFn: ({ signal }) =>
      api.listProducts({ q, limit: PRODUCTS, view: "product" }, { signal }),
    enabled: asked,
    staleTime: 60_000,
    retry: false,
  });
  const facets = useQuery({
    queryKey: ["search-brands", locale, q],
    queryFn: ({ signal }) => api.getProductFacets({ q }, { signal }),
    enabled: asked,
    staleTime: 60_000,
    retry: false,
  });
  const recommended = useQuery({
    queryKey: ["search-recommended", locale],
    queryFn: ({ signal }) =>
      api.listProducts(
        { featured: true, limit: RECOMMENDED, view: "product" },
        { signal },
      ),
    enabled: open,
    staleTime: 300_000,
    retry: false,
  });
  const popular = useQuery({
    queryKey: ["search-popular", locale],
    queryFn: ({ signal }) =>
      api.listProducts(
        { limit: RECOMMENDED + POPULAR, view: "product" },
        { signal },
      ),
    enabled: open,
    staleTime: 300_000,
    retry: false,
  });
  const defaultsSettled =
    (recommended.data !== undefined || recommended.isError) &&
    (popular.data !== undefined || popular.isError);
  const featured = recommended.data?.items;
  const catalogue = popular.data?.items;
  const brandFacets = facets.data?.brands;

  const target = useMemo<Content | null>(() => {
    if (!open) return null;
    if (asked) {
      if (results.data) {
        const products = results.data.items.slice(0, PRODUCTS);
        if (products.length === 0) {
          return {
            kind: "nothing",
            key: `nothing:${q}`,
            q,
            browse: categories.slice(0, BROWSE),
          };
        }
        const brands = (brandFacets ?? [])
          .map((brand) => brandOf(brand.value))
          .filter((brand): brand is string => brand !== null)
          .slice(0, BRANDS);
        return {
          kind: "results",
          key: `results:${q}`,
          q,
          terms: termsOf(products, q),
          categories: matchCategories(categories, q, CATEGORIES),
          brands,
          products,
          total: results.data.total,
        };
      }
      if (results.isError) return { kind: "error", key: `error:${q}`, q };
      return { kind: "loading", key: "loading" };
    }
    if (!defaultsSettled) return { kind: "loading", key: "loading" };
    const tiles = featured ?? [];
    const seen = new Set(tiles.map((product) => product.id));
    const rest = (catalogue ?? [])
      .filter((product) => !seen.has(product.id))
      .slice(0, POPULAR);
    const chips = categories.slice(0, POPULAR_CATEGORIES);
    if (tiles.length === 0 && rest.length === 0 && chips.length === 0) {
      return null;
    }
    return {
      kind: "default",
      key: "default",
      lead: tiles.length > 0 ? tiles : rest,
      featured: tiles.length > 0,
      popular: tiles.length > 0 ? rest : [],
      categories: chips,
    };
  }, [
    open,
    asked,
    q,
    results.data,
    results.isError,
    brandFacets,
    defaultsSettled,
    featured,
    catalogue,
    categories,
  ]);

  const showing = target !== null;
  const { present, entered } = useUnfolding(showing, EXIT_MS);
  const [measure, height] = useMeasuredHeight();
  const { content, leaving } = useCrossfade(target, FADE_MS);
  const entries = useMemo(() => (content ? entriesOf(content) : []), [content]);
  const active =
    content !== null && chosen?.key === content.key ? chosen.index : -1;
  const listId = `${id}-suggestions`;
  const setActive = (index: number) => {
    if (content) setChosen({ key: content.key, index });
  };

  // The entry the keys stand on stays in view of a scrolling panel.
  useEffect(() => {
    if (active < 0) return;
    document
      .getElementById(optionId(id, active))
      ?.scrollIntoView({ block: "nearest" });
  }, [id, active]);

  // "/" anywhere on the page leads to the field, unless something is
  // being typed somewhere.
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const from = event.target;
      if (
        from instanceof HTMLElement &&
        (from.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(from.tagName))
      ) {
        return;
      }
      const field = input.current;
      // Only the field that is on show (the page may hold a hidden one).
      if (!field || field.offsetParent === null) return;
      event.preventDefault();
      field.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function close() {
    setOpen(false);
    setChosen(null);
  }

  /**
   * The customer is on the way to a page: the panel folds up and the field
   * gives up the focus, so that a phone puts its keyboard away and the
   * next visit to the field opens the panel again.
   */
  function leave() {
    close();
    // By its id, not by the ref: the entries are drawn by helpers that run
    // while the form renders, and those must not reach for a ref.
    document.getElementById(id)?.blur();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    // The browser's own check (two characters at least) has passed.
    event.preventDefault();
    leave();
    router.push(resultsHref(value.trim()));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        close();
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const count = entries.length;
      if (count === 0) return;
      // From the field, down goes to the first entry and up to the last.
      setActive(
        event.key === "ArrowDown"
          ? (active + 1) % count
          : active < 0
            ? count - 1
            : (active - 1 + count) % count,
      );
      return;
    }
    if (event.key === "Enter" && open && active >= 0) {
      event.preventDefault();
      const href = entries[active];
      leave();
      if (href) router.push(href);
    }
  }

  /** The light on the panel follows the pointer. */
  function onPanelPointerMove(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty(
      "--lx",
      `${event.clientX - box.left}px`,
    );
    event.currentTarget.style.setProperty(
      "--ly",
      `${event.clientY - box.top}px`,
    );
  }

  // --- The entries ----------------------------------------------------------

  // Every entry of the panel is an option of the one list, lit while the
  // keys or the pointer stand on it, revealed `beat` beats after the first
  // thing in the panel. The headings over the groups are for the eye; the
  // groups carry the same words as their label.
  const option = (index: number, beat: number, className: string) => ({
    id: optionId(id, index),
    role: "option" as const,
    "aria-selected": active === index,
    onClick: leave,
    onMouseEnter: () => setActive(index),
    style: beatOf(beat),
    className: cn("reveal-stagger group/option", className),
  });

  /* A row: an icon, words, and something quiet at its end. Lit, it lies
     on a wash from mint to lilac. */
  const rowLook = (index: number) =>
    cn(
      "flex min-h-11 w-full min-w-0 items-center gap-3 rounded-[0.875rem] px-3 py-1.5 text-[0.9375rem] transition-[background-color,box-shadow] duration-150",
      active === index
        ? "from-prism-mint/34 to-prism-lilac/30 bg-linear-to-r"
        : "hover:bg-ink/5",
    );

  /* A chip: a category or a brand as a pill of clear glass. */
  const chipLook = (index: number) =>
    cn(
      "ease-glass inline-flex min-h-9 items-center gap-[0.4375rem] rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition-[background-color,box-shadow,transform] duration-200",
      active === index
        ? "bg-white shadow-[inset_0_0_0_1.5px_var(--color-prism-violet)]"
        : "bg-white/62 shadow-[inset_0_0_0_1px_rgb(23_33_27/0.1)] hover:bg-white",
    );

  const productRow = (product: ProductSummary, index: number, beat: number) => {
    const onSale = product.pricing.onSale;
    const brand = brandOf(product.brand);
    const gone = orderingReason(product.ordering);
    const left = fewLeft(product.ordering);
    return (
      <Link
        key={product.variantId}
        href={productHref(product)}
        {...option(
          index,
          beat,
          cn(rowLook(index), "min-h-[4.125rem] py-[0.4375rem] pl-2"),
        )}
      >
        <span className="block size-[3.25rem] shrink-0 overflow-hidden rounded-sm bg-white p-0.5 shadow-[inset_0_0_0_1px_rgb(23_33_27/0.07)]">
          <ProductImage
            image={product.image}
            alt=""
            sizes="52px"
            fallbackLabel=""
          />
        </span>
        <span className="grid min-w-0 flex-1 text-left leading-snug">
          {brand && (
            <span className="text-ink-subtle truncate text-[0.6875rem] font-bold tracking-[0.08em] uppercase">
              {brand}
            </span>
          )}
          <span className="truncate font-semibold">
            {formatProductName(product.name)}{" "}
            <span className="text-ink-muted font-medium">
              ({formatPackSize(product.packSize)})
            </span>
          </span>
          <span className="text-ink-muted truncate text-[0.8125rem] tabular-nums">
            {formatBasePrice(product.pricing.basePrice, locale)}
            {gone ? (
              <>
                {" · "}
                <span className="font-semibold text-red-800">
                  {tProduct(`reason.${gone}`)}
                </span>
              </>
            ) : (
              left !== null && (
                <>
                  {" · "}
                  <span className="text-wheat-800 font-semibold">
                    {tProduct("badge.fewLeft", { count: left })}
                  </span>
                </>
              )
            )}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end tabular-nums">
          <span
            className={cn(
              "text-[0.96875rem] leading-tight font-bold",
              onSale && "text-red-600",
            )}
          >
            {formatMoney(product.pricing.price, locale)}
          </span>
          {onSale && (
            <s className="text-ink-subtle text-xs">
              {formatMoney(product.pricing.regularPrice, locale)}
            </s>
          )}
        </span>
      </Link>
    );
  };

  const termRow = (
    key: string,
    href: Href,
    index: number,
    beat: number,
    label: ReactNode,
  ) => (
    <Link key={key} href={href} {...option(index, beat, rowLook(index))}>
      <Search
        aria-hidden="true"
        className="text-prism-teal size-[1.0625rem] shrink-0"
        strokeWidth={2.25}
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <ArrowUpLeft
        aria-hidden="true"
        className={cn(
          "text-ink-subtle size-4 shrink-0 transition-opacity duration-150",
          active === index ? "opacity-100" : "opacity-0",
        )}
      />
    </Link>
  );

  const categoryRow = (
    { category, parent }: CategoryMatch,
    words: string,
    index: number,
    beat: number,
  ) => (
    <Link
      key={category.id}
      href={categoryHref(category)}
      {...option(index, beat, rowLook(index))}
    >
      <CategoryIcon
        name={
          parent && categoryIconKey(category) === "tag"
            ? categoryIconKey(parent)
            : categoryIconKey(category)
        }
        className="text-prism-blue size-[1.125rem] shrink-0"
      />
      <span className="min-w-0 flex-1 truncate">
        {highlight(category.name, words)}
        {parent && (
          <span className="text-ink-muted text-[0.8125rem]">
            {" "}
            {t("searchIn", { parent: parent.name })}
          </span>
        )}
      </span>
      <span className="text-ink-muted shrink-0 text-[0.8125rem] tabular-nums">
        {tProduct("productCount", { count: category.productCount })}
      </span>
    </Link>
  );

  const categoryChip = (category: Category, index: number, beat: number) => (
    <Link
      key={category.id}
      href={categoryHref(category)}
      {...option(index, beat, chipLook(index))}
    >
      <CategoryIcon
        name={categoryIconKey(category)}
        className="text-ink-subtle size-[0.9375rem] shrink-0"
      />
      {category.name}
    </Link>
  );

  /** A group of entries under its small heading. */
  const group = (
    label: ReactNode,
    name: string,
    beat: number,
    children: ReactNode,
  ) => (
    <div role="group" aria-label={name} className="grid min-w-0 content-start">
      <p aria-hidden="true" className={eyebrow} style={beatOf(beat)}>
        {label}
      </p>
      {children}
    </div>
  );

  const rows = "grid min-w-0 gap-0.5";
  const chips = "flex flex-wrap gap-2 px-3 pt-1 pb-2";
  const columns =
    "grid gap-x-3 gap-y-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]";
  const column = "grid min-w-0 content-start gap-1.5";

  let body: ReactNode = null;
  if (content?.kind === "loading") {
    body = (
      <p
        className="reveal-stagger text-ink-muted flex items-center gap-2.5 px-3 py-2.5 text-sm"
        style={beatOf(0)}
      >
        <Spinner className="size-4" />
        {t("searching")}
      </p>
    );
  } else if (content?.kind === "default") {
    const { lead, popular: rest, categories: popularCategories } = content;
    let index = 0;
    let beat = 0;
    const left: ReactNode[] = [];
    if (rest.length > 0) {
      const head = beat++;
      left.push(
        <Fragment key="popular">
          {group(
            t("searchPopular"),
            t("searchPopular"),
            head,
            <div className={rows}>
              {rest.map((product) => productRow(product, index++, beat++))}
            </div>,
          )}
        </Fragment>,
      );
    }
    if (popularCategories.length > 0) {
      const head = beat++;
      left.push(
        <Fragment key="categories">
          {group(
            t("searchPopularCategories"),
            t("searchPopularCategories"),
            head,
            <div className={chips}>
              {popularCategories.map((category) =>
                categoryChip(category, index++, beat++),
              )}
            </div>,
          )}
        </Fragment>,
      );
    }
    const leadName = content.featured
      ? t("searchRecommended")
      : t("searchPopular");
    const leadHead = beat++;
    body = (
      <div className={cn(left.length > 0 && lead.length > 0 && columns)}>
        {left.length > 0 && <div className={column}>{left}</div>}
        {lead.length > 0 && (
          <div className={column}>
            {group(
              leadName,
              leadName,
              leadHead,
              <div className={rows}>
                {lead.map((product) => productRow(product, index++, beat++))}
              </div>,
            )}
          </div>
        )}
      </div>
    );
  } else if (content?.kind === "results") {
    const {
      q: words,
      terms,
      categories: found,
      brands,
      products,
      total,
    } = content;
    let index = 0;
    let beat = 0;
    const termsHead = beat++;
    const termRows =
      terms.length === 0
        ? [
            termRow(
              "search",
              resultsHref(words),
              index++,
              beat++,
              t("searchFor", { q: words }),
            ),
          ]
        : terms.map((term) =>
            termRow(
              `term:${term}`,
              resultsHref(term),
              index++,
              beat++,
              highlight(term, words),
            ),
          );
    const categoriesHead = found.length > 0 ? beat++ : 0;
    const categoryRows = found.map((match) =>
      categoryRow(match, words, index++, beat++),
    );
    const brandsHead = brands.length > 0 ? beat++ : 0;
    const brandChips = brands.map((brand) => {
      const at = index++;
      return (
        <Link
          key={brand}
          href={brandHref(brand)}
          {...option(at, beat++, chipLook(at))}
        >
          <Tag
            aria-hidden="true"
            className="text-prism-violet size-[0.9375rem] shrink-0"
            strokeWidth={2.25}
          />
          <span>{highlight(brand, words)}</span>
        </Link>
      );
    });
    const productsHead = beat++;
    const productRows = products.map((product) =>
      productRow(product, index++, beat++),
    );
    const more = total > products.length;
    const allAt = index;
    body = (
      <div className={columns}>
        <div className={column}>
          {group(
            t("searchSuggestions"),
            t("searchSuggestions"),
            termsHead,
            <div className={rows}>{termRows}</div>,
          )}
          {found.length > 0 &&
            group(
              t("searchCategories"),
              t("searchCategories"),
              categoriesHead,
              <div className={rows}>{categoryRows}</div>,
            )}
          {brands.length > 0 &&
            group(
              t("searchBrands"),
              t("searchBrands"),
              brandsHead,
              <div className={chips}>{brandChips}</div>,
            )}
        </div>
        <div className={column}>
          {group(
            <>
              {t("searchProducts")}
              <span className="bg-ink/8 text-ink-muted rounded-full px-[0.4375rem] py-px tracking-normal tabular-nums">
                {total}
              </span>
            </>,
            t("searchProducts"),
            productsHead,
            <div className={rows}>
              {productRows}
              {more && (
                <Link
                  href={resultsHref(words)}
                  {...option(
                    allAt,
                    beat,
                    cn(
                      rowLook(allAt),
                      "text-leaf-700 justify-between font-semibold",
                    ),
                  )}
                >
                  <span className="min-w-0 truncate">
                    {t("searchAll", { q: words })}
                  </span>
                  <ArrowRight
                    aria-hidden="true"
                    className="size-[1.0625rem] shrink-0"
                    strokeWidth={2.25}
                  />
                </Link>
              )}
            </div>,
          )}
        </div>
      </div>
    );
  } else if (content?.kind === "nothing") {
    const browse = content.browse;
    body = (
      <div className="grid gap-1.5">
        <div
          className="reveal-stagger grid justify-items-center gap-1.5 px-5 pt-6 pb-3.5 text-center"
          style={beatOf(0)}
        >
          <span className="bg-prism-lilac/40 text-ink-muted mb-1.5 grid size-14 place-items-center rounded-full">
            <SearchX aria-hidden="true" className="size-[1.625rem]" />
          </span>
          <p className="text-lg font-bold tracking-[-0.01em] [overflow-wrap:anywhere]">
            {t("searchNothing", { q: content.q })}
          </p>
          <p className="text-ink-muted max-w-[44ch] text-[0.90625rem]">
            {t("searchNothingHint")}
          </p>
        </div>
        {browse.length > 0 &&
          group(
            t("searchBrowse"),
            t("searchBrowse"),
            1,
            <div className={rows}>
              {browse.map((category, index) =>
                categoryRow({ category, parent: null }, "", index, index + 2),
              )}
            </div>,
          )}
      </div>
    );
  } else if (content?.kind === "error") {
    body = (
      <p
        className="reveal-stagger px-3 py-2.5 text-sm font-semibold text-red-800"
        style={beatOf(0)}
      >
        {t("searchError")}
      </p>
    );
  }

  const walkable = entries.length > 0;

  return (
    <form
      ref={wrapper}
      role="search"
      // Named: a page can hold a second search (the blog's).
      aria-label={t("search")}
      method="get"
      action={getPathname({ href: "/products", locale })}
      onSubmit={submit}
      onBlur={(event) => {
        // The focus left the form: the field and its list together.
        if (!wrapper.current?.contains(event.relatedTarget as Node | null)) {
          close();
        }
      }}
      // Above the dimmed page where the header is no layer of its own
      // (phones).
      className={cn("relative z-50", className)}
    >
      <div className="prism-rim group/field relative rounded-[1.25rem]">
        <label htmlFor={id} className="sr-only">
          {t("search")}
        </label>
        <Search
          aria-hidden="true"
          className="text-ink-muted pointer-events-none absolute top-1/2 left-[1.125rem] size-5 -translate-y-1/2"
          strokeWidth={2.1}
        />
        <input
          ref={input}
          id={id}
          type="search"
          name="q"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setOpen(true);
            setChosen(null);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
          minLength={MIN_QUERY}
          maxLength={MAX_QUERY}
          required
          enterKeyHint="search"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={t("searchPlaceholder")}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showing}
          aria-controls={present && content ? listId : undefined}
          aria-activedescendant={
            present && active >= 0 ? optionId(id, active) : undefined
          }
          className="placeholder:text-ink-muted ease-glass focus-visible:outline-prism-violet h-12 w-full rounded-[1.25rem] border-0 bg-white/70 pr-[6.75rem] pl-12 text-base font-medium text-ellipsis shadow-[inset_0_1px_0_rgb(255_255_255/0.85),0_26px_50px_-32px_rgb(23_33_27/0.4)] transition-[background-color,height] duration-300 hover:bg-white/85 focus-visible:bg-white focus-visible:outline-2 focus-visible:outline-offset-[3px] lg:h-[3.375rem] lg:group-data-scrolled/header:h-12 [&::-webkit-search-cancel-button]:hidden"
        />
        <div className="absolute inset-y-0 right-2 z-2 flex items-center gap-1.5">
          {value ? (
            <button
              type="button"
              aria-label={t("searchClear")}
              onClick={() => {
                setValue("");
                setChosen(null);
                input.current?.focus();
              }}
              className="text-ink-subtle hover:bg-ink/8 hover:text-ink grid size-9 place-items-center rounded-full transition-colors duration-200"
            >
              <X
                aria-hidden="true"
                className="size-[1.0625rem]"
                strokeWidth={2.25}
              />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className={cn(
                keycap,
                "group-focus-within/field:hidden max-lg:hidden",
              )}
            >
              /
            </kbd>
          )}
          <button
            type="submit"
            aria-label={t("search")}
            className="bg-leaf-600 hover:bg-leaf-700 ease-glass inline-flex h-9 items-center justify-center rounded-full px-3.5 text-white transition-[background-color,transform] duration-200 active:scale-[0.97] lg:h-10 lg:px-[1.125rem]"
          >
            <ArrowRight
              aria-hidden="true"
              className="size-[1.125rem]"
              strokeWidth={2.4}
            />
          </button>
        </div>
      </div>

      {/* The list's own words ("no products match") are not options of
          the listbox, so a screen reader never reaches them. */}
      <span role="status" className="sr-only">
        {content?.kind === "nothing"
          ? t("searchNothing", { q: content.q })
          : content?.kind === "error"
            ? t("searchError")
            : ""}
      </span>
      {/* The page behind, dimmed: under the header on wide screens, under
          the field alone on phones. A press on it closes the panel. */}
      {present &&
        createPortal(
          <div
            aria-hidden="true"
            data-state={entered ? "open" : "closed"}
            onPointerDown={close}
            className="bg-ink/30 fixed inset-0 z-30 opacity-0 transition-opacity duration-200 ease-out data-[state=open]:opacity-100"
          />,
          document.body,
        )}

      {present && content && (
        <div
          data-state={entered ? "open" : "closed"}
          // A press on the list must not take the focus off the field,
          // or the list would be gone before the click lands.
          onPointerDown={(event) => event.preventDefault()}
          onPointerMove={onPanelPointerMove}
          style={{ height: entered ? height : 0 }}
          className="glass-pop glass-light prism-edge ease-glass absolute inset-x-0 top-full z-50 mt-3 -translate-y-2 scale-[0.985] overflow-hidden rounded-3xl text-left opacity-0 transition-[height,opacity,transform] duration-[320ms] data-[state=open]:translate-y-0 data-[state=open]:scale-100 data-[state=open]:opacity-100"
        >
          <div
            ref={measure}
            className="max-h-[min(70dvh,41rem)] scrollbar-thin overflow-y-auto overscroll-contain"
          >
            <div
              key={content.key}
              data-leaving={leaving || undefined}
              className="p-2.5 transition-opacity duration-150 ease-out data-leaving:opacity-0 sm:p-3"
            >
              <div
                id={listId}
                role="listbox"
                aria-label={t("searchSuggestions")}
              >
                {body}
              </div>
              {walkable && (
                <p
                  aria-hidden="true"
                  className="border-ink/9 text-ink-subtle mt-1 hidden flex-wrap gap-x-[1.125rem] gap-y-1.5 border-t px-3 pt-2.5 pb-1 text-[0.78125rem] lg:flex"
                >
                  <span className="flex items-center gap-[0.3125rem]">
                    <kbd className={keycap}>↑</kbd>
                    <kbd className={keycap}>↓</kbd>
                    {t("searchHintMove")}
                  </span>
                  <span className="flex items-center gap-[0.3125rem]">
                    <kbd className={keycap}>Enter</kbd>
                    {t("searchHintOpen")}
                  </span>
                  <span className="flex items-center gap-[0.3125rem]">
                    <kbd className={keycap}>Esc</kbd>
                    {t("searchHintClose")}
                  </span>
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

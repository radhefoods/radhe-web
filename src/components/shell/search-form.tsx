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
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { CategoryIcon } from "@/components/catalogue/category-icon";
import { ProductImage } from "@/components/catalogue/product-image";
import { Spinner } from "@/components/ui/spinner";
import { fewLeft, orderingReason } from "@/features/catalogue/availability";
import { relevantBrands } from "@/features/catalogue/brand-search";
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
import { formatMoney } from "@/lib/format/money";
import {
  brandOf,
  formatPackSize,
  formatProductName,
} from "@/lib/format/product-name";

/** How long typing is left alone before the API is asked. */
const SUGGEST_DELAY_MS = 250;
/** How many products the panel shows for the words typed. */
const PRODUCTS = 6;
/**
 * How many products are asked for with them: the search terms are read
 * from the names found, and twice as many names know more of them.
 */
const ASKED = 12;
/** How many search terms and categories stand beside them. */
const TERMS = 5;
const CATEGORIES = 4;
/**
 * The most brands beside them. Which brands, and whether any, is decided
 * by `relevantBrands`: this is a ceiling, not a number to fill.
 */
const BRANDS = 5;
/** The products of the empty field: the featured ones, and the popular. */
const RECOMMENDED = 6;
const POPULAR = 6;
/** The categories of the empty field, as chips; and those to browse. */
const POPULAR_CATEGORIES = 8;
const BROWSE = 4;
/** The limits of `q` (doc 7.2). */
const MIN_QUERY = 2;
const MAX_QUERY = 80;
/** How long the old content fades before the next takes its place. */
const FADE_MS = 150;
/** How long the panel takes to fold up before it leaves the page. */
const EXIT_MS = 220;
/** The air between the field and the panel, and under the panel (px). */
const PANEL_GAP = 12;
/** The panel is never lower than this, however little room there is (px). */
const PANEL_MIN = 192;
/** … and never taller than this, however tall the window (px). */
const PANEL_MAX = 736;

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
 * How tall something that hangs under `anchor` may be so that its foot
 * stays in view: the room from the foot of the anchor down to the foot of
 * what the customer sees, which on a phone ends at the on-screen keyboard
 * (the visual viewport) or at the tab bar that lies over the page's foot,
 * whichever comes first, less the air above and below. Measured while
 * `active`, again whenever the window, the keyboard or the page moves;
 * `null` until the first measurement, and while not active.
 */
function useRoomBelow(
  anchor: RefObject<HTMLElement | null>,
  active: boolean,
): number | null {
  const [room, setRoom] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const element = anchor.current;
      if (!element) return;
      const view = window.visualViewport;
      const seen = view ? view.offsetTop + view.height : window.innerHeight;
      // The tab bar of phones; on wider screens it is not drawn (no box).
      const bar = document.querySelector("[data-tab-bar]");
      const barBox = bar?.getBoundingClientRect();
      const foot =
        barBox && barBox.height > 0 ? Math.min(seen, barBox.top) : seen;
      const free = foot - element.getBoundingClientRect().bottom;
      setRoom(
        Math.min(
          PANEL_MAX,
          Math.max(PANEL_MIN, Math.floor(free - 2 * PANEL_GAP)),
        ),
      );
    };
    // One measurement per painted frame, however many events ask for it.
    const ask = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    ask();
    const view = window.visualViewport;
    window.addEventListener("resize", ask);
    window.addEventListener("scroll", ask, { passive: true });
    view?.addEventListener("resize", ask);
    view?.addEventListener("scroll", ask);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", ask);
      window.removeEventListener("scroll", ask);
      view?.removeEventListener("resize", ask);
      view?.removeEventListener("scroll", ask);
    };
  }, [anchor, active]);
  return active ? room : null;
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
 * drawn: the left column, then the right one, then what stands under both
 * (the categories of the empty field, the way to all results).
 */
function entriesOf(content: Content): Href[] {
  switch (content.kind) {
    case "default":
      return [
        ...content.popular.map(productHref),
        ...content.lead.map(productHref),
        ...content.categories.map(categoryHref),
      ];
    case "results": {
      const { q, terms, categories, brands, products } = content;
      const entries: Href[] = [];
      if (terms.length === 0) entries.push(resultsHref(q));
      for (const term of terms) entries.push(resultsHref(term));
      for (const match of categories) {
        entries.push(categoryHref(match.category));
      }
      for (const brand of brands) entries.push(brandHref(brand));
      for (const product of products) entries.push(productHref(product));
      // The foot of the panel: the way to all results.
      entries.push(resultsHref(q));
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

/**
 * The product search (owner, 2026-11-30: design 12 of the Glass System
 * Lab; made plainer on 2026-12-07): a white field with softly rounded
 * corners and a hairline around it, which becomes one leaf line while the
 * focus is in it (no band of colours and no second outline any more, and
 * no key drawn in it); the icon at its start, and at its end the cross
 * that empties it and the leaf button that sends it. A plain form that
 * leads to the product list with `?q=`, so it works before any script has
 * loaded; Enter and the button both send it.
 *
 * With the focus in the field the page behind dims and a panel of glass
 * unfolds under the field, flush with its two edges (owner, 2026-10-28
 * and 2026-10-29), with a light that follows the pointer. While the field
 * is empty: the popular products on the left, the products the admin
 * marked as featured on the right, and under both the first categories of
 * the shop as chips of one width. From two characters on: on the left the
 * search terms the words so far lead to (read from the names of the first
 * twelve products found), the categories whose names they begin (matched
 * in the browser against the tree the header has anyway) and the brands
 * that belong to the search (`relevantBrands`: those being typed and those
 * that stand out among the products found; none where none does); on the
 * right up to six products the API finds (`GET /v1/store/products?q=…`,
 * one request per pause of 250 ms) with their price; and at the foot of
 * the panel, where it stays while the list scrolls, the way to all
 * results (always, since 2026-12-13: the list page shows every pack size
 * and can be filtered). A long name takes a second line instead of being cut. Words that
 * find nothing offer four categories to browse instead.
 *
 * The panel is as tall as its content, but never taller than the room
 * under the field (owner, 2026-12-13): measured, not guessed, so that on a
 * phone it ends above the on-screen keyboard (`useRoomBelow`). What does
 * not fit scrolls inside it.
 *
 * Each change of content fades out, the panel glides to its new height,
 * and the new entries appear one beat after another; a click outside,
 * Escape and every way out of it fold the panel up again. Arrow keys walk
 * the entries and Enter opens the chosen one (said nowhere on the screen
 * since 2026-12-07; the single key "/" that led to the field went with its
 * sign); the reduced-motion preference stills it all. Only the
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
  const [chosen, setChosen] = useState<{
    key: string;
    index: number;
    /** Chosen with the arrow keys, not by the pointer passing over it. */
    byKeys: boolean;
  } | null>(null);

  const q = useDebounced(value.trim(), SUGGEST_DELAY_MS);
  const asked = open && q.length >= MIN_QUERY && q.length <= MAX_QUERY;
  const results = useQuery({
    queryKey: ["search-suggestions", locale, q],
    // One entry per product, as the default size (doc 7.2 `view`); the
    // answer's `total` tells whether there is more to see.
    queryFn: ({ signal }) =>
      api.listProducts({ q, limit: ASKED, view: "product" }, { signal }),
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
        const found = results.data.items;
        const products = found.slice(0, PRODUCTS);
        if (products.length === 0) {
          return {
            kind: "nothing",
            key: `nothing:${q}`,
            q,
            browse: categories.slice(0, BROWSE),
          };
        }
        const brands = relevantBrands(brandFacets ?? [], q, BRANDS);
        return {
          kind: "results",
          key: `results:${q}`,
          q,
          terms: termsOf(found, q),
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
  const room = useRoomBelow(wrapper, present);
  const { content, leaving } = useCrossfade(target, FADE_MS);
  const entries = useMemo(() => (content ? entriesOf(content) : []), [content]);
  const active =
    content !== null && chosen?.key === content.key ? chosen.index : -1;
  const listId = `${id}-suggestions`;
  const setActive = (index: number, byKeys: boolean) => {
    if (content) setChosen({ key: content.key, index, byKeys });
  };

  // The entry the keys stand on stays in view of a scrolling panel. An
  // entry under the pointer is in view already: scrolling for it would
  // move the list under the pointer and cut its top off.
  const keyed = chosen?.byKeys === true;
  useEffect(() => {
    if (active < 0 || !keyed) return;
    document
      .getElementById(optionId(id, active))
      ?.scrollIntoView({ block: "nearest" });
  }, [id, active, keyed]);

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
        true,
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
    onMouseEnter: () => setActive(index, false),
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

  /* A chip: a category as a pill of clear glass, as wide as its cell. */
  const chipLook = (index: number) =>
    cn(
      "ease-glass inline-flex min-h-10 items-center gap-[0.4375rem] rounded-full px-3.5 py-1 text-sm font-semibold transition-[background-color,box-shadow,transform] duration-200",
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
          cn(rowLook(index), "min-h-[4.375rem] py-[0.4375rem] pl-2"),
        )}
      >
        <span className="block size-14 shrink-0 overflow-hidden rounded-sm bg-white p-0.5 shadow-[inset_0_0_0_1px_rgb(23_33_27/0.07)]">
          <ProductImage
            image={product.image}
            alt=""
            sizes="56px"
            fallbackLabel=""
          />
        </span>
        <span className="grid min-w-0 flex-1 text-left leading-snug">
          {brand && (
            <span className="text-ink-subtle truncate text-[0.6875rem] font-bold tracking-[0.08em] uppercase">
              {brand}
            </span>
          )}
          <span className="line-clamp-2 font-semibold [overflow-wrap:anywhere]">
            {formatProductName(product.name)}{" "}
            <span className="text-ink-muted font-medium">
              ({formatPackSize(product.packSize)})
            </span>
          </span>
          {/* A line of its own only where there is something to say. */}
          {gone ? (
            <span className="text-[0.8125rem] font-semibold text-red-800">
              {tProduct(`reason.${gone}`)}
            </span>
          ) : (
            left !== null && (
              <span className="text-wheat-800 text-[0.8125rem] font-semibold">
                {tProduct("badge.fewLeft", { count: left })}
              </span>
            )
          )}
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
      <span className="line-clamp-2 min-w-0 flex-1 leading-snug">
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
      {...option(index, beat, cn(chipLook(index), "w-full min-w-0"))}
    >
      <CategoryIcon
        name={categoryIconKey(category)}
        className="text-ink-subtle size-[0.9375rem] shrink-0"
      />
      <span className="min-w-0 leading-tight [overflow-wrap:anywhere]">
        {category.name}
      </span>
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
  /* The chips of the empty field: cells of one width, so that no row of
     them ends ragged. */
  const chips =
    "grid grid-cols-2 gap-2 px-3 pt-1 pb-2 sm:grid-cols-3 lg:grid-cols-4";
  /* Two columns from medium screens on, where the panel is wide enough for
     them: the words narrower, the products wider. */
  const columns =
    "grid gap-x-3 gap-y-1 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]";
  const halves = "grid gap-x-3 gap-y-1 md:grid-cols-2";
  /* One list alone fills the panel in two columns too, the first half of
     it on the left: no half of the panel stays empty beside it. */
  const split =
    "min-w-0 md:columns-2 md:gap-x-3 [&>*]:mb-0.5 [&>*]:break-inside-avoid";
  const column = "grid min-w-0 content-start gap-1.5";

  let body: ReactNode = null;
  /** What stays at the foot of the panel while its list scrolls. */
  let foot: ReactNode = null;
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
    // The products in two columns, the popular ones beside the featured
    // ones (or, without featured ones, the popular ones in two halves);
    // the categories under both, across the panel, so that neither column
    // ends far above the other.
    const both = rest.length > 0 && lead.length > 0;
    const restHead = rest.length > 0 ? beat++ : 0;
    const restRows = rest.map((product) =>
      productRow(product, index++, beat++),
    );
    const leadName = content.featured
      ? t("searchRecommended")
      : t("searchPopular");
    const leadHead = lead.length > 0 ? beat++ : 0;
    const leadRows = lead.map((product) =>
      productRow(product, index++, beat++),
    );
    const chipsHead = popularCategories.length > 0 ? beat++ : 0;
    const categoryChips = popularCategories.map((category) =>
      categoryChip(category, index++, beat++),
    );
    body = (
      <div className="grid gap-1.5">
        {(rest.length > 0 || lead.length > 0) && (
          <div className={cn(both && halves)}>
            {rest.length > 0 && (
              <div className={column}>
                {group(
                  t("searchPopular"),
                  t("searchPopular"),
                  restHead,
                  <div className={rows}>{restRows}</div>,
                )}
              </div>
            )}
            {lead.length > 0 && (
              <div className={column}>
                {group(
                  leadName,
                  leadName,
                  leadHead,
                  <div className={both ? rows : split}>{leadRows}</div>,
                )}
              </div>
            )}
          </div>
        )}
        {popularCategories.length > 0 &&
          group(
            t("searchPopularCategories"),
            t("searchPopularCategories"),
            chipsHead,
            <div className={chips}>{categoryChips}</div>,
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
    const brandRows = brands.map((brand) => {
      const at = index++;
      return (
        <Link
          key={brand}
          href={brandHref(brand)}
          {...option(at, beat++, rowLook(at))}
        >
          <Tag
            aria-hidden="true"
            className="text-prism-violet size-[1.0625rem] shrink-0"
            strokeWidth={2.25}
          />
          <span className="min-w-0 flex-1 truncate">
            {highlight(brand, words)}
          </span>
        </Link>
      );
    });
    const productsHead = beat++;
    const productRows = products.map((product) =>
      productRow(product, index++, beat++),
    );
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
              <div className={rows}>{brandRows}</div>,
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
            <div className={rows}>{productRows}</div>,
          )}
        </div>
      </div>
    );
    // The way to all results is the foot of the panel whenever there are
    // results: the list page shows every pack size, and can be filtered.
    foot = (
      <Link
        href={resultsHref(words)}
        {...option(
          allAt,
          beat,
          cn(
            rowLook(allAt),
            "text-leaf-700 justify-center gap-2 font-semibold",
          ),
        )}
      >
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {t("searchAll", { q: words })}
        </span>
        <ArrowRight
          aria-hidden="true"
          className="size-[1.0625rem] shrink-0"
          strokeWidth={2.25}
        />
      </Link>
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
      <div className="relative">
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
          // The focus is one leaf line along the edge of the field, in
          // the place of the hairline; the outline stays for a screen
          // that draws no shadows (forced colours).
          className="placeholder:text-ink-muted ease-glass h-12 w-full rounded-[1.25rem] border-0 bg-white/80 pr-[6.75rem] pl-12 text-base font-medium text-ellipsis shadow-[inset_0_0_0_1px_rgb(23_33_27/0.12),0_26px_50px_-32px_rgb(23_33_27/0.4)] transition-[background-color,box-shadow,height] duration-300 hover:bg-white/90 focus-visible:bg-white focus-visible:shadow-[inset_0_0_0_2px_var(--color-leaf-600),0_26px_50px_-32px_rgb(23_33_27/0.4)] focus-visible:outline-hidden lg:h-[3.375rem] lg:group-data-scrolled/header:h-12 [&::-webkit-search-cancel-button]:hidden"
        />
        <div className="absolute inset-y-0 right-2 z-2 flex items-center gap-1.5">
          {value && (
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
            // As tall as the room under the field at most (`useRoomBelow`;
            // until it has measured, the room under the header), so that
            // its foot never leaves the window; what does not fit scrolls
            // inside, and an entry chosen with the keys stops clear of
            // the foot that stays.
            style={room === null ? undefined : { maxHeight: room }}
            className={cn(
              "max-h-[min(calc(100dvh-var(--spacing-header)-1rem),46rem)] scroll-pt-2 scrollbar-thin overflow-y-auto overscroll-contain",
              foot ? "scroll-pb-16" : "scroll-pb-2",
            )}
          >
            <div
              key={content.key}
              data-leaving={leaving || undefined}
              className="transition-opacity duration-150 ease-out data-leaving:opacity-0"
            >
              <div
                id={listId}
                role="listbox"
                aria-label={t("searchSuggestions")}
              >
                <div className="p-2.5 sm:p-3">{body}</div>
                {foot && (
                  <div className="border-ink/8 sticky bottom-0 z-1 border-t bg-white px-2.5 py-1.5 sm:px-3">
                    {foot}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

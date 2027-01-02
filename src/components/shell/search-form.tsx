"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpLeft,
  CornerDownRight,
  Search,
  SearchX,
  Tag,
  X,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Fragment,
  Suspense,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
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
import {
  categoryIconKey,
  type CategoryIconKey,
} from "@/features/catalogue/category-icon";
import { getPathname, Link, usePathname, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { ApiError } from "@/lib/api/errors";
import type {
  Category,
  HighlightRange,
  ProductSummary,
  SearchInfo,
  SearchSuggestions,
  SuggestLimits,
} from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { carryRanges, markedPieces } from "@/lib/format/highlight";
import { formatMoney } from "@/lib/format/money";
import {
  brandOf,
  formatPackSize,
  formatProductName,
  productImageAlt,
} from "@/lib/format/product-name";

/** How long typing is left alone before the API is asked (doc 28.1). */
const SUGGEST_DELAY_MS = 200;

/** The widths of the window the panel is laid out for. */
type Screen = "phone" | "tablet" | "desktop";
const TABLET = "(min-width: 48rem)";
const DESKTOP = "(min-width: 64rem)";

/**
 * How many entries of each kind the panel has room for, and so how many
 * the API is asked for (doc 28.1): products, search terms, categories and
 * brands. Upper limits; the API answers fewer, or none, and the panel
 * never fills a kind up. On a phone the products follow the terms, so
 * there are three terms at most.
 */
const ROOM: Record<Screen, SuggestLimits> = {
  phone: { limit: 5, terms: 3, categories: 2, brands: 2 },
  tablet: { limit: 6, terms: 4, categories: 3, brands: 3 },
  desktop: { limit: 8, terms: 6, categories: 4, brands: 5 },
};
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
/** How long the entries of new content take to appear one after another. */
const REVEAL_MS = 600;
/** The air between the field and the panel, and under the panel (px). */
const PANEL_GAP = 12;
/** The panel is never lower than this, however little room there is (px). */
const PANEL_MIN = 192;
/** … and never taller than this, however tall the window (px). */
const PANEL_MAX = 736;

/** The text as it is sent: no blanks around it, one between two words. */
const tidy = (text: string) => text.trim().replace(/\s+/g, " ");

function watchScreen(onChange: () => void): () => void {
  const queries = [TABLET, DESKTOP].map((query) => window.matchMedia(query));
  for (const query of queries) query.addEventListener("change", onChange);
  return () => {
    for (const query of queries) query.removeEventListener("change", onChange);
  };
}

const readScreen = (): Screen =>
  window.matchMedia(DESKTOP).matches
    ? "desktop"
    : window.matchMedia(TABLET).matches
      ? "tablet"
      : "phone";

/** The width of the window, as one of three; on the server the widest. */
function useScreen(): Screen {
  return useSyncExternalStore(watchScreen, readScreen, () => "desktop");
}

/**
 * Tells where the words of a search stand in the address: on the results
 * page `q`, everywhere else nothing. It speaks once when the page is
 * there and again whenever a navigation changed the page or the words,
 * never else. It draws nothing; it is a component of its own because
 * reading the address takes a page out of the prepared ones up to the
 * next `Suspense`, and that must not be the header.
 */
function AddressWords({
  onArrive,
}: {
  onArrive: (words: string, first: boolean) => void;
}) {
  const pathname = usePathname();
  const q = useSearchParams().get("q") ?? "";
  const words = pathname === "/products" ? tidy(q).slice(0, MAX_QUERY) : "";
  const seen = useRef<string | null>(null);
  const arrive = useEffectEvent(onArrive);
  useEffect(() => {
    const here = `${pathname}?${words}`;
    if (seen.current === here) return;
    const first = seen.current === null;
    seen.current = here;
    arrive(words, first);
  }, [pathname, words]);
  return null;
}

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
 * A text with the parts the API marked (doc 28.1 `highlight`): bold on a
 * lilac ground. The marks are for the eye; a screen reader is given the
 * text once and whole, not letter by letter.
 */
function Marked({
  text,
  ranges,
}: {
  text: string;
  ranges: readonly HighlightRange[] | null | undefined;
}) {
  const pieces = markedPieces(text, ranges);
  if (!pieces.some((piece) => piece.marked)) return text;
  return (
    <>
      <span aria-hidden="true">
        {pieces.map((piece, index) =>
          piece.marked ? (
            <mark
              key={index}
              className="bg-prism-lilac/60 rounded-[0.25rem] px-px font-bold text-inherit"
            >
              {piece.text}
            </mark>
          ) : (
            <Fragment key={index}>{piece.text}</Fragment>
          ),
        )}
      </span>
      <span className="sr-only">{text}</span>
    </>
  );
}

/** A product of the panel: with the marks of the API when it was searched for. */
type PanelProduct = ProductSummary & {
  highlight?: { name: HighlightRange[]; brand: HighlightRange[] };
};

/** A category of the panel, from the suggestions or from the tree. */
interface PanelCategory {
  id: string;
  slug: string;
  name: string;
  parent: { name: string } | null;
  productCount: number;
  highlight?: HighlightRange[];
}

/** The address of the full results, as Enter sends it. */
const resultsHref = (q: string) =>
  ({ pathname: "/products", query: { q } }) as const;
const brandHref = (brand: string) =>
  ({ pathname: "/products", query: { brand } }) as const;
const productHref = (product: { slug: string }) =>
  ({ pathname: "/products/[slug]", params: { slug: product.slug } }) as const;
const categoryHref = (category: { slug: string }) =>
  ({ pathname: "/category/[slug]", params: { slug: category.slug } }) as const;

type Href =
  | ReturnType<typeof resultsHref>
  | ReturnType<typeof brandHref>
  | ReturnType<typeof productHref>
  | ReturnType<typeof categoryHref>;

/**
 * What the panel shows: one of these. `key` names the kind, so that a
 * change of kind fades and a new answer of the same kind takes its place
 * without one; `id` names the very content, for the entry the keys stand
 * on. `waiting`: a newer answer is on its way and this one is kept until
 * it is there.
 */
type Content =
  | { kind: "loading"; key: string; id: string }
  | {
      kind: "default";
      key: string;
      id: string;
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
      id: string;
      answer: SearchSuggestions;
      waiting: boolean;
    }
  | {
      kind: "nothing";
      key: string;
      id: string;
      search: SearchInfo;
      browse: Category[];
      waiting: boolean;
    }
  | { kind: "error"; key: string; id: string; busy: boolean };

/** The kinds of the answer in the order they are read on a screen. */
type Kind = "terms" | "categories" | "brands" | "products";
const orderOn = (screen: Screen): Kind[] =>
  screen === "phone"
    ? // One column: the products right after the few terms.
      ["terms", "products", "categories", "brands"]
    : // Two columns: the words on the left, the products on the right.
      ["terms", "categories", "brands", "products"];

/** "Did you mean …?": the search the API offers beside the typed one. */
const offered = (search: SearchInfo): string | null =>
  search.correction && !search.correction.applied
    ? search.correction.query
    : null;

/**
 * The addresses the arrow keys can stand on, in the order the entries are
 * read: with results the search the API offers instead, then each kind in
 * the order of the screen, then the way to all results at the foot.
 */
function entriesOf(content: Content, screen: Screen): Href[] {
  switch (content.kind) {
    case "default":
      return [
        ...content.popular.map(productHref),
        ...content.lead.map(productHref),
        ...content.categories.map(categoryHref),
      ];
    case "results": {
      const { search, terms, categories, brands, products } = content.answer;
      const entries: Href[] = [];
      const instead = offered(search);
      if (instead !== null) entries.push(resultsHref(instead));
      for (const kind of orderOn(screen)) {
        if (kind === "terms") {
          if (terms.length === 0) entries.push(resultsHref(search.query));
          for (const term of terms) entries.push(resultsHref(term.text));
        } else if (kind === "categories") {
          for (const category of categories) {
            entries.push(categoryHref(category));
          }
        } else if (kind === "brands") {
          for (const brand of brands) entries.push(brandHref(brand.name));
        } else {
          for (const product of products.items) {
            entries.push(productHref(product));
          }
        }
      }
      entries.push(resultsHref(search.query));
      return entries;
    }
    case "nothing":
      return content.search.alternatives.length > 0
        ? content.search.alternatives.map((other) => resultsHref(other.query))
        : content.browse.map(categoryHref);
    default:
      return [];
  }
}

const optionId = (id: string, index: number) => `${id}-option-${index}`;

const eyebrow =
  "reveal-stagger text-ink-subtle flex min-h-7 items-center gap-1.5 px-3 pt-1 pb-0.5 text-[0.75rem] leading-4 font-bold tracking-[0.09em] uppercase";

/**
 * The product search: a white field with softly rounded corners and a
 * hairline around it, which becomes one leaf line while the focus is in
 * it; the icon at its start, and at its end the cross that empties it and
 * the leaf button that sends it (owner, 2026-11-30 and 2026-12-07). A
 * plain form that leads to the product list with `?q=`, so it works before
 * any script has loaded; Enter and the button both send it.
 *
 * **The text of the field belongs to the customer.** The field is not
 * controlled: React never writes into it, whatever renders, arrives or
 * fails. The component only reads it, when the customer types, pastes or
 * clears, into a copy that is tidied for sending (`words`); nothing is
 * trimmed or cut in the field itself. Before 2026-12-14 the field was
 * controlled by a state that began empty: what a customer typed before
 * the script of the page had taken over was wiped by the first render
 * after it, the one the waiting focus brought. Text is written into the
 * field in two cases only: the customer chose to clear it, and a
 * navigation finished while the focus was elsewhere, when the field takes
 * the words of the results page from the address, or nothing on any other
 * page (`AddressWords`).
 *
 * With the focus in the field the page behind dims and a panel of glass
 * unfolds under the field, flush with its two edges (owner, 2026-10-28
 * and 2026-10-29), with a light that follows the pointer. While the field
 * is empty: the popular products, the products the admin marked as
 * featured, and under both the first categories of the shop as chips.
 *
 * From two characters on the panel shows what the search of the API
 * answers (doc 28, since 2026-12-14): one call per pause in typing of
 * 200 ms, `GET /v1/store/search/suggest`, asked for as many entries of
 * each kind as the screen has room for (`ROOM`). The shop shows the terms,
 * categories, brands and products as they come and in the order they come;
 * it does not match, rank, correct or filter, and it marks the parts of a
 * text the API marked, nothing else. A kind with nothing in it is not
 * drawn. A corrected search says so above the entries ("Showing results
 * for …"), a search the API offers instead is an entry of its own ("Did
 * you mean …?"), and words that find nothing offer the shorter searches of
 * the API, or categories to browse. The way to all results stays at the
 * foot of the panel while its list scrolls.
 *
 * While an answer is on its way the last one stays, dimmed, so the panel
 * is never emptied between two letters; "Searching …" stands alone only
 * when there is nothing to keep. A request whose words are outdated is
 * cancelled, and an answer is shown as the answer only for the words in
 * the field. While an input method composes a character nothing is asked,
 * and Enter is the input method's.
 *
 * The panel is as tall as its content, but never taller than the room
 * under the field (owner, 2026-12-13): measured, not guessed, so that on a
 * phone it ends above the on-screen keyboard (`useRoomBelow`). Arrow keys
 * walk every entry in reading order and wrap, Home and End go to the first
 * and the last once the keys stand on one, Enter opens the chosen entry or
 * sends the words, Escape folds the panel up and keeps the text and a
 * second Escape clears it, Tab leaves and folds it up. The
 * reduced-motion preference stills the unfolding.
 *
 * Not kept: what a customer searched for before. The shop stores nothing
 * in the browser that it does not need.
 */
export function SearchForm({
  id,
  className,
  categories = [],
}: {
  /** Ids must be unique on a page. */
  id: string;
  className?: string;
  /** The category tree: the icons of the categories, and those to browse. */
  categories?: Category[];
}) {
  const t = useTranslations("common");
  const tProduct = useTranslations("product");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const screen = useScreen();
  const wrapper = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  /** An input method is composing a character: nothing is asked meanwhile. */
  const composing = useRef(false);
  /** Whether the field holds any text: the cross shows. */
  const [filled, setFilled] = useState(false);
  /** The copy of the text that is sent: tidied, never written back. */
  const [words, setWords] = useState("");
  const [open, setOpen] = useState(false);
  /** The entry the arrow keys stand on, for the content it was chosen in. */
  const [chosen, setChosen] = useState<{
    id: string;
    index: number;
    /** Chosen with the arrow keys, not by the pointer passing over it. */
    byKeys: boolean;
  } | null>(null);
  /** An answer for this run of typing has been on show: it may be kept. */
  const [live, setLive] = useState(false);
  /** The content whose entries have appeared: later ones come at once. */
  const [steady, setSteady] = useState<string | null>(null);
  /** What the screen reader was told last. */
  const [said, setSaid] = useState("");

  const sent = useDebounced(words, SUGGEST_DELAY_MS);
  const asking = words.length >= MIN_QUERY;
  /** The pause is over: the words asked for are those in the field. */
  const settled = sent === words;
  const limits = ROOM[screen];
  const suggestions = useQuery({
    queryKey: [
      "search-suggest",
      locale,
      sent,
      limits.limit,
      limits.terms,
      limits.categories,
      limits.brands,
    ],
    // The signal cancels the request when the words change under it.
    queryFn: ({ signal }) =>
      api.suggestSearch({ q: sent, ...limits }, { signal }),
    enabled: open && asking && sent.length >= MIN_QUERY,
    staleTime: 60_000,
    // The answer before stays on show until this one is there.
    placeholderData: keepPreviousData,
    // Never asked again by itself: not after a failure, not after "too
    // many requests".
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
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

  /** The answer on hand is the answer for the words in the field. */
  const current =
    asking &&
    settled &&
    suggestions.data !== undefined &&
    !suggestions.isPlaceholderData;
  // An older answer is kept only within one run of typing: once the field
  // went back under two characters there is nothing to keep, and the
  // words of before are not brought back for the next ones.
  if (!asking && live) setLive(false);
  else if (current && !live) setLive(true);
  const answer = current || (asking && live) ? suggestions.data : undefined;
  // Only a request for the words in the field can have failed for the
  // customer; a cancelled one never counts.
  const failed = asking && settled && suggestions.isError;
  const busy =
    suggestions.error instanceof ApiError && suggestions.error.status === 429;

  const target = useMemo<Content | null>(() => {
    if (!open) return null;
    if (asking) {
      if (answer) {
        const { search } = answer;
        if (answer.products.items.length === 0) {
          return {
            kind: "nothing",
            key: "nothing",
            id: `nothing:${search.query}`,
            search,
            browse: categories.slice(0, BROWSE),
            waiting: !current,
          };
        }
        return {
          kind: "results",
          key: "results",
          id: `results:${search.query}`,
          answer,
          waiting: !current,
        };
      }
      if (failed) return { kind: "error", key: "error", id: "error", busy };
      return { kind: "loading", key: "loading", id: "loading" };
    }
    if (!defaultsSettled)
      return { kind: "loading", key: "loading", id: "loading" };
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
      id: "default",
      lead: tiles.length > 0 ? tiles : rest,
      featured: tiles.length > 0,
      popular: tiles.length > 0 ? rest : [],
      categories: chips,
    };
  }, [
    open,
    asking,
    answer,
    current,
    failed,
    busy,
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
  const entries = useMemo(
    () => (content ? entriesOf(content, screen) : []),
    [content, screen],
  );
  const active =
    content !== null && chosen?.id === content.id ? chosen.index : -1;
  const listId = `${id}-suggestions`;
  const setActive = (index: number, byKeys: boolean) => {
    if (content) setChosen({ id: content.id, index, byKeys });
  };

  // The entries of new content appear one beat after another; once they
  // have, an answer that takes the place of another of its kind brings
  // its entries at once.
  const shownKey = content?.key ?? null;
  if (shownKey === null && steady !== null) setSteady(null);
  useEffect(() => {
    if (shownKey === null) return;
    const timer = window.setTimeout(() => setSteady(shownKey), REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [shownKey]);
  const pace = shownKey !== null && steady === shownKey ? 0 : 1;
  const beatOf = (beat: number) => ({ "--i": beat * pace }) as CSSProperties;

  // The icon of a category is the shop's own (the tree of the header): a
  // sub-category whose own name gives none takes that of its parent.
  const iconOf = useMemo(() => {
    const icons = new Map<string, CategoryIconKey>();
    const walk = (list: readonly Category[], above: CategoryIconKey | null) => {
      for (const category of list) {
        const own = categoryIconKey(category);
        const icon = own === "tag" && above !== null ? above : own;
        icons.set(category.id, icon);
        walk(category.children, icon);
      }
    };
    walk(categories, null);
    return icons;
  }, [categories]);

  // What arrived, for a screen reader: said once it is the answer for the
  // words in the field, and kept while the next one is on its way.
  let announcement: string | null = "";
  if (content?.kind === "loading") {
    announcement = null;
  } else if (content?.kind === "results") {
    const {
      search,
      terms,
      categories: found,
      brands,
      products,
    } = content.answer;
    const instead = offered(search);
    announcement = content.waiting
      ? null
      : [
          search.correction?.applied
            ? t("searchStatusShowing", { query: search.correction.query })
            : null,
          t("searchStatus", {
            products: products.total,
            suggestions: terms.length + found.length + brands.length,
          }) + (instead !== null ? "." : ""),
          instead !== null
            ? t("searchStatusDidYouMean", { query: instead })
            : null,
        ]
          .filter(Boolean)
          .join(" ");
  } else if (content?.kind === "nothing") {
    const others = content.search.alternatives;
    announcement = content.waiting
      ? null
      : `${t("searchNothing", { q: content.search.query })}. ${
          others.length > 0
            ? t("searchStatusTry", {
                searches: others.map((other) => other.query).join(", "),
              })
            : t("searchNothingHint")
        }`;
  } else if (content?.kind === "error") {
    announcement = content.busy ? t("searchBusy") : t("searchError");
  }
  if (announcement !== null && announcement !== said) setSaid(announcement);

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

  /** Takes note of what the field holds; the field itself is left alone. */
  function read(element: HTMLInputElement) {
    setFilled(element.value !== "");
    if (!composing.current) setWords(tidy(element.value));
  }

  /**
   * A page arrived (`AddressWords`). The first time, text that is in the
   * field already was typed before the script took over, or put back by
   * the browser: it is taken note of and kept. Otherwise the field takes
   * the words of the address, unless the customer is in the field.
   */
  function takeAddress(q: string, first: boolean) {
    const element = input.current;
    if (!element) return;
    if (first && element.value !== "") {
      read(element);
      // The customer is still in the field: the panel opens for the
      // letters, as it would have with the first of them.
      if (document.activeElement === element) setOpen(true);
      return;
    }
    if (document.activeElement === element || element.value === q) return;
    element.value = q;
    read(element);
  }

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

  /** The customer empties the field. */
  function clear(element: HTMLInputElement) {
    element.value = "";
    read(element);
    setChosen(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = tidy(String(new FormData(event.currentTarget).get("q") ?? ""));
    // Blanks alone pass the browser's own check and are no search.
    if (q.length < MIN_QUERY) return;
    leave();
    router.push(resultsHref(q));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // The keys of an input method that is composing are its own: Enter
    // takes a character, it does not search (229: what browsers report
    // for such a key where `isComposing` is not set).
    if (
      composing.current ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    ) {
      return;
    }
    const count = entries.length;
    switch (event.key) {
      case "Escape":
        // The first folds the panel up and keeps the text; the second
        // clears the field.
        if (open) {
          event.preventDefault();
          close();
        } else if (event.currentTarget.value !== "") {
          event.preventDefault();
          clear(event.currentTarget);
        }
        return;
      case "Tab":
        close();
        return;
      case "ArrowDown":
      case "ArrowUp":
        event.preventDefault();
        if (!open) {
          setOpen(true);
          return;
        }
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
      case "Home":
      case "End":
        // In the text they move the caret; among the entries, to the
        // first and the last.
        if (open && active >= 0 && count > 0) {
          event.preventDefault();
          setActive(event.key === "Home" ? 0 : count - 1, true);
        }
        return;
      case "Enter":
        if (open && active >= 0) {
          event.preventDefault();
          const href = entries[active];
          leave();
          if (href) router.push(href);
        }
        return;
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
  // thing in the panel.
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
     on a wash from mint to lilac. Never lower than a finger needs. */
  const rowLook = (index: number) =>
    cn(
      "flex min-h-11 w-full min-w-0 items-center gap-3 rounded-[0.875rem] px-3 py-1.5 text-[0.9375rem] transition-[background-color,box-shadow] duration-150",
      active === index
        ? "from-prism-mint/34 to-prism-lilac/30 bg-linear-to-r"
        : "hover:bg-ink/5",
    );

  /* A chip: a pill of clear glass. */
  const chipLook = (index: number) =>
    cn(
      "ease-glass inline-flex min-h-11 items-center gap-[0.4375rem] rounded-full px-3.5 py-1 text-sm font-semibold transition-[background-color,box-shadow,transform,translate,scale] duration-200 sm:min-h-10",
      active === index
        ? "bg-white shadow-[inset_0_0_0_1.5px_var(--color-prism-violet)]"
        : "bg-white/62 shadow-[inset_0_0_0_1px_rgb(23_33_27/0.1)] hover:bg-white",
    );

  /* The words the API read in place of the typed ones. */
  const strong = (chunks: ReactNode) => (
    <b className="text-ink font-bold">{chunks}</b>
  );

  const productRow = (product: PanelProduct, index: number, beat: number) => {
    const onSale = product.pricing.onSale;
    const brand = brandOf(product.brand);
    const name = formatProductName(product.name);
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
        {/* Not read aloud: the name of the product follows in the row. */}
        <span
          aria-hidden="true"
          className="block size-14 shrink-0 overflow-hidden rounded-sm bg-white p-0.5 shadow-[inset_0_0_0_1px_rgb(23_33_27/0.07)]"
        >
          <ProductImage
            image={product.image}
            alt={productImageAlt(product)}
            sizes="56px"
            fallbackLabel=""
          />
        </span>
        <span className="grid min-w-0 flex-1 text-left leading-snug">
          {brand && (
            <span className="text-ink-subtle truncate text-[0.75rem] font-bold tracking-[0.08em] uppercase">
              <Marked
                text={brand}
                ranges={carryRanges(
                  product.brand ?? "",
                  brand,
                  product.highlight?.brand,
                )}
              />
            </span>
          )}
          {/* The entry is the pack size the API chose: the one a search
              names ("rice 5kg"), else the default one. */}
          <span className="line-clamp-2 font-semibold [overflow-wrap:anywhere]">
            <Marked
              text={name}
              ranges={carryRanges(product.name, name, product.highlight?.name)}
            />{" "}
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
    category: PanelCategory,
    index: number,
    beat: number,
  ) => (
    <Link
      key={category.id}
      href={categoryHref(category)}
      {...option(index, beat, rowLook(index))}
    >
      <CategoryIcon
        name={iconOf.get(category.id) ?? "tag"}
        className="text-prism-blue size-[1.125rem] shrink-0"
      />
      <span className="line-clamp-2 min-w-0 flex-1 leading-snug">
        <Marked text={category.name} ranges={category.highlight} />
        {category.parent && (
          <span className="text-ink-muted text-[0.8125rem]">
            {" "}
            {t("searchIn", { parent: category.parent.name })}
          </span>
        )}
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

  /** A group of entries, named by the small heading over it. */
  const group = (
    name: string,
    label: ReactNode,
    beat: number,
    children: ReactNode,
  ) => (
    <div
      key={name}
      role="group"
      aria-labelledby={`${id}-${name}`}
      className="grid min-w-0 content-start"
    >
      <p
        id={`${id}-${name}`}
        role="presentation"
        className={eyebrow}
        style={beatOf(beat)}
      >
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
     a product row beside the words: the words narrower, the products
     wider. */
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
                  "popular",
                  t("searchPopular"),
                  restHead,
                  <div className={rows}>{restRows}</div>,
                )}
              </div>
            )}
            {lead.length > 0 && (
              <div className={column}>
                {group(
                  "lead",
                  content.featured
                    ? t("searchRecommended")
                    : t("searchPopular"),
                  leadHead,
                  <div className={both ? rows : split}>{leadRows}</div>,
                )}
              </div>
            )}
          </div>
        )}
        {popularCategories.length > 0 &&
          group(
            "chips",
            t("searchPopularCategories"),
            chipsHead,
            <div className={chips}>{categoryChips}</div>,
          )}
      </div>
    );
  } else if (content?.kind === "results") {
    const {
      search,
      terms,
      categories: found,
      brands,
      products,
    } = content.answer;
    const typed = search.query;
    const corrected = search.correction?.applied
      ? search.correction.query
      : null;
    const instead = offered(search);
    let index = 0;
    let beat = 0;
    // What the API did with the words comes first: the corrected words
    // the entries are for, or the search it offers instead.
    const note = corrected !== null && (
      <p
        role="presentation"
        className="reveal-stagger text-ink-muted px-3 pt-1 pb-0.5 text-sm [overflow-wrap:anywhere]"
        style={beatOf(beat++)}
      >
        {t.rich("searchShowing", { query: corrected, b: strong })}
      </p>
    );
    let insteadRow: ReactNode = null;
    if (instead !== null) {
      const at = index++;
      insteadRow = (
        <Link href={resultsHref(instead)} {...option(at, beat++, rowLook(at))}>
          <CornerDownRight
            aria-hidden="true"
            className="text-prism-violet size-[1.0625rem] shrink-0"
            strokeWidth={2.25}
          />
          <span className="text-ink-muted min-w-0 flex-1 [overflow-wrap:anywhere]">
            {t.rich("searchDidYouMean", { query: instead, b: strong })}
          </span>
        </Link>
      );
    }
    // Each kind as it came and in the order it came; a kind with nothing
    // in it is not drawn. The entries are numbered in reading order.
    const sections: Partial<Record<Kind, ReactNode>> = {};
    for (const kind of orderOn(screen)) {
      if (kind === "terms") {
        const head = beat++;
        // The typed words themselves, where the API has no term to offer.
        const termRows =
          terms.length === 0
            ? [
                termRow(
                  "search",
                  resultsHref(typed),
                  index++,
                  beat++,
                  t("searchFor", { q: typed }),
                ),
              ]
            : terms.map((term) =>
                termRow(
                  `term:${term.text}`,
                  resultsHref(term.text),
                  index++,
                  beat++,
                  <Marked text={term.text} ranges={term.highlight} />,
                ),
              );
        sections.terms = group(
          "terms",
          t("searchSuggestions"),
          head,
          <div className={rows}>{termRows}</div>,
        );
      } else if (kind === "categories" && found.length > 0) {
        const head = beat++;
        sections.categories = group(
          "categories",
          t("searchCategories"),
          head,
          <div className={rows}>
            {found.map((category) => categoryRow(category, index++, beat++))}
          </div>,
        );
      } else if (kind === "brands" && brands.length > 0) {
        const head = beat++;
        sections.brands = group(
          "brands",
          t("searchBrands"),
          head,
          <div className={rows}>
            {brands.map((brand) => {
              const at = index++;
              return (
                <Link
                  key={brand.name}
                  href={brandHref(brand.name)}
                  {...option(at, beat++, rowLook(at))}
                >
                  <Tag
                    aria-hidden="true"
                    className="text-prism-violet size-[1.0625rem] shrink-0"
                    strokeWidth={2.25}
                  />
                  <span className="min-w-0 flex-1 truncate">
                    <Marked text={brand.name} ranges={brand.highlight} />
                  </span>
                </Link>
              );
            })}
          </div>,
        );
      } else if (kind === "products") {
        const head = beat++;
        sections.products = group(
          "products",
          <>
            {t("searchProducts")}
            <span className="bg-ink/8 text-ink-muted rounded-full px-[0.4375rem] py-px tracking-normal tabular-nums">
              {products.total}
            </span>
          </>,
          head,
          <div className={rows}>
            {products.items.map((product) =>
              productRow(product, index++, beat++),
            )}
          </div>,
        );
      }
    }
    const allAt = index;
    body = (
      <div className="grid gap-1.5">
        {(note || insteadRow) && (
          <div className="grid gap-0.5">
            {note}
            {insteadRow}
          </div>
        )}
        {screen === "phone" ? (
          <div className={column}>
            {sections.terms}
            {sections.products}
            {sections.categories}
            {sections.brands}
          </div>
        ) : (
          <div className={columns}>
            <div className={column}>
              {sections.terms}
              {sections.categories}
              {sections.brands}
            </div>
            <div className={column}>{sections.products}</div>
          </div>
        )}
      </div>
    );
    // The way to all results is the foot of the panel whenever there are
    // results: the list page shows every pack size, and can be filtered.
    foot = (
      <Link
        href={resultsHref(typed)}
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
          {t("searchAll", { q: typed })}
        </span>
        <ArrowRight
          aria-hidden="true"
          className="size-[1.0625rem] shrink-0"
          strokeWidth={2.25}
        />
      </Link>
    );
  } else if (content?.kind === "nothing") {
    const { search, browse } = content;
    const others = search.alternatives;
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
            {t("searchNothing", { q: search.query })}
          </p>
          {others.length === 0 && (
            <p className="text-ink-muted max-w-[44ch] text-[0.90625rem]">
              {t("searchNothingHint")}
            </p>
          )}
        </div>
        {others.length > 0
          ? // The shorter searches of the API that do find something.
            group(
              "try",
              t("searchTry"),
              1,
              <div className="flex flex-wrap gap-2 px-3 pt-1 pb-2">
                {others.map((other, index) => (
                  <Link
                    key={other.query}
                    href={resultsHref(other.query)}
                    {...option(index, index + 2, chipLook(index))}
                  >
                    <Search
                      aria-hidden="true"
                      className="text-ink-subtle size-[0.9375rem] shrink-0"
                      strokeWidth={2.25}
                    />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {t("searchAlternative", {
                        query: other.query,
                        total: other.total,
                      })}
                    </span>
                  </Link>
                ))}
              </div>,
            )
          : browse.length > 0 &&
            group(
              "browse",
              t("searchBrowse"),
              1,
              <div className={rows}>
                {browse.map((category, index) =>
                  categoryRow({ ...category, parent: null }, index, index + 2),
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
        {content.busy ? t("searchBusy") : t("searchError")}
      </p>
    );
  }
  /** A newer answer is on its way: what is on show is kept, dimmed. */
  const waiting =
    (content?.kind === "results" || content?.kind === "nothing") &&
    content.waiting;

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
      {/* Under a boundary of its own: see `AddressWords`. */}
      <Suspense fallback={null}>
        <AddressWords onArrive={takeAddress} />
      </Suspense>
      <div className="relative">
        <label htmlFor={id} className="sr-only">
          {t("search")}
        </label>
        <Search
          aria-hidden="true"
          className="text-ink-muted pointer-events-none absolute top-1/2 left-[1.125rem] size-5 -translate-y-1/2"
          strokeWidth={2.1}
        />
        {/* No `value`: the text is the customer's, and nothing that
            renders may write into it. */}
        <input
          ref={input}
          id={id}
          type="search"
          name="q"
          onChange={(event) => {
            read(event.currentTarget);
            setOpen(true);
            setChosen(null);
          }}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={(event) => {
            composing.current = false;
            read(event.currentTarget);
          }}
          onFocus={(event) => {
            // Also text the browser put there, or that was typed before
            // the script took over.
            read(event.currentTarget);
            setOpen(true);
          }}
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
          className={cn(
            "placeholder:text-ink-muted ease-glass h-12 w-full rounded-[1.25rem] border-0 bg-white/80 pl-12 text-base font-medium text-ellipsis shadow-[inset_0_0_0_1px_rgb(23_33_27/0.12),0_26px_50px_-32px_rgb(23_33_27/0.4)] transition-[background-color,box-shadow,height] duration-300 hover:bg-white/90 focus-visible:bg-white focus-visible:shadow-[inset_0_0_0_2px_var(--color-leaf-600),0_26px_50px_-32px_rgb(23_33_27/0.4)] focus-visible:outline-hidden lg:h-[3.375rem] lg:group-data-scrolled/header:h-12 [&::-webkit-search-cancel-button]:hidden",
            // Room for the buttons inside the field: the arrow alone while
            // the field is empty, so that the placeholder is not cut short
            // on a narrow phone (60 px is what lets "Über 2.500 Produkte
            // suchen" stand whole at 360 px); the cross beside it once
            // something is typed.
            filled ? "pr-[6.75rem]" : "pr-15 sm:pr-16 lg:pr-[4.5rem]",
          )}
        />
        {/* The button stands 6 px inside the field on its three sides and
            is as high as the room that leaves, at every height of the
            field; its corners run with the field's (a radius of 20 px
            less those 6), so the gap is one width all the way round
            (owner, 2026-12-25: a pill of a fixed height sat a pixel
            nearer the top than the side, and left the corners wider). */}
        <div className="absolute inset-y-1.5 right-1.5 z-2 flex items-stretch gap-1.5">
          {filled && (
            <button
              type="button"
              aria-label={t("searchClear")}
              onClick={() => {
                const element = input.current;
                if (!element) return;
                clear(element);
                element.focus();
              }}
              className="text-ink-subtle hover:bg-ink/8 hover:text-ink grid size-9 place-items-center self-center rounded-full transition-colors duration-200"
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
            className="bg-leaf-600 hover:bg-leaf-700 ease-glass inline-flex items-center justify-center rounded-[0.875rem] px-3.5 text-white transition-[background-color,transform,translate,scale] duration-200 active:scale-[0.97] lg:px-[1.125rem]"
          >
            <ArrowRight
              aria-hidden="true"
              className="size-[1.125rem]"
              strokeWidth={2.4}
            />
          </button>
        </div>
      </div>

      {/* What arrived, said politely: the entries are options of a list
          the focus never enters, and the lines between them are no
          options at all. */}
      <span role="status" aria-live="polite" className="sr-only">
        {said}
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
          className="glass-pop-plain glass-light ease-glass absolute inset-x-0 top-full z-50 mt-3 -translate-y-2 scale-[0.985] overflow-hidden rounded-3xl text-left opacity-0 transition-[height,opacity,transform,translate,scale] duration-[320ms] data-[state=open]:translate-y-0 data-[state=open]:scale-100 data-[state=open]:opacity-100 motion-reduce:transition-none"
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
                aria-busy={waiting || undefined}
              >
                <div
                  data-waiting={waiting || undefined}
                  className="p-2.5 transition-opacity duration-200 ease-out data-waiting:opacity-55 sm:p-3"
                >
                  {body}
                </div>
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

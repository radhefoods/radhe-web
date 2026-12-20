"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { rowTurn, type RowStep } from "@/features/catalogue/home";
import { cn } from "@/lib/cn";
import type { ShopLink } from "@/lib/navigation/shop-link";
import { SectionHeading } from "./section-heading";

/**
 * A section with a row of cards that scrolls sideways (owner, 2026-10-16):
 * the heading with its tagline, the link to the full list, and from medium
 * screens on two round arrows that move one page at a time and dim at the
 * ends. The arrows exist only while the row holds more than fits (owner,
 * 2026-10-19). The row snaps card by card, bleeds into the page gutter so
 * a swipe on a phone runs edge to edge, and shows a sliver of the next
 * card as a hint. Its scroll box has room above and below, so a card that
 * lifts on hover is never cut. The cards are the server's: this component
 * only holds the scroller and its arrows. Used on the home page and, for
 * the related products and the categories, on the product page.
 *
 * A row can have more cards than it holds (`more`, the rows of the home
 * page since 2026-10-24): then the forward arrow stays alive at the end,
 * scrolling within a screen of the end asks for the next cards, and a
 * turn asked for at the end goes on as soon as they (or their placeholders)
 * arrive.
 *
 * The product page shows the link as a glass pill with an arrow
 * (`linkLook="pill"`), after the owner's layout reference of 2026-10-31;
 * the home page keeps the text link. The headings are of one size on both
 * (owner, 2026-11-30: the product page design of the lab; larger on the
 * product page before).
 *
 * A section of the admin's homepage (doc 30) may offer no "See all" (no
 * `href`: the heading stands alone), or lead to a path the router does not
 * know by name or to another site, which opens in a new tab. In such a
 * section an arrow moves the row by one card (`step="card"`, homepage.md
 * 1.4); every other row keeps its turn of one screen. The head of the row
 * is `SectionHeading`, shared with the grid of a section (`SectionGrid`).
 */
export function ProductRow({
  id,
  title,
  tagline,
  href,
  link,
  linkLabel,
  labels,
  more,
  linkLook = "text",
  step = "page",
  children,
}: {
  id: string;
  title: string;
  tagline?: string | null;
  /** Where the link to the full list leads; without it there is no link. */
  href?: ShopLink | null;
  /** The visible text of the link to the full list. */
  link: string;
  /** Its spoken name, naming the list: "See all Rice". */
  linkLabel: string;
  labels: { back: string; forward: string };
  /** Whether cards beyond the children exist, and how to ask for them. */
  more?: { hasMore: boolean; load: () => void };
  /** The link to the full list: text, or a glass pill with an arrow. */
  linkLook?: "text" | "pill";
  /** How far an arrow moves the row: one screen, or one card. */
  step?: RowStep;
  children: ReactNode;
}) {
  const scroller = useRef<HTMLUListElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  // Whether there is more than fits; true until measured, so the arrows
  // are in the HTML the server sends and vanish only when not needed.
  const [scrollable, setScrollable] = useState(true);
  // A turn asked for at the end while more cards were on their way.
  const turnWhenMore = useRef(false);
  const hasMore = more?.hasMore ?? false;

  const measure = useCallback(() => {
    const element = scroller.current;
    if (!element) return;
    const most = element.scrollWidth - element.clientWidth;
    setScrollable(most > 1);
    setAtStart(element.scrollLeft <= 1);
    setAtEnd(element.scrollLeft >= most - 1);
  }, []);

  // The ends depend on the width: measured on mount and whenever it changes.
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [measure]);

  const turn = useCallback(
    (direction: -1 | 1) => {
      const element = scroller.current;
      if (!element) return;
      element.scrollTo({
        left: rowTurn(step, direction, {
          at: element.scrollLeft,
          width: element.clientWidth,
          // The cards of a row are of one width, a gap apart.
          card:
            element.firstElementChild?.getBoundingClientRect().width ?? null,
          gap: parseFloat(getComputedStyle(element).columnGap) || 0,
        }),
        behavior: "smooth",
      });
    },
    [step],
  );

  // The cards changed (a page arrived, or its placeholders): the ends
  // moved, and a turn that waited for them goes on.
  useEffect(() => {
    measure();
    if (turnWhenMore.current) {
      turnWhenMore.current = false;
      turn(1);
    }
  }, [children, measure, turn]);

  const onScroll = () => {
    measure();
    const element = scroller.current;
    if (!hasMore || !element) return;
    // Within a screen of the end: ask for the next cards now, so they are
    // there by the time the visitor gets there.
    const left = element.scrollWidth - element.clientWidth - element.scrollLeft;
    if (left < element.clientWidth) more?.load();
  };

  const forward = () => {
    if (atEnd && hasMore) {
      turnWhenMore.current = true;
      more?.load();
    } else {
      turn(1);
    }
  };

  const arrow =
    "glass-soft hover:text-leaf-700 ease-glass grid size-11 place-items-center rounded-full transition-[background-color,color,opacity,transform,box-shadow] duration-200 hover:bg-white/90 hover:shadow-lift active:scale-95 disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-ink disabled:hover:shadow-none disabled:active:scale-100";

  return (
    <section aria-labelledby={id}>
      <SectionHeading
        id={id}
        title={title}
        tagline={tagline}
        href={href}
        link={link}
        linkLabel={linkLabel}
        linkLook={linkLook}
      >
        <div
          className={cn(
            "hidden gap-2 md:flex",
            !scrollable && !hasMore && "md:hidden",
          )}
        >
          <button
            type="button"
            aria-label={labels.back}
            disabled={atStart}
            onClick={() => turn(-1)}
            className={arrow}
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>
          <button
            type="button"
            aria-label={labels.forward}
            disabled={atEnd && !hasMore}
            onClick={forward}
            className={arrow}
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
        </div>
      </SectionHeading>

      <ul
        ref={scroller}
        onScroll={onScroll}
        className={cn(
          // Bleeds into the gutter of the page on either side and scrolls
          // under it; at rest the first card lines up with the heading.
          // The vertical padding (taken back by the negative margin) is
          // room for the lift and the shadow of a hovered card.
          "no-scrollbar -mx-4 mt-1 -mb-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-4 py-4 sm:-mx-6 sm:scroll-px-6 sm:gap-4 sm:px-6 lg:-mx-8 lg:scroll-px-8 lg:px-8",
          "scroll-px-4",
        )}
      >
        {children}
      </ul>
    </section>
  );
}

/**
 * One card of the row: two and a sliver on phones, then three, four, five.
 * A row in a narrower place (the cart page) sets its own widths.
 */
export function ProductRowItem({ children }: { children: ReactNode }) {
  return (
    <li className="w-[44%] shrink-0 snap-start sm:w-[calc((100%-2rem)/3)] lg:w-[calc((100%-3rem)/4)] xl:w-[calc((100%-4rem)/5)]">
      {children}
    </li>
  );
}

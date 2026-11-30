"use client";

import { ArrowRight, ChevronDown, Grid2x2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { CategoryIcon } from "@/components/catalogue/category-icon";
import {
  GROUP_ICON,
  categoryIconKey,
} from "@/features/catalogue/category-icon";
import {
  categoriesOf,
  collapseTail,
  holdsSlug,
  navItems,
  sectionsOf,
  type NavItem,
  type NavSection,
} from "@/features/catalogue/navigation";
import { Link, usePathname } from "@/i18n/navigation";
import type { Category } from "@/lib/api/types";
import { cn } from "@/lib/cn";

/**
 * A hovered item opens after a beat, so that a pointer on its way across
 * the bar opens nothing; a left one closes after a longer one, so that a
 * slanted way down into the panel does not lose it.
 */
const OPEN_AFTER_MS = 90;
const CLOSE_AFTER_MS = 220;

/** The key of the item that opens the menu of all categories. */
const ALL = "all";

function categoryHref(slug: string) {
  return { pathname: "/category/[slug]" as const, params: { slug } };
}

/* An item of the bar (owner, 2026-11-30: header "Frosted Bar"): a quiet
   pill that takes a breath of grey under the pointer, the leaf wash while
   its menu is open, and the leaf word on the page of one of its
   categories. */
const item =
  "ease-glass text-ink hover:bg-ink/7 aria-[current]:text-leaf-700 group-data-[open]/item:bg-leaf-300/35 group-data-[open]/item:text-leaf-800 flex h-10 items-center gap-1.5 rounded-full px-[0.6875rem] text-sm font-semibold whitespace-nowrap transition-[background-color,color] duration-200";

const chevron =
  "ease-glass size-[0.9375rem] shrink-0 opacity-60 transition-transform duration-300 group-data-[open]/item:rotate-180";

/* A line of a menu: a name and, quietly, how many products. It leans a
   touch to the right under the pointer. */
const subLink =
  "ease-glass text-ink-muted hover:text-ink hover:bg-leaf-300/22 focus-visible:bg-leaf-300/22 focus-visible:text-ink aria-[current=page]:bg-leaf-50/90 aria-[current=page]:text-leaf-700 flex min-h-9 items-center justify-between gap-2.5 rounded-[0.625rem] px-2 py-1 text-sm transition-[background-color,color,padding] duration-200 hover:pl-3";

const count = "text-ink-subtle shrink-0 text-xs font-semibold tabular-nums";

/* The head of a column: an icon, a name, a count, over a hairline. */
const columnHead =
  "border-ink/9 flex items-center gap-[0.5625rem] border-b pb-[0.5625rem] text-[0.9375rem]";

/**
 * One parent category in a menu: its icon and name as the link to its
 * page, over a hairline, and its sub-categories under it. A block with
 * room to spare (a menu of two categories) sets them in columns. The two
 * parts stand on the rows of the menu's grid, so the hairlines of a row of
 * blocks stay in one line when one name needs two.
 */
function CategoryBlock({
  category,
  currentSlug,
  onNavigate,
}: {
  category: Category;
  currentSlug: string | null;
  onNavigate: () => void;
}) {
  return (
    <div className="row-span-2 grid min-w-0 grid-rows-subgrid gap-y-2">
      <Link
        href={categoryHref(category.slug)}
        aria-current={category.slug === currentSlug ? "page" : undefined}
        onClick={onNavigate}
        className={cn(
          columnHead,
          "hover:text-leaf-700 aria-[current=page]:text-leaf-700 transition-colors duration-150",
        )}
      >
        <CategoryIcon
          name={categoryIconKey(category)}
          className="text-leaf-600 size-[1.125rem] shrink-0"
        />
        <span className="min-w-0 flex-1 font-bold tracking-[-0.01em]">
          {category.name}
        </span>
        <span aria-hidden="true" className={count}>
          {category.productCount}
        </span>
      </Link>
      {category.children.length > 0 && (
        <ul className="-mx-2 columns-[12rem] gap-x-6 self-start">
          {category.children.map((child) => (
            <li key={child.id} className="break-inside-avoid pb-px">
              <Link
                href={categoryHref(child.slug)}
                aria-current={child.slug === currentSlug ? "page" : undefined}
                onClick={onNavigate}
                className={subLink}
              >
                {child.name}
                <span aria-hidden="true" className={count}>
                  {child.productCount}
                </span>
              </Link>
              {child.children.length > 0 && (
                <ul className="border-ink/9 mb-1 ml-2.5 border-l-2 pl-1">
                  {child.children.map((grandchild) => (
                    <li key={grandchild.id}>
                      <Link
                        href={categoryHref(grandchild.slug)}
                        aria-current={
                          grandchild.slug === currentSlug ? "page" : undefined
                        }
                        onClick={onNavigate}
                        className={subLink}
                      >
                        {grandchild.name}
                        <span aria-hidden="true" className={count}>
                          {grandchild.productCount}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** What the pointer, a press and the focus on an item tell the bar. */
interface ItemEvents {
  /** The pointer came to rest on the item or its menu. */
  onRest: (key: string) => void;
  onLeave: (key: string) => void;
  /** A click, a tap, Enter or Space on the control of the menu. */
  onToggle: (key: string) => void;
  onFocusOut: (key: string) => void;
}

/**
 * The place of an item in the bar with the menu that hangs from it. The
 * menu is a sheet of glass as wide as the header and flush with its foot,
 * so the pointer crosses no gap on its way down, wherever the item stands;
 * its content keeps to the width of the page.
 */
function ItemShell({
  itemKey,
  open,
  panelId,
  hasPanel,
  className,
  events,
  control,
  children,
  foot,
}: {
  itemKey: string;
  open: boolean;
  panelId: string;
  hasPanel: boolean;
  className?: string;
  events: ItemEvents;
  /** The link or button in the bar. */
  control: ReactNode;
  /** The columns of the menu. */
  children?: ReactNode;
  /** The line under them: what the menu holds, and a way on. */
  foot?: ReactNode;
}) {
  return (
    <li
      data-open={open ? "" : undefined}
      className={cn("group/item flex items-center", className)}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse" && hasPanel) events.onRest(itemKey);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") events.onLeave(itemKey);
      }}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
          events.onFocusOut(itemKey);
        }
      }}
    >
      {control}
      {hasPanel && (
        <div
          id={panelId}
          hidden={!open}
          className="absolute inset-x-0 top-full z-50"
        >
          <div
            // Takes the focus of a press on its own ground, so that the
            // menu does not close as if the focus had left.
            tabIndex={-1}
            className="glass-menu animate-menu-in max-h-[calc(100dvh-12rem)] scrollbar-thin overflow-y-auto overscroll-contain rounded-b-[2rem] text-left outline-none"
          >
            <div className="container-page pt-[1.625rem] pb-5">
              {children}
              <div className="border-ink/9 text-ink-muted mt-5 flex items-center justify-between gap-4 border-t pt-3.5 text-[0.84375rem]">
                {foot}
              </div>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

/* The way on at the foot of a menu. */
const footLink =
  "group/all text-leaf-700 hover:text-leaf-800 flex min-h-9 items-center gap-[0.4375rem] rounded-xs font-semibold";

function FootArrow() {
  return (
    <ArrowRight
      aria-hidden="true"
      className="ease-glass size-4 transition-transform duration-200 group-hover/all:translate-x-1"
    />
  );
}

/**
 * One item of the bar with its menu: a group as a button, or a category
 * that stands alone as a link with a chevron beside it.
 */
function BarItem({
  entry,
  open,
  panelId,
  currentSlug,
  className,
  events,
  onNavigate,
}: {
  entry: NavItem;
  open: boolean;
  panelId: string;
  currentSlug: string | null;
  className?: string;
  events: ItemEvents;
  /** A link was followed. */
  onNavigate: () => void;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const key = entry.key;
  const active = holdsSlug(entry, currentSlug);
  const parents = categoriesOf(entry);
  const sections: NavSection[] =
    entry.kind === "group"
      ? entry.sections
      : [{ id: entry.group ?? "other", categories: parents }];
  const hasPanel = entry.kind === "group" || entry.category.children.length > 0;
  const labelOf = (id: NavSection["id"] | "more" | "all") =>
    id === "more"
      ? t("more")
      : id === "all"
        ? t("allCategories")
        : t(`groups.${id}`);

  return (
    <ItemShell
      itemKey={key}
      open={open}
      panelId={panelId}
      hasPanel={hasPanel}
      className={className}
      events={events}
      control={
        entry.kind === "group" ? (
          <button
            type="button"
            data-top=""
            data-opens={key}
            aria-expanded={open}
            aria-controls={panelId}
            aria-current={active ? "true" : undefined}
            onClick={() => events.onToggle(key)}
            className={item}
          >
            {labelOf(entry.label)}
            <ChevronDown aria-hidden="true" className={chevron} />
          </button>
        ) : (
          <>
            <Link
              href={categoryHref(entry.category.slug)}
              data-top=""
              data-opens={hasPanel ? key : undefined}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={cn(item, hasPanel && "pr-1")}
            >
              {entry.category.name}
            </Link>
            {hasPanel && (
              <button
                type="button"
                data-top=""
                data-opens={key}
                aria-expanded={open}
                aria-controls={panelId}
                aria-label={t("subcategoriesOf", {
                  name: entry.category.name,
                })}
                onClick={() => events.onToggle(key)}
                className="hover:bg-ink/7 grid size-8 place-items-center rounded-full transition-colors duration-150"
              >
                <ChevronDown aria-hidden="true" className={chevron} />
              </button>
            )}
          </>
        )
      }
      foot={
        <>
          <p>
            {t("groupSummary", {
              categories: parents.length,
              products: parents.reduce(
                (sum, category) => sum + category.productCount,
                0,
              ),
            })}
          </p>
          <Link
            href="/categories"
            aria-current={pathname === "/categories" ? "page" : undefined}
            onClick={onNavigate}
            className={footLink}
          >
            {t("allCategories")}
            <FootArrow />
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {sections.map((section) => {
          const captionId = `${panelId}-${section.id}`;
          const captioned = sections.length > 1;
          return (
            <div
              key={section.id}
              role={captioned ? "group" : undefined}
              aria-labelledby={captioned ? captionId : undefined}
            >
              {captioned && (
                <p
                  id={captionId}
                  className="text-leaf-800 mb-2.5 text-[0.71875rem] font-bold tracking-[0.09em] uppercase"
                >
                  {labelOf(section.id)}
                </p>
              )}
              <div className="grid grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] gap-x-[1.625rem] gap-y-[1.375rem]">
                {section.categories.map((category) => (
                  <CategoryBlock
                    key={category.id}
                    category={category}
                    currentSlug={currentSlug}
                    onNavigate={onNavigate}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </ItemShell>
  );
}

/**
 * "All categories", the last item of the bar: one menu with every group
 * side by side, each a column of its categories with their product
 * counts (`sectionsOf`), and at its foot the way to the whole range. The
 * sub-categories are in the menus of the groups, not here.
 */
function AllItem({
  items,
  categories,
  open,
  panelId,
  currentSlug,
  events,
  onNavigate,
}: {
  items: NavItem[];
  categories: Category[];
  open: boolean;
  panelId: string;
  currentSlug: string | null;
  events: ItemEvents;
  onNavigate: () => void;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const line = (category: Category) => (
    <li key={category.id}>
      <Link
        href={categoryHref(category.slug)}
        aria-current={category.slug === currentSlug ? "page" : undefined}
        onClick={onNavigate}
        className={subLink}
      >
        {category.name}
        <span aria-hidden="true" className={count}>
          {category.productCount}
        </span>
      </Link>
    </li>
  );

  return (
    <ItemShell
      itemKey={ALL}
      open={open}
      panelId={panelId}
      hasPanel
      events={events}
      control={
        <button
          type="button"
          data-top=""
          data-opens={ALL}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => events.onToggle(ALL)}
          className={cn(item, "text-leaf-700")}
        >
          <Grid2x2 aria-hidden="true" className="size-[1.0625rem] shrink-0" />
          {t("allCategories")}
          <ChevronDown aria-hidden="true" className={chevron} />
        </button>
      }
      foot={
        <>
          <p>
            {t("groupSummary", {
              categories: categories.length,
              products: categories.reduce(
                (sum, category) => sum + category.productCount,
                0,
              ),
            })}
          </p>
          <Link
            href="/products"
            aria-current={pathname === "/products" ? "page" : undefined}
            onClick={onNavigate}
            className={footLink}
          >
            {t("allProducts")}
            <FootArrow />
          </Link>
        </>
      }
    >
      <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-x-[1.625rem] gap-y-[1.375rem]">
        {sectionsOf(items).map((section) => {
          // A catalogue without groups is one list, without a head.
          if (section.id === null) {
            return (
              <ul
                key="all"
                className="-mx-2 columns-[11rem] gap-x-[1.625rem] [&>li]:break-inside-avoid [&>li]:pb-px"
              >
                {section.categories.map(line)}
              </ul>
            );
          }
          const headId = `${panelId}-${section.id}`;
          return (
            <div
              key={section.id}
              role="group"
              aria-labelledby={headId}
              className="grid min-w-0 content-start gap-2"
            >
              <p id={headId} className={columnHead}>
                <CategoryIcon
                  name={section.id === "other" ? "tag" : GROUP_ICON[section.id]}
                  className="text-leaf-600 size-[1.125rem] shrink-0"
                />
                <span className="min-w-0 flex-1 font-bold tracking-[-0.01em]">
                  {t(`groups.${section.id}`)}
                </span>
              </p>
              <ul className="-mx-2 grid gap-px">
                {section.categories.map(line)}
              </ul>
            </div>
          );
        })}
      </div>
    </ItemShell>
  );
}

/**
 * The category bar of wide screens, one row whatever the catalogue holds
 * (owner, 2026-11-11), in the look of the header "Frosted Bar" (owner,
 * 2026-11-30, design 01 of the Glass System Lab): the groups of `navItems`
 * from the left, a handful of labels that each open a menu, and "All
 * categories" as the last of them; what the header wants to say beside
 * them (`end`) stands at the right. A menu is a sheet of glass as wide as
 * the header that drops flush out of its foot: the group's categories side
 * by side, each with its icon as the link to its page over its
 * sub-categories and their product counts, and at its foot the way to the
 * page of all categories. The menu of "All categories" lists every group
 * in a column and leads on to all products, which the bar itself named
 * first until then (owner, 2026-10-21). A category that stands alone is a
 * link with a chevron for its menu. Below 80 rem the last groups share
 * one item, "More", their categories under the names of their groups.
 *
 * A menu opens while the pointer rests on its item (a beat, so that
 * crossing the bar opens nothing), stays while the pointer moves down
 * into it and closes a moment after the pointer left; the page behind
 * dims meanwhile. A click or a tap on the item opens and closes it, so
 * touch screens need no hover. Keyboard: Enter or Space on the item,
 * Tab through its links, the arrows left and right along the bar, the
 * arrow down into the menu, Escape to close and return to the item;
 * leaving the item closes. A press anywhere else closes too.
 *
 * Every link is in the HTML the server sends (closed menus are `hidden`),
 * so crawlers see the whole tree without a request.
 */
export function CategoryNav({
  categories,
  className,
  end,
}: {
  categories: Category[];
  className?: string;
  /** Stands at the right end of the bar, where there is room for it. */
  end?: ReactNode;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const params = useParams<{ slug?: string }>();
  const currentSlug =
    pathname === "/category/[slug]" && typeof params.slug === "string"
      ? params.slug
      : null;
  const items = useMemo(() => navItems(categories), [categories]);
  const narrow = useMemo(() => collapseTail(items), [items]);
  // One group that already holds every category is the menu of all of them.
  const withAll = !(
    items.length === 1 &&
    items[0].kind === "group" &&
    items[0].label === "all"
  );

  const [openKey, setOpenKey] = useState<string | null>(null);
  /** The open menu was opened by resting on its item, not by a press. */
  const byHover = useRef(false);
  /** The menu that opens next takes the focus (arrow down). */
  const focusInto = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const root = useRef<HTMLElement>(null);
  const baseId = useId();
  const panelId = (key: string) => `${baseId}-${key}`;

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const later = (fn: () => void, ms: number) => {
    cancel();
    timer.current = setTimeout(fn, ms);
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const show = (key: string, hover: boolean) => {
    byHover.current = hover;
    setOpenKey(key);
  };
  const close = () => {
    cancel();
    setOpenKey(null);
  };
  const closeIf = (key: string) =>
    setOpenKey((current) => (current === key ? null : current));

  const events: ItemEvents = {
    onRest: (key) => {
      if (openKey === key) cancel();
      else later(() => show(key, true), OPEN_AFTER_MS);
    },
    onLeave: (key) => later(() => closeIf(key), CLOSE_AFTER_MS),
    onToggle: (key) => {
      cancel();
      // A press on an item the pointer had opened keeps it open.
      if (openKey === key && !byHover.current) setOpenKey(null);
      else show(key, false);
    },
    onFocusOut: closeIf,
  };

  const focusFirstLink = (key: string) =>
    document
      .getElementById(panelId(key))
      ?.querySelector<HTMLAnchorElement>("a[href]")
      ?.focus();

  // While a menu is open: a press outside the bar closes it (a stray
  // click, or a tap elsewhere on a touch screen), and so does Escape,
  // which hands the focus back to the item when it was in the menu.
  useEffect(() => {
    if (!openKey) return;
    if (focusInto.current) {
      focusInto.current = false;
      focusFirstLink(openKey);
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpenKey(null);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (root.current?.contains(document.activeElement)) {
        event.preventDefault();
        root.current
          .querySelector<HTMLElement>(
            `[aria-controls="${CSS.escape(panelId(openKey))}"]`,
          )
          ?.focus();
      }
      setOpenKey(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
    // `panelId` and `focusFirstLink` read nothing but `baseId`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openKey]);

  // The arrows along the bar, and the arrow down into a menu.
  const onBarKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const from = event.target as HTMLElement;
    if (!from.hasAttribute("data-top")) return;
    if (event.key === "ArrowDown") {
      const key = from.dataset.opens;
      if (!key) return;
      event.preventDefault();
      if (openKey === key) {
        focusFirstLink(key);
      } else {
        cancel();
        focusInto.current = true;
        show(key, false);
      }
      return;
    }
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) {
      return;
    }
    // Only what is shown at this width: the others are `display: none`.
    const tops = [
      ...event.currentTarget.querySelectorAll<HTMLElement>("[data-top]"),
    ].filter((top) => top.offsetParent !== null);
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next =
      event.key === "Home"
        ? tops[0]
        : event.key === "End"
          ? tops.at(-1)
          : tops[(tops.indexOf(from) + step + tops.length) % tops.length];
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  const barItem = (entry: NavItem, visibility?: string) => (
    <BarItem
      key={entry.key}
      entry={entry}
      open={openKey === entry.key}
      panelId={panelId(entry.key)}
      currentSlug={currentSlug}
      className={visibility}
      events={events}
      onNavigate={close}
    />
  );

  return (
    // Clipped sideways only: a catalogue of unusually long names must not
    // widen the page, and the menus still hang below the bar.
    <nav
      ref={root}
      aria-label={t("categories")}
      className={cn("relative overflow-x-clip", className)}
    >
      <div className="container-page flex h-[3.125rem] items-center justify-between gap-4">
        <ul
          onKeyDown={onBarKeyDown}
          className="-ml-[0.6875rem] flex items-stretch gap-x-0.5"
        >
          {items.map((entry, index) =>
            barItem(
              entry,
              // With "More" beside them, the last ones wait for a wider bar.
              narrow.more && index >= narrow.head.length
                ? "max-xl:hidden"
                : undefined,
            ),
          )}
          {narrow.more && barItem(narrow.more, "xl:hidden")}
          {withAll && (
            <AllItem
              items={items}
              categories={categories}
              open={openKey === ALL}
              panelId={panelId(ALL)}
              currentSlug={currentSlug}
              events={events}
              onNavigate={close}
            />
          )}
        </ul>
        {end}
      </div>

      {/* The page behind, dimmed while a menu is open; the header stays
          clear above it. Seen only, never in the pointer's way. */}
      {openKey !== null &&
        createPortal(
          <div
            aria-hidden="true"
            className="bg-ink/24 animate-overlay-in pointer-events-none fixed inset-0 z-30 hidden lg:block"
          />,
          document.body,
        )}
    </nav>
  );
}

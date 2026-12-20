"use client";

import { BookOpen, List, Scale, Wheat, type LucideIcon } from "lucide-react";
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";

/** The picture of a tab, by what it holds. */
const ICONS = {
  about: BookOpen,
  ingredients: Wheat,
  nutrition: Scale,
  details: List,
} as const satisfies Record<string, LucideIcon>;

export interface ProductTab {
  key: keyof typeof ICONS;
  title: string;
  /** Rendered by the server; in the page whether its tab is chosen or not. */
  body: ReactNode;
}

/**
 * The texts of a product as tabs (owner, 2026-11-30, after the product
 * page design of the lab; glass cards that folded open before): a row of
 * capsules on a glass bar, the chosen one in leaf, and under it one glass
 * pane with the text of the chosen tab. The first tab is open when the
 * page opens. The bar stays under the header while its pane scrolls (from
 * `lg`), and scrolls sideways inside where the tabs do not fit.
 *
 * Every pane is in the HTML the server sends, chosen or not (a search
 * engine and the browser's search read them all); the ones that are not
 * chosen are hidden. The keyboard moves between the tabs with the arrow
 * keys, Home and End, as the pattern asks: one tab is in the tab order,
 * and the pane follows the focus.
 */
export function ProductTabs({
  label,
  tabs,
  className,
}: {
  /** The spoken name of the row of tabs: "Product information". */
  label: string;
  tabs: ProductTab[];
  className?: string;
}) {
  const id = useId();
  const [chosenKey, setChosenKey] = useState(tabs[0]?.key);
  const list = useRef<HTMLDivElement>(null);
  if (tabs.length === 0) return null;
  const chosen = tabs.find((tab) => tab.key === chosenKey) ?? tabs[0];

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = tabs.indexOf(chosen);
    const to =
      event.key === "ArrowRight"
        ? (at + 1) % tabs.length
        : event.key === "ArrowLeft"
          ? (at - 1 + tabs.length) % tabs.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? tabs.length - 1
              : -1;
    if (to < 0) return;
    event.preventDefault();
    setChosenKey(tabs[to].key);
    list.current
      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
      [to]?.focus();
  };

  return (
    <div className={cn("grid min-w-0 gap-[1.125rem]", className)}>
      <div
        ref={list}
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="no-scrollbar lg:top-header z-6 flex max-w-full gap-0.5 justify-self-stretch overflow-x-auto rounded-full bg-white/66 p-[0.3125rem] shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgb(23_33_27/0.06),0_18px_32px_-22px_rgb(23_33_27/0.4)] backdrop-blur-[22px] backdrop-saturate-150 sm:justify-self-center lg:sticky"
      >
        {tabs.map((tab) => {
          const on = tab === chosen;
          const Icon = ICONS[tab.key];
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              id={`${id}-tab-${tab.key}`}
              aria-selected={on}
              aria-controls={`${id}-pane-${tab.key}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setChosenKey(tab.key)}
              className={cn(
                "ease-glass inline-flex min-h-11 flex-none items-center gap-2 rounded-full px-3.5 text-[0.9375rem] font-semibold whitespace-nowrap transition-[color,background-color,transform,translate,scale] duration-200 active:scale-[0.97] lg:px-[1.125rem]",
                on
                  ? "bg-leaf-700 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_10px_18px_-10px_rgb(15_92_56/0.7)]"
                  : "text-ink-muted hover:bg-ink/5 hover:text-ink",
              )}
            >
              <Icon
                aria-hidden="true"
                className="hidden size-[1.0625rem] shrink-0 lg:block"
              />
              {tab.title}
            </button>
          );
        })}
      </div>

      {tabs.map((tab) => {
        const on = tab === chosen;
        return (
          <div
            key={tab.key}
            role="tabpanel"
            id={`${id}-pane-${tab.key}`}
            aria-labelledby={`${id}-tab-${tab.key}`}
            hidden={!on}
            // A pane holds text, not controls: it takes the focus itself.
            tabIndex={0}
            className={cn(
              "rounded-3xl bg-white/56 px-[1.125rem] py-[1.375rem] shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgb(23_33_27/0.05),0_34px_64px_-40px_rgb(23_33_27/0.34)] backdrop-blur-[22px] backdrop-saturate-150 md:rounded-[1.75rem] md:p-[1.625rem] lg:rounded-[2.125rem] lg:px-10 lg:py-9",
              on && "animate-rise",
            )}
          >
            <div className="mx-auto max-w-[51.25rem]">{tab.body}</div>
          </div>
        );
      })}
    </div>
  );
}

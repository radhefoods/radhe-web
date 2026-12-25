"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  anchorOf,
  panelId,
  selectedTab,
  tabAfterKey,
  tabId,
  tabOfHash,
  type PickedTab,
} from "@/features/content/faq-tabs";
import { cn } from "@/lib/cn";

export interface FaqTab {
  /** The id of the group; `other` for the questions without one. */
  key: string;
  name: string;
  /** The ids of the questions of the group, as the page writes them. */
  anchors: string[];
  /** The questions of the group, rendered by the server. */
  panel: ReactNode;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function readHash(): string {
  return window.location.hash;
}

/**
 * The style of the topics while scripts are off, inside a `noscript`: the
 * row of tabs is gone, every topic shows, and each has its name above it.
 * `!important` to stand above the class that hides them.
 */
const WITHOUT_SCRIPTS =
  '[data-faq-tabs] [role="tablist"]{display:none!important}' +
  '[data-faq-tabs] [role="tabpanel"],[data-faq-tabs] [data-faq-topic]{display:block!important}';

/**
 * The topics of the FAQ as a row of tabs, and under it the questions of
 * the one that is chosen (owner, 2026-12-25). The row is the admin's
 * groups in the admin's order; the first is chosen when the page opens. A
 * tab is its name, with a line of leaf under the chosen one and no box
 * around any; on a narrow screen the row moves sideways under the finger.
 *
 * Every topic is in the page the server sends, the hidden ones too, so a
 * search engine reads all the answers and the browser's search finds none
 * it cannot show. An address that points at a question or a topic
 * (`#faq-<id>`, `#faq-group-<id>`) brings its topic to the front and is
 * scrolled to. With scripts off the page lists every topic under its
 * name (`WITHOUT_SCRIPTS`).
 *
 * To the keyboard it is one stop: the arrows move along the row and choose
 * as they go, Home and End reach its ends, Tab goes on to the questions.
 */
export function FaqTabs({ label, tabs }: { label: string; tabs: FaqTab[] }) {
  // The address of the page; the server has none (`""`), so the page it
  // sends shows the first topic and the browser corrects that after it.
  const hash = useSyncExternalStore(subscribe, readHash, () => "");
  const [picked, setPicked] = useState<PickedTab | null>(null);
  const selected = selectedTab(tabs, hash, picked);

  // A question in a topic that was hidden when the browser looked for it
  // could not be scrolled to: do that once its topic shows.
  useEffect(() => {
    if (tabOfHash(tabs, hash) === null) return;
    document.getElementById(anchorOf(hash))?.scrollIntoView();
    // Only a new address scrolls, not a new list of the same topics.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hash]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = tabAfterKey(event.key, index, tabs.length);
    if (next === null) return;
    event.preventDefault();
    setPicked({ key: tabs[next].key, hash });
    // Focus goes with the choice, and brings the tab into the row's view.
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
      [next]?.focus();
  }

  return (
    <div data-faq-tabs="" className="grid grid-cols-[minmax(0,1fr)]">
      <noscript>
        <style>{WITHOUT_SCRIPTS}</style>
      </noscript>
      <div className="relative">
        {/* The hairline the row stands on, which is the line above the
            first question too: drawn first, so the line of the chosen
            tab lies on top of it. */}
        <span
          aria-hidden="true"
          className="bg-ink/10 pointer-events-none absolute inset-x-0 bottom-0 h-px"
        />
        {/* The row reaches the edge of a phone's screen, where a name cut
            in two says that there are more; the first name still stands
            in line with the heading. */}
        <div
          role="tablist"
          aria-label={label}
          className="relative -mx-4 flex [scrollbar-width:none] overflow-x-auto px-1 sm:-mx-3 sm:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((tab, index) => {
            const on = tab.key === selected;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                id={tabId(tab.key)}
                aria-selected={on}
                aria-controls={panelId(tab.key)}
                tabIndex={on ? 0 : -1}
                onClick={(event) => {
                  setPicked({ key: tab.key, hash });
                  event.currentTarget.scrollIntoView({
                    block: "nearest",
                    inline: "nearest",
                  });
                }}
                onKeyDown={(event) => onKeyDown(event, index)}
                className={cn(
                  // The focus line is drawn inside the tab: the row cuts
                  // off what stands outside it.
                  "relative min-h-12 shrink-0 cursor-pointer rounded-xs px-3 text-[0.9375rem] font-semibold whitespace-nowrap outline-offset-[-3px] transition-colors duration-200 ease-[var(--ease-glass)] sm:text-base",
                  "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:transition-[transform,translate,scale,background-color] after:duration-200 after:ease-[var(--ease-glass)]",
                  on
                    ? "text-leaf-700 after:bg-leaf-600 after:scale-x-100"
                    : "text-ink-muted hover:text-ink after:bg-ink/25 after:scale-x-0 hover:after:scale-x-100",
                )}
              >
                {tab.name}
              </button>
            );
          })}
        </div>
      </div>

      {tabs.map((tab) => (
        <div
          key={tab.key}
          role="tabpanel"
          id={panelId(tab.key)}
          aria-labelledby={tabId(tab.key)}
          // Hidden by a class, not by the attribute `hidden`: the style
          // sheet makes that attribute important inside a layer, which no
          // style of the page can lift again. A topic the customer chose
          // rises into its place; the one the page opens with is simply
          // there.
          className={cn(
            tab.key !== selected && "hidden",
            picked !== null && "animate-rise",
          )}
        >
          {/* Without scripts no tab can be chosen: the page then shows
              every topic, each under its name (`WITHOUT_SCRIPTS`). */}
          <p
            data-faq-topic=""
            className="font-display text-ink hidden pt-8 pb-1 text-2xl"
          >
            {tab.name}
          </p>
          {tab.panel}
        </div>
      ))}
    </div>
  );
}

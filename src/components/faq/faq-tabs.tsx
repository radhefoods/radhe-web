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
 * list of topics is gone, every topic shows under its name, one below the
 * other. `!important` to stand above the classes that lay the page out
 * and hide the topics.
 */
const WITHOUT_SCRIPTS =
  "[data-faq-tabs]{display:block!important}" +
  "[data-faq-tabs] [data-faq-rail]{display:none!important}" +
  '[data-faq-tabs] [role="tabpanel"],[data-faq-tabs] [data-faq-topic]{display:block!important}' +
  '[data-faq-tabs] [role="tabpanel"]+[role="tabpanel"]{margin-top:2.5rem}';

/**
 * The topics of the FAQ as a list beside the questions, and the questions
 * of the one that is chosen (owner, 2026-12-25: the row of underlined
 * tabs across the page did not please). The list is the admin's groups in
 * the admin's order; the first is chosen when the page opens.
 *
 * On a wide screen the list is a rail at the left of the page, which stays
 * in view under the header while the questions move; the questions stand
 * beside it under the name of their topic. Below that width the list lies
 * over the questions in two or three columns, every topic in sight
 * without moving anything sideways. In both a topic is its name on a
 * hairline, and the piece of that line beside the chosen one is leaf; no
 * topic has a box.
 *
 * Every topic is in the page the server sends, the hidden ones too, so a
 * search engine reads all the answers and the browser's search finds none
 * it cannot show. An address that points at a question or a topic
 * (`#faq-<id>`, `#faq-group-<id>`) brings its topic to the front and is
 * scrolled to. With scripts off the page lists every topic under its
 * name (`WITHOUT_SCRIPTS`).
 *
 * To the keyboard it is one stop: the arrows move along the list and
 * choose as they go, Home and End reach its ends, Tab goes on to the
 * questions.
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
    // Focus goes with the choice.
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
      [next]?.focus();
  }

  return (
    <div
      data-faq-tabs=""
      className="grid grid-cols-[minmax(0,1fr)] gap-y-7 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-x-14 xl:grid-cols-[16.5rem_minmax(0,1fr)] xl:gap-x-20"
    >
      <noscript>
        <style>{WITHOUT_SCRIPTS}</style>
      </noscript>
      <div
        data-faq-rail=""
        className="lg:sticky lg:top-[calc(var(--spacing-header)+1.5rem)]"
      >
        <p
          id="faq-topics"
          className="text-ink-subtle pb-2.5 text-[0.6875rem] font-bold tracking-[0.08em] uppercase"
        >
          {label}
        </p>
        <div
          role="tablist"
          aria-labelledby="faq-topics"
          aria-orientation="vertical"
          className="grid grid-cols-2 gap-x-4 sm:grid-cols-3 lg:grid-cols-1"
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
                onClick={() => setPicked({ key: tab.key, hash })}
                onKeyDown={(event) => onKeyDown(event, index)}
                className={cn(
                  "relative flex min-h-11 cursor-pointer items-center rounded-xs py-2 pr-2 pl-4 text-left text-[0.9375rem] leading-snug font-semibold transition-colors duration-200 ease-[var(--ease-glass)]",
                  // The hairline of the list, which the topics of one
                  // column draw together, piece by piece.
                  "before:bg-ink/10 before:absolute before:inset-y-0 before:left-0 before:w-px",
                  // The piece of it beside this topic: leaf when chosen,
                  // grey under the pointer.
                  "after:absolute after:inset-y-0 after:left-0 after:w-0.5 after:rounded-full after:transition-[transform,translate,scale,background-color] after:duration-200 after:ease-[var(--ease-glass)]",
                  on
                    ? "text-leaf-700 after:bg-leaf-600 after:scale-y-100"
                    : "text-ink-muted hover:text-ink after:bg-ink/25 after:scale-y-0 hover:after:scale-y-100",
                )}
              >
                {tab.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-w-0">
        {tabs.map((tab) => (
          <div
            key={tab.key}
            role="tabpanel"
            id={panelId(tab.key)}
            aria-labelledby={tabId(tab.key)}
            // Hidden by a class, not by the attribute `hidden`: the style
            // sheet makes that attribute important inside a layer, which
            // no style of the page can lift again. A topic the customer
            // chose rises into its place; the one the page opens with is
            // simply there.
            className={cn(
              tab.key !== selected && "hidden",
              picked !== null && "animate-rise",
            )}
          >
            {/* The name of the topic over its questions: beside the rail,
                and for a browser without scripts, which shows every topic
                (`WITHOUT_SCRIPTS`). Over the questions of a narrow screen
                the list of topics stands directly, with the chosen one
                marked; the name is not said twice there. */}
            <p
              data-faq-topic=""
              className="font-display text-ink hidden pb-3.5 text-2xl leading-tight lg:block"
            >
              {tab.name}
            </p>
            {tab.panel}
          </div>
        ))}
      </div>
    </div>
  );
}

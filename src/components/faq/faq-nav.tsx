"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import {
  topicId,
  topicInView,
  topicTitleId,
  type TopicIcon as TopicIconName,
} from "@/features/content/faq-nav";
import { cn } from "@/lib/cn";
import { TopicIcon } from "./topic-icon";

export interface FaqTopic {
  /** The id of the group; `other` for the questions without one. */
  key: string;
  name: string;
  icon: TopicIconName;
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
/** A section counts as being read once it is this near under the row. */
const READING_PX = 32;
/** The air between the row and the heading a press scrolls to. */
const AIR_PX = 20;
/** A scroll that was asked for is over when the page has rested this long. */
const REST_MS = 180;

/**
 * The topics of the FAQ as one row over the questions (owner, 2026-12-26;
 * before that a list at the left of the page that showed one topic at a
 * time). Each topic is its picture and its name; the row is the admin's
 * groups in the admin's order.
 *
 * Every topic stands on the page with its questions, one under the other.
 * The row stays in view directly under the header while the page moves
 * (under the top of the window on a phone, where the header leaves), and
 * the topic that is being read is the one marked: leaf in its picture and
 * its name and a short line of leaf under it. A press on a topic glides
 * the page to its questions and puts the keyboard there.
 *
 * At rest the row has nothing around it. Once it holds its place under
 * the header it stands on a pane of frosted white as wide as the window,
 * because the questions pass behind it; that pane is the only ground it
 * ever has. A row that is wider than the screen moves sideways by itself
 * so that the marked topic is in sight.
 *
 * The topics are links to the sections (`#faq-group-<id>`), so the row
 * works with scripts switched off, as a jump instead of a glide and
 * without the mark that follows the reading.
 */
export function FaqNav({
  label,
  topics,
  className,
}: {
  label: string;
  topics: FaqTopic[];
  className?: string;
}) {
  const nav = useRef<HTMLElement>(null);
  const row = useRef<HTMLUListElement>(null);
  const [reading, setReading] = useState<string | null>(topics[0]?.key ?? null);
  const [held, setHeld] = useState(false);
  // The topic a press is on its way to: until the page rests there, the
  // topics it passes are not marked one after the other.
  const chosen = useRef<string | null>(null);
  const rest = useRef(0);
  // The keys as one word: the same topics in a new list are no reason to
  // begin again.
  const keys = topics.map(({ key }) => key).join(" ");

  // The row holds its place under the header, however high that is at the
  // moment: it draws together once the page is scrolled, and on a phone it
  // leaves with the page.
  useEffect(() => {
    const element = nav.current;
    const header = document.querySelector<HTMLElement>("[data-shop-header]");
    if (!element || !header) return;
    const place = () => {
      const fixed = window.getComputedStyle(header).position === "sticky";
      // A pixel under the header's foot, so that no gap opens between them.
      const top = fixed
        ? Math.max(0, Math.round(header.getBoundingClientRect().height) - 1)
        : 0;
      element.style.setProperty("--faq-top", `${top}px`);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(header);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
    };
  }, []);

  // The page rests where a press sent it. The topic that was pressed
  // stays marked, also where its section could not come all the way up
  // (the last topics of a page that ends soon after them); the mark
  // follows the reading again with the next movement of the page.
  const release = useCallback(() => {
    window.clearTimeout(rest.current);
    chosen.current = null;
  }, []);

  // Which topic is being read, and whether the row holds its place.
  useEffect(() => {
    const element = nav.current;
    if (!element) return;
    const list = keys === "" ? [] : keys.split(" ");
    let frame = 0;
    const read = () => {
      frame = 0;
      const box = element.getBoundingClientRect();
      const top = Number.parseFloat(window.getComputedStyle(element).top) || 0;
      setHeld(window.scrollY > 0 && box.top <= top + 1);
      if (chosen.current !== null) return;
      const tops = list.flatMap((key) => {
        const section = document.getElementById(topicId(key));
        return section
          ? [{ key, top: section.getBoundingClientRect().top }]
          : [];
      });
      const page = document.documentElement;
      const next = topicInView(tops, box.bottom + READING_PX, {
        atEnd: window.scrollY + window.innerHeight >= page.scrollHeight - 2,
        below: window.innerHeight,
      });
      if (next !== null) setReading(next);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(read);
      if (chosen.current !== null) {
        window.clearTimeout(rest.current);
        rest.current = window.setTimeout(release, REST_MS);
      }
    };
    // A hand that takes the page back ends the scroll that was asked for.
    const onHand = () => {
      if (chosen.current !== null) release();
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("wheel", onHand, { passive: true });
    window.addEventListener("touchstart", onHand, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(rest.current);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("wheel", onHand);
      window.removeEventListener("touchstart", onHand);
    };
  }, [keys, release]);

  // A row wider than the screen: the marked topic moves into its middle.
  // Only the row moves; the page stays where the customer has it.
  useEffect(() => {
    const element = row.current;
    if (!element || reading === null) return;
    if (element.scrollWidth <= element.clientWidth) return;
    const item = [...element.children].find(
      (child): child is HTMLElement =>
        child instanceof HTMLElement && child.dataset.topic === reading,
    );
    if (!item) return;
    element.scrollTo({
      left: item.offsetLeft - (element.clientWidth - item.offsetWidth) / 2,
      behavior: window.matchMedia(REDUCED_MOTION).matches ? "auto" : "smooth",
    });
  }, [reading]);

  const go = (event: MouseEvent<HTMLAnchorElement>, key: string) => {
    // A press that asks for a new tab or window is the browser's.
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    const element = nav.current;
    const section = document.getElementById(topicId(key));
    if (!element || !section) return;
    event.preventDefault();
    chosen.current = key;
    setReading(key);
    // The heading comes to rest a little under the row as it stands when
    // it holds its place.
    const top = Number.parseFloat(window.getComputedStyle(element).top) || 0;
    const under = top + element.offsetHeight + AIR_PX;
    window.scrollTo({
      top: Math.max(
        0,
        section.getBoundingClientRect().top + window.scrollY - under,
      ),
      behavior: window.matchMedia(REDUCED_MOTION).matches ? "auto" : "smooth",
    });
    // The keyboard goes on from the topic, as it would after a jump.
    document.getElementById(topicTitleId(key))?.focus({ preventScroll: true });
    // Should the page already stand there, nothing scrolls and nothing
    // would end the wait.
    window.clearTimeout(rest.current);
    rest.current = window.setTimeout(release, REST_MS);
  };

  return (
    <nav
      ref={nav}
      aria-label={label}
      data-faq-nav=""
      data-held={held ? "" : undefined}
      className={cn(
        // Under the header: its height until the script has measured it
        // (the bar of wide screens once the page is scrolled), the top of
        // the window where the header leaves with the page.
        "group/faq sticky top-[var(--faq-top,0px)] z-20 md:top-[var(--faq-top,7.125rem)]",
        className,
      )}
    >
      {/* The pane the row stands on while it holds its place: frosted
          white across the window and a hairline at its foot. Not there at
          rest. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-white/85 opacity-0 shadow-[0_1px_0_rgb(23_33_27/0.07)] backdrop-blur-xl transition-opacity duration-200 ease-out group-data-held/faq:opacity-100"
      />
      <div className="container-page">
        <ul
          ref={row}
          // The room around the row keeps the outline of a focused topic
          // whole: a list that scrolls sideways cuts what leaves it.
          className="no-scrollbar relative -mx-4 flex gap-x-7 overflow-x-auto px-4 py-1.5 sm:-mx-6 sm:px-6 lg:-mx-2 lg:gap-x-9 lg:px-2"
        >
          {topics.map((topic) => {
            const on = topic.key === reading;
            return (
              <li key={topic.key} data-topic={topic.key} className="shrink-0">
                <a
                  href={`#${topicId(topic.key)}`}
                  aria-current={on ? "location" : undefined}
                  onClick={(event) => go(event, topic.key)}
                  className={cn(
                    "relative flex min-h-11 items-center gap-2 rounded-xs text-[0.9375rem] font-semibold whitespace-nowrap transition-colors duration-200 ease-[var(--ease-glass)]",
                    // The line of the topic that is being read grows out
                    // of its middle; no topic has a ground, a rim or a
                    // shadow.
                    "after:bg-leaf-600 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:transition-[transform,translate,scale,opacity] after:duration-300 after:ease-[var(--ease-glass)]",
                    on
                      ? "text-leaf-700 after:scale-x-100 after:opacity-100"
                      : "text-ink-muted hover:text-ink after:scale-x-0 after:opacity-0",
                  )}
                >
                  <TopicIcon
                    icon={topic.icon}
                    className="size-[1.125rem] shrink-0"
                  />
                  {topic.name}
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

// Which topic of the FAQ shows. The page lists one topic at a time (owner,
// 2026-12-25), so an address that points at a question or at a topic
// (`/faq#faq-<id>`, `/faq#faq-group-<id>`) has to bring its topic to the
// front: the question would otherwise be in the page and out of sight.

/** A topic as this module needs it: its key and the anchors inside it. */
export interface TabAnchors {
  key: string;
  /** The ids of the questions of the topic, as the page writes them. */
  anchors: readonly string[];
}

/** The tab a customer chose, and the address of the page at that moment. */
export interface PickedTab {
  key: string;
  hash: string;
}

/** The id of the panel of a topic, which is its anchor too. */
export function panelId(key: string): string {
  return `faq-group-${key}`;
}

/** The id of the tab of a topic. */
export function tabId(key: string): string {
  return `faq-tab-${key}`;
}

/** The id an address points at: `#faq-1` gives `faq-1`, no hash gives `""`. */
export function anchorOf(hash: string): string {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  try {
    return decodeURIComponent(raw);
  } catch {
    // A percent sign that stands for nothing: the id as it was typed.
    return raw;
  }
}

/** The key of the topic an address points into; `null` when it names none. */
export function tabOfHash(
  tabs: readonly TabAnchors[],
  hash: string,
): string | null {
  const anchor = anchorOf(hash);
  if (anchor === "") return null;
  const tab = tabs.find(
    ({ key, anchors }) => panelId(key) === anchor || anchors.includes(anchor),
  );
  return tab?.key ?? null;
}

/**
 * The key of the topic that shows: the one the customer chose, while the
 * address is the one they chose it under; else the one the address points
 * into; else the first. A new address (a link to another question) counts
 * for more than an older choice. `null` without a topic.
 */
export function selectedTab(
  tabs: readonly TabAnchors[],
  hash: string,
  picked: PickedTab | null,
): string | null {
  if (
    picked !== null &&
    picked.hash === hash &&
    tabs.some(({ key }) => key === picked.key)
  ) {
    return picked.key;
  }
  return tabOfHash(tabs, hash) ?? tabs[0]?.key ?? null;
}

/**
 * The tab the keyboard moves to from the tab at `index`: the arrows go to
 * the neighbour and around the ends, Home and End to the first and the
 * last. Down and right mean the next, up and left the one before: the
 * list stands in one column on a wide screen and in two or three on a
 * narrow one, where both pairs have a meaning. `null` for every other key.
 */
export function tabAfterKey(
  key: string,
  index: number,
  count: number,
): number | null {
  if (count === 0) return null;
  switch (key) {
    case "ArrowDown":
    case "ArrowRight":
      return (index + 1) % count;
    case "ArrowUp":
    case "ArrowLeft":
      return (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

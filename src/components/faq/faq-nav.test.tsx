import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FaqNav } from "./faq-nav";

// The row of topics of the FAQ as the server sends it (owner, 2026-12-26):
// a navigation of links to the sections, each a picture and a name, the
// first marked, and nothing around any of them.

const html = renderToStaticMarkup(
  <FaqNav
    label="Topics"
    topics={[
      { key: "a1", name: "Orders", icon: "orders" },
      { key: "a2", name: "Payment", icon: "payment" },
      { key: "other", name: "Other questions", icon: "other" },
    ]}
  />,
);

const links = [...html.matchAll(/<a [^>]*>(?:<svg.*?<\/svg>)?([^<]*)<\/a>/g)];
const nav = html.match(/<nav[^>]*>/)?.[0] ?? "";

describe("FaqNav", () => {
  it("is a navigation by the name of its label, one row of links", () => {
    expect(nav).toContain('aria-label="Topics"');
    expect(html).not.toContain('role="tab');
    expect(links.map(([, name]) => name)).toEqual([
      "Orders",
      "Payment",
      "Other questions",
    ]);
    // One row that never wraps: wider than the screen, it moves sideways.
    const row = html.match(/<ul[^>]*>/)?.[0] ?? "";
    expect(row).toMatch(/class="[^"]*\bflex\b/);
    expect(row).toMatch(/class="[^"]*\boverflow-x-auto\b/);
    expect(row).not.toMatch(/\bflex-wrap\b/);
  });

  it("links each topic to the section of its group", () => {
    expect(links.map(([tag]) => tag.match(/href="([^"]*)"/)?.[1])).toEqual([
      "#faq-group-a1",
      "#faq-group-a2",
      "#faq-group-other",
    ]);
  });

  it("shows a picture beside every name, hidden from a screen reader", () => {
    for (const [tag] of links) {
      expect(tag).toMatch(/<svg[^>]*aria-hidden="true"/);
    }
    // Three topics, three different pictures.
    const drawn = links.map(([tag]) => tag.match(/lucide-[a-z0-9-]+/)?.[0]);
    expect(new Set(drawn).size).toBe(3);
  });

  it("marks the first topic when the page opens, by a line of leaf", () => {
    expect(links.map(([tag]) => /aria-current="location"/.test(tag))).toEqual([
      true,
      false,
      false,
    ]);
    const [reading, other] = links.map(([tag]) => tag);
    expect(reading).toContain("text-leaf-700");
    expect(reading).toContain("after:bg-leaf-600");
    expect(reading).toContain("after:scale-x-100");
    expect(other).toContain("after:scale-x-0");
  });

  it("puts no ground, rim or shadow around a topic, marked or not", () => {
    for (const [tag] of links) {
      expect(tag).toContain("min-h-11");
      const boxed = (tag.match(/class="([^"]*)"/)?.[1] ?? "")
        .split(/\s+/)
        .filter((name) => !/(before|after):/.test(name))
        .map((name) => name.slice(name.lastIndexOf(":") + 1))
        .filter((name) => /^(bg-|shadow|border|ring|glass)/.test(name));
      expect(boxed).toEqual([]);
    }
  });

  it("stays in view under the header, on a pane that shows only then", () => {
    expect(nav).toMatch(/class="[^"]*\bsticky\b/);
    expect(nav).toContain("top-[var(--faq-top,0px)]");
    expect(nav).not.toContain("data-held");
    const pane = html.match(/<span aria-hidden="true"[^>]*>/)?.[0] ?? "";
    expect(pane).toContain("opacity-0");
    expect(pane).toContain("group-data-held/faq:opacity-100");
    expect(pane).toContain("pointer-events-none");
  });
});

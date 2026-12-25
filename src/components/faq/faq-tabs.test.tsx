import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FaqTabs } from "./faq-tabs";

// The topics of the FAQ as the server sends them (owner, 2026-12-25): a
// list of tabs beside the questions, in the order of the list, the first
// chosen, and every topic in the page, the hidden ones too.

const html = renderToStaticMarkup(
  <FaqTabs
    label="Topics"
    tabs={[
      { key: "a1", name: "Orders", anchors: ["faq-1"], panel: <p>one</p> },
      { key: "a2", name: "Payments", anchors: ["faq-2"], panel: <p>two</p> },
      {
        key: "other",
        name: "Other questions",
        anchors: ["faq-3"],
        panel: <p>three</p>,
      },
    ]}
  />,
);

const tabs = [...html.matchAll(/<button[^>]*role="tab"[^>]*>([^<]*)</g)];
const panels = [...html.matchAll(/<div[^>]*role="tabpanel"[^>]*>/g)].map(
  ([tag]) => tag,
);

describe("FaqTabs", () => {
  it("lists the topics as tabs under their label, in their order", () => {
    expect(html).toMatch(/<p id="faq-topics"[^>]*>Topics<\/p>/);
    expect(html).toMatch(/role="tablist"[^>]*aria-labelledby="faq-topics"/);
    // One column on a wide screen, where up and down are the way along it.
    expect(html).toMatch(/role="tablist"[^>]*aria-orientation="vertical"/);
    expect(html).toMatch(/role="tablist"[^>]*class="[^"]*\blg:grid-cols-1\b/);
    expect(tabs.map(([, name]) => name)).toEqual([
      "Orders",
      "Payments",
      "Other questions",
    ]);
  });

  it("chooses the first topic, which alone takes the Tab key", () => {
    expect(tabs.map(([tag]) => /aria-selected="true"/.test(tag))).toEqual([
      true,
      false,
      false,
    ]);
    expect(tabs.map(([tag]) => /tabindex="0"/.test(tag))).toEqual([
      true,
      false,
      false,
    ]);
  });

  it("marks the chosen topic with a line of leaf at its side and no box", () => {
    const [chosen, other] = tabs.map(([tag]) => tag);
    expect(chosen).toContain("text-leaf-700");
    expect(chosen).toContain("after:bg-leaf-600");
    expect(chosen).toContain("after:left-0");
    expect(chosen).toContain("after:scale-y-100");
    expect(other).toContain("after:scale-y-0");
    for (const tag of [chosen, other]) {
      expect(tag).toContain("min-h-11");
      // The tab itself has no ground, rim or shadow in any state; the
      // hairline is its `::before`, the line of the chosen one its
      // `::after`.
      const boxed = (tag.match(/class="([^"]*)"/)?.[1] ?? "")
        .split(/\s+/)
        .filter((name) => !/(before|after):/.test(name))
        .map((name) => name.slice(name.lastIndexOf(":") + 1))
        .filter((name) => /^(bg-|shadow|border|ring|glass)/.test(name));
      expect(boxed).toEqual([]);
    }
  });

  it("joins each tab to its panel, which keeps the anchor of its group", () => {
    expect(tabs[1][0]).toContain('id="faq-tab-a2"');
    expect(tabs[1][0]).toContain('aria-controls="faq-group-a2"');
    expect(panels[1]).toContain('id="faq-group-a2"');
    expect(panels[1]).toContain('aria-labelledby="faq-tab-a2"');
    expect(panels[2]).toContain('id="faq-group-other"');
  });

  it("lists every topic under its name while scripts are off", () => {
    const [, style] = html.match(/<noscript><style>([^<]*)<\/style>/) ?? [];
    expect(style).toContain("[data-faq-tabs]{display:block!important}");
    expect(style).toContain("[data-faq-rail]{display:none!important}");
    expect(html).toMatch(/<div data-faq-rail=""[^>]*>\s*<p id="faq-topics"/);
    expect(style).toContain(
      '[role="tabpanel"],[data-faq-tabs] [data-faq-topic]{display:block!important}',
    );
    expect(html).toContain("data-faq-tabs");
    // The name of a topic is in its panel: hidden on a narrow screen
    // while the tabs work, shown over the questions beside the rail.
    const names = [...html.matchAll(/<p data-faq-topic=""([^>]*)>([^<]*)</g)];
    expect(names.map(([, , name]) => name)).toEqual([
      "Orders",
      "Payments",
      "Other questions",
    ]);
    expect(
      names.every(([, rest]) =>
        /class="[^"]*\bhidden\b[^"]*\blg:block\b/.test(rest),
      ),
    ).toBe(true);
  });

  it("sends every topic, and shows the first alone", () => {
    expect(html).toContain("<p>one</p>");
    expect(html).toContain("<p>two</p>");
    expect(html).toContain("<p>three</p>");
    // By the class: the attribute `hidden` could not be lifted again for
    // a browser without scripts.
    expect(html).not.toMatch(/\shidden=""/);
    expect(panels.map((tag) => /class="[^"]*\bhidden\b/.test(tag))).toEqual([
      false,
      true,
      true,
    ]);
  });
});

import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Pagination } from "./pagination";

// The row of pages as the server sends it. The current page is a circle
// (owner, 2026-12-25): a square of 44 px with a full radius and without
// the squircle of the shop's glass, which a browser that draws it shows
// as a rounded square. The other controls are untouched by that.

// The shop's link puts the language before a path; here the path stands
// as the row names it.
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const html = renderToStaticMarkup(
  <Pagination
    page={2}
    totalPages={12}
    // Where a page leads is not what this test is about.
    hrefOf={() => "/products"}
    labels={{
      pagination: "Pages",
      previous: "Previous page",
      next: "Next page",
      pageOf: (page, total) => `Page ${page} of ${total}`,
    }}
  />,
);

/** The class names of every link of the row, by its spoken name. */
const links = new Map(
  [...html.matchAll(/<a [^>]*>/g)].map((match) => [
    /aria-label="([^"]*)"/.exec(match[0])![1],
    {
      classes: /class="([^"]*)"/.exec(match[0])![1].split(" "),
      current: match[0].includes('aria-current="page"'),
    },
  ]),
);

describe("the row of pages", () => {
  it("marks one page as the current one", () => {
    const current = [...links].filter(([, link]) => link.current);
    expect(current.map(([name]) => name)).toEqual(["Page 2 of 12"]);
  });

  it("draws the current page as a circle of leaf, 44 px wide and high", () => {
    const { classes } = links.get("Page 2 of 12")!;
    expect(classes).toEqual(
      expect.arrayContaining([
        "size-11",
        "rounded-full",
        "grid",
        "place-items-center",
        "leaf-gradient",
        "text-white",
      ]),
    );
    // No squircle: a full radius alone is a circle in every browser.
    expect(classes.join(" ")).not.toContain("corner-shape");
  });

  it("leaves the other numbers and the arrows as they were", () => {
    for (const name of ["Page 1 of 12", "Page 3 of 12", "Next page"]) {
      const { classes } = links.get(name)!;
      expect(classes).toEqual(
        expect.arrayContaining([
          "size-11",
          "rounded-full",
          "text-ink",
          "hover:bg-ink/7",
          "[corner-shape:squircle]",
        ]),
      );
      expect(classes).not.toContain("leaf-gradient");
    }
  });
});

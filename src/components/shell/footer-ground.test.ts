import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// The footer stands on a ground of leaf, not in a pane (owner, 2026-12-25:
// "Soft Horizon", F01 of the Footer lab). The ground runs from clear to
// its deepest green at the foot of the page, where the small print is, so
// the colours of the footer's texts are measured against that end. This
// test reads the style sheet and the footer, so that a deeper ground or a
// lighter text is noticed, and so that the pane does not come back.

const css = readFileSync(resolve(__dirname, "../../app/globals.css"), "utf8");
const footer = readFileSync(resolve(__dirname, "footer.tsx"), "utf8");

/** A colour as three numbers, from `#rrggbb` or `rgb(r g b)`. */
function channels(colour: string): [number, number, number] {
  const hex = /^#([0-9a-f]{6})$/i.exec(colour.trim());
  if (hex) {
    const value = parseInt(hex[1], 16);
    return [value >> 16, (value >> 8) & 255, value & 255];
  }
  const rgb = /^rgb\((\d+) (\d+) (\d+)\)$/.exec(colour.trim());
  if (!rgb) throw new Error(`not a plain colour: ${colour}`);
  return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
}

/** The relative luminance of WCAG 2. */
function luminance(colour: string): number {
  const [r, g, b] = channels(colour).map((channel) => {
    const part = channel / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one: string, other: string): number {
  const [light, dark] = [luminance(one), luminance(other)].sort(
    (a, b) => b - a,
  );
  return (light + 0.05) / (dark + 0.05);
}

/** The value of a colour token of the theme. */
function token(name: string): string {
  const found = new RegExp(`--color-${name}:\\s*([^;]+);`).exec(css);
  if (!found) throw new Error(`no token --color-${name}`);
  return found[1];
}

/** The stops of the ground, in their order. */
function horizon(): string[] {
  const rule = /@utility footer-horizon \{([\s\S]*?)\n\}/.exec(css);
  if (!rule) throw new Error("no utility footer-horizon");
  return rule[1]
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^(rgb\(|var\(--color-)/.test(line));
}

describe("the ground of the footer", () => {
  const stops = horizon();
  const deepest = /^(rgb\(\d+ \d+ \d+\)) 100%$/.exec(stops.at(-1) ?? "")?.[1];

  it("runs from clear to the lightest leaf to one deeper green", () => {
    expect(stops).toHaveLength(3);
    expect(stops[0]).toMatch(/^rgb\(228 243 234 \/ 0\) 0,$/);
    expect(stops[1]).toBe("var(--color-leaf-50) var(--horizon, 9.375rem),");
    // The clear end is the lightest leaf without its strength, so the way
    // into it is not grey.
    expect(channels(token("leaf-50"))).toEqual([228, 243, 234]);
    expect(deepest).toBeDefined();
  });

  it.each(["ink", "ink-muted", "ink-subtle", "leaf-700"])(
    "keeps the text colour %s readable at its deepest",
    (name) => {
      expect(contrast(token(name), deepest!)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it("shows the focus outline and the icons at its deepest", () => {
    expect(contrast(token("leaf-600"), deepest!)).toBeGreaterThanOrEqual(3);
  });
});

describe("the footer", () => {
  const classes = [...footer.matchAll(/className="([^"]*)"/g)].map(
    (match) => match[1],
  );

  it("stands on the ground, as wide as the window", () => {
    const own = classes.find((names) => names.includes("footer-horizon"));
    expect(own).toBeDefined();
    expect(own).not.toContain("container-page");
    expect(footer).toMatch(/<footer className="footer-horizon /);
  });

  it("has no pane of glass and no rounded box around it", () => {
    for (const names of classes) {
      expect(names).not.toMatch(/(^| )glass(-[a-z]+)?( |$)/);
      expect(names).not.toMatch(/(^| )rounded-\[/);
    }
  });
});

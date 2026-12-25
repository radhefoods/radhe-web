import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  Facts,
  Nutrition,
  ProductInformation,
  Texts,
  type InfoSection,
} from "./product-information";

// The texts of a product page (owner, 2026-12-25): drawers under the card
// of delivery and payment instead of tabs over a large pane, and facts as
// tables whose rows are by turns tinted and plain. These tests read the
// HTML the server sends.

const sections: InfoSection[] = [
  { key: "about", title: "About this product", body: <p>Aged rice.</p> },
  {
    key: "ingredients",
    title: "Ingredients and allergens",
    body: <p>Basmati rice.</p>,
  },
  { key: "nutrition", title: "Nutrition", body: <p>Energy 1500 kJ</p> },
  { key: "details", title: "Product details", body: <p>India</p> },
];

/** The opening tags of the drawers, in their order. */
const drawers = (html: string) => html.match(/<details[^>]*>/g) ?? [];

describe("the product information as drawers", () => {
  const html = renderToStaticMarkup(
    <ProductInformation label="Product information" sections={sections} />,
  );

  it("is one named section with a drawer for every part, in their order", () => {
    expect(html).toMatch(
      /^<section aria-labelledby="product-information"[^>]*><h2 id="product-information" class="sr-only">Product information<\/h2>/,
    );
    expect(drawers(html).map((tag) => tag.match(/id="([^"]+)"/)?.[1])).toEqual([
      "product-about",
      "product-ingredients",
      "product-nutrition",
      "product-details",
    ]);
    expect(
      [...html.matchAll(/<h3[^>]*>(?:<svg.*?<\/svg>)?([^<]+)<\/h3>/g)].map(
        (m) => m[1],
      ),
    ).toEqual([
      "About this product",
      "Ingredients and allergens",
      "Nutrition",
      "Product details",
    ]);
  });

  it("opens the first drawer and leaves the others shut", () => {
    const tags = drawers(html);
    expect(tags[0]).toMatch(/\sopen(=""|\s|>)/);
    for (const tag of tags.slice(1))
      expect(tag).not.toMatch(/\sopen(=""|\s|>)/);
  });

  it("lets every drawer open by itself: none shares a name with another", () => {
    // `details` of one `name` shut each other; these have none.
    for (const tag of drawers(html)) expect(tag).not.toContain("name=");
  });

  it("sends the text of every drawer, open or not", () => {
    for (const text of [
      "Aged rice.",
      "Basmati rice.",
      "Energy 1500 kJ",
      "India",
    ]) {
      expect(html).toContain(text);
    }
  });

  it("is no row of tabs and no pane any more", () => {
    expect(html).not.toMatch(/role="(tablist|tab|tabpanel)"/);
  });

  it("draws no box around a drawer: a hairline parts it from the next", () => {
    for (const tag of drawers(html)) {
      expect(tag).toContain("border-t");
      expect(tag).not.toMatch(/\bglass\b|shadow-|rounded-/);
    }
  });

  it("is nothing when the product has no part to show", () => {
    expect(
      renderToStaticMarkup(
        <ProductInformation label="Product information" sections={[]} />,
      ),
    ).toBe("");
  });
});

/** The rows of a table: for each, whether it is tinted, and its cells' text. */
function rowsOf(html: string) {
  return [...html.matchAll(/<tr>(.*?)<\/tr>/g)].map(([, row]) => ({
    tinted: (row.match(/<t[hd][^>]*>/g) ?? []).map((cell) =>
      cell.includes("bg-leaf-50"),
    ),
    cells: [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map((m) => m[1]),
  }));
}

describe("the facts of a product", () => {
  const html = renderToStaticMarkup(
    <Facts
      label="Product details"
      rows={[
        ["Storage", "Keep cool and dry."],
        ["Origin", "India"],
        ["Brand / manufacturer", null],
        ["Item number", <span key="sku">RF-00580</span>],
      ]}
    />,
  );

  it("are a named table of names and values, without the empty ones", () => {
    expect(html).toMatch(/^<table aria-label="Product details"/);
    const rows = rowsOf(html);
    expect(rows.map((row) => row.cells)).toEqual([
      ["Storage", "Keep cool and dry."],
      ["Origin", "India"],
      ["Item number", "<span>RF-00580</span>"],
    ]);
    expect(html.match(/<th scope="row"/g)).toHaveLength(3);
  });

  it("tint every other row, both cells of it, beginning with the first", () => {
    expect(rowsOf(html).map((row) => row.tinted)).toEqual([
      [true, true],
      [false, false],
      [true, true],
    ]);
  });

  it("are nothing when no row has a value", () => {
    expect(
      renderToStaticMarkup(<Facts label="x" rows={[["Origin", null]]} />),
    ).toBe("");
  });
});

describe("the ingredients and allergens", () => {
  it("stand each under its name, without the empty one", () => {
    const html = renderToStaticMarkup(
      <Texts
        parts={[
          ["Ingredients", "Palm sugar (80%), sugar, water."],
          ["Allergens", null],
        ]}
      />,
    );
    expect(html).toContain("<dt");
    expect(html).toContain(">Ingredients</dt>");
    expect(html).toContain(">Palm sugar (80%), sugar, water.</dd>");
    expect(html).not.toContain("Allergens");
    expect(renderToStaticMarkup(<Texts parts={[["Allergens", null]]} />)).toBe(
      "",
    );
  });
});

describe("the nutrition of a product", () => {
  const text =
    "Per 100 g: Energy 1525 kJ / 365 kcal, Fat 0 g, of which saturates 0 g, Salt 0 g.";

  it("is a table where the admin's text is a list, with its basis as the caption", () => {
    const html = renderToStaticMarkup(
      <Nutrition text={text} label="Nutrition" />,
    );
    expect(html).toMatch(/^<table/);
    expect(html).toMatch(
      /<caption[^>]*><span class="sr-only">Nutrition: <\/span>Per 100 g<\/caption>/,
    );
    const rows = rowsOf(html);
    expect(rows.map((row) => row.cells)).toEqual([
      ["Energy", "1525 kJ / 365 kcal"],
      ["Fat", "0 g"],
      ["of which saturates", "0 g"],
      ["Salt", "0 g"],
    ]);
    expect(rows.map((row) => row.tinted[0])).toEqual([
      true,
      false,
      true,
      false,
    ]);
    // A part of a nutrient is set in a step and quieter.
    expect(html).toMatch(
      /<th scope="row" class="[^"]*pl-6[^"]*">of which saturates/,
    );
    // The amounts stand at the right in figures of one width.
    expect(html).toMatch(
      /<td class="[^"]*text-right[^"]*tabular-nums[^"]*">0 g/,
    );
  });

  it("names the table itself when the text names no basis", () => {
    const html = renderToStaticMarkup(
      <Nutrition text={"Energy: 1500 kJ\nFat: 1 g"} label="Nutrition" />,
    );
    expect(html).toMatch(/^<table aria-label="Nutrition"/);
    expect(html).not.toContain("<caption");
  });

  it("is the admin's text, word for word, where it is no list", () => {
    const free = "See the label of the pack.\nValues vary with the harvest.";
    const html = renderToStaticMarkup(
      <Nutrition text={free} label="Nutrition" />,
    );
    expect(html).toMatch(/^<p class="[^"]*whitespace-pre-line[^"]*">/);
    expect(html).toContain(free);
    expect(html).not.toContain("<table");
  });
});

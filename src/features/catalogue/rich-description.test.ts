import { describe, expect, it } from "vitest";
import { descriptionOfPage, withScrollingTables } from "./rich-description";

const BOX =
  '<div class="rich-text-table" role="group" aria-label="Table" tabindex="0">';

describe("withScrollingTables", () => {
  it("leaves a text without a table as it came", () => {
    const html =
      '<h2>Basmati rice</h2><p style="text-align:center">Long grain, <strong>aged</strong>.</p><ul><li>Fragrant</li></ul>';
    expect(withScrollingTables(html, "Table")).toBe(html);
  });

  it("puts every table into a box that scrolls and takes focus", () => {
    const table = (cell: string) =>
      `<table><caption>Times</caption><tbody><tr><td style="text-align:right">${cell}</td></tr></tbody></table>`;
    const html = `<p>Before</p>${table("15 min")}<p>Between</p>${table("18 min")}`;
    expect(withScrollingTables(html, "Table")).toBe(
      `<p>Before</p>${BOX}${table("15 min")}</div><p>Between</p>${BOX}${table("18 min")}</div>`,
    );
  });

  it("does not take a word of the text for a table", () => {
    const html =
      "<p>Write &lt;table&gt; for a table. Our tablets and tables are sold out.</p>";
    expect(withScrollingTables(html, "Table")).toBe(html);
  });

  it("writes the name of the box as an attribute", () => {
    expect(
      withScrollingTables("<table><tr><td>1</td></tr></table>", 'A "wide" <b>'),
    ).toContain('aria-label="A &quot;wide&quot; &lt;b&gt;"');
  });

  it("leaves HTML alone whose tables do not pair up", () => {
    const html = "<table><tr><td>1</td></tr>";
    expect(withScrollingTables(html, "Table")).toBe(html);
  });
});

describe("descriptionOfPage", () => {
  const html = "<h2>Basmati rice</h2><p>Long grain.</p>";

  it("is the text on the first page of the category", () => {
    expect(descriptionOfPage(html, 1)).toBe(html);
  });

  it("is nothing on page 2 and after it", () => {
    expect(descriptionOfPage(html, 2)).toBeNull();
    expect(descriptionOfPage(html, 7)).toBeNull();
  });

  it("is nothing without a text in this language", () => {
    expect(descriptionOfPage(null, 1)).toBeNull();
    // An API from before 2026-12-24 has no such field.
    expect(descriptionOfPage(undefined, 1)).toBeNull();
    expect(descriptionOfPage("  \n", 1)).toBeNull();
  });
});

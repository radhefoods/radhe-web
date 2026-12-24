// The long description of a category (`richDescription` of
// `GET /v1/store/categories/{slug}`, doc category-descriptions): HTML the
// admin wrote in a rich text editor, cleaned by the API with an allow-list
// before it is stored and once more before it is answered. The shop puts
// it into the page as it is and never cleans, cuts or rewrites the text.

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};

const attribute = (text: string) =>
  text.replace(/[&<>"]/g, (character) => ENTITIES[character]);

const TABLE_OPEN = /<table(?=[\s>])/gi;
const TABLE_CLOSE = /<\/table>/gi;

/** The class of the box a table scrolls in; styled by `rich-text`. */
export const TABLE_BOX_CLASS = "rich-text-table";

/**
 * The text with every table in a box of its own, which scrolls sideways
 * when the table is wider than the screen: the page itself never does.
 * The box takes focus and has a spoken name (`label`), so it can be
 * scrolled with the arrow keys too. Nothing else of the HTML is touched:
 * the API sends no classes and no wrappers, and a table cannot scroll
 * inside itself without losing what it is to a screen reader.
 *
 * A `<table` in the text of the admin arrives as `&lt;table`, so only
 * elements match. HTML whose tables do not pair up is left as it came.
 */
export function withScrollingTables(html: string, label: string): string {
  const opened = html.match(TABLE_OPEN)?.length ?? 0;
  const closed = html.match(TABLE_CLOSE)?.length ?? 0;
  if (opened === 0 || opened !== closed) return html;
  const box = `<div class="${TABLE_BOX_CLASS}" role="group" aria-label="${attribute(label)}" tabindex="0">`;
  return html
    .replace(TABLE_OPEN, `${box}<table`)
    .replace(TABLE_CLOSE, "</table></div>");
}

/**
 * The description a category page shows, or `null` for no section at all:
 * the category has none in this language (`null`; an API from before
 * 2026-12-24 sends no field), or the page is not the first of the list.
 * The text belongs to the category, not to a page of its products, so
 * page 2 and the pages after it do not repeat it.
 */
export function descriptionOfPage(
  richDescription: string | null | undefined,
  page: number,
): string | null {
  if (page > 1) return null;
  return richDescription?.trim() ? richDescription : null;
}

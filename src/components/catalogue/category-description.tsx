import { withScrollingTables } from "@/features/catalogue/rich-description";

/**
 * The long description of a category, below the product list and its page
 * numbers: the text the admin wrote in a rich text editor, in the language
 * of the page (doc category-descriptions). A server component: the whole
 * text is in the HTML the server sends, for a visitor without scripts and
 * for a search engine alike, and nothing of it is loaded afterwards.
 *
 * The API cleans the HTML with an allow-list, so it goes into the page as
 * it is; only the tables get a box to scroll in. It has no classes: the
 * elements are styled by `rich-text` (`globals.css`). The text brings its
 * own headings from `h2` down, under the page's `h1`, so the section adds
 * none and is named for a screen reader instead.
 */
export function CategoryDescription({
  html,
  label,
  tableLabel,
}: {
  /** `richDescription` of the category: cleaned HTML, never empty. */
  html: string;
  /** The spoken name of the section. */
  label: string;
  /** The spoken name of a table's scrolling box. */
  tableLabel: string;
}) {
  return (
    <section
      aria-label={label}
      className="glass-strong rounded-3xl p-5 sm:p-8 lg:p-10"
    >
      <div
        className="rich-text max-w-[60rem] lg:text-[1.0625rem] lg:leading-[1.75]"
        dangerouslySetInnerHTML={{
          __html: withScrollingTables(html, tableLabel),
        }}
      />
    </section>
  );
}

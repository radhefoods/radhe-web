import { BookOpen, List, Scale, Wheat, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Disclosure } from "@/components/ui/disclosure";
import { nutritionTable } from "@/features/catalogue/nutrition";
import { cn } from "@/lib/cn";

/** One part of the product information: a drawer of the page. */
export interface InfoSection {
  key: "about" | "ingredients" | "nutrition" | "details";
  title: string;
  body: ReactNode;
}

/** The small picture before the title of a drawer, by what it holds. */
const SECTION_ICON = {
  about: BookOpen,
  ingredients: Wheat,
  nutrition: Scale,
  details: List,
} as const satisfies Record<InfoSection["key"], LucideIcon>;

/*
 * The cells of a row of a table of the product information: every other
 * row stands on a wash of leaf with soft ends, the ones between on the
 * page, so the eye keeps the line from a name to its value. No rules and
 * no frame around the table. (The wash is the cells', not the row's: a
 * row has no corners to round.)
 */
const tableCells = (index: number) =>
  cn(
    "px-3 py-2 align-top first:rounded-l-[0.625rem] last:rounded-r-[0.625rem]",
    index % 2 === 0 && "bg-leaf-50/70",
  );

/**
 * Facts of a product as a table of names and values, the rows by turns on
 * a wash of leaf and plain (owner, 2026-12-25; a list between hairlines
 * before). Rows without a value are left out; nothing when none has one.
 * A long value keeps its line breaks.
 */
export function Facts({
  label,
  rows,
}: {
  /** The spoken name of the table: the title of its drawer. */
  label: string;
  rows: [string, ReactNode][];
}) {
  const filled = rows.filter(([, value]) => Boolean(value));
  if (filled.length === 0) return null;
  return (
    <table
      aria-label={label}
      className="w-full border-separate border-spacing-0 text-left text-[0.90625rem] leading-normal"
    >
      <tbody>
        {filled.map(([name, value], index) => (
          <tr key={name}>
            <th
              scope="row"
              className={cn(tableCells(index), "w-[38%] font-semibold")}
            >
              {name}
            </th>
            <td
              className={cn(
                tableCells(index),
                "text-ink-muted [overflow-wrap:anywhere] whitespace-pre-line",
              )}
            >
              {value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Texts of a product that are sentences, not values: each under its name,
 * at the full width of the drawer (the ingredients and the allergens run
 * to many lines, which a column of a table would squeeze). Parts without
 * a text are left out; nothing when none has one.
 */
export function Texts({ parts }: { parts: [string, string | null][] }) {
  const filled = parts.filter(([, text]) => Boolean(text));
  if (filled.length === 0) return null;
  return (
    <dl className="grid gap-3.5 text-[0.90625rem] leading-[1.6]">
      {filled.map(([name, text]) => (
        <div key={name} className="grid gap-0.5">
          <dt className="font-semibold">{name}</dt>
          <dd className="text-ink-muted whitespace-pre-line">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The nutrition of a product. The admin writes it as one text, as the
 * label of the pack reads; where that text is a list of names and amounts
 * (`nutritionTable`), it stands as a table: what the amounts refer to as
 * its caption, a row per nutrient, the amounts at the right in figures of
 * one width, the parts of a nutrient ("of which sugars") set in a step.
 * Any other text is shown as the admin wrote it.
 */
export function Nutrition({ text, label }: { text: string; label: string }) {
  const table = nutritionTable(text);
  if (!table) {
    return (
      <p className="text-ink-muted text-[0.90625rem] leading-[1.65] whitespace-pre-line tabular-nums">
        {text}
      </p>
    );
  }
  return (
    <table
      aria-label={table.basis ? undefined : label}
      className="w-full border-separate border-spacing-0 text-left text-[0.90625rem] leading-normal"
    >
      {table.basis && (
        <caption className="text-ink-subtle px-3 pb-2 text-left text-xs font-bold tracking-[0.1em] uppercase">
          <span className="sr-only">{label}: </span>
          {table.basis}
        </caption>
      )}
      <tbody>
        {table.rows.map((row, index) => (
          <tr key={`${index}-${row.name}`}>
            <th
              scope="row"
              className={cn(
                tableCells(index),
                row.part ? "text-ink-muted pl-6 font-normal" : "font-semibold",
              )}
            >
              {row.name}
            </th>
            <td
              className={cn(
                tableCells(index),
                "text-right whitespace-nowrap tabular-nums",
                row.part ? "text-ink-muted" : "font-semibold",
              )}
            >
              {row.value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * The texts of a product as drawers (owner, 2026-12-25; tabs over one
 * large pane under both columns of the page from 2026-11-30 until then,
 * and rows that fold open before that): under the card of delivery and
 * payment, in the column of the decision, one drawer for each part, with a
 * small picture and its title. Each opens and shuts by itself, and all
 * are shut when the page opens, "About this product" too (owner,
 * 2026-12-25, late evening; the first was open before). No box, no edge
 * of its own and no shadow: a hairline parts one drawer from the next.
 *
 * Every drawer is in the HTML the server sends, open or not (a search
 * engine and the browser's search read them all), and each is a native
 * `details`: it works without scripts, and its title is a button to the
 * keyboard and to a screen reader. Nothing when there is no part.
 *
 * @param label the spoken name of the whole: "Product information"
 */
export function ProductInformation({
  label,
  sections,
  className,
}: {
  label: string;
  sections: InfoSection[];
  className?: string;
}) {
  if (sections.length === 0) return null;
  return (
    <section aria-labelledby="product-information" className={className}>
      <h2 id="product-information" className="sr-only">
        {label}
      </h2>
      {sections.map((section) => {
        const Icon = SECTION_ICON[section.key];
        return (
          <Disclosure
            key={section.key}
            id={`product-${section.key}`}
            title={section.title}
            look="row"
            headingLevel="h3"
            icon={
              <Icon
                aria-hidden="true"
                className="text-leaf-700 size-[1.125rem] shrink-0"
              />
            }
          >
            {section.body}
          </Disclosure>
        );
      })}
    </section>
  );
}

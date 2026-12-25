/**
 * The nutrition of a product is one text of the admin's (`food.nutrition`),
 * written as the label of the pack reads: "Per 100 g: Energy 1525 kJ / 365
 * kcal, Fat 0 g, of which saturates 0 g, Salt 0 g." The product page shows
 * it as a table when the text is a list of that kind, and as the text it is
 * when it is anything else. Nothing is worked out, converted or translated
 * here: every name and every amount is a piece of the admin's text, in the
 * admin's order.
 */

export interface NutritionRow {
  /** "Fat", "of which saturates", "Brennwert". */
  name: string;
  /** "0 g", "1525 kJ / 365 kcal", "<1 g". */
  value: string;
  /** A part of the row above ("of which …", "davon …"): set in a step. */
  part: boolean;
}

export interface NutritionTable {
  /** What the amounts refer to ("Per 100 g"), when the text says so. */
  basis: string | null;
  rows: NutritionRow[];
}

/** One amount with its unit: "0 g", "<1 g", "1661.05 kJ", "98,6 g", "12 %". */
const AMOUNT = String.raw`(?:[<>≤≥~]\s*)?\d+(?:[.,]\d+)?\s*(?:[a-zA-Zµ]{1,5}|%)?`;
/** An amount, or several of one thing: "1525 kJ / 365 kcal". */
const VALUE = new RegExp(String.raw`^${AMOUNT}(?:\s*/\s*${AMOUNT})*$`);
/** Where the amount of an entry begins: its first figure, or the sign before it. */
const VALUE_START = /(?:[<>≤≥~]\s*)?\d/;
/** A part of the nutrient above it, in the two languages of the shop. */
const PART = /^(?:of which|davon)\b/i;

/**
 * The text as the rows of a table, or `null` when it is no list of names
 * and amounts: then the page shows the text itself, so that nothing the
 * admin wrote is lost or bent into a table it does not fit.
 *
 * Read as a list: entries apart by a comma and a space, a semicolon or a
 * line break (a comma inside a number, "98,6 g", parts nothing); each
 * entry a name and, from its first figure on, an amount; before the first
 * entry, optionally, what the amounts refer to and a colon ("Per 100 g:").
 * A list has at least two entries, and every one of them must read that
 * way.
 */
export function nutritionTable(text: string): NutritionTable | null {
  let rest = text.trim().replace(/\.$/, "").trim();
  if (!rest) return null;

  // "Per 100 g: Energy …": a head before the first colon, followed by a
  // name. ("Energy: 1525 kJ" is an entry: its colon is followed by a figure.)
  let basis: string | null = null;
  const colon = rest.indexOf(":");
  if (colon > 0) {
    const head = rest.slice(0, colon).trim();
    const after = rest.slice(colon + 1).trim();
    if (
      head.length <= 40 &&
      !/[,;\n]/.test(head) &&
      after &&
      VALUE_START.exec(after)?.index !== 0
    ) {
      basis = head;
      rest = after;
    }
  }

  const rows: NutritionRow[] = [];
  for (const entry of rest.split(/[,;]\s+|\s*\n+\s*/)) {
    const piece = entry.trim().replace(/[,;]$/, "").trim();
    if (!piece) continue;
    const start = VALUE_START.exec(piece);
    if (!start || start.index === 0) return null;
    const name = piece.slice(0, start.index).trim().replace(/:$/, "").trim();
    const value = piece.slice(start.index).trim();
    if (!name || !VALUE.test(value)) return null;
    rows.push({ name, value, part: PART.test(name) });
  }
  return rows.length >= 2 ? { basis, rows } : null;
}

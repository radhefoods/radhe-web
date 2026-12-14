// The product search of the mock (doc 28, `docs/reference/backend/search.md`).
// A stand-in for the search of the API, small enough to read: it finds by
// whole words, beginnings, spellings that sound the same, other names of a
// thing, parts of words and descriptions, puts the best answer first,
// corrects a slip when the typed words find nothing, and offers shorter
// searches when nothing is found at all. The real search knows far more
// words; the shapes of the answers are the same.

import type { HighlightRange, SearchInfo } from "../src/lib/api/types.ts";
import {
  categories,
  products,
  type CategoryRecord,
  type ProductRecord,
} from "./data/catalogue.ts";

/** Lower case, umlauts and accents folded: "Müsli" → "musli". */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

const wordsOf = (text: string): string[] =>
  fold(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** How a word sounds: doubled letters and silent ones count for nothing. */
const sound = (word: string): string =>
  word
    .replace(/(.)\1+/g, "$1")
    .replace(/([bdgkt])h/g, "$1")
    .replace(/w/g, "v")
    .replace(/z/g, "j");

/** Spellings the sound rule above does not bring together. */
const SAME_SOUND: Record<string, string> = {
  tuwar: "toor",
  tuvar: "toor",
  tur: "toor",
  magi: "maggi",
  dhal: "dal",
  daal: "dal",
};

/** Other names of one thing; a search for one finds the others. */
const SYNONYMS: string[][] = [
  ["chickpea", "chana", "chole", "kichererbse", "kichererbsen", "garbanzo"],
  ["turmeric", "haldi", "kurkuma"],
  ["cumin", "jeera", "kreuzkummel"],
  ["lentil", "dal", "linse", "linsen"],
  ["flour", "atta", "mehl"],
];

/** Words that need not be found. */
const SMALL = new Set(["and", "the", "with", "for", "of", "und", "mit", "fur"]);

const PACK = /^(\d+(?:[.,]\d+)?)(kg|g|ml|l|pcs|stk)$/;

const categoryById = new Map(categories.map((c) => [c.id, c]));

/** The category of a product and every category above it. */
function categoriesAbove(id: string): CategoryRecord[] {
  const chain: CategoryRecord[] = [];
  let next = categoryById.get(id);
  while (next) {
    chain.push(next);
    next = next.parentId ? categoryById.get(next.parentId) : undefined;
  }
  return chain;
}

/** The words of a product, by what they count as (doc: search.md, 3). */
interface Indexed {
  p: ProductRecord;
  /** Name, brand and article numbers. */
  named: string[];
  /** Subtitle and categories. */
  about: string[];
  /** Search keywords and tags. */
  keyed: string[];
  described: string[];
}

const both = (value: { en: string; de: string } | null): string =>
  value ? `${value.en} ${value.de}` : "";

const index: Indexed[] = products.map((p) => ({
  p,
  named: wordsOf(
    [both(p.name), p.brand ?? "", ...p.variants.map((v) => v.sku)].join(" "),
  ),
  about: wordsOf(
    [
      both(p.subtitle),
      ...categoriesAbove(p.categoryId).map((c) => both(c.name)),
    ].join(" "),
  ),
  keyed: wordsOf([...p.keywords, ...p.tags].join(" ")),
  described: wordsOf([both(p.shortDescription), both(p.description)].join(" ")),
}));

/** Every word a product is named or keyed by, with how many carry it. */
const vocabulary = new Map<string, number>();
for (const entry of index) {
  for (const word of new Set([
    ...entry.named,
    ...entry.about,
    ...entry.keyed,
  ])) {
    vocabulary.set(word, (vocabulary.get(word) ?? 0) + 1);
  }
}

const synonymsOf = (word: string): string[] =>
  SYNONYMS.filter((group) => group.includes(word)).flat();

/** A word and its singular: "lentils" is "lentil". */
const forms = (word: string): string[] =>
  word.length > 3 && word.endsWith("s") ? [word, word.slice(0, -1)] : [word];

/**
 * The group of the order a product answers one word with (doc: search.md,
 * 5), or 0 when the word is not found in it.
 */
function groupOf(entry: Indexed, typed: string): number {
  const tries = forms(typed);
  const some = (words: string[], test: (word: string, w: string) => boolean) =>
    tries.some((w) => words.some((word) => test(word, w)));
  const begins = (word: string, w: string) => word.startsWith(w);
  if (some(entry.named, (word, w) => word === w)) return 2;
  if (some(entry.named, begins)) return 3;
  if (some(entry.named, (word, w) => sound(word) === sound(w))) return 3;
  if (some(entry.about, begins)) return 4;
  if (some(entry.keyed, begins)) return 5;
  const others = tries.flatMap(synonymsOf);
  if (
    others.some((other) => [...entry.named, ...entry.keyed].includes(other))
  ) {
    return 5;
  }
  if (typed.length >= 4 && entry.named.some((word) => word.includes(typed))) {
    return 6;
  }
  if (some(entry.named, (word, w) => sound(word).startsWith(sound(w)))) {
    return 7;
  }
  if (some(entry.described, begins)) return 8;
  return 0;
}

export interface Found {
  p: ProductRecord;
  /** The group of its weakest word: the lower, the better the answer. */
  rank: number;
}

/** The products that hold every word, the best answer first. */
function run(words: string[]): Found[] {
  if (words.length === 0) return [];
  const found: Found[] = [];
  for (const entry of index) {
    let rank = 0;
    for (const word of words) {
      const group = groupOf(entry, word);
      if (group === 0) {
        rank = 0;
        break;
      }
      rank = Math.max(rank, group);
    }
    if (rank > 0) found.push({ p: entry.p, rank });
  }
  // A stable sort: equals keep the order of the catalogue.
  return found.sort((a, b) => a.rank - b.rank);
}

/** How many letters must change to make one word of the other. */
function slips(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const current = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        previous + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      previous = current;
    }
  }
  return row[b.length];
}

/**
 * The known word a typed one was meant to be: one that sounds the same, or
 * is one slip away (two from six letters on) with the first letter right.
 */
function meant(typed: string): string | null {
  if (SAME_SOUND[typed]) return SAME_SOUND[typed];
  const allowed = typed.length >= 6 ? 2 : typed.length >= 4 ? 1 : 0;
  let best: { word: string; distance: number; count: number } | null = null;
  for (const [word, count] of vocabulary) {
    if (word === typed || word[0] !== typed[0]) continue;
    const distance = sound(word) === sound(typed) ? 0 : slips(typed, word);
    if (distance > allowed) continue;
    if (
      !best ||
      distance < best.distance ||
      (distance === best.distance && count > best.count)
    ) {
      best = { word, distance, count };
    }
  }
  return best?.word ?? null;
}

/** Whether the shop knows a word: as a word, a beginning or another name. */
const known = (typed: string): boolean =>
  forms(typed).some(
    (w) =>
      synonymsOf(w).length > 0 ||
      [...vocabulary.keys()].some((word) => word.startsWith(w)),
  );

export interface SearchResult {
  /** `packSize.label` is left to the caller, who knows the language. */
  info: SearchInfo;
  /** The words the products were found by: the typed ones, or corrected. */
  words: string[];
  found: Found[];
}

const answers = new Map<string, SearchResult>();

/** What a search finds, and how its words were read (doc 28.3). */
export function searchCatalogue(q: string): SearchResult {
  const query = q.trim().replace(/\s+/g, " ");
  const kept = answers.get(query);
  if (kept) return kept;

  let packSize: SearchInfo["packSize"] = null;
  let words: string[] = [];
  const tokens = fold(query).split(/[^a-z0-9.,]+/);
  for (let i = 0; i < tokens.length; i += 1) {
    // "5kg", and "5 kg" as two tokens.
    const joined = PACK.exec(tokens[i]) ?? PACK.exec(tokens[i] + tokens[i + 1]);
    if (joined) {
      if (!PACK.test(tokens[i])) i += 1;
      const value = joined[1].replace(",", ".");
      const unit = joined[2] === "stk" ? "pcs" : joined[2];
      packSize = { key: `${value}${unit}`, label: `${value} ${unit}` };
      continue;
    }
    words.push(...wordsOf(tokens[i]).filter((word) => !SMALL.has(word)));
  }
  words = words.slice(0, 8);

  let found = run(words);
  let correction: SearchInfo["correction"] = null;
  if (found.length === 0 && words.length > 0) {
    // Nothing of their own: the words with their slips put right.
    const righted = words.map((word) =>
      known(word) ? word : (meant(word) ?? word),
    );
    const again = righted.join(" ") === words.join(" ") ? [] : run(righted);
    if (again.length > 0) {
      found = again;
      words = righted;
      correction = { query: righted.join(" "), applied: true };
    }
  } else if (found.length > 0 && found.every((entry) => entry.rank === 8)) {
    // Found in descriptions only, and a word close by names products.
    const righted = words.map((word) => meant(word) ?? word);
    if (righted.join(" ") !== words.join(" ") && run(righted).length > 0) {
      correction = { query: righted.join(" "), applied: false };
    }
  }

  const alternatives =
    found.length === 0 && words.length > 1
      ? words
          .map((word) => ({ query: word, total: run([word]).length }))
          .filter((entry) => entry.total > 0)
          .sort((a, b) => b.total - a.total)
          .slice(0, 3)
      : [];

  const result: SearchResult = {
    info: { query, correction, alternatives, packSize },
    words,
    found,
  };
  if (answers.size > 200) answers.clear();
  answers.set(query, result);
  return result;
}

/**
 * The parts of a text that answer the words (doc 28.1 `highlight`): a
 * beginning as far as it was typed, a word found by its sound whole;
 * nothing for a word found by another name or a description.
 */
export function marksOf(text: string, words: string[]): HighlightRange[] {
  const ranges: HighlightRange[] = [];
  for (const match of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    const word = fold(match[0]);
    const start = match.index;
    for (const typed of words.flatMap(forms)) {
      if (word.startsWith(typed)) {
        ranges.push([start, start + Math.min(typed.length, match[0].length)]);
        break;
      }
      if (sound(word).startsWith(sound(typed))) {
        ranges.push([start, start + match[0].length]);
        break;
      }
      const at = typed.length >= 4 ? word.indexOf(typed) : -1;
      if (at > 0) {
        ranges.push([start + at, start + at + typed.length]);
        break;
      }
    }
  }
  return ranges;
}

/** Whether every word begins a word of the text: the text is named by them. */
export function namedBy(text: string, words: string[]): boolean {
  const own = wordsOf(text);
  return (
    words.length > 0 &&
    words.every((typed) =>
      forms(typed).some((w) =>
        own.some(
          (word) => word.startsWith(w) || sound(word).startsWith(sound(w)),
        ),
      ),
    )
  );
}

/**
 * Searches the typed letters may become: the words and names of the
 * products found that hold every typed word, the most common first.
 */
export function termsOf(
  names: string[],
  words: string[],
  typed: string,
  limit: number,
): { text: string; highlight: HighlightRange[] }[] {
  const counts = new Map<string, number>();
  const whole = wordsOf(typed).join(" ");
  for (const name of names) {
    const own = wordsOf(name);
    const candidates = new Set([
      ...own.filter((word) => word.length >= 3),
      own.join(" "),
    ]);
    for (const text of candidates) {
      if (text === whole || !namedBy(text, words)) continue;
      counts.set(text, (counts.get(text) ?? 0) + 1);
    }
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)
    .slice(0, limit)
    .map(([text]) => ({ text, highlight: marksOf(text, words) }));
}

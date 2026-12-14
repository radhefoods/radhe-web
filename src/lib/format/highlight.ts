import type { HighlightRange } from "@/lib/api/types";

// The parts of a text that answer a search come from the API as ranges of
// character positions (doc 28.1 `highlight`). The shop marks exactly those:
// it never looks for the typed letters itself, because a word found by its
// sound ("Magi" finds "Maggi") or by another name has no letters in common
// with them.

/** A stretch of a text, marked or plain. */
export interface TextPiece {
  text: string;
  marked: boolean;
}

/**
 * The text cut into plain and marked pieces along the ranges. Ranges that
 * do not fit the text (beyond its end, out of order, overlapping, empty)
 * are cut to what fits or left out: a wrong range must never cost a letter
 * of the text. No ranges, one plain piece.
 */
export function markedPieces(
  text: string,
  ranges: readonly HighlightRange[] | null | undefined,
): TextPiece[] {
  const pieces: TextPiece[] = [];
  let at = 0;
  for (const range of ranges ?? []) {
    const start = Math.max(at, Math.floor(Number(range[0])));
    const end = Math.min(text.length, Math.floor(Number(range[1])));
    if (!(end > start)) continue;
    if (start > at) pieces.push({ text: text.slice(at, start), marked: false });
    pieces.push({ text: text.slice(start, end), marked: true });
    at = end;
  }
  if (at < text.length || pieces.length === 0) {
    pieces.push({ text: text.slice(at), marked: false });
  }
  return pieces;
}

/** What the shop takes out of a name when it shows it: blanks and brackets. */
const DROPPED = /[\s()]/;

/**
 * The ranges of `text` as ranges of `shown`, where `shown` is `text` as
 * the shop writes it: blanks and brackets taken out, a slash put in
 * ("Guava (Jamfal)" is shown as "Guava / Jamfal"). Each character of
 * `shown` is the next one of `text` after what was taken out, and marked
 * when that one is; a character that was put in is never marked.
 */
export function carryRanges(
  text: string,
  shown: string,
  ranges: readonly HighlightRange[] | null | undefined,
): HighlightRange[] {
  if (!ranges?.length) return [];
  if (text === shown) return [...ranges];
  const marked = new Set(markedPositions(text, ranges));
  const carried: HighlightRange[] = [];
  let from = 0;
  let open: number | null = null;
  for (let i = 0; i < shown.length; i += 1) {
    let at = from;
    while (
      at < text.length &&
      text[at] !== shown[i] &&
      DROPPED.test(text[at])
    ) {
      at += 1;
    }
    const found = text[at] === shown[i];
    if (found) from = at + 1;
    const hit = found && marked.has(at);
    if (hit && open === null) open = i;
    if (!hit && open !== null) {
      carried.push([open, i]);
      open = null;
    }
  }
  if (open !== null) carried.push([open, shown.length]);
  return carried;
}

function markedPositions(
  text: string,
  ranges: readonly HighlightRange[],
): number[] {
  const positions: number[] = [];
  let at = 0;
  for (const piece of markedPieces(text, ranges)) {
    if (piece.marked) {
      for (let i = 0; i < piece.text.length; i += 1) positions.push(at + i);
    }
    at += piece.text.length;
  }
  return positions;
}

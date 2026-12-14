import { describe, expect, it } from "vitest";
import { carryRanges, markedPieces } from "./highlight";
import { formatProductName } from "./product-name";

const marked = (text: string, ranges: [number, number][]) =>
  markedPieces(text, ranges)
    .map((piece) => (piece.marked ? `[${piece.text}]` : piece.text))
    .join("");

describe("markedPieces", () => {
  it("cuts a text along the ranges of the API", () => {
    expect(marked("Annam Thick Poha", [[12, 15]])).toBe("Annam Thick [Poh]a");
    expect(marked("thin poha", [[5, 8]])).toBe("thin [poh]a");
    expect(
      marked("Daawat Basmati Rice", [
        [0, 6],
        [15, 19],
      ]),
    ).toBe("[Daawat] Basmati [Rice]");
  });

  it("marks the whole word the API marks, whatever was typed", () => {
    // "Magi" finds "Maggi", "Basmti" finds "Basmati": the range says so.
    expect(marked("Maggi Noodles", [[0, 5]])).toBe("[Maggi] Noodles");
  });

  it("leaves a text without ranges as one plain piece", () => {
    expect(markedPieces("Kabuli Chana", [])).toEqual([
      { text: "Kabuli Chana", marked: false },
    ]);
    expect(markedPieces("Kabuli Chana", undefined)).toEqual([
      { text: "Kabuli Chana", marked: false },
    ]);
    expect(markedPieces("", [])).toEqual([{ text: "", marked: false }]);
  });

  it("never loses a letter to a range that does not fit", () => {
    for (const ranges of [
      [[3, 99]],
      [[-4, 2]],
      [[5, 2]],
      [
        [0, 4],
        [2, 6],
      ],
      [[4, 4]],
      [[20, 30]],
    ] as [number, number][][]) {
      const pieces = markedPieces("Toor Dal", ranges);
      expect(pieces.map((piece) => piece.text).join("")).toBe("Toor Dal");
    }
    expect(
      marked("Toor Dal", [
        [0, 4],
        [2, 6],
      ]),
    ).toBe("[Toor][ D]al");
    expect(marked("Toor Dal", [[3, 99]])).toBe("Too[r Dal]");
  });
});

describe("carryRanges", () => {
  const carried = (name: string, ranges: [number, number][]) =>
    marked(
      formatProductName(name),
      carryRanges(name, formatProductName(name), ranges) as [number, number][],
    );

  it("keeps the ranges of a name the shop shows as it is", () => {
    expect(carried("Thick Poha", [[6, 9]])).toBe("Thick [Poh]a");
  });

  it("moves them when the shop writes the name its own way", () => {
    // "Guava (Jamfal)" is shown as "Guava / Jamfal".
    expect(carried("Guava (Jamfal)", [[7, 10]])).toBe("Guava / [Jam]fal");
    expect(carried("Guava (Jamfal)", [[0, 5]])).toBe("[Guava] / Jamfal");
    expect(carried("Poha  (Flattened Rice)", [[17, 21]])).toBe(
      "Poha / Flattened [Rice]",
    );
    expect(
      carried("Guava(Jamfal)", [
        [0, 5],
        [6, 12],
      ]),
    ).toBe("[Guava] / [Jamfal]");
  });

  it("answers nothing for no ranges", () => {
    expect(carryRanges("Guava (Jamfal)", "Guava / Jamfal", [])).toEqual([]);
  });
});

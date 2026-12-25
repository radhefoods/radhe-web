import { describe, expect, it } from "vitest";
import { nutritionTable } from "./nutrition";

describe("the nutrition text as a table", () => {
  it("reads the list of a label, with what the amounts refer to", () => {
    expect(
      nutritionTable(
        "Per 100 g: Energy 1525 kJ / 365 kcal, Fat 0 g, of which saturates 0 g, Carbohydrate 90 g, of which sugars 80 g, Protein 0 g, Salt 0 g.",
      ),
    ).toEqual({
      basis: "Per 100 g",
      rows: [
        { name: "Energy", value: "1525 kJ / 365 kcal", part: false },
        { name: "Fat", value: "0 g", part: false },
        { name: "of which saturates", value: "0 g", part: true },
        { name: "Carbohydrate", value: "90 g", part: false },
        { name: "of which sugars", value: "80 g", part: true },
        { name: "Protein", value: "0 g", part: false },
        { name: "Salt", value: "0 g", part: false },
      ],
    });
  });

  it("reads the German list, whose numbers carry a comma", () => {
    const table = nutritionTable(
      "Pro 100 g: Brennwert 1661,05 kJ / 397 kcal, Fett 0 g, davon gesättigte Fettsäuren 0 g, Kohlenhydrate 98,6 g, davon Zucker 93 g, Eiweiß 0,9 g, Salz 0 g.",
    );
    expect(table?.basis).toBe("Pro 100 g");
    expect(table?.rows.map((row) => `${row.name}=${row.value}`)).toEqual([
      "Brennwert=1661,05 kJ / 397 kcal",
      "Fett=0 g",
      "davon gesättigte Fettsäuren=0 g",
      "Kohlenhydrate=98,6 g",
      "davon Zucker=93 g",
      "Eiweiß=0,9 g",
      "Salz=0 g",
    ]);
    expect(table?.rows.filter((row) => row.part)).toHaveLength(2);
  });

  it("keeps a sign before an amount and an amount without a second unit", () => {
    expect(
      nutritionTable(
        "Per 100 g: Energy 383 kcal, Fat <1 g, Fibre <1 g, Salt 0.0075 g.",
      )?.rows,
    ).toEqual([
      { name: "Energy", value: "383 kcal", part: false },
      { name: "Fat", value: "<1 g", part: false },
      { name: "Fibre", value: "<1 g", part: false },
      { name: "Salt", value: "0.0075 g", part: false },
    ]);
  });

  it("reads lines of a name, a colon and an amount, without a head", () => {
    expect(nutritionTable("Energy: 1500 kJ\nFat: 1.5 g\nSalt: 0 g")).toEqual({
      basis: null,
      rows: [
        { name: "Energy", value: "1500 kJ", part: false },
        { name: "Fat", value: "1.5 g", part: false },
        { name: "Salt", value: "0 g", part: false },
      ],
    });
  });

  it("loses no word: names and amounts are the pieces of the text", () => {
    const text =
      "Per 100 g: Energy 1661.05 kJ / 397 kcal, Fat 0 g, of which saturates 0 g, Fibre 0 g, Protein 0.9 g, Salt 0 g.";
    const table = nutritionTable(text)!;
    const rebuilt = `${table.basis}: ${table.rows
      .map((row) => `${row.name} ${row.value}`)
      .join(", ")}.`;
    expect(rebuilt).toBe(text);
  });

  it("leaves a text that is no such list as it is", () => {
    for (const text of [
      "",
      "   ",
      "See the label of the pack.",
      "Energy 1500 kJ / 355 kcal …",
      "Energy 1500 kJ",
      "Per 100 g: Energy 1500 kJ, Fat 1 g. Values vary with the harvest.",
      "Per 100 g: Energy 1500 kJ, a trace of salt",
      "100 g contain 1500 kJ, 1 g fat",
    ]) {
      expect(nutritionTable(text), text).toBeNull();
    }
  });
});

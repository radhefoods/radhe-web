import { describe, expect, it } from "vitest";
import { relevantBrands } from "./brand-search";

const facets = (...pairs: [string, number][]) =>
  pairs.map(([value, count]) => ({ value, count }));

// The counts are those the shop's API gave for these words on 2026-12-07.
const RICE = facets(
  ["India Gate", 16],
  ["Annam", 15],
  ["MTR", 9],
  ["Acecook", 7],
  ["Adisha", 7],
  ["Royal Thai", 7],
  ["Bamboo Tree", 5],
);
const HALDI = facets(
  ["Haldiram's", 87],
  ["AliBaba", 1],
  ["Everest", 1],
  ["Jabsons", 1],
  ["KRG", 1],
);
const MOONG = facets(
  ["Haldiram's", 4],
  ["AliBaba", 3],
  ["TRS", 3],
  ["Annam", 2],
  ["Heera", 2],
  ["Nived", 2],
  ["Neal", 1],
);

describe("the brands that belong to a search", () => {
  it("are those that stand out among the products found", () => {
    // Half of the leader's sixteen is eight: MTR is in with nine, Acecook
    // is out with seven.
    expect(relevantBrands(RICE, "rice", 4)).toEqual([
      "India Gate",
      "Annam",
      "MTR",
    ]);
  });

  it("leave out a brand with next to nothing of the products found", () => {
    expect(relevantBrands(HALDI, "haldi", 4)).toEqual(["Haldiram's"]);
    // One product is never enough, even when no brand has more.
    expect(
      relevantBrands(facets(["Tata", 1], ["Society", 1]), "chai", 4),
    ).toEqual([]);
  });

  it("are never padded to a fixed number, and never more than the limit", () => {
    expect(relevantBrands(MOONG, "moong", 4)).toEqual([
      "Haldiram's",
      "AliBaba",
      "TRS",
      "Annam",
    ]);
    expect(relevantBrands(MOONG, "moong", 2)).toHaveLength(2);
    expect(relevantBrands(MOONG, "moong", 0)).toEqual([]);
    expect(relevantBrands([], "moong", 4)).toEqual([]);
  });

  it("put a brand the customer is typing first, however few products it has", () => {
    const found = facets(["Annam", 12], ["India Gate", 2], ["Indira", 1]);
    expect(relevantBrands(found, "ind", 4)).toEqual([
      "India Gate",
      "Indira",
      "Annam",
    ]);
    // Every word typed must begin a word of the name, accents aside.
    expect(relevantBrands(found, "ind ga", 4)).toEqual(["India Gate", "Annam"]);
    expect(
      relevantBrands(facets(["Nestlé", 1], ["Annam", 6]), "nestle", 4),
    ).toEqual(["Nestlé", "Annam"]);
  });

  it("order by the number of products, whatever order the list came in", () => {
    expect(
      relevantBrands(facets(["B", 4], ["A", 9], ["C", 5]), "x", 4),
    ).toEqual(["A", "C"]);
  });

  it("take no placeholder of the admin for a brand", () => {
    expect(
      relevantBrands(facets(["N/A", 40], ["Annam", 30], ["", 20]), "rice", 4),
    ).toEqual(["Annam"]);
  });
});

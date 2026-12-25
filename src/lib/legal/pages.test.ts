import { describe, expect, it } from "vitest";
import {
  FOOTER_LEGAL_HREF,
  LEGAL_NAME,
  footerLegalPages,
  legalTitle,
} from "./pages";

describe("the legal pages of the footer", () => {
  it("links all ten when the admin has published the six of the API", () => {
    expect(
      footerLegalPages([
        "imprint",
        "shipping",
        "refund",
        "terms",
        "privacy",
        "withdrawal",
      ]),
    ).toEqual([
      "terms",
      "withdrawal",
      "withdraw",
      "guarantee",
      "shipping",
      "refund",
      "privacy",
      "cookies",
      "accessibility",
      "imprint",
    ]);
  });

  it("leaves out a page that is not published and would answer 404", () => {
    expect(footerLegalPages(["shipping", "terms", "privacy"])).toEqual([
      "terms",
      "withdrawal",
      "withdraw",
      "guarantee",
      "shipping",
      "privacy",
      "cookies",
      "accessibility",
      "imprint",
    ]);
    // Not even the terms are linked while there are none.
    expect(footerLegalPages(["privacy"])).not.toContain("terms");
  });

  it("always links the pages that are the shop's own: they do not wait for the panel", () => {
    expect(footerLegalPages([])).toEqual([
      "withdrawal",
      "withdraw",
      "guarantee",
      "cookies",
      "accessibility",
      "imprint",
    ]);
  });

  it("keeps the links of before with an API that knows two types", () => {
    expect(footerLegalPages(["terms", "privacy"])).toEqual([
      "terms",
      "withdrawal",
      "withdraw",
      "guarantee",
      "privacy",
      "cookies",
      "accessibility",
      "imprint",
    ]);
  });

  it("shows the pages the shop has had all along when the API did not answer", () => {
    expect(footerLegalPages(null)).toEqual([
      "terms",
      "withdrawal",
      "withdraw",
      "guarantee",
      "privacy",
      "cookies",
      "accessibility",
      "imprint",
    ]);
  });

  it("ignores a type this shop has no page for", () => {
    expect(footerLegalPages(["terms", "returns" as never])).toEqual([
      "terms",
      "withdrawal",
      "withdraw",
      "guarantee",
      "cookies",
      "accessibility",
      "imprint",
    ]);
  });

  it("has an address for every page it links", () => {
    for (const page of footerLegalPages(null)) {
      expect(FOOTER_LEGAL_HREF[page]).toMatch(/^\//);
    }
    // The link "Withdraw from a contract" has a page of its own, apart
    // from the text of the right of withdrawal.
    expect(FOOTER_LEGAL_HREF.withdraw).not.toBe(FOOTER_LEGAL_HREF.withdrawal);
  });
});

describe("the title of a legal page", () => {
  it("keeps a title that names the business as the admin wrote it", () => {
    expect(legalTitle("AGB | Radhe Foods")).toEqual({
      absolute: "AGB | Radhe Foods",
    });
    expect(legalTitle("Versand bei RADHE FOODS")).toEqual({
      absolute: "Versand bei RADHE FOODS",
    });
  });

  it("appends the name of the business to any other title, not the shop's name of today", () => {
    // Whole, so that the layout does not append "Radhe" (owner,
    // 2026-12-25: nothing legal changes with the shop's name).
    expect(legalTitle("Impressum")).toEqual({
      absolute: "Impressum | Radhe Foods",
    });
    expect(LEGAL_NAME).toBe("Radhe Foods");
  });
});

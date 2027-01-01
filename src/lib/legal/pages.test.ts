import { describe, expect, it } from "vitest";
import {
  FOOTER_LEGAL_HREF,
  LEGAL_NAME,
  footerLegalPages,
  isLegalType,
  legalTitle,
  legalVersionOf,
  ownTitle,
} from "./pages";

describe("the legal pages of the footer", () => {
  it("links all eight when the admin has published the six of the API", () => {
    expect(
      footerLegalPages([
        "imprint",
        "terms",
        "privacy",
        "withdrawal",
        "guarantee",
        "accessibility",
      ]),
    ).toEqual([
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

  it("leaves out a page that is not published and would answer 404", () => {
    expect(footerLegalPages(["terms", "withdrawal"])).toEqual([
      "terms",
      "withdrawal",
      "withdraw",
      "guarantee",
      "cookies",
      "accessibility",
      "imprint",
    ]);
    // Not even the terms are linked while there are none.
    expect(footerLegalPages(["privacy"])).not.toContain("terms");
  });

  it("never links the two pages that were removed on 2027-01-01, whatever the API lists", () => {
    const pages: string[] = footerLegalPages([
      "shipping" as never,
      "refund" as never,
      "terms",
      "privacy",
    ]);
    expect(pages).toEqual([
      "terms",
      "withdrawal",
      "withdraw",
      "guarantee",
      "privacy",
      "cookies",
      "accessibility",
      "imprint",
    ]);
    expect(Object.keys(FOOTER_LEGAL_HREF)).not.toContain("shipping");
    expect(Object.keys(FOOTER_LEGAL_HREF)).not.toContain("refund");
    expect(Object.values(FOOTER_LEGAL_HREF).join(" ")).not.toMatch(
      /shipping|refund/,
    );
    expect(isLegalType("shipping")).toBe(false);
    expect(isLegalType("refund")).toBe(false);
    expect(isLegalType("terms")).toBe(true);
    // A name every object carries is no page either.
    expect(isLegalType("toString")).toBe(false);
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

describe("the version in the address of a legal page", () => {
  it("is a whole number from 1", () => {
    expect(legalVersionOf("1")).toBe(1);
    expect(legalVersionOf("12")).toBe(12);
  });

  it("is none for anything else: the page then shows the current text", () => {
    for (const value of [undefined, "", "0", "-1", "1.5", "2a", " 2", "02"]) {
      expect(legalVersionOf(value), String(value)).toBeNull();
    }
    // The same parameter twice arrives as a list.
    expect(legalVersionOf(["1", "2"])).toBeNull();
    expect(legalVersionOf("1234567")).toBeNull();
  });
});

describe("a legal text that begins with its own title", () => {
  it("gives the page that title and goes on without it", () => {
    expect(
      ownTitle("# Terms and Conditions\n\n## 1. Scope\n\nThese terms …"),
    ).toEqual({
      title: "Terms and Conditions",
      rest: "\n## 1. Scope\n\nThese terms …",
    });
    // Blank lines before it, a closing row of hashes and emphasis.
    expect(ownTitle("\n\n# **Datenschutzerklärung** #\nText")).toEqual({
      title: "Datenschutzerklärung",
      rest: "Text",
    });
    expect(ownTitle("# Imprint")).toEqual({ title: "Imprint", rest: "" });
  });

  it("is none when the text begins with anything else", () => {
    expect(ownTitle("## 1. Scope\n\n# Later")).toBeNull();
    expect(ownTitle("These terms …\n\n# Later")).toBeNull();
    expect(ownTitle("#NoSpace")).toBeNull();
    expect(ownTitle("")).toBeNull();
  });

  it("is none when the first heading is more than plain words", () => {
    expect(ownTitle("# [Terms](https://example.com)\n\nText")).toBeNull();
    expect(ownTitle("# ![logo](logo.png)\n\nText")).toBeNull();
    expect(ownTitle("# <b>Terms</b>\n\nText")).toBeNull();
  });
});

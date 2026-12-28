import { describe, expect, it } from "vitest";
import { hostOf, namesLanguage, replyParts } from "./reply-text";

// The text of a reply is plain text: the window prints it as it is and
// makes only the `https://` addresses in it clickable, the shop's own in
// the same tab and any other in a new one.

const SHOP = ["www.radhefoods.de", "https://www.radhefoods.de"];

describe("the parts of a reply", () => {
  it("leaves a text without an address as it is", () => {
    expect(replyParts("Yes: 1 kg costs €4.99.\nAnything else?", SHOP)).toEqual([
      { kind: "text", text: "Yes: 1 kg costs €4.99.\nAnything else?" },
    ]);
  });

  it("finds a link to the shop and keeps its path, query and fragment", () => {
    expect(
      replyParts(
        "See https://www.radhefoods.de/faq?topic=returns#top now",
        SHOP,
      ),
    ).toEqual([
      { kind: "text", text: "See " },
      {
        kind: "link",
        text: "https://www.radhefoods.de/faq?topic=returns#top",
        url: "https://www.radhefoods.de/faq?topic=returns#top",
        path: "/faq?topic=returns#top",
      },
      { kind: "text", text: " now" },
    ]);
  });

  it("takes the bare domain and the www domain for the same shop", () => {
    const [link] = replyParts("https://radhefoods.de/products/ghee", SHOP);
    expect(link).toMatchObject({ kind: "link", path: "/products/ghee" });
    const [other] = replyParts("https://www.radhefoods.de/", ["radhefoods.de"]);
    expect(other).toMatchObject({ kind: "link", path: "/" });
  });

  it("marks a link to another site: no path of the shop", () => {
    const parts = replyParts(
      "Track it: https://www.dhl.de/de/verfolgen.html?piececode=0034",
      SHOP,
    );
    expect(parts[1]).toEqual({
      kind: "link",
      text: "https://www.dhl.de/de/verfolgen.html?piececode=0034",
      url: "https://www.dhl.de/de/verfolgen.html?piececode=0034",
      path: null,
    });
  });

  it("does not take a site that only begins like the shop for the shop", () => {
    const [link] = replyParts(
      "https://www.radhefoods.de.example.com/faq",
      SHOP,
    );
    expect(link).toMatchObject({ kind: "link", path: null });
  });

  it("leaves the full stop, the comma and the bracket of the sentence out", () => {
    expect(replyParts("Here: https://www.radhefoods.de/faq.", SHOP)).toEqual([
      { kind: "text", text: "Here: " },
      {
        kind: "link",
        text: "https://www.radhefoods.de/faq",
        url: "https://www.radhefoods.de/faq",
        path: "/faq",
      },
      { kind: "text", text: "." },
    ]);
    const bracket = replyParts("(see https://www.radhefoods.de/faq), ok", SHOP);
    expect(bracket.map((part) => part.text)).toEqual([
      "(see ",
      "https://www.radhefoods.de/faq",
      "), ok",
    ]);
  });

  it("keeps a bracket that belongs to the address", () => {
    const [link] = replyParts("https://example.com/a_(b)", SHOP);
    expect(link).toMatchObject({ url: "https://example.com/a_(b)" });
  });

  it("makes nothing clickable that is not an https address", () => {
    for (const text of [
      "http://www.radhefoods.de/faq",
      "www.radhefoods.de/faq",
      "javascript:alert(1)",
      "mailto:info@radhefoods.de",
      "https://",
      "https://user:secret@www.radhefoods.de/faq",
    ]) {
      expect(
        replyParts(text, SHOP).filter((part) => part.kind === "link"),
        text,
      ).toEqual([]);
    }
  });

  it("returns the whole text, part by part", () => {
    const text =
      "A https://www.radhefoods.de/a, B https://www.dhl.de/b! <b>C</b>\nD";
    expect(
      replyParts(text, SHOP)
        .map((part) => part.text)
        .join(""),
    ).toBe(text);
  });

  it("knows no shop without a host", () => {
    const [link] = replyParts("https://www.radhefoods.de/faq", [
      null,
      undefined,
    ]);
    expect(link).toMatchObject({ kind: "link", path: null });
  });
});

describe("the host of an address", () => {
  it("reads an address and a bare host", () => {
    expect(hostOf("https://www.radhefoods.de/x")).toBe("www.radhefoods.de");
    expect(hostOf("localhost:3001")).toBe("localhost:3001");
    expect(hostOf("http://localhost:3001")).toBe("localhost:3001");
  });
});

describe("a path that names its language", () => {
  it("is told from one that does not", () => {
    expect(namesLanguage("/de/produkte/ghee", ["en", "de"])).toBe(true);
    expect(namesLanguage("/en", ["en", "de"])).toBe(true);
    expect(namesLanguage("/en?x=1", ["en", "de"])).toBe(true);
    expect(namesLanguage("/products/ghee", ["en", "de"])).toBe(false);
    expect(namesLanguage("/denmark", ["en", "de"])).toBe(false);
    expect(namesLanguage("/", ["en", "de"])).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import {
  VISIT_KEY,
  beginVisit,
  forgetVisit,
  loadVisit,
  markVisitTold,
  sourceOfVisit,
  visitSourceOf,
} from "./visit-source";

const SHOP = "https://www.radhefoods.de";

function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const blocked = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

describe("visitSourceOf", () => {
  it("keeps the origin of the page the visitor came from, never its path or its query", () => {
    expect(
      visitSourceOf(
        "https://www.google.de/search?q=basmati+reis&gclid=abc",
        `${SHOP}/de`,
        SHOP,
      ),
    ).toEqual({ referrer: "https://www.google.de" });
  });

  it("has an empty referrer when there is none, and when it is the shop itself", () => {
    expect(visitSourceOf("", `${SHOP}/en`, SHOP)).toEqual({ referrer: "" });
    expect(
      visitSourceOf(`${SHOP}/en/cart?step=2`, `${SHOP}/en/checkout`, SHOP),
    ).toEqual({ referrer: "" });
  });

  it("has an empty referrer for an address that has no origin", () => {
    expect(visitSourceOf("not an address", `${SHOP}/en`, SHOP)).toEqual({
      referrer: "",
    });
    expect(
      visitSourceOf("android-app://com.google.android.gm/", `${SHOP}/en`, SHOP),
    ).toEqual({ referrer: "" });
  });

  it("reads the three utm tags of the address, and nothing else of it", () => {
    expect(
      visitSourceOf(
        "",
        `${SHOP}/en/products/basmati?utm_source=newsletter&utm_medium=email&utm_campaign=diwali-2026&utm_term=rice&utm_content=top&gclid=abc&fbclid=def&q=rice`,
        SHOP,
      ),
    ).toEqual({
      referrer: "",
      utmSource: "newsletter",
      utmMedium: "email",
      utmCampaign: "diwali-2026",
    });
  });

  it("leaves out a tag that is missing or empty, and cuts a long one", () => {
    const source = visitSourceOf(
      "",
      `${SHOP}/en?utm_source=%20&utm_campaign=${"x".repeat(400)}`,
      SHOP,
    );
    expect(source).not.toHaveProperty("utmSource");
    expect(source).not.toHaveProperty("utmMedium");
    expect(source.utmCampaign).toHaveLength(200);
  });

  it("survives an address it cannot read", () => {
    expect(visitSourceOf("https://example.org/a", "::", SHOP)).toEqual({
      referrer: "https://example.org",
    });
  });
});

describe("the entry of the visit", () => {
  it("keeps the first values: a later page never overwrites them", () => {
    const storage = memory();
    const first = { referrer: "https://www.google.de", utmSource: "ads" };
    expect(beginVisit(first, storage)).toEqual(first);
    expect(
      beginVisit({ referrer: "", utmSource: "newsletter" }, storage),
    ).toEqual(first);
    expect(loadVisit(storage)).toEqual(first);
    expect([...storage.data.keys()]).toEqual([VISIT_KEY]);
  });

  it("keeps an empty referrer as a source of its own", () => {
    const storage = memory();
    beginVisit({ referrer: "" }, storage);
    expect(loadVisit(storage)).toEqual({ referrer: "" });
  });

  it("is gone after the yes was taken back, and begins again with the page that is open", () => {
    const storage = memory();
    beginVisit({ referrer: "https://www.google.de" }, storage);
    forgetVisit(storage);
    expect(storage.data.size).toBe(0);
    expect(loadVisit(storage)).toBeNull();
    expect(beginVisit({ referrer: "" }, storage)).toEqual({ referrer: "" });
  });

  it("notes that the source was told, and sends the note to nobody", () => {
    const storage = memory();
    beginVisit({ referrer: "", utmMedium: "email" }, storage);
    markVisitTold(storage);
    const visit = loadVisit(storage);
    expect(visit).toEqual({ referrer: "", utmMedium: "email", told: true });
    expect(sourceOfVisit(visit!)).toEqual({ referrer: "", utmMedium: "email" });
    // Nothing to note where there is no entry.
    forgetVisit(storage);
    markVisitTold(storage);
    expect(storage.data.size).toBe(0);
  });

  it("trusts nothing in storage that is not an entry", () => {
    const storage = memory();
    for (const raw of [
      "not json",
      "null",
      "[]",
      JSON.stringify({ utmSource: "a" }),
      JSON.stringify({ referrer: 3 }),
      // A full address is never sent, wherever it came from.
      JSON.stringify({ referrer: "https://www.google.de/search?q=reis" }),
    ]) {
      storage.data.set(VISIT_KEY, raw);
      expect(loadVisit(storage)).toBeNull();
    }
    storage.data.set(
      VISIT_KEY,
      JSON.stringify({
        referrer: "https://example.org",
        utmSource: 7,
        utmMedium: " email ",
        told: "yes",
        gclid: "abc",
      }),
    );
    expect(loadVisit(storage)).toEqual({
      referrer: "https://example.org",
      utmMedium: "email",
    });
  });

  it("breaks nothing where storage is blocked or missing", () => {
    expect(loadVisit(blocked)).toBeNull();
    expect(beginVisit({ referrer: "" }, blocked)).toBeNull();
    expect(() => markVisitTold(blocked)).not.toThrow();
    expect(() => forgetVisit(blocked)).not.toThrow();
    expect(loadVisit(null)).toBeNull();
    expect(beginVisit({ referrer: "" }, null)).toBeNull();
  });
});

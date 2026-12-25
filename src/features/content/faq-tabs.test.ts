import { describe, expect, it } from "vitest";
import {
  anchorOf,
  panelId,
  selectedTab,
  tabAfterKey,
  tabId,
  tabOfHash,
} from "./faq-tabs";

// The FAQ shows one topic at a time (owner, 2026-12-25). These are the
// rules of which one: the first, the one the address points into, the one
// the customer chose.

const tabs = [
  { key: "orders", anchors: ["faq-1", "faq-2"] },
  { key: "delivery", anchors: ["faq-3"] },
  { key: "other", anchors: ["faq-4"] },
];

describe("the ids of a topic", () => {
  it("keep the anchor of a group that the page had before the tabs", () => {
    expect(panelId("orders")).toBe("faq-group-orders");
    expect(panelId("other")).toBe("faq-group-other");
    expect(tabId("orders")).toBe("faq-tab-orders");
  });
});

describe("anchorOf", () => {
  it("reads the id out of an address", () => {
    expect(anchorOf("#faq-1")).toBe("faq-1");
    expect(anchorOf("")).toBe("");
    expect(anchorOf("#")).toBe("");
    expect(anchorOf("#faq%2D1")).toBe("faq-1");
  });

  it("leaves an address alone that cannot be decoded", () => {
    expect(anchorOf("#100%")).toBe("100%");
  });
});

describe("tabOfHash", () => {
  it("finds the topic of a question and of a topic's own anchor", () => {
    expect(tabOfHash(tabs, "#faq-3")).toBe("delivery");
    expect(tabOfHash(tabs, "#faq-group-other")).toBe("other");
  });

  it("names none for an address that points elsewhere, or nowhere", () => {
    expect(tabOfHash(tabs, "")).toBeNull();
    expect(tabOfHash(tabs, "#main")).toBeNull();
    expect(tabOfHash(tabs, "#faq-99")).toBeNull();
  });
});

describe("selectedTab", () => {
  it("is the first topic when the page opens", () => {
    expect(selectedTab(tabs, "", null)).toBe("orders");
  });

  it("is the topic the address points into", () => {
    expect(selectedTab(tabs, "#faq-4", null)).toBe("other");
    expect(selectedTab(tabs, "#somewhere-else", null)).toBe("orders");
  });

  it("is the topic the customer chose, also over the address they chose it under", () => {
    expect(selectedTab(tabs, "", { key: "delivery", hash: "" })).toBe(
      "delivery",
    );
    expect(selectedTab(tabs, "#faq-4", { key: "orders", hash: "#faq-4" })).toBe(
      "orders",
    );
  });

  it("follows a new address after a choice", () => {
    expect(selectedTab(tabs, "#faq-3", { key: "other", hash: "" })).toBe(
      "delivery",
    );
    // An address that names no topic gives the first again.
    expect(selectedTab(tabs, "#top", { key: "other", hash: "" })).toBe(
      "orders",
    );
  });

  it("forgets a choice the list no longer has", () => {
    expect(selectedTab(tabs, "", { key: "wholesale", hash: "" })).toBe(
      "orders",
    );
  });

  it("is nothing without a topic", () => {
    expect(selectedTab([], "", null)).toBeNull();
  });
});

describe("tabAfterKey", () => {
  it("moves to the neighbour and around the ends", () => {
    expect(tabAfterKey("ArrowRight", 0, 3)).toBe(1);
    expect(tabAfterKey("ArrowRight", 2, 3)).toBe(0);
    expect(tabAfterKey("ArrowLeft", 1, 3)).toBe(0);
    expect(tabAfterKey("ArrowLeft", 0, 3)).toBe(2);
  });

  it("takes down for the next and up for the one before", () => {
    expect(tabAfterKey("ArrowDown", 0, 3)).toBe(1);
    expect(tabAfterKey("ArrowDown", 2, 3)).toBe(0);
    expect(tabAfterKey("ArrowUp", 1, 3)).toBe(0);
    expect(tabAfterKey("ArrowUp", 0, 3)).toBe(2);
  });

  it("reaches the first and the last", () => {
    expect(tabAfterKey("Home", 2, 3)).toBe(0);
    expect(tabAfterKey("End", 0, 3)).toBe(2);
  });

  it("leaves every other key to the browser", () => {
    expect(tabAfterKey("Enter", 0, 3)).toBeNull();
    expect(tabAfterKey("Tab", 0, 3)).toBeNull();
    expect(tabAfterKey("PageDown", 0, 3)).toBeNull();
    expect(tabAfterKey("ArrowRight", 0, 0)).toBeNull();
  });
});

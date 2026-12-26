import { describe, expect, it } from "vitest";
import { topicIcon, topicId, topicInView, topicTitleId } from "./faq-nav";

// The row of topics of the FAQ (owner, 2026-12-26): which picture a topic
// gets from its name, and which topic is being read as the page moves.

describe("the ids of a topic", () => {
  it("keeps the anchor the section of a group always had", () => {
    expect(topicId("66f5")).toBe("faq-group-66f5");
    expect(topicId("other")).toBe("faq-group-other");
    expect(topicTitleId("66f5")).toBe("faq-topic-66f5");
  });
});

describe("topicIcon", () => {
  it("gives the topics of the shop their pictures, in English", () => {
    expect(
      [
        "Orders",
        "Payment",
        "Delivery",
        "Returns and complaints",
        "Products and availability",
        "Customer account",
        "Contact",
      ].map(topicIcon),
    ).toEqual([
      "orders",
      "payment",
      "delivery",
      "returns",
      "products",
      "account",
      "contact",
    ]);
  });

  it("gives the same pictures to the German names, accents or not", () => {
    expect(
      [
        "Bestellung",
        "Zahlung",
        "Lieferung",
        "Rückgabe und Reklamation",
        "Produkte und Verfügbarkeit",
        "Kundenkonto",
        "Kontakt",
      ].map(topicIcon),
    ).toEqual([
      "orders",
      "payment",
      "delivery",
      "returns",
      "products",
      "account",
      "contact",
    ]);
    expect(topicIcon("Rücksendungen")).toBe("returns");
    expect(topicIcon("VERSAND")).toBe("delivery");
  });

  it("knows a few topics the shop does not have yet", () => {
    expect(topicIcon("Coins and vouchers")).toBe("rewards");
    expect(topicIcon("Newsletter")).toBe("newsletter");
    expect(topicIcon("Datenschutz")).toBe("privacy");
  });

  it("lets the word that comes first in the name decide", () => {
    expect(topicIcon("Delivery and payment")).toBe("delivery");
    expect(topicIcon("Payment and delivery")).toBe("payment");
    expect(topicIcon("Order cancellation and returns")).toBe("orders");
  });

  it("gives the question mark to a name that tells nothing, and to none", () => {
    expect(topicIcon("Wholesale")).toBe("other");
    expect(topicIcon("")).toBe("other");
    expect(topicIcon(null)).toBe("other");
  });
});

describe("topicInView", () => {
  // The row of topics ends 170 px under the top of the window; a section
  // counts once its top has come up to the line 32 px under that.
  const line = 202;

  it("marks the first topic while the page stands above every section", () => {
    expect(
      topicInView(
        [
          { key: "a", top: 420 },
          { key: "b", top: 900 },
        ],
        line,
      ),
    ).toBe("a");
  });

  it("marks the last topic whose section has reached the line", () => {
    const tops = [
      { key: "a", top: -900 },
      { key: "b", top: 150 },
      { key: "c", top: 640 },
    ];
    expect(topicInView(tops, line)).toBe("b");
    expect(topicInView([{ key: "a", top: 202 }, tops[2]], line)).toBe("a");
  });

  it("marks the last topic at the foot of the page", () => {
    expect(
      topicInView(
        [
          { key: "a", top: -2400 },
          { key: "b", top: -1300 },
          { key: "c", top: -200 },
        ],
        line,
      ),
    ).toBe("c");
  });

  it("marks a short last topic at the foot of the page, though it never reaches the line", () => {
    const tops = [
      { key: "a", top: -1800 },
      { key: "b", top: 120 },
      { key: "c", top: 560 },
      { key: "d", top: 700 },
    ];
    expect(topicInView(tops, line)).toBe("b");
    // The page can go no further: the last topic in the window (900 px
    // high) is the one.
    expect(topicInView(tops, line, { atEnd: true, below: 900 })).toBe("d");
    // … but not a topic that is still under the window.
    expect(topicInView(tops, line, { atEnd: true, below: 600 })).toBe("c");
    expect(topicInView(tops, line, { atEnd: false, below: 900 })).toBe("b");
  });

  it("answers nothing without a topic", () => {
    expect(topicInView([], line)).toBeNull();
  });
});

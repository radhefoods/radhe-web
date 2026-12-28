import { createTranslator } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import type { Review } from "@/lib/api/types";
import { ReviewCard } from "./review-card";

// One review of "What our customers say" as everyone sees it (owner,
// 2026-12-28): the name, the stars, the text and the mark "Verified
// order". No date and no answer of Radhe Foods, also when an API of
// before that day still sends them.

const state = vi.hoisted(() => ({ locale: "en" as "en" | "de" }));

vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: "reviews") =>
    createTranslator({
      locale: state.locale,
      messages: state.locale === "en" ? en : de,
      namespace,
    }),
}));

const REVIEW: Review = {
  id: "672f0000000000000000a001",
  rating: 4,
  text: "Everything arrived fresh and well packed.",
  locale: "en",
  authorName: "Anna S.",
  verifiedPurchase: true,
};

/** The same review as the API sent it until 2026-12-28. */
const OF_BEFORE = {
  ...REVIEW,
  writtenAt: "2026-11-02T09:00:00.000Z",
  publishedAt: "2026-11-03T10:00:00.000Z",
  reply: { text: "Thank you, Anna!", at: "2026-11-04T08:00:00.000Z" },
} as Review;

async function card(
  review: Review = REVIEW,
  locale: "en" | "de" = "en",
): Promise<string> {
  state.locale = locale;
  return renderToStaticMarkup(await ReviewCard({ review, locale }));
}

/** The words of a piece of HTML, as they are read. */
const words = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

describe("a public review", () => {
  it("shows the stars, the mark, the text and the name, and nothing else", async () => {
    const html = await card();
    expect(html).toContain('aria-label="Review by Anna S."');
    expect(html).toContain("4 stars");
    expect(words(html)).toBe(
      "Verified order Everything arrived fresh and well packed. Anna S.",
    );
  });

  it("is the same in German", async () => {
    const html = await card(REVIEW, "de");
    expect(html).toContain('aria-label="Bewertung von Anna S."');
    expect(words(html)).toBe(
      "Verifizierte Bestellung Everything arrived fresh and well packed. Anna S.",
    );
    // The customer's own words keep their language.
    expect(html).toContain('lang="en"');
  });

  it("shows no date, also when the API still sends one", async () => {
    for (const locale of ["en", "de"] as const) {
      const html = await card(OF_BEFORE, locale);
      expect(html).not.toContain("<time");
      expect(html).not.toMatch(/2026|November/);
      expect(words(html).endsWith("Anna S.")).toBe(true);
    }
  });

  it("shows no answer of Radhe Foods, also when the API still sends one", async () => {
    const html = await card(OF_BEFORE);
    expect(html).not.toContain("Reply from Radhe");
    expect(html).not.toContain("Thank you, Anna!");
    expect(await card(OF_BEFORE, "de")).not.toContain("Antwort von Radhe");
    expect(await card(OF_BEFORE)).toBe(await card(REVIEW));
  });
});

describe("the answer of Radhe Foods and the date of a review", () => {
  it("keep their texts for the customer's own reviews", () => {
    expect(en.reviews.reply).toBe("Reply from Radhe");
    expect(de.reviews.reply).toBe("Antwort von Radhe");
    expect(en.reviews.writtenOn).toBe("Written on {date}");
    expect(de.reviews.writtenOn).toBe("Geschrieben am {date}");
  });
});

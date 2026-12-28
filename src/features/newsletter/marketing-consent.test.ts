import { describe, expect, it } from "vitest";
import type { ShopSettings } from "@/lib/api/types";
import {
  marketingConsentLabel,
  marketingConsentText,
  marketingConsentWords,
} from "./marketing-consent";

// The box for marketing emails (doc 29): its heading and its words are
// the API's, shown exactly as they come.

const settingsWith = (text: unknown) =>
  ({ marketingConsent: { version: 1, text } }) as unknown as ShopSettings;

describe("the words beside the box for news", () => {
  it("are the admin's sentence in the language of the page", () => {
    const settings = settingsWith({
      en: "Send me news and offers by email.",
      de: "Ich möchte Neuigkeiten per E-Mail erhalten.",
    });
    expect(marketingConsentText(settings, "en")).toBe(
      "Send me news and offers by email.",
    );
    expect(marketingConsentText(settings, "de")).toBe(
      "Ich möchte Neuigkeiten per E-Mail erhalten.",
    );
  });

  it("are none, and the box is not shown, when the settings carry none", () => {
    // The settings could not be read, or the API is older than 2026-12-26.
    expect(marketingConsentText(null, "en")).toBeNull();
    expect(marketingConsentText({} as ShopSettings, "en")).toBeNull();
    // No sentence in this language: the other one is not shown in its place.
    expect(
      marketingConsentText(settingsWith({ en: "News." }), "de"),
    ).toBeNull();
    expect(marketingConsentText(settingsWith({ en: "   " }), "en")).toBeNull();
    expect(marketingConsentText(settingsWith({ en: 7 }), "en")).toBeNull();
  });
});

describe("the heading above the box (since 2026-12-28)", () => {
  const settings = {
    marketingConsent: {
      version: 3,
      label: { en: "Marketing emails", de: "Marketing-E-Mails" },
      text: {
        en: "I agree to receive exclusive deals and special promotions. I can unsubscribe at any time.",
        de: "Ich stimme zu, exklusive Angebote und Sonderaktionen zu erhalten. Ich kann mich jederzeit abmelden.",
      },
    },
  } as unknown as ShopSettings;

  it("is the API's label in the language of the page", () => {
    expect(marketingConsentLabel(settings, "en")).toBe("Marketing emails");
    expect(marketingConsentLabel(settings, "de")).toBe("Marketing-E-Mails");
  });

  it("is none from an API that sends no label: the box then stands alone", () => {
    expect(marketingConsentLabel(null, "en")).toBeNull();
    expect(
      marketingConsentLabel(settingsWith({ en: "News." }), "en"),
    ).toBeNull();
    expect(
      marketingConsentLabel(
        {
          marketingConsent: { version: 3, label: { en: "  " }, text: {} },
        } as unknown as ShopSettings,
        "en",
      ),
    ).toBeNull();
  });

  it("comes with the words from one read of the settings, word for word", () => {
    expect(marketingConsentWords(settings, "en")).toEqual({
      label: "Marketing emails",
      text: "I agree to receive exclusive deals and special promotions. I can unsubscribe at any time.",
    });
    expect(marketingConsentWords(settings, "de")).toEqual({
      label: "Marketing-E-Mails",
      text: "Ich stimme zu, exklusive Angebote und Sonderaktionen zu erhalten. Ich kann mich jederzeit abmelden.",
    });
  });

  it("gives words without a heading, and nothing without words", () => {
    expect(marketingConsentWords(settingsWith({ en: "News." }), "en")).toEqual({
      label: null,
      text: "News.",
    });
    expect(marketingConsentWords(null, "en")).toBeNull();
    expect(marketingConsentWords(settingsWith({ en: "   " }), "en")).toBeNull();
  });
});

describe("the note about a confirmation email of a guest order", () => {
  it("is gone: a guest's yes counts with the order (since 2026-12-28)", async () => {
    const helpers: Record<string, unknown> =
      await import("./marketing-consent");
    expect(helpers).not.toHaveProperty("rememberNewsletterConfirmation");
    expect(helpers).not.toHaveProperty("newsletterConfirmationPending");
  });
});

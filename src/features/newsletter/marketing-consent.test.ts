import { describe, expect, it } from "vitest";
import type { ShopSettings } from "@/lib/api/types";
import {
  marketingConsentText,
  marketingConsentWords,
  newsletterConfirmationPending,
  rememberNewsletterConfirmation,
} from "./marketing-consent";

// The box "news and offers by email" (doc 29): its words are the API's,
// and what the guest order page remembers of a checkout.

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

describe("the words together with their version", () => {
  const settings = {
    marketingConsent: {
      version: 2,
      text: { en: "News and reminders.", de: "Neuigkeiten und Erinnerungen." },
    },
  } as unknown as ShopSettings;

  it("come from one read of the settings", () => {
    expect(marketingConsentWords(settings, "en")).toEqual({
      text: "News and reminders.",
      version: 2,
    });
    expect(marketingConsentWords(settings, "de")).toEqual({
      text: "Neuigkeiten und Erinnerungen.",
      version: 2,
    });
  });

  it("are none without words, or without a version to send back", () => {
    expect(marketingConsentWords(null, "en")).toBeNull();
    expect(marketingConsentWords(settingsWith({ en: "   " }), "en")).toBeNull();
    for (const version of [undefined, null, "2", 0, 1.5, Number.NaN]) {
      expect(
        marketingConsentWords(
          {
            marketingConsent: { version, text: { en: "News.", de: "News." } },
          } as unknown as ShopSettings,
          "en",
        ),
      ).toBeNull();
    }
  });
});

describe("the note about the confirmation email of a guest order", () => {
  function storage() {
    const kept = new Map<string, string>();
    return {
      kept,
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    };
  }

  it("is kept for the order it belongs to, whatever the case of its number", () => {
    const store = storage();
    expect(newsletterConfirmationPending("RF-1085", store)).toBe(false);
    rememberNewsletterConfirmation("rf-1085", store);
    expect(newsletterConfirmationPending("RF-1085", store)).toBe(true);
    expect(newsletterConfirmationPending("RF-1086", store)).toBe(false);
    // Nothing of the customer is kept: the number of the order alone.
    expect([...store.kept.keys()]).toEqual([
      "rf.newsletter-confirm.v1:RF-1085",
    ]);
  });

  it("is not needed to go on: a blocked storage breaks nothing", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {},
    };
    expect(() =>
      rememberNewsletterConfirmation("RF-1085", blocked),
    ).not.toThrow();
    expect(newsletterConfirmationPending("RF-1085", blocked)).toBe(false);
    expect(newsletterConfirmationPending("RF-1085", null)).toBe(false);
  });
});

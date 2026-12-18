import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import type {
  NewsletterInput,
  NewsletterSubscribed,
  ShopSettings,
} from "@/lib/api/types";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import {
  newsletterOffered,
  OUTCOME_TEXT,
  signUp,
  type NewsletterOutcome,
} from "./sign-up";

// The newsletter field of the footer (doc 29): what one press of
// "Subscribe" sends, and what the visitor is told about the answer.

const answers = (alreadySubscribed: boolean) =>
  vi.fn<(input: NewsletterInput) => Promise<NewsletterSubscribed>>(
    async () => ({ subscribed: true, alreadySubscribed }),
  );

const refuses = (status: number, code: string, details?: unknown) =>
  vi.fn<(input: NewsletterInput) => Promise<NewsletterSubscribed>>(async () => {
    throw new ApiError({ status, code, message: code, details });
  });

/** The sentence a visitor reads for an outcome, in both languages. */
function said(outcome: NewsletterOutcome): { en: string; de: string } | null {
  if (!(outcome.kind in OUTCOME_TEXT)) return null;
  const key = OUTCOME_TEXT[outcome.kind as keyof typeof OUTCOME_TEXT];
  return { en: en.newsletter[key], de: de.newsletter[key] };
}

describe("whether the footer has the newsletter field", () => {
  const settings = (newsletter?: { enabled: boolean }) =>
    ({ newsletter }) as ShopSettings;

  it("has it while the API takes sign-ups", () => {
    expect(newsletterOffered(settings({ enabled: true }))).toBe(true);
  });

  it("keeps it when the settings carry no switch or could not be read", () => {
    expect(newsletterOffered(settings())).toBe(true);
    expect(newsletterOffered(null)).toBe(true);
  });

  it("leaves it out only when the API says it takes no sign-ups", () => {
    expect(newsletterOffered(settings({ enabled: false }))).toBe(false);
  });
});

describe("signing up for the newsletter", () => {
  it("sends the address as the API stores it, the yes and the language of the page", async () => {
    const send = answers(false);
    await signUp("  Gita@Example.com ", "de", send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      email: "gita@example.com",
      consent: true,
      locale: "de",
    });
  });

  it("does not send what is not an email address", async () => {
    for (const typed of [
      "",
      "   ",
      "gita",
      "gita@",
      "gita@example",
      "gita example@example.com",
      `${"a".repeat(250)}@example.com`,
    ]) {
      const send = answers(false);
      const outcome = await signUp(typed, "en", send);
      expect(outcome).toEqual({ kind: "invalid" });
      expect(send).not.toHaveBeenCalled();
    }
  });

  it("thanks an address that is subscribed from now on", async () => {
    const outcome = await signUp("gita@example.com", "en", answers(false));
    expect(outcome).toEqual({ kind: "subscribed" });
    expect(said(outcome)).toEqual({
      en: "Thank you, you are subscribed.",
      de: "Vielen Dank, Sie sind angemeldet.",
    });
  });

  it("tells an address that was subscribed before that nothing changed", async () => {
    const outcome = await signUp("gita@example.com", "en", answers(true));
    expect(outcome).toEqual({ kind: "already" });
    expect(said(outcome)).toEqual({
      en: "You are already subscribed.",
      de: "Sie sind bereits angemeldet.",
    });
  });

  it("asks for a valid address when the API refuses the request (400)", async () => {
    const outcome = await signUp(
      "gita@example.com",
      "en",
      refuses(400, "VALIDATION_FAILED", [
        { field: "email", problems: ["email must be an email"] },
      ]),
    );
    expect(outcome).toEqual({ kind: "invalid" });
    expect(said(outcome)).toEqual({
      en: "Please enter a valid email address.",
      de: "Bitte geben Sie eine gültige E-Mail-Adresse ein.",
    });
  });

  it("takes the field away when the sign-up was switched off (409)", async () => {
    const outcome = await signUp(
      "gita@example.com",
      "en",
      refuses(409, "NEWSLETTER_DISABLED"),
    );
    expect(outcome).toEqual({ kind: "off" });
    // Nothing is said: the band of the news leaves the footer.
    expect(said(outcome)).toBeNull();
  });

  it("asks to try again in a moment after too many sign-ups (429)", async () => {
    const outcome = await signUp(
      "gita@example.com",
      "en",
      refuses(429, "RATE_LIMITED"),
    );
    expect(outcome).toEqual({ kind: "later" });
    expect(said(outcome)).toEqual({
      en: "Please try again in a moment.",
      de: "Bitte versuchen Sie es gleich noch einmal.",
    });
  });

  it("hands every other failure on, to be said with the sentence of its code", async () => {
    for (const [status, code] of [
      [500, "INTERNAL_ERROR"],
      [503, "SERVICE_UNAVAILABLE"],
      [0, "NETWORK_ERROR"],
    ] as const) {
      const outcome = await signUp(
        "gita@example.com",
        "en",
        refuses(status, code),
      );
      expect(outcome.kind).toBe("error");
      expect(en.errors[code]).toBeTruthy();
      expect(de.errors[code]).toBeTruthy();
    }
  });

  it("never promises an email: a sign-up is not confirmed by one", () => {
    for (const messages of [en.newsletter, de.newsletter]) {
      for (const key of ["done", "already"] as const) {
        expect(messages[key]).not.toMatch(/inbox|postfach|bestätig|confirm/i);
      }
    }
  });
});

import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import type {
  AccountNewsletterInput,
  NewsletterInput,
  NewsletterSubscribed,
  ShopSettings,
} from "@/lib/api/types";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import {
  isAccountAddress,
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

/** The call of the account, answering or refusing. */
const accountAnswers = (alreadySubscribed: boolean) =>
  vi.fn<(input: AccountNewsletterInput) => Promise<NewsletterSubscribed>>(
    async () => ({ subscribed: true, alreadySubscribed }),
  );

const accountRefuses = (status: number, code: string) =>
  vi.fn<(input: AccountNewsletterInput) => Promise<NewsletterSubscribed>>(
    async () => {
      throw new ApiError({ status, code, message: code });
    },
  );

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

  it("asks a visitor to confirm the address by the link of the email", async () => {
    // The answer of the API for every visitor, whatever the address.
    const send = vi.fn<
      (input: NewsletterInput) => Promise<NewsletterSubscribed>
    >(async () => ({
      subscribed: false,
      alreadySubscribed: false,
      confirmationRequired: true,
    }));
    const outcome = await signUp("gita@example.com", "en", send);
    expect(outcome).toEqual({ kind: "confirm" });
    expect(said(outcome)).toEqual({
      en: "Almost done. We sent you an email: please confirm your address with the link in it.",
      de: "Fast geschafft. Wir haben Ihnen eine E-Mail geschickt: Bitte bestätigen Sie Ihre Adresse mit dem Link darin.",
    });
  });

  it("never says subscribed to an answer that is not", async () => {
    const send = vi.fn<
      (input: NewsletterInput) => Promise<NewsletterSubscribed>
    >(async () => ({ subscribed: false, alreadySubscribed: false }));
    expect(await signUp("gita@example.com", "en", send)).toEqual({
      kind: "confirm",
    });
  });

  it("tells a customer whose news are on from now on", async () => {
    const outcome = await signUp("gita@example.com", "en", answers(false));
    expect(outcome).toEqual({ kind: "subscribed" });
    expect(said(outcome)).toEqual({
      en: "You are subscribed.",
      de: "Sie sind angemeldet.",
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

describe("which call a press of Subscribe sends", () => {
  const ACCOUNT = "anna@example.com";

  it("takes the address of the account for the same one, whatever its case and the spaces around it", () => {
    expect(isAccountAddress("anna@example.com", ACCOUNT)).toBe(true);
    expect(isAccountAddress("  Anna@Example.COM ", ACCOUNT)).toBe(true);
    expect(isAccountAddress("anna@example.com", " ANNA@example.com")).toBe(
      true,
    );
    expect(isAccountAddress("anna+news@example.com", ACCOUNT)).toBe(false);
    expect(isAccountAddress("anna@example.org", ACCOUNT)).toBe(false);
  });

  it("signed in, with the address of the account: the call of the account, without an address and a language", async () => {
    const send = answers(false);
    const account = accountAnswers(false);
    const outcome = await signUp("  Anna@Example.com ", "de", send, {
      email: ACCOUNT,
      send: account,
    });
    expect(outcome).toEqual({ kind: "subscribed" });
    expect(account).toHaveBeenCalledTimes(1);
    expect(account).toHaveBeenCalledWith({ consent: true });
    expect(send).not.toHaveBeenCalled();
  });

  it("signed in, with any other address: the public call, as for a visitor", async () => {
    const send = answers(false);
    const account = accountAnswers(false);
    const outcome = await signUp("Gita@Example.com", "de", send, {
      email: ACCOUNT,
      send: account,
    });
    expect(outcome).toEqual({ kind: "subscribed" });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      email: "gita@example.com",
      consent: true,
      locale: "de",
    });
    expect(account).not.toHaveBeenCalled();
  });

  it("not signed in: the public call, also with an address that has an account", async () => {
    for (const visitor of [null, undefined]) {
      const send = answers(false);
      const outcome = await signUp(ACCOUNT, "en", send, visitor);
      expect(outcome).toEqual({ kind: "subscribed" });
      expect(send).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledWith({
        email: ACCOUNT,
        consent: true,
        locale: "en",
      });
    }
  });

  it("sends the public call with the address typed when the session turns out to be over", async () => {
    const send = answers(true);
    const account = accountRefuses(401, "AUTH_TOKEN_INVALID");
    const outcome = await signUp(" Anna@Example.com", "en", send, {
      email: ACCOUNT,
      send: account,
    });
    expect(account).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      email: ACCOUNT,
      consent: true,
      locale: "en",
    });
    // What the public call answers is what the visitor is told.
    expect(outcome).toEqual({ kind: "already" });
  });

  it("says what the public call refuses after the session was over", async () => {
    const outcome = await signUp(ACCOUNT, "en", refuses(429, "RATE_LIMITED"), {
      email: ACCOUNT,
      send: accountRefuses(401, "AUTH_TOKEN_INVALID"),
    });
    expect(outcome).toEqual({ kind: "later" });
  });

  it("does not send an address that is none, signed in or not", async () => {
    const send = answers(false);
    const account = accountAnswers(false);
    const outcome = await signUp("anna@", "en", send, {
      email: ACCOUNT,
      send: account,
    });
    expect(outcome).toEqual({ kind: "invalid" });
    expect(send).not.toHaveBeenCalled();
    expect(account).not.toHaveBeenCalled();
  });

  it("answers the call of the account as the public call is answered", async () => {
    const through = (account: ReturnType<typeof accountAnswers>) =>
      signUp(ACCOUNT, "en", answers(false), { email: ACCOUNT, send: account });
    const cases: [
      ReturnType<typeof accountAnswers>,
      ReturnType<typeof answers>,
      NewsletterOutcome["kind"],
    ][] = [
      [accountAnswers(false), answers(false), "subscribed"],
      [accountAnswers(true), answers(true), "already"],
      [
        accountRefuses(400, "VALIDATION_FAILED"),
        refuses(400, "VALIDATION_FAILED"),
        "invalid",
      ],
      [
        accountRefuses(409, "NEWSLETTER_DISABLED"),
        refuses(409, "NEWSLETTER_DISABLED"),
        "off",
      ],
      [
        accountRefuses(429, "RATE_LIMITED"),
        refuses(429, "RATE_LIMITED"),
        "later",
      ],
      [
        accountRefuses(500, "INTERNAL_ERROR"),
        refuses(500, "INTERNAL_ERROR"),
        "error",
      ],
      [
        accountRefuses(0, "NETWORK_ERROR"),
        refuses(0, "NETWORK_ERROR"),
        "error",
      ],
    ];
    for (const [account, visitor, kind] of cases) {
      const signedIn = await through(account);
      const guest = await signUp("gita@example.com", "en", visitor);
      expect(signedIn.kind).toBe(kind);
      expect(guest.kind).toBe(kind);
      // The same sentence, where the outcome has one of its own.
      expect(said(signedIn)).toEqual(said(guest));
      expect(account).toHaveBeenCalledTimes(1);
    }
  });

  it("sends the public call when the API does not know the call of the account yet", async () => {
    const send = answers(false);
    const account = accountRefuses(404, "NOT_FOUND");
    const outcome = await signUp(ACCOUNT, "de", send, {
      email: ACCOUNT,
      send: account,
    });
    expect(account).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      email: ACCOUNT,
      consent: true,
      locale: "de",
    });
    expect(outcome).toEqual({ kind: "subscribed" });
  });

  it("falls back to the public call for nothing else", async () => {
    for (const [status, code] of [
      [400, "VALIDATION_FAILED"],
      [409, "NEWSLETTER_DISABLED"],
      [429, "RATE_LIMITED"],
      [403, "CUSTOMER_BLOCKED"],
      [500, "INTERNAL_ERROR"],
      [0, "NETWORK_ERROR"],
    ] as const) {
      const send = answers(false);
      await signUp(ACCOUNT, "en", send, {
        email: ACCOUNT,
        send: accountRefuses(status, code),
      });
      expect(send).not.toHaveBeenCalled();
    }
  });
});

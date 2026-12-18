import { describe, expect, it } from "vitest";
import { hasErrorCode } from "../src/lib/api/errors.ts";
import { startMockApi } from "./testing.ts";

// The newsletter sign-up for visitors (doc 29) through the shop's API
// client: an address is subscribed at once, an account's address switches
// the news of the account on, and the link of the emails unsubscribes both.

const mock = startMockApi();

/** What the mock recorded for an address, and the token of its link. */
async function recordOf(email: string) {
  const response = await fetch(
    `${mock.base()}/__mock/newsletter?email=${encodeURIComponent(email)}`,
  );
  return (await response.json()) as {
    subscriber: { email: string; locale: string; status: string } | null;
    unsubscribeToken: string;
  };
}

/** A request the shop's client would never send, as the bare call. */
const post = (body: unknown) =>
  fetch(`${mock.base()}/v1/store/newsletter`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

describe("the switch", () => {
  it("is on from the start, and the settings say so", async () => {
    const api = mock.guestApi();
    expect((await api.getSettings()).newsletter).toEqual({ enabled: true });
  });

  it("refuses a sign-up while it is off", async () => {
    await mock.control("newsletter", { enabled: false });
    const api = mock.guestApi();
    expect((await api.getSettings()).newsletter).toEqual({ enabled: false });
    const refused = await api
      .subscribeNewsletter({ email: "gita@example.com", consent: true })
      .catch((error: unknown) => error);
    expect(hasErrorCode(refused, "NEWSLETTER_DISABLED")).toBe(true);
    expect((await recordOf("gita@example.com")).subscriber).toBeNull();
  });
});

describe("a visitor signs up", () => {
  it("is subscribed at once, in the language of the call", async () => {
    const api = mock.guestApi();
    expect(
      await api.subscribeNewsletter({
        email: "gita@example.com",
        consent: true,
        locale: "de",
      }),
    ).toEqual({ subscribed: true, alreadySubscribed: false });
    expect((await recordOf("gita@example.com")).subscriber).toMatchObject({
      email: "gita@example.com",
      locale: "de",
      status: "subscribed",
    });
  });

  it("is told when the address was subscribed already, whatever its case", async () => {
    const api = mock.guestApi();
    await api.subscribeNewsletter({ email: "gita@example.com", consent: true });
    expect(
      await api.subscribeNewsletter({
        email: "  Gita@Example.com ",
        consent: true,
        locale: "de",
      }),
    ).toEqual({ subscribed: true, alreadySubscribed: true });
    // The first sign-up stays as it was.
    expect((await recordOf("gita@example.com")).subscriber?.locale).toBe("en");
  });

  it("takes the language of the request when the body names none", async () => {
    const api = mock.guestApi();
    await api.subscribeNewsletter(
      { email: "gita@example.com", consent: true },
      { locale: "de" },
    );
    expect((await recordOf("gita@example.com")).subscriber?.locale).toBe("de");
  });

  it("refuses what the API refuses", async () => {
    for (const [body, field] of [
      [{ email: "gita", consent: true }, "email"],
      [{ email: `${"a".repeat(250)}@example.com`, consent: true }, "email"],
      [{ email: "gita@example.com", consent: false }, "consent"],
      [{ email: "gita@example.com" }, "consent"],
      [{ email: "gita@example.com", consent: true, locale: "fr" }, "locale"],
      [{ email: "gita@example.com", consent: true, name: "Gita" }, "name"],
    ] as const) {
      const response = await post(body);
      expect(response.status).toBe(400);
      const answer = (await response.json()) as {
        error: { code: string; details: { field: string }[] };
      };
      expect(answer.error.code).toBe("VALIDATION_FAILED");
      expect(answer.error.details.map((detail) => detail.field)).toContain(
        field,
      );
    }
    expect((await recordOf("gita@example.com")).subscriber).toBeNull();
  });
});

describe("the address of an account", () => {
  it("switches the news of the account on and gets no record", async () => {
    const { api } = await mock.signIn("anna@example.com");
    expect((await api.getMe()).customer.communication.marketingOptIn).toBe(
      false,
    );
    expect(
      await mock
        .guestApi()
        .subscribeNewsletter({ email: "anna@example.com", consent: true }),
    ).toEqual({ subscribed: true, alreadySubscribed: false });
    expect((await api.getMe()).customer.communication.marketingOptIn).toBe(
      true,
    );
    expect((await recordOf("anna@example.com")).subscriber).toBeNull();
    // The same field for the signed-in customer: the news were on already.
    expect(
      await api.subscribeNewsletter({
        email: "anna@example.com",
        consent: true,
      }),
    ).toEqual({ subscribed: true, alreadySubscribed: true });
  });
});

describe("the unsubscribe link", () => {
  it("unsubscribes an address without an account, and it can sign up again", async () => {
    const api = mock.guestApi();
    await api.subscribeNewsletter({ email: "gita@example.com", consent: true });
    const { unsubscribeToken } = await recordOf("gita@example.com");
    // As long as the API's, and marked as the link of an address.
    expect(unsubscribeToken.startsWith("n.")).toBe(true);
    expect(unsubscribeToken.length).toBeGreaterThan(100);

    expect(await api.unsubscribe(unsubscribeToken)).toEqual({
      email: "gita@example.com",
      marketingOptIn: false,
    });
    expect((await recordOf("gita@example.com")).subscriber?.status).toBe(
      "unsubscribed",
    );
    // Using the link twice changes nothing.
    expect(await api.unsubscribe(unsubscribeToken)).toEqual({
      email: "gita@example.com",
      marketingOptIn: false,
    });

    expect(
      await api.subscribeNewsletter({
        email: "gita@example.com",
        consent: true,
        locale: "de",
      }),
    ).toEqual({ subscribed: true, alreadySubscribed: false });
    expect((await recordOf("gita@example.com")).subscriber).toMatchObject({
      locale: "de",
      status: "subscribed",
    });
  });

  it("of an old email switches the news of the account off that the address got since", async () => {
    const { unsubscribeToken } = await recordOf("anna@example.com");
    const { api } = await mock.signIn("anna@example.com");
    await api.subscribeNewsletter({ email: "anna@example.com", consent: true });
    expect(await mock.guestApi().unsubscribe(unsubscribeToken)).toEqual({
      email: "anna@example.com",
      marketingOptIn: false,
    });
    expect((await api.getMe()).customer.communication.marketingOptIn).toBe(
      false,
    );
  });

  it("refuses a link that is not genuine", async () => {
    const api = mock.guestApi();
    await api.subscribeNewsletter({ email: "gita@example.com", consent: true });
    const { unsubscribeToken } = await recordOf("gita@example.com");
    for (const token of [
      `${unsubscribeToken}x`,
      "n.not-a-token",
      (await recordOf("nobody@example.com")).unsubscribeToken,
    ]) {
      const refused = await api
        .unsubscribe(token)
        .catch((error: unknown) => error);
      expect(hasErrorCode(refused, "CUSTOMER_NOT_FOUND")).toBe(true);
    }
    expect((await recordOf("gita@example.com")).subscriber?.status).toBe(
      "subscribed",
    );
  });
});

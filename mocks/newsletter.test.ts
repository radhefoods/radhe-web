import { describe, expect, it } from "vitest";
import { signUp } from "../src/features/newsletter/sign-up.ts";
import { hasErrorCode } from "../src/lib/api/errors.ts";
import type { StoreApi } from "../src/lib/api/store-api.ts";
import { startMockApi } from "./testing.ts";

// The newsletter sign-up for visitors (doc 29) through the shop's API
// client: an address is subscribed at once, an account's address switches
// the news of the account on, and the link of the emails unsubscribes both.
// A signed-in customer has a call of their own, which records the yes as
// given signed in even after the access cookie ran out.

const mock = startMockApi();

/** What the mock recorded for an address, and the token of its link. */
async function recordOf(email: string) {
  const response = await fetch(
    `${mock.base()}/__mock/newsletter?email=${encodeURIComponent(email)}`,
  );
  return (await response.json()) as {
    subscriber: { email: string; locale: string; status: string } | null;
    account: {
      marketingOptIn: boolean;
      consent: { source: "footer" | "profile"; signedIn: boolean } | null;
    } | null;
    unsubscribeToken: string;
  };
}

/** One press of "Subscribe" by a signed-in customer, as the band sends it. */
const press = (api: StoreApi, typed: string, account: string) =>
  signUp(typed, "en", (input) => api.subscribeNewsletter(input), {
    email: account,
    send: (input) => api.subscribeAccountNewsletter(input),
  });

/** The access cookie ran out; the refresh cookie is still there. */
function expireAccess(jar: { name: string }[]) {
  jar.splice(
    jar.findIndex((cookie) => cookie.name === "rf_customer_access"),
    1,
  );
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

describe("the call of the signed-in customer", () => {
  it("switches the news of the account on, and says when they were on already", async () => {
    const { api } = await mock.signIn("anna@example.com");
    expect(await api.subscribeAccountNewsletter({ consent: true })).toEqual({
      subscribed: true,
      alreadySubscribed: false,
    });
    expect((await api.getMe()).customer.communication.marketingOptIn).toBe(
      true,
    );
    expect(await recordOf("anna@example.com")).toMatchObject({
      subscriber: null,
      account: {
        marketingOptIn: true,
        consent: { source: "footer", signedIn: true },
      },
    });
    expect(await api.subscribeAccountNewsletter({ consent: true })).toEqual({
      subscribed: true,
      alreadySubscribed: true,
    });
  });

  it("needs the session", async () => {
    const refused = await mock
      .guestApi()
      .subscribeAccountNewsletter({ consent: true })
      .catch((error: unknown) => error);
    expect(hasErrorCode(refused, "AUTH_TOKEN_INVALID")).toBe(true);
  });

  it("renews a session that ran out and is recorded as given signed in", async () => {
    const { api, jar } = await mock.signIn("anna@example.com");
    expireAccess(jar);
    expect(await api.subscribeAccountNewsletter({ consent: true })).toEqual({
      subscribed: true,
      alreadySubscribed: false,
    });
    expect(jar.some((cookie) => cookie.name === "rf_customer_access")).toBe(
      true,
    );
    expect((await recordOf("anna@example.com")).account?.consent).toEqual({
      source: "footer",
      signedIn: true,
    });
  });

  it("is why the footer does not send the public call: that one records a guest once the access cookie ran out", async () => {
    const { api, jar } = await mock.signIn("anna@example.com");
    expireAccess(jar);
    await api.subscribeNewsletter({ email: "anna@example.com", consent: true });
    expect((await recordOf("anna@example.com")).account?.consent).toEqual({
      source: "footer",
      signedIn: false,
    });
    // The public call renewed nothing.
    expect(jar.some((cookie) => cookie.name === "rf_customer_access")).toBe(
      false,
    );
  });

  it("refuses what the API refuses", async () => {
    const { jar } = await mock.signIn("anna@example.com");
    const cookie = jar.map((c) => `${c.name}=${c.value}`).join("; ");
    for (const [body, field] of [
      [{ consent: false }, "consent"],
      [{}, "consent"],
      [{ consent: true, email: "gita@example.com" }, "email"],
      [{ consent: true, locale: "de" }, "locale"],
    ] as const) {
      const response = await fetch(`${mock.base()}/v1/store/me/newsletter`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(400);
      const answer = (await response.json()) as {
        error: { code: string; details: { field: string }[] };
      };
      expect(answer.error.code).toBe("VALIDATION_FAILED");
      expect(answer.error.details.map((detail) => detail.field)).toContain(
        field,
      );
    }
    expect((await recordOf("anna@example.com")).account).toMatchObject({
      marketingOptIn: false,
      consent: null,
    });
  });

  it("is refused while the shop takes no sign-ups", async () => {
    const { api } = await mock.signIn("anna@example.com");
    await mock.control("newsletter", { enabled: false });
    const refused = await api
      .subscribeAccountNewsletter({ consent: true })
      .catch((error: unknown) => error);
    expect(hasErrorCode(refused, "NEWSLETTER_DISABLED")).toBe(true);
    expect((await api.getMe()).customer.communication.marketingOptIn).toBe(
      false,
    );
  });
});

describe("how a yes is recorded", () => {
  it("as a guest's: the address of an account typed without its session", async () => {
    await mock.signIn("anna@example.com");
    await mock
      .guestApi()
      .subscribeNewsletter({ email: "anna@example.com", consent: true });
    expect((await recordOf("anna@example.com")).account?.consent).toEqual({
      source: "footer",
      signedIn: false,
    });
  });

  it("as a guest's: the address of another account, typed by a signed-in customer", async () => {
    await mock.signIn("anna@example.com");
    const { api } = await mock.signIn("gita@example.com");
    await api.subscribeNewsletter({ email: "anna@example.com", consent: true });
    expect((await recordOf("anna@example.com")).account?.consent).toEqual({
      source: "footer",
      signedIn: false,
    });
    expect((await recordOf("gita@example.com")).account).toMatchObject({
      marketingOptIn: false,
      consent: null,
    });
  });

  it("as given signed in: the switch of the profile", async () => {
    const { api } = await mock.signIn("anna@example.com");
    await api.updateCommunication({ marketingOptIn: true });
    expect((await recordOf("anna@example.com")).account?.consent).toEqual({
      source: "profile",
      signedIn: true,
    });
  });

  it("keeps the first record of a yes in force, and replaces it with the next yes after a no", async () => {
    const { api } = await mock.signIn("anna@example.com");
    await mock
      .guestApi()
      .subscribeNewsletter({ email: "anna@example.com", consent: true });
    await api.subscribeAccountNewsletter({ consent: true });
    expect((await recordOf("anna@example.com")).account?.consent).toEqual({
      source: "footer",
      signedIn: false,
    });
    await api.updateCommunication({ marketingOptIn: false });
    await api.subscribeAccountNewsletter({ consent: true });
    expect((await recordOf("anna@example.com")).account?.consent).toEqual({
      source: "footer",
      signedIn: true,
    });
  });

  it("is not answered by the calls of the shop", async () => {
    const { api } = await mock.signIn("anna@example.com");
    await api.subscribeAccountNewsletter({ consent: true });
    const { customer } = await api.getMe();
    expect(JSON.stringify(customer)).not.toMatch(/marketingConsent|signedIn/);
  });
});

describe("one press of Subscribe by a signed-in customer", () => {
  it("with the address of the account goes through the call of the account", async () => {
    const { api, jar } = await mock.signIn("anna@example.com");
    expireAccess(jar);
    expect(await press(api, " Anna@Example.com ", "anna@example.com")).toEqual({
      kind: "subscribed",
    });
    expect((await recordOf("anna@example.com")).account).toEqual({
      marketingOptIn: true,
      consent: { source: "footer", signedIn: true },
    });
    expect(await press(api, "anna@example.com", "anna@example.com")).toEqual({
      kind: "already",
    });
  });

  it("with any other address subscribes that address, and leaves the account alone", async () => {
    const { api } = await mock.signIn("anna@example.com");
    expect(await press(api, "gita@example.com", "anna@example.com")).toEqual({
      kind: "subscribed",
    });
    expect(await recordOf("gita@example.com")).toMatchObject({
      subscriber: { email: "gita@example.com", status: "subscribed" },
      account: null,
    });
    expect((await recordOf("anna@example.com")).account).toMatchObject({
      marketingOptIn: false,
      consent: null,
    });
  });

  it("is a guest's once the session is over: the public call follows, with the address typed", async () => {
    const { api, jar, transport } = await mock.signIn("anna@example.com");
    // Neither cookie is left: the refresh is refused.
    jar.length = 0;
    let ended = false;
    transport.onSessionEnded(() => {
      ended = true;
    });
    expect(await press(api, "anna@example.com", "anna@example.com")).toEqual({
      kind: "subscribed",
    });
    expect(ended).toBe(true);
    expect((await recordOf("anna@example.com")).account).toEqual({
      marketingOptIn: true,
      consent: { source: "footer", signedIn: false },
    });
  });

  it("is told the same when the shop takes no sign-ups", async () => {
    const { api } = await mock.signIn("anna@example.com");
    await mock.control("newsletter", { enabled: false });
    expect(await press(api, "anna@example.com", "anna@example.com")).toEqual({
      kind: "off",
    });
    expect(await press(api, "gita@example.com", "anna@example.com")).toEqual({
      kind: "off",
    });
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

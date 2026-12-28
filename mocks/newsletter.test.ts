import { describe, expect, it } from "vitest";
import { signUp } from "../src/features/newsletter/sign-up.ts";
import { hasErrorCode } from "../src/lib/api/errors.ts";
import type { StoreApi } from "../src/lib/api/store-api.ts";
import type { AddressInput } from "../src/lib/api/types.ts";
import { consentVersions } from "../src/lib/checkout/order-attempt.ts";
import { SKU } from "./data/catalogue.ts";
import { startMockApi } from "./testing.ts";

// The newsletter sign-up (doc 29) through the shop's API client. Since
// 2026-12-28 a yes counts at once, in every place: the answer is the same
// for every visitor, whatever the address, and there is no confirmation
// link any more. The page behind such a link stays for the emails of
// 2026-12-26 to 2026-12-28, whose requests still wait. A signed-in
// customer has a call of their own, which records the yes as given
// signed in even after the access cookie ran out. The link of the news
// emails unsubscribes both.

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
      consent: {
        source: "footer" | "profile" | "registration" | "checkout";
        signedIn: boolean;
      } | null;
    } | null;
    unsubscribeToken: string;
    confirmToken: string;
    accountRequest: boolean;
  };
}

/** What every visitor is answered, whatever the address. */
const SUBSCRIBED = {
  subscribed: true,
  alreadySubscribed: false,
  confirmationRequired: false,
};

/** A request of 2026-12-26 to 2026-12-28 that still waits for its link. */
const waiting = (email: string, locale?: "en" | "de") =>
  mock.control("newsletter/pending", { email, locale });

/** The link of the confirmation email of an address, used. */
const confirm = async (email: string) =>
  mock.guestApi().confirmNewsletter((await recordOf(email)).confirmToken);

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
    ).toEqual(SUBSCRIBED);
    expect((await recordOf("gita@example.com")).subscriber).toMatchObject({
      email: "gita@example.com",
      locale: "de",
      status: "subscribed",
    });
  });

  it("is told the same when the address is subscribed already, whatever its case", async () => {
    const api = mock.guestApi();
    await api.subscribeNewsletter({ email: "gita@example.com", consent: true });
    expect(
      await api.subscribeNewsletter({
        email: "  Gita@Example.com ",
        consent: true,
        locale: "de",
      }),
    ).toEqual(SUBSCRIBED);
    // The subscription stays as it was.
    expect((await recordOf("gita@example.com")).subscriber).toMatchObject({
      locale: "en",
      status: "subscribed",
    });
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

describe("the link of a confirmation email of 2026-12-26 to 2026-12-28", () => {
  it("subscribes a request that still waits, and using it twice says the same", async () => {
    await waiting("gita@example.com", "de");
    expect((await recordOf("gita@example.com")).subscriber).toMatchObject({
      locale: "de",
      status: "pending",
    });
    const done = { subscribed: true, email: "gi***@example.com" };
    expect(await confirm("gita@example.com")).toEqual(done);
    expect((await recordOf("gita@example.com")).subscriber?.status).toBe(
      "subscribed",
    );
    expect(await confirm("gita@example.com")).toEqual(done);
  });

  it("is not needed by an address that signs up again: it is subscribed at once", async () => {
    await waiting("gita@example.com");
    expect(
      await mock
        .guestApi()
        .subscribeNewsletter({ email: "gita@example.com", consent: true }),
    ).toEqual(SUBSCRIBED);
    expect((await recordOf("gita@example.com")).subscriber?.status).toBe(
      "subscribed",
    );
  });

  it("switches the news of an account on whose address waited", async () => {
    const { api } = await mock.signIn("anna@example.com");
    await waiting("anna@example.com");
    expect(await recordOf("anna@example.com")).toMatchObject({
      subscriber: null,
      accountRequest: true,
    });
    expect(await confirm("anna@example.com")).toEqual({
      subscribed: true,
      email: "an***@example.com",
    });
    expect((await api.getMe()).customer.communication.marketingOptIn).toBe(
      true,
    );
    expect(await recordOf("anna@example.com")).toMatchObject({
      subscriber: null,
      accountRequest: false,
      account: { consent: { source: "footer", signedIn: false } },
    });
  });

  it("refuses a link that is not genuine, or whose request is gone", async () => {
    const api = mock.guestApi();
    await waiting("gita@example.com");
    const { confirmToken, unsubscribeToken } =
      await recordOf("gita@example.com");
    for (const token of [
      `${confirmToken}x`,
      "c.not-a-token-of-the-shop",
      // An address nobody asked for.
      (await recordOf("nobody@example.com")).confirmToken,
    ]) {
      const refused = await api
        .confirmNewsletter(token)
        .catch((error: unknown) => error);
      expect(hasErrorCode(refused, "NEWSLETTER_TOKEN_INVALID")).toBe(true);
    }
    expect((await recordOf("gita@example.com")).subscriber?.status).toBe(
      "pending",
    );
    // A no deletes the request that waits: its link is gone with it.
    await api.unsubscribe(unsubscribeToken);
    expect((await recordOf("gita@example.com")).subscriber).toBeNull();
    const gone = await api
      .confirmNewsletter(confirmToken)
      .catch((error: unknown) => error);
    expect(hasErrorCode(gone, "NEWSLETTER_TOKEN_INVALID")).toBe(true);
  });

  it("refuses a token that is too short to be one", async () => {
    const response = await fetch(`${mock.base()}/v1/store/newsletter/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "short" }),
    });
    expect(response.status).toBe(400);
  });
});

describe("the address of an account", () => {
  it("typed without its session switches the news of the account on at once", async () => {
    const { api } = await mock.signIn("anna@example.com");
    expect((await api.getMe()).customer.communication.marketingOptIn).toBe(
      false,
    );
    expect(
      await mock
        .guestApi()
        .subscribeNewsletter({ email: "anna@example.com", consent: true }),
    ).toEqual(SUBSCRIBED);
    // The account is switched on, and the address gets no record of its own.
    expect((await api.getMe()).customer.communication.marketingOptIn).toBe(
      true,
    );
    expect(await recordOf("anna@example.com")).toMatchObject({
      subscriber: null,
      accountRequest: false,
    });
  });

  it("typed with its session says when the news were on already, and to nobody else", async () => {
    const { api } = await mock.signIn("anna@example.com");
    expect(
      await api.subscribeNewsletter({
        email: "anna@example.com",
        consent: true,
      }),
    ).toEqual({
      subscribed: true,
      alreadySubscribed: false,
      confirmationRequired: false,
    });
    expect(
      await api.subscribeNewsletter({
        email: "anna@example.com",
        consent: true,
      }),
    ).toEqual({
      subscribed: true,
      alreadySubscribed: true,
      confirmationRequired: false,
    });
    // Somebody else who types the address learns nothing from the answer.
    expect(
      await mock
        .guestApi()
        .subscribeNewsletter({ email: "anna@example.com", consent: true }),
    ).toEqual(SUBSCRIBED);
    expect((await recordOf("anna@example.com")).accountRequest).toBe(false);
  });

  it("of a blocked account gets nothing, and the answer is the same", async () => {
    await mock.signIn("anna@example.com");
    await mock.control("customer", {
      email: "anna@example.com",
      blocked: true,
    });
    expect(
      await mock
        .guestApi()
        .subscribeNewsletter({ email: "anna@example.com", consent: true }),
    ).toEqual(SUBSCRIBED);
    expect((await recordOf("anna@example.com")).account).toMatchObject({
      marketingOptIn: false,
      consent: null,
    });
  });
});

describe("the call of the signed-in customer", () => {
  it("switches the news of the account on, and says when they were on already", async () => {
    const { api } = await mock.signIn("anna@example.com");
    expect(await api.subscribeAccountNewsletter({ consent: true })).toEqual({
      subscribed: true,
      alreadySubscribed: false,
      confirmationRequired: false,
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
      confirmationRequired: false,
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
      confirmationRequired: false,
    });
    expect(jar.some((cookie) => cookie.name === "rf_customer_access")).toBe(
      true,
    );
    expect((await recordOf("anna@example.com")).account?.consent).toEqual({
      source: "footer",
      signedIn: true,
    });
  });

  it("is why the footer does not send the public call: that one keeps the yes as a guest's once the access cookie ran out", async () => {
    const { api, jar } = await mock.signIn("anna@example.com");
    expireAccess(jar);
    expect(
      await api.subscribeNewsletter({
        email: "anna@example.com",
        consent: true,
      }),
    ).toEqual(SUBSCRIBED);
    expect(await recordOf("anna@example.com")).toMatchObject({
      account: {
        marketingOptIn: true,
        consent: { source: "footer", signedIn: false },
      },
      accountRequest: false,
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
    expect(
      await api.subscribeNewsletter({
        email: "anna@example.com",
        consent: true,
      }),
    ).toEqual(SUBSCRIBED);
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
    // The news of the account are on, by a yes kept as a guest's.
    expect(await recordOf("anna@example.com")).toMatchObject({
      account: {
        marketingOptIn: true,
        consent: { source: "footer", signedIn: false },
      },
      accountRequest: false,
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
    ).toEqual(SUBSCRIBED);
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

describe("the box for news at the checkout", () => {
  const home: AddressInput = {
    firstName: "Priya",
    lastName: "Shah",
    street: "Hauptstraße",
    houseNumber: "12",
    postalCode: "60311",
    city: "Frankfurt am Main",
  };

  /** A signed-in customer one press away from an order. */
  async function readyToOrder(email: string) {
    const client = await mock.signIn(email);
    const { items } = await client.api.createAddress(home);
    const bill = await client.api.setCartItem(SKU.chakkiAtta5kg, 1);
    const legal = await client.api.listLegal();
    return {
      api: client.api,
      input: {
        addressId: items[0].id,
        expectedTotal: bill.totals.total,
        consent: {
          accepted: true as const,
          versions: consentVersions(legal.items),
        },
      },
    };
  }

  /** A visitor one press away from a guest order. */
  async function guestInput(email: string) {
    const api = mock.guestApi();
    const items = [{ variantId: SKU.chakkiAtta5kg, quantity: 1 }];
    const bill = await api.previewCart(items);
    const legal = await api.listLegal();
    return {
      api,
      input: {
        email,
        items,
        address: home,
        expectedTotal: bill.totals.total,
        consent: {
          accepted: true as const,
          versions: consentVersions(legal.items),
        },
      },
    };
  }

  it("ticked by a customer: the news of the account are on with the order", async () => {
    const { api, input } = await readyToOrder("anna@example.com");
    const result = await api.checkout(
      { ...input, marketingOptIn: true },
      "news-attempt-0001",
    );
    expect(result.created).toBe(true);
    expect(result.newsletter).toEqual({
      subscribed: true,
      alreadySubscribed: false,
      confirmationRequired: false,
    });
    expect(await recordOf("anna@example.com")).toMatchObject({
      account: {
        marketingOptIn: true,
        consent: { source: "checkout", signedIn: true },
      },
    });
    // The same press again creates nothing and reads the box no more.
    const again = await api.checkout(
      { ...input, marketingOptIn: true },
      "news-attempt-0001",
    );
    expect(again.created).toBe(false);
    expect(again.newsletter).toBeNull();
  });

  it("not ticked: the order goes through and nothing is subscribed", async () => {
    const { api, input } = await readyToOrder("anna@example.com");
    const result = await api.checkout(input, "news-attempt-0002");
    expect(result.created).toBe(true);
    expect(result.newsletter).toBeNull();
    expect((await recordOf("anna@example.com")).account).toMatchObject({
      marketingOptIn: false,
      consent: null,
    });
  });

  it("ticked by a guest: the address of the order is subscribed at once", async () => {
    const { api, input } = await guestInput("gita@example.com");
    const result = await api.guestCheckout(
      { ...input, marketingOptIn: true },
      "news-attempt-0003",
    );
    expect(result.created).toBe(true);
    expect(result.newsletter).toEqual(SUBSCRIBED);
    expect((await recordOf("gita@example.com")).subscriber?.status).toBe(
      "subscribed",
    );
  });

  it("goes through while the shop takes no sign-ups: the box is read no more", async () => {
    await mock.control("newsletter", { enabled: false });
    const { api, input } = await guestInput("gita@example.com");
    const result = await api.guestCheckout(
      { ...input, marketingOptIn: true },
      "news-attempt-0004",
    );
    expect(result.created).toBe(true);
    expect(result.newsletter).toBeNull();
    expect((await recordOf("gita@example.com")).subscriber).toBeNull();
  });
});

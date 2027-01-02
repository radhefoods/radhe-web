// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/lib/api/errors.ts";
import { startMockApi } from "./testing.ts";

// The cookie banner (doc 33), the record of a visitor's cart (doc 34) and
// the start of the bill (doc 8.1, 9.2), as the mock answers them through
// the client the shop uses.

const mock = startMockApi();

const KEY = "5e0c2a0e-4b6b-4c53-9b0a-7d2f6a1c9e10";

async function recorded() {
  const response = await fetch(`${mock.base()}/__mock/consent`);
  return (await response.json()) as {
    version: number;
    decisions: { consentId: string; action: string; source: string }[];
    carts: {
      cartKey: string;
      items: { variantId: string; quantity: number }[];
      sends: number;
      customerId: string | null;
      orderNumber: string | null;
      source: Record<string, string> | null;
      checkoutViewed: boolean;
      previews: number;
    }[];
    visits: {
      customerId: string;
      source: Record<string, string> | null;
      checkoutViewed: boolean;
      calls: number;
    }[];
  };
}

async function someVariants(count: number) {
  const { items } = await mock.guestApi().listProducts({ limit: 20 });
  return items
    .filter((product) => product.ordering?.canOrder)
    .slice(0, count)
    .map((product) => product.variantId);
}

describe("GET /v1/store/cookie-consent", () => {
  it("answers the four kinds in order, the required one first", async () => {
    const settings = await mock.guestApi().getCookieConsent();
    expect(settings.enabled).toBe(true);
    expect(settings.version).toBe(1);
    expect(settings.renewAfterDays).toBe(180);
    expect(
      settings.categories.map(({ id, required }) => [id, required]),
    ).toEqual([
      ["required", true],
      ["personalization", false],
      ["marketing", false],
      ["analytics", false],
    ]);
    expect(settings.consent).toBeNull();
  });

  it("refuses a query field it does not list, a language too", async () => {
    const refused = await fetch(
      `${mock.base()}/v1/store/cookie-consent?locale=en`,
    );
    expect(refused.status).toBe(400);
    const { error } = (await refused.json()) as {
      error: { code: string; details: { field: string }[] };
    };
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.details[0]?.field).toBe("locale");
    // The shop sends the language as a header, and the id as the one field.
    const german = await mock.guestApi().getCookieConsent({ locale: "de" });
    expect(german.enabled).toBe(true);
  });

  it("leaves out a kind the admin switched off", async () => {
    await mock.control("cookie-consent", { kinds: ["analytics"] });
    const { categories, version } = await mock.guestApi().getCookieConsent();
    expect(categories.map(({ id }) => id)).toEqual(["required", "analytics"]);
    // Switching a kind off asks nobody again.
    expect(version).toBe(1);
  });

  it("raises the version when a kind is switched on, and when everybody is asked again", async () => {
    await mock.control("cookie-consent", { kinds: ["analytics"] });
    await mock.control("cookie-consent", { kinds: ["analytics", "marketing"] });
    expect((await mock.guestApi().getCookieConsent()).version).toBe(2);
    await mock.control("cookie-consent", { askAgain: true });
    expect((await mock.guestApi().getCookieConsent()).version).toBe(3);
  });
});

describe("POST /v1/store/cookie-consent", () => {
  it("gives an id with the first decision and keeps it afterwards", async () => {
    const api = mock.guestApi();
    const first = await api.recordCookieConsent({ action: "accept_all" });
    expect(first.consent.consentId).toMatch(/^[0-9a-f-]{36}$/);
    expect(first.consent.choices).toEqual({
      required: true,
      personalization: true,
      marketing: true,
      analytics: true,
    });
    expect(first.consent.valid).toBe(true);
    const second = await api.recordCookieConsent({
      consentId: first.consent.consentId,
      action: "decline_all",
      source: "preferences",
      locale: "de",
    });
    expect(second.consent.consentId).toBe(first.consent.consentId);
    expect(second.consent.choices).toEqual({
      required: true,
      personalization: false,
      marketing: false,
      analytics: false,
    });
    const { decisions } = await recorded();
    expect(decisions.map(({ action, source }) => [action, source])).toEqual([
      ["accept_all", "banner"],
      ["decline_all", "preferences"],
    ]);
  });

  it("keeps what is ticked with Save my choice; a kind left out is refused", async () => {
    const { consent } = await mock.guestApi().recordCookieConsent({
      action: "custom",
      choices: { analytics: true },
    });
    expect(consent.choices).toEqual({
      required: true,
      personalization: false,
      marketing: false,
      analytics: true,
    });
  });

  it("records the same decision once", async () => {
    const api = mock.guestApi();
    const { consent } = await api.recordCookieConsent({ action: "accept_all" });
    await api.recordCookieConsent({
      consentId: consent.consentId,
      action: "accept_all",
    });
    expect((await recorded()).decisions).toHaveLength(1);
  });

  it("refuses a choice for a kind that does not exist, the required one among them", async () => {
    const send = (choices: object) =>
      mock.guestApi().recordCookieConsent({
        action: "custom",
        choices: choices as { analytics?: boolean },
      });
    await expect(send({ required: false })).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_FAILED",
    });
    await expect(send({ social: true })).rejects.toBeInstanceOf(ApiError);
  });

  it("answers 409 while the banner is switched off", async () => {
    await mock.control("cookie-consent", { enabled: false });
    expect((await mock.guestApi().getCookieConsent()).enabled).toBe(false);
    await expect(
      mock.guestApi().recordCookieConsent({ action: "accept_all" }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("says that a choice for an older version must be asked again", async () => {
    const api = mock.guestApi();
    const { consent } = await api.recordCookieConsent({ action: "accept_all" });
    await mock.control("cookie-consent", { askAgain: true });
    // The shop compares in the browser and sends no id with the read; the
    // API answers the decision under an id all the same.
    const response = await fetch(
      `${mock.base()}/v1/store/cookie-consent?consentId=${consent.consentId}`,
    );
    const settings = (await response.json()) as {
      consent: { valid: boolean } | null;
    };
    expect(settings.consent?.valid).toBe(false);
  });
});

describe("POST /v1/store/cart/track", () => {
  it("records the cart only with a yes to analytics", async () => {
    const api = mock.guestApi();
    const [variantId] = await someVariants(1);
    const items = [{ variantId, quantity: 2 }];
    const declined = await api.recordCookieConsent({ action: "decline_all" });
    expect(
      await api.trackCart({
        cartKey: KEY,
        consentId: declined.consent.consentId,
        items,
      }),
    ).toEqual({ tracked: false });
    expect((await recorded()).carts).toEqual([]);

    const allowed = await api.recordCookieConsent({
      consentId: declined.consent.consentId,
      action: "custom",
      choices: { analytics: true },
    });
    expect(
      await api.trackCart({
        cartKey: KEY,
        consentId: allowed.consent.consentId,
        items,
      }),
    ).toEqual({ tracked: true });
    expect((await recorded()).carts).toMatchObject([
      { cartKey: KEY, items, sends: 1 },
    ]);
  });

  it("takes an emptied cart, and refuses an unknown choice", async () => {
    const api = mock.guestApi();
    const { consent } = await api.recordCookieConsent({ action: "accept_all" });
    expect(
      await api.trackCart({
        cartKey: KEY,
        consentId: consent.consentId,
        items: [],
      }),
    ).toEqual({ tracked: true });
    expect(
      await api.trackCart({
        cartKey: KEY,
        consentId: "0b7c1c0e-6f5a-4f0e-9d58-1f6d0f0f4a11",
        items: [],
      }),
    ).toEqual({ tracked: false });
  });

  it("records nothing while the module is switched off", async () => {
    const api = mock.guestApi();
    const { consent } = await api.recordCookieConsent({ action: "accept_all" });
    await mock.control("cookie-consent", { tracking: false });
    expect(
      await api.trackCart({
        cartKey: KEY,
        consentId: consent.consentId,
        items: [],
      }),
    ).toEqual({ tracked: false });
  });

  it("wants a UUID as the key of the cart", async () => {
    const api = mock.guestApi();
    const { consent } = await api.recordCookieConsent({ action: "accept_all" });
    await expect(
      api.trackCart({
        cartKey: "mine",
        consentId: consent.consentId,
        items: [],
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("hands the record to the customer at a sign-in, with cartKey on the merge", async () => {
    const guest = mock.guestApi();
    const [variantId] = await someVariants(1);
    const items = [{ variantId, quantity: 1 }];
    const { consent } = await guest.recordCookieConsent({
      action: "accept_all",
    });
    await guest.trackCart({
      cartKey: KEY,
      consentId: consent.consentId,
      items,
    });
    const { api, customer } = await mock.signIn("carts@example.com");
    const bill = await api.mergeCart(items, { cartKey: KEY });
    expect(bill.lines).toHaveLength(1);
    expect((await recorded()).carts[0].customerId).toBe(customer.id);
    // Without a key the merge is the merge of before.
    expect((await api.mergeCart(items)).lines).toHaveLength(1);
  });
});

describe("the visit of a cart (doc 34, since 2026-12-27)", () => {
  const SOURCE = {
    referrer: "https://www.google.de",
    utmSource: "newsletter",
    utmMedium: "email",
    utmCampaign: "diwali-2026",
  };

  it("keeps the first source a visitor's cart is told, and notes the checkout step", async () => {
    const api = mock.guestApi();
    const [variantId] = await someVariants(1);
    const items = [{ variantId, quantity: 1 }];
    const { consent } = await api.recordCookieConsent({ action: "accept_all" });
    const send = (visit?: Parameters<typeof api.trackCart>[0]["visit"]) =>
      api.trackCart({
        cartKey: KEY,
        consentId: consent.consentId,
        items,
        ...(visit && { visit }),
      });
    expect(await send(SOURCE)).toEqual({ tracked: true });
    expect((await recorded()).carts[0]).toMatchObject({
      source: SOURCE,
      checkoutViewed: false,
    });
    // Told again, with another source and the step: the first one counts.
    await send({ referrer: "", step: "checkout" });
    expect((await recorded()).carts[0]).toMatchObject({
      source: SOURCE,
      checkoutViewed: true,
      sends: 2,
    });
  });

  it("leaves the source unknown when nothing is said of it, and takes an empty referrer", async () => {
    const api = mock.guestApi();
    const { consent } = await api.recordCookieConsent({ action: "accept_all" });
    const body = { cartKey: KEY, consentId: consent.consentId, items: [] };
    await api.trackCart({ ...body, visit: { step: "checkout" } });
    expect((await recorded()).carts[0].source).toBeNull();
    await api.trackCart({ ...body, visit: { referrer: "" } });
    expect((await recorded()).carts[0].source).toEqual({ referrer: "" });
  });

  it("records no visit without a yes to analytics", async () => {
    const api = mock.guestApi();
    const { consent } = await api.recordCookieConsent({
      action: "decline_all",
    });
    expect(
      await api.trackCart({
        cartKey: KEY,
        consentId: consent.consentId,
        items: [],
        visit: { ...SOURCE, step: "checkout" },
      }),
    ).toEqual({ tracked: false });
    expect((await recorded()).carts).toEqual([]);
  });

  it("refuses another step and a field it does not know", async () => {
    const api = mock.guestApi();
    const { consent } = await api.recordCookieConsent({ action: "accept_all" });
    const body = { cartKey: KEY, consentId: consent.consentId, items: [] };
    await expect(
      api.trackCart({ ...body, visit: { step: "payment" as "checkout" } }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      api.trackCart({
        ...body,
        visit: { gclid: "abc" } as Parameters<typeof api.trackCart>[0]["visit"],
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("notes a preview with the key of the cart, and answers the same bill", async () => {
    const api = mock.guestApi();
    const [variantId] = await someVariants(1);
    const items = [{ variantId, quantity: 2 }];
    const { consent } = await api.recordCookieConsent({ action: "accept_all" });
    const plain = await api.previewCart(items);
    // A key without a record: the bill, and nothing else.
    expect(await api.previewCart(items, { cartKey: KEY })).toEqual(plain);
    expect((await recorded()).carts).toEqual([]);
    await api.trackCart({ cartKey: KEY, consentId: consent.consentId, items });
    expect(await api.previewCart(items, { cartKey: KEY })).toEqual(plain);
    expect((await recorded()).carts[0].previews).toBe(1);
    await expect(
      api.previewCart(items, { cartKey: "mine" }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("wants a sign-in for the customer's call", async () => {
    await expect(
      mock.guestApi().recordCartVisit({ step: "checkout" }),
    ).rejects.toMatchObject({ status: 401 });
  });

  it("answers recorded false while the customer has no cart", async () => {
    const { api } = await mock.signIn("visit-empty@example.com");
    expect(await api.recordCartVisit({ step: "checkout" })).toEqual({
      recorded: false,
    });
    expect((await recorded()).visits).toEqual([]);
  });

  it("keeps a customer's source only with a choice that allows analytics; the step either way", async () => {
    const [variantId] = await someVariants(1);
    const { api, customer } = await mock.signIn("visit@example.com");
    await api.setCartItem(variantId, 1);
    const declined = await api.recordCookieConsent({ action: "decline_all" });
    // Without an id, and with a choice that refuses: no source.
    expect(await api.recordCartVisit({ ...SOURCE })).toEqual({
      recorded: true,
    });
    await api.recordCartVisit({
      ...SOURCE,
      consentId: declined.consent.consentId,
    });
    expect((await recorded()).visits).toEqual([
      {
        customerId: customer.id,
        source: null,
        checkoutViewed: false,
        calls: 2,
      },
    ]);
    // The step needs no yes.
    await api.recordCartVisit({ step: "checkout" });
    expect((await recorded()).visits[0]).toMatchObject({
      source: null,
      checkoutViewed: true,
    });
    const allowed = await api.recordCookieConsent({
      consentId: declined.consent.consentId,
      action: "accept_all",
    });
    await api.recordCartVisit({
      ...SOURCE,
      consentId: allowed.consent.consentId,
    });
    await api.recordCartVisit({
      referrer: "",
      consentId: allowed.consent.consentId,
    });
    expect((await recorded()).visits[0]).toMatchObject({
      source: SOURCE,
      checkoutViewed: true,
      calls: 5,
    });
  });

  it("refuses another step of a customer, and an id that is none", async () => {
    const { api } = await mock.signIn("visit-bad@example.com");
    await expect(
      api.recordCartVisit({ step: "paid" as "checkout" }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      api.recordCartVisit({ consentId: "mine" }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("the start of the bill", () => {
  it("carries the goods at their regular prices and what reduced prices take off", async () => {
    const { items } = await mock.guestApi().listProducts({ limit: 100 });
    const reduced = items.find(
      (product) => product.pricing.onSale && product.ordering?.canOrder,
    );
    const regular = items.find(
      (product) => !product.pricing.onSale && product.ordering?.canOrder,
    );
    expect(reduced && regular).toBeTruthy();
    const bill = await mock.guestApi().previewCart([
      { variantId: reduced!.variantId, quantity: 2 },
      { variantId: regular!.variantId, quantity: 1 },
    ]);
    const saved = (reduced!.pricing.regularPrice - reduced!.pricing.price) * 2;
    expect(saved).toBeGreaterThan(0);
    expect(bill.totals.productDiscount).toBe(saved);
    expect(bill.totals.regularSubtotal).toBe(
      reduced!.pricing.regularPrice * 2 + regular!.pricing.regularPrice,
    );
    expect(bill.totals.regularSubtotal! - bill.totals.productDiscount!).toBe(
      bill.totals.subtotal,
    );
  });

  it("has no product discount when nothing is reduced", async () => {
    const { items } = await mock.guestApi().listProducts({ limit: 100 });
    const regular = items.find(
      (product) => !product.pricing.onSale && product.ordering?.canOrder,
    )!;
    const { totals } = await mock
      .guestApi()
      .previewCart([{ variantId: regular.variantId, quantity: 1 }]);
    expect(totals.productDiscount).toBe(0);
    expect(totals.regularSubtotal).toBe(totals.subtotal);
  });
});

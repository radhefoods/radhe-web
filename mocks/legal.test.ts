import { describe, expect, it } from "vitest";
import { hasErrorCode } from "../src/lib/api/errors.ts";
import type { AddressInput, LegalType } from "../src/lib/api/types.ts";
import { consentVersions } from "../src/lib/checkout/order-attempt.ts";
import { SKU } from "./data/catalogue.ts";
import { startMockApi } from "./testing.ts";

// The seven legal pages of the mock (doc 6, `doc/LEGAL_PAGES.md`),
// exercised through the shop's API client. All are published, as on the
// live shop since 2027-01-01; a test takes one back to try a page without
// a published text.

const mock = startMockApi();

const ALL: LegalType[] = [
  "imprint",
  "terms",
  "privacy",
  "withdrawal",
  "guarantee",
  "accessibility",
  "cookies",
];

const home: AddressInput = {
  firstName: "Priya",
  lastName: "Shah",
  street: "Hauptstraße",
  houseNumber: "12",
  postalCode: "60311",
  city: "Frankfurt am Main",
};

async function publishAll() {
  for (const type of ALL) {
    await mock.control("legal/publish", { type, published: true });
  }
}

describe("the list of legal pages", () => {
  it("holds the published pages only, in the order of the types", async () => {
    for (const type of ["imprint", "guarantee", "accessibility", "cookies"]) {
      await mock.control("legal/publish", { type, published: false });
    }
    const { items } = await mock.guestApi().listLegal({ locale: "de" });
    expect(items.map((page) => page.type)).toEqual([
      "terms",
      "privacy",
      "withdrawal",
    ]);
    expect(items[2]).toEqual({
      type: "withdrawal",
      version: 1,
      title: "Widerrufsbelehrung",
      publishedAt: "2026-11-11T08:30:00.000Z",
      slug: "widerruf",
      slugs: { en: "withdrawal", de: "widerruf" },
      requiresConsent: false,
    });
  });

  it("marks the terms and the privacy policy as the texts of the consent, with the cookie policy last", async () => {
    const { items } = await mock.guestApi().listLegal();
    expect(items.map((page) => page.type)).toEqual(ALL);
    expect(
      items.filter((page) => page.requiresConsent).map((page) => page.type),
    ).toEqual(["terms", "privacy"]);
  });
});

describe("one legal page", () => {
  it("is found by its type and by its address in either language", async () => {
    const api = mock.guestApi();
    for (const key of ["terms", "agb"] as LegalType[]) {
      const { document } = await api.getLegal(key, { locale: "de" });
      expect(document).toMatchObject({
        type: "terms",
        version: 3,
        title: "Allgemeine Geschäftsbedingungen",
        slug: "agb",
        slugs: { en: "terms", de: "agb" },
        requiresConsent: true,
        contentLanguage: "de",
        // Nobody wrote a title for search engines: the title of the text.
        seo: { title: "Allgemeine Geschäftsbedingungen", description: null },
      });
      expect(document.content).toContain("## 1. Geltungsbereich");
    }
  });

  it("answers a text that exists in one language for both, and says which it is", async () => {
    const { document } = await mock
      .guestApi()
      .getLegal("withdrawal", { locale: "en" });
    expect(document.title).toBe("Right of withdrawal");
    expect(document.contentLanguage).toBe("de");
    expect(document.content).toContain("## Widerrufsrecht");
    expect(document.seo).toEqual({
      title: "Withdrawal | Radhe Foods",
      // Written in German only.
      description: "So widerrufen Sie einen Kauf bei Radhe Foods.",
    });
  });

  it("does not exist while it is not published, nor under a key that names no page", async () => {
    const api = mock.guestApi();
    await mock.control("legal/publish", { type: "imprint", published: false });
    for (const key of ["imprint", "impressum", "returns"]) {
      const error = await api.getLegal(key as LegalType).catch((e) => e);
      expect(hasErrorCode(error, "LEGAL_DOCUMENT_NOT_FOUND"), key).toBe(true);
      expect(error.status).toBe(404);
    }
    await mock.control("legal/publish", { type: "imprint", published: true });
    const { document } = await api.getLegal("imprint", { locale: "de" });
    expect(document.title).toBe("Impressum");
  });

  it("does not exist for the two pages that were removed on 2027-01-01, by any of their keys", async () => {
    const api = mock.guestApi();
    for (const key of [
      "shipping",
      "versand",
      "refund",
      "refund-policy",
      "rueckerstattung",
    ]) {
      for (const version of [undefined, 1]) {
        const error = await api
          .getLegal(key as LegalType, { version })
          .catch((e) => e);
        expect(hasErrorCode(error, "LEGAL_DOCUMENT_NOT_FOUND"), key).toBe(true);
        expect(error.status).toBe(404);
      }
    }
    // Nor can one be published: the mock has no such page.
    const response = await fetch(`${mock.base()}/__mock/legal/publish`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "shipping", published: true }),
    });
    expect(response.ok).toBe(false);
    const { items } = await api.listLegal();
    expect(items.map((page) => page.type)).not.toContain("shipping");
    expect(items.map((page) => page.type)).not.toContain("refund");
  });
});

describe("an earlier version of a legal page", () => {
  it("is the current one without a number, and says so", async () => {
    const { document } = await mock.guestApi().getLegal("terms");
    expect(document).toMatchObject({
      version: 3,
      isCurrent: true,
      validUntil: null,
    });
    expect(document.validFrom).toBe(document.publishedAt);
  });

  it("is answered by its number, with the days it was in force", async () => {
    const api = mock.guestApi();
    const { document } = await api.getLegal("terms", { version: 2 });
    expect(document).toMatchObject({
      type: "terms",
      version: 2,
      isCurrent: false,
    });
    expect(Date.parse(document.validUntil!)).toBeGreaterThan(
      Date.parse(document.validFrom!),
    );
    // The number of the version that applies is the current page.
    expect(
      (await api.getLegal("terms", { version: 3 })).document,
    ).toMatchObject({ version: 3, isCurrent: true, validUntil: null });
  });

  it("does not exist for a number that was never published", async () => {
    const api = mock.guestApi();
    const missing = await api.getLegal("terms", { version: 4 }).catch((e) => e);
    expect(hasErrorCode(missing, "LEGAL_DOCUMENT_NOT_FOUND")).toBe(true);
    expect(missing.status).toBe(404);
    const response = await fetch(
      `${mock.base()}/v1/store/legal/terms?version=0`,
    );
    expect(response.status).toBe(400);
  });

  // The shop has no text of its own for any of them (since 2027-01-01):
  // this answer is a page that does not exist.
  it("answers `404 LEGAL_DOCUMENT_NOT_FOUND` for each page while it is not published", async () => {
    const api = mock.guestApi();
    for (const type of [
      "imprint",
      "withdrawal",
      "guarantee",
      "accessibility",
      "cookies",
    ] as const) {
      const { document } = await api.getLegal(type);
      expect(document).toMatchObject({ type, isCurrent: true });
      await mock.control("legal/publish", { type, published: false });
      const draft = await api.getLegal(type).catch((e) => e);
      expect(hasErrorCode(draft, "LEGAL_DOCUMENT_NOT_FOUND"), type).toBe(true);
      expect(draft.status, type).toBe(404);
    }
  });
});

describe("the cookie policy", () => {
  it("is a legal page like the others, in both languages, by its type and its address", async () => {
    const api = mock.guestApi();
    const english = (await api.getLegal("cookies", { locale: "en" })).document;
    expect(english).toMatchObject({
      type: "cookies",
      version: 2,
      title: "Cookie Policy",
      slug: "cookies",
      slugs: { en: "cookies", de: "cookies" },
      requiresConsent: false,
      isCurrent: true,
      validUntil: null,
      contentLanguage: "en",
    });
    expect(english.content).toContain("## What the shop stores");
    const german = (await api.getLegal("cookies", { locale: "de" })).document;
    expect(german).toMatchObject({
      title: "Cookie-Richtlinie",
      contentLanguage: "de",
    });
    expect(german.content).toContain("## Was der Shop speichert");
  });

  it("answers an earlier version by its number, and none that was never published", async () => {
    const api = mock.guestApi();
    const { document } = await api.getLegal("cookies", { version: 1 });
    expect(document).toMatchObject({ version: 1, isCurrent: false });
    expect(document.validUntil).not.toBeNull();
    const missing = await api
      .getLegal("cookies", { version: 3 })
      .catch((e) => e);
    expect(hasErrorCode(missing, "LEGAL_DOCUMENT_NOT_FOUND")).toBe(true);
  });

  it("is the last of the list, is never accepted, and is kept with an order", async () => {
    const client = await mock.signIn("cookies@example.com");
    const { items } = await client.api.listLegal();
    expect(items.at(-1)).toMatchObject({
      type: "cookies",
      requiresConsent: false,
    });
    const address = await client.api.createAddress(home);
    const bill = await client.api.setCartItem(SKU.chakkiAtta5kg, 1);
    const { order } = await client.api.checkout(
      {
        addressId: address.items[0].id,
        expectedTotal: bill.totals.total,
        consent: { accepted: true, versions: consentVersions(items) },
      },
      "legal-attempt-cookies",
    );
    expect(order.acceptedTerms.applicable).toContainEqual({
      type: "cookies",
      version: 2,
    });
  });
});

describe("the consent of the checkout", () => {
  async function readyToOrder(email: string) {
    const client = await mock.signIn(email);
    const { items } = await client.api.createAddress(home);
    const bill = await client.api.setCartItem(SKU.chakkiAtta5kg, 1);
    return {
      api: client.api,
      addressId: items[0].id,
      expectedTotal: bill.totals.total,
    };
  }

  it("takes the terms and the privacy policy when all seven pages are published", async () => {
    const { api, addressId, expectedTotal } =
      await readyToOrder("six@example.com");
    const legal = await api.listLegal();
    expect(legal.items).toHaveLength(7);
    const versions = consentVersions(legal.items);
    expect(versions).toEqual({ terms: 3, privacy: 2 });
    const result = await api.checkout(
      { addressId, expectedTotal, consent: { accepted: true, versions } },
      "legal-attempt-0001",
    );
    expect(result.created).toBe(true);
    expect(result.order.acceptedTerms.documents).toEqual([
      { type: "terms", version: 3 },
      { type: "privacy", version: 2 },
    ]);
  });

  it("refuses the key of a page that is not part of the consent", async () => {
    await publishAll();
    const { api, addressId, expectedTotal } =
      await readyToOrder("seven@example.com");
    const error = await api
      .checkout(
        {
          addressId,
          expectedTotal,
          consent: {
            accepted: true,
            versions: { terms: 3, privacy: 2, imprint: 1 },
          },
        },
        "legal-attempt-0002",
      )
      .catch((e) => e);
    expect(hasErrorCode(error, "VALIDATION_FAILED")).toBe(true);
  });

  it("is not interrupted by a new version of a page that only informs", async () => {
    const { api, addressId, expectedTotal } =
      await readyToOrder("eight@example.com");
    const versions = consentVersions((await api.listLegal()).items);
    await mock.control("legal/republish", { type: "withdrawal" });
    const result = await api.checkout(
      { addressId, expectedTotal, consent: { accepted: true, versions } },
      "legal-attempt-0003",
    );
    expect(result.created).toBe(true);
  });

  it("keeps the versions of the other pages that were in force with the order", async () => {
    const { api, addressId, expectedTotal } =
      await readyToOrder("nine@example.com");
    const versions = consentVersions((await api.listLegal()).items);
    const { order } = await api.checkout(
      { addressId, expectedTotal, consent: { accepted: true, versions } },
      "legal-attempt-0004",
    );
    const accepted = order.acceptedTerms.documents.map((d) => d.type);
    const applicable = order.acceptedTerms.applicable ?? [];
    expect(accepted.sort()).toEqual(["privacy", "terms"]);
    // Every other published page, none of them twice.
    expect(applicable.length).toBeGreaterThan(0);
    for (const { type, version } of applicable) {
      expect(accepted).not.toContain(type);
      // Each links to the text as it was on the day of the purchase.
      const { document } = await api.getLegal(type as LegalType, { version });
      expect(document.version).toBe(version);
    }
  });
});

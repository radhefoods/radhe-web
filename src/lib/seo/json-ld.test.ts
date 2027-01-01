import { describe, expect, it } from "vitest";
import { organizationJsonLd, webPageJsonLd, websiteJsonLd } from "./json-ld";

const SITE = "http://localhost:3001";

describe("the structured data of the home page", () => {
  it("names the site once, at the root of the domain, in both languages", () => {
    // Google takes the name it shows above a result from this block, and
    // asks for the home of the site, not the page of one language.
    for (const locale of ["en", "de"] as const) {
      expect(websiteJsonLd(locale)).toMatchObject({
        "@type": "WebSite",
        "@id": `${SITE}/#website`,
        // The name of today; the former one, which the address still
        // spells, as the other name of the same site (owner, 2026-12-25).
        name: "Radhe",
        alternateName: ["Radhe Foods", "RadheFoods"],
        url: `${SITE}/`,
        inLanguage: locale,
        publisher: { "@id": `${SITE}/#organization` },
      });
    }
  });

  it("searches in the language of the page", () => {
    const target = (locale: "en" | "de") =>
      (
        websiteJsonLd(locale).potentialAction as {
          target: { urlTemplate: string };
        }
      ).target.urlTemplate;
    expect(target("en")).toBe(`${SITE}/en/products?q={search_term_string}`);
    expect(target("de")).toBe(`${SITE}/de/produkte?q={search_term_string}`);
  });

  it("names the organisation with its logo", () => {
    expect(organizationJsonLd("Indian groceries")).toMatchObject({
      "@type": "Organization",
      "@id": `${SITE}/#organization`,
      name: "Radhe",
      alternateName: ["Radhe Foods", "RadheFoods"],
      url: `${SITE}/`,
      logo: `${SITE}/brand/radhe-logo-480.webp`,
      description: "Indian groceries",
    });
  });

  // The home page, since 2027-01-01: the address of the settings, which
  // the imprint names too, and no address of a variable of the host.
  it("carries the email address it is given, and none when the settings state none", () => {
    expect(
      organizationJsonLd("Indian groceries", "support@radhefoods.de"),
    ).toMatchObject({ email: "support@radhefoods.de" });
    expect(organizationJsonLd("Indian groceries")).not.toHaveProperty("email");
    expect(organizationJsonLd("Indian groceries", null)).not.toHaveProperty(
      "email",
    );
    expect(
      JSON.stringify(organizationJsonLd("Indian groceries")),
    ).not.toContain("hello@");
  });
});

describe("the structured data of a legal page", () => {
  it("names the page, the language of its text and its last change", () => {
    expect(
      webPageJsonLd({
        url: `${SITE}/en/legal/withdrawal`,
        name: "Right of withdrawal",
        description: "How to withdraw.",
        // A German text on the English page.
        language: "de",
        modified: "2026-11-11T09:00:00.000Z",
      }),
    ).toMatchObject({
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": `${SITE}/en/legal/withdrawal#webpage`,
      url: `${SITE}/en/legal/withdrawal`,
      name: "Right of withdrawal",
      description: "How to withdraw.",
      inLanguage: "de",
      dateModified: "2026-11-11T09:00:00.000Z",
      // A legal page keeps the name of the business (owner, 2026-12-25).
      isPartOf: {
        "@type": "WebSite",
        "@id": `${SITE}/#website`,
        name: "Radhe Foods",
      },
      publisher: { "@type": "Organization", name: "Radhe Foods" },
    });
  });

  it("leaves out what it does not know", () => {
    const block = webPageJsonLd({
      url: `${SITE}/de/rechtliches/agb`,
      name: "AGB",
      language: "de",
    });
    expect(block).not.toHaveProperty("description");
    expect(block).not.toHaveProperty("dateModified");
  });
});

import { createTranslator } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import { ApiError } from "@/lib/api/errors";
import type { LegalDocument, LegalType } from "@/lib/api/types";
import { formatDate } from "@/lib/format/dates";
import { LegalDocumentPage, legalMetadata } from "./legal-document-page";

// A legal page shows the text the admin published, and nothing else
// (owner, 2027-01-01): the shop holds no legal text of its own. Until
// that day five pages showed a file of the shop while nothing was
// published, and the cookie page was such a file always. Now the cookie
// policy is read from the API like the other six, a page without a
// published text answers "not found", and a failed request stays the
// error page.

type Locale = "en" | "de";

const state = vi.hoisted(() => ({
  locale: "en" as "en" | "de",
  /** What the API answers, by type: a text per language, or an error. */
  answer: (() => {
    throw new Error("no answer set");
  }) as (type: string, locale: "en" | "de", version?: number) => unknown,
  asked: [] as { type: string; locale: string; version?: number }[],
}));

vi.mock("@/lib/api/server", () => ({
  REVALIDATE: { legal: 300 },
  TAGS: { legal: "legal" },
  leaveToFirstVisitWhileBuilding: async () => {},
  serverApi: {
    getLegal: async (
      type: string,
      options: { locale: "en" | "de"; version?: number },
    ) => {
      state.asked.push({
        type,
        locale: options.locale,
        ...(options.version !== undefined && { version: options.version }),
      });
      return { document: state.answer(type, options.locale, options.version) };
    },
  },
}));

vi.mock("next-intl/server", () => ({
  getTranslations: async (
    input: string | { locale: "en" | "de"; namespace: string },
  ) => {
    const locale = typeof input === "string" ? state.locale : input.locale;
    return createTranslator({
      locale,
      messages: (locale === "en" ? en : de) as typeof en,
      namespace: (typeof input === "string"
        ? input
        : input.namespace) as "legal",
    });
  },
}));

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

vi.mock("@/i18n/navigation", async (original) => ({
  ...(await original<typeof import("@/i18n/navigation")>()),
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const notFoundError = () =>
  new ApiError({
    status: 404,
    code: "LEGAL_DOCUMENT_NOT_FOUND",
    message: "No published version.",
  });

/** The cookie policy as the API answers it, in its second version. */
function cookies(locale: Locale, version?: number): LegalDocument {
  const shown = version ?? 2;
  if (shown < 1 || shown > 2) throw notFoundError();
  const current = shown === 2;
  return {
    type: "cookies",
    version: shown,
    title: locale === "en" ? "Cookie Policy" : "Cookie-Richtlinie",
    publishedAt: current ? V2 : V1,
    slug: "cookies",
    slugs: { en: "cookies", de: "cookies" },
    requiresConsent: false,
    isCurrent: current,
    validFrom: current ? V2 : V1,
    validUntil: current ? null : V2,
    content:
      locale === "en"
        ? "## What the shop stores\n\nThe text of the panel, in English."
        : "## Was der Shop speichert\n\nDer Text aus dem Adminbereich.",
    contentLanguage: locale,
    seo: { title: null, description: null },
  } as unknown as LegalDocument;
}

async function page(
  type: LegalType,
  locale: Locale = "en",
  version: number | null = null,
): Promise<string> {
  state.locale = locale;
  return renderToStaticMarkup(
    await LegalDocumentPage({ type, locale, version }),
  );
}

const V1 = "2026-12-30T18:22:29.000Z";
const V2 = "2026-12-31T18:22:29.000Z";

/** A text of the page with its values filled in. */
const filled = (text: string, values: Record<string, string>) =>
  Object.entries(values).reduce(
    (all, [name, value]) => all.replace(`{${name}}`, value),
    text,
  );

const words = (html: string) =>
  html
    .replace(/<script[^>]*>.*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

beforeEach(() => {
  state.asked = [];
  state.answer = (type, locale, version) => {
    if (type === "cookies") return cookies(locale, version);
    throw notFoundError();
  };
});

describe("the cookie page", () => {
  it("shows the text of the API in English: title, day of the last change, text", async () => {
    const html = await page("cookies", "en");
    expect(state.asked).toEqual([{ type: "cookies", locale: "en" }]);
    expect(html).toMatch(/<h1[^>]*>Cookie Policy<\/h1>/);
    expect(words(html)).toContain(
      filled(en.legal.published, { date: formatDate(V2, "en") }),
    );
    expect(formatDate(V2, "en")).toContain("2026");
    expect(html).toMatch(/<h2[^>]*>What the shop stores<\/h2>/);
    expect(words(html)).toContain("The text of the panel, in English.");
    // The current text carries no notice of an earlier version.
    expect(html).not.toContain(en.legal.toCurrent);
  });

  it("shows it in German", async () => {
    const html = await page("cookies", "de");
    expect(state.asked).toEqual([{ type: "cookies", locale: "de" }]);
    expect(html).toMatch(/<h1[^>]*>Cookie-Richtlinie<\/h1>/);
    expect(words(html)).toContain(
      filled(de.legal.published, { date: formatDate(V2, "de") }),
    );
    expect(html).toMatch(/<h2[^>]*>Was der Shop speichert<\/h2>/);
  });

  it("shows an earlier version with the notice and the link to the current text", async () => {
    const html = await page("cookies", "en", 1);
    expect(state.asked).toEqual([
      { type: "cookies", locale: "en", version: 1 },
    ]);
    expect(words(html)).toContain(
      filled(en.legal.published, { date: formatDate(V1, "en") }),
    );
    expect(words(html)).toContain(
      filled(en.legal.oldVersion, {
        from: formatDate(V1, "en"),
        to: formatDate(V2, "en"),
      }),
    );
    expect(html).toMatch(
      new RegExp(`<a href="/legal/cookies"[^>]*>${en.legal.toCurrent}</a>`),
    );

    const german = await page("cookies", "de", 1);
    expect(words(german)).toContain(
      filled(de.legal.oldVersion, {
        from: formatDate(V1, "de"),
        to: formatDate(V2, "de"),
      }),
    );
  });

  it("is not found under a number that was never published", async () => {
    await expect(page("cookies", "en", 3)).rejects.toThrow("NOT_FOUND");
  });

  it("is not found while nothing is published, in both languages", async () => {
    state.answer = () => {
      throw notFoundError();
    };
    await expect(page("cookies", "en")).rejects.toThrow("NOT_FOUND");
    await expect(page("cookies", "de")).rejects.toThrow("NOT_FOUND");
    expect(await legalMetadata("cookies", "en")).toEqual({});
  });

  it("describes itself to search engines like the other pages", async () => {
    const current = await legalMetadata("cookies", "en");
    expect(current.title).toEqual({ absolute: "Cookie Policy | Radhe Foods" });
    expect(current.description).toBe(en.legal.descriptions.cookies);
    expect(current.alternates?.canonical).toMatch(/\/en\/legal\/cookies$/);
    expect(current.alternates?.languages).toMatchObject({
      de: expect.stringMatching(/\/de\/rechtliches\/cookies$/),
    });
    expect(current.robots).toBeUndefined();

    // An earlier version is left out of search engines.
    const earlier = await legalMetadata("cookies", "de", 1);
    expect(earlier.description).toBe(de.legal.descriptions.cookies);
    expect(earlier.robots).toEqual({ index: false, follow: true });
  });
});

describe("a legal page without a published text", () => {
  // Each of these showed a file of the shop until 2027-01-01.
  const ONCE_A_FILE: LegalType[] = [
    "imprint",
    "withdrawal",
    "guarantee",
    "accessibility",
  ];

  it("is not found when the API answers `404 LEGAL_DOCUMENT_NOT_FOUND`: no page shows a local file", async () => {
    for (const type of [...ONCE_A_FILE, "terms", "privacy"] as LegalType[]) {
      for (const locale of ["en", "de"] as const) {
        await expect(page(type, locale), `${type} ${locale}`).rejects.toThrow(
          "NOT_FOUND",
        );
        // Nothing to describe either: no title of a template.
        expect(await legalMetadata(type, locale), type).toEqual({});
      }
    }
  });

  it("is the error page when the API cannot be asked, never a text of the shop", async () => {
    const away = new ApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message: "The API was not reached.",
    });
    state.answer = () => {
      throw away;
    };
    for (const type of [...ONCE_A_FILE, "cookies"] as LegalType[]) {
      await expect(page(type), type).rejects.toBe(away);
      // The metadata keeps the addresses and leaves the rest to the page.
      const metadata = await legalMetadata(type, "en");
      expect(metadata.title, type).toBeUndefined();
      expect(metadata.alternates?.canonical, type).toBeDefined();
    }
  });
});

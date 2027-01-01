import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { getLegalDocument } from "@/features/legal/data";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { LegalDocument, LegalType } from "@/lib/api/types";
import { formatDate } from "@/lib/format/dates";
import {
  FILE_UNTIL_PUBLISHED,
  LEGAL_HREF,
  LEGAL_NAME,
  legalTitle,
  ownTitle,
} from "@/lib/legal/pages";
import { alternates, pageUrl, sameHref } from "@/lib/seo/alternates";
import { JsonLd, webPageJsonLd } from "@/lib/seo/json-ld";
import { sharedOpenGraph } from "@/lib/seo/open-graph";
import { legalCard, legalPage } from "./legal-frame";
import { LegalText } from "./legal-text";
import {
  StaticLegalPage,
  staticLegalMetadata,
  type StaticLegalName,
} from "./static-legal-page";

// The six legal pages of the API (imprint, terms, privacy policy, right
// of withdrawal, legal guarantee, accessibility statement; the shipping
// information and the refund policy were two more until 2027-01-01): the
// version that applies now, as the admin
// wrote it (plain text or Markdown). A page without a published version
// answers 404; the imprint, the right of withdrawal, the legal guarantee
// and the accessibility statement show the shop's file until then.
//
// With `?version=N` a page shows an earlier published version instead:
// the text as it was when an order was placed, linked from that order
// (`acceptedTerms`). It says above the text that it is not the current
// version, and search engines are told to leave it out.

const fileOf = (type: LegalType): StaticLegalName | undefined =>
  (FILE_UNTIL_PUBLISHED as Partial<Record<LegalType, StaticLegalName>>)[type];

/**
 * For search engines and shared links: the admin's title and description
 * (`seo`), the address of the page in both languages, and the Open Graph
 * block. Without a description of the admin the shop says in one sentence
 * what the page is, instead of the tagline every page would share.
 */
export async function legalMetadata(
  type: LegalType,
  locale: Locale,
  version: number | null = null,
): Promise<Metadata> {
  const hrefs = sameHref(LEGAL_HREF[type]);
  let document: LegalDocument | null;
  try {
    document = await getLegalDocument(type, locale, version ?? undefined);
  } catch {
    // The page itself goes to the error page.
    return { alternates: alternates(locale, hrefs) };
  }
  if (!document) {
    // A version that does not exist answers 404, whatever the page has.
    const file = version === null ? fileOf(type) : undefined;
    // Without a file the page answers 404 and has nothing to describe.
    return file ? staticLegalMetadata(file, locale) : {};
  }

  const [t, openGraph] = await Promise.all([
    getTranslations({ locale, namespace: "legal" }),
    sharedOpenGraph(locale),
  ]);
  // An API older than 2026-11-11 has no `seo`.
  const title = document.seo?.title || document.title;
  const description = document.seo?.description || t(`descriptions.${type}`);
  return {
    title: legalTitle(title),
    description,
    alternates: alternates(locale, hrefs),
    openGraph: {
      ...openGraph,
      // A legal page names the business as its texts do.
      siteName: LEGAL_NAME,
      type: "website",
      title,
      description,
      url: pageUrl(LEGAL_HREF[type], locale),
    },
    // An earlier version is for the customer who ordered under it: the
    // address of the page stays the one of the current text.
    ...(document.isCurrent === false && {
      robots: { index: false, follow: true },
    }),
  };
}

export async function LegalDocumentPage({
  type,
  locale,
  version = null,
}: {
  type: LegalType;
  locale: Locale;
  /** `?version=N` of the address (`legalVersionOf`), or `null`. */
  version?: number | null;
}) {
  const document = await getLegalDocument(type, locale, version ?? undefined);
  if (!document) {
    // The file stands in for the text that applies now, never for an
    // earlier version: a number that was not published answers 404.
    const file = version === null ? fileOf(type) : undefined;
    if (!file) notFound();
    return <StaticLegalPage name={file} locale={locale} />;
  }
  const t = await getTranslations("legal");
  // A text may exist in one language only; the API then answers it for
  // both and says which it is.
  const language = document.contentLanguage ?? locale;
  // One first-level heading on the page: a text that begins with a title
  // of its own brings it, and the title of the page is left out. Any
  // other first-level heading of the text steps down.
  const own = ownTitle(document.content);
  const earlier = document.isCurrent === false;

  return (
    <article className={legalPage}>
      <JsonLd
        data={webPageJsonLd({
          url: pageUrl(LEGAL_HREF[type], locale),
          name: document.title,
          description: document.seo?.description || t(`descriptions.${type}`),
          language,
          modified: document.publishedAt,
        })}
      />
      <div className={legalCard}>
        <header className="space-y-2">
          <h1
            className="font-display text-ink text-3xl sm:text-4xl"
            lang={own && language !== locale ? language : undefined}
          >
            {own ? own.title : document.title}
          </h1>
          <p className="text-ink-muted text-sm">
            {/* The day alone: the number of a version is not shown
                anywhere in the shop (owner, 2026-12-28). */}
            {t("published", {
              date: formatDate(document.publishedAt, locale),
            })}
          </p>
        </header>
        {earlier && (
          <Alert tone="warn">
            <p>
              {document.validFrom && document.validUntil
                ? t("oldVersion", {
                    from: formatDate(document.validFrom, locale),
                    to: formatDate(document.validUntil, locale),
                  })
                : t("oldVersionOpen", {
                    from: formatDate(
                      document.validFrom ?? document.publishedAt,
                      locale,
                    ),
                  })}
            </p>
            <p>
              <Link
                href={LEGAL_HREF[type]}
                className="rounded-xs font-bold underline underline-offset-4"
              >
                {t("toCurrent")}
              </Link>
            </p>
          </Alert>
        )}
        {/* The language is named only where it differs from the page's:
            for screen readers, translation tools and search engines. */}
        <LegalText
          tableLabel={t("table")}
          lang={language === locale ? undefined : language}
          noFirstLevel
        >
          {own ? own.rest : document.content}
        </LegalText>
      </div>
    </article>
  );
}

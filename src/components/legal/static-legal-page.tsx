import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { cache } from "react";
import { Alert } from "@/components/ui/alert";
import { getSettings } from "@/features/catalogue/data";
import { footerContact } from "@/features/footer/contact";
import { fillContact } from "@/features/legal/contact-tokens";
import type { Locale } from "@/i18n/routing";
import { legalTitle } from "@/lib/legal/pages";
import { alternates, sameHref } from "@/lib/seo/alternates";
import { legalCard, legalPage } from "./legal-frame";
import { LegalText, PLACEHOLDER } from "./legal-text";

// Legal texts of the shop's own files: the cookie page, and the legal
// notice (Impressum), the right of withdrawal, the legal guarantee and
// the accessibility statement for as long as the admin has published no
// text for them in the panel (`LegalDocumentPage`). They
// live as Markdown files in `content/legal/<name>.<language>.md`. Parts
// still to be filled in are written as `[[placeholder]]` and shown marked.
// A text may name the ways to reach the shop as `{{email}}`, `{{phone}}`,
// `{{hours}}` and `{{address}}`: they are filled in from the settings, as
// the footer's are, and no detail is written into a file (`fillContact`).

export type StaticLegalName =
  "imprint" | "withdrawal" | "cookies" | "guarantee" | "accessibility";

const PATHS = {
  imprint: "/legal/imprint",
  withdrawal: "/legal/withdrawal",
  cookies: "/legal/cookies",
  guarantee: "/legal/guarantee",
  accessibility: "/legal/accessibility",
} as const;

const loadText = cache(async (name: StaticLegalName, locale: Locale) => {
  const file = path.join(
    process.cwd(),
    "content",
    "legal",
    `${name}.${locale}.md`,
  );
  // The comment at the top of a file is a note for the editor, not content.
  return (await readFile(file, "utf8")).replace(/<!--[\s\S]*?-->/g, "").trim();
});

export async function staticLegalMetadata(
  name: StaticLegalName,
  locale: Locale,
): Promise<Metadata> {
  const [t, text] = await Promise.all([
    getTranslations({ locale, namespace: "staticLegal" }),
    loadText(name, locale),
  ]);
  return {
    title: legalTitle(t(name)),
    // The two pages that are always the shop's own say what they are
    // about; the others keep the description of the shop.
    ...((name === "guarantee" || name === "accessibility") && {
      description: t(`descriptions.${name}`),
    }),
    alternates: alternates(locale, sameHref(PATHS[name])),
    // A template with open gaps says of itself that it is not complete:
    // search engines leave it out until it is filled in or, for the legal
    // notice and the right of withdrawal, published in the admin panel.
    ...(PLACEHOLDER.test(text) && { robots: { index: false, follow: true } }),
  };
}

export async function StaticLegalPage({
  name,
  locale,
}: {
  name: StaticLegalName;
  locale: Locale;
}) {
  const [t, tLegal, tAbout, file, settings] = await Promise.all([
    getTranslations("staticLegal"),
    getTranslations("legal"),
    getTranslations("about"),
    loadText(name, locale),
    getSettings(),
  ]);
  const text = fillContact(
    file,
    footerContact(settings, locale),
    tAbout("country"),
  );
  return (
    <article className={legalPage}>
      <div className={legalCard}>
        <h1 className="font-display text-ink text-3xl sm:text-4xl">
          {t(name)}
        </h1>
        {PLACEHOLDER.test(text) && (
          <Alert tone="warn" title={t("templateTitle")}>
            {t("templateText")}
          </Alert>
        )}
        <LegalText tableLabel={tLegal("table")} noFirstLevel>
          {text}
        </LegalText>
      </div>
    </article>
  );
}

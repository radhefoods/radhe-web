import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FaqTabs } from "@/components/faq/faq-tabs";
import { LegalText } from "@/components/legal/legal-text";
import { Disclosure } from "@/components/ui/disclosure";
import { getFaqs } from "@/features/content/data";
import { localeOf } from "@/i18n/locale";
import type { FaqItem } from "@/lib/api/types";
import { markdownToText } from "@/lib/format/markdown";
import { alternates, sameHref } from "@/lib/seo/alternates";
import { JsonLd, faqPageJsonLd } from "@/lib/seo/json-ld";

type Props = PageProps<"/[locale]/faq">;

export const revalidate = 300;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await localeOf(params);
  const [t, groups] = await Promise.all([
    getTranslations("faq"),
    getFaqs(locale),
  ]);
  return {
    title: t("title"),
    description: t("metaDescription"),
    // Without a published question the page is a headline and nothing else.
    robots: groups.some((group) => group.items.length > 0)
      ? undefined
      : { index: false, follow: true },
    alternates: alternates(locale, sameHref("/faq")),
  };
}

/**
 * The questions and answers the admin keeps (doc 18), as wide as the
 * content of every other page and set from its left edge (owner,
 * 2026-12-25: the narrow column left empty room on both sides). The
 * admin's groups are a row of tabs in the admin's order, the questions
 * without a group last as "Other questions"; under the row stand the
 * questions of the chosen one, folded, the first group when the page
 * opens (`FaqTabs`). Questions that have no group at all need no row.
 *
 * Every question has an anchor (`#faq-<id>`), so a link can point at one;
 * a folded answer, and one of a group that is not chosen, is still in the
 * page for search engines, which also get the questions as `FAQPage` data
 * with the answers as plain words. Nothing is listed while nothing is
 * published.
 */
export default async function FaqPage({ params }: Props) {
  const locale = await localeOf(params);
  const [t, tLegal, groups] = await Promise.all([
    getTranslations("faq"),
    getTranslations("legal"),
    getFaqs(locale),
  ]);
  const questions = groups.flatMap((group) => group.items);
  const tableLabel = tLegal("table");

  // The questions of one group. A question is a heading of the second
  // level: the names of the groups are tabs, not headings. Under the row
  // of tabs the first question has no line above it: the row's own line
  // stands there.
  const list = (items: FaqItem[], underTabs = true) => (
    <div
      className={underTabs ? "[&>details:first-child]:border-t-0" : undefined}
    >
      {items.map((item) => (
        <Disclosure
          key={item.id}
          id={`faq-${item.id}`}
          title={item.question}
          look="row"
        >
          {/* The row is as wide as the page; the answer keeps lines that
              can be read. */}
          <div className="max-w-[60rem]">
            <LegalText tableLabel={tableLabel} demoteHeadings>
              {item.answer}
            </LegalText>
          </div>
        </Disclosure>
      ))}
    </div>
  );
  const ungroupedOnly = groups.length === 1 && groups[0].name === null;

  return (
    <article className="container-page space-y-7 py-6 sm:space-y-8 sm:py-10">
      {questions.length > 0 && (
        <JsonLd
          data={faqPageJsonLd(
            questions.map((item) => ({
              question: item.question,
              answer: markdownToText(item.answer),
            })),
          )}
        />
      )}
      <header className="space-y-3">
        <h1 className="font-display text-ink text-3xl sm:text-4xl">
          {t("title")}
        </h1>
        <p className="text-ink-muted max-w-2xl text-lg">{t("intro")}</p>
      </header>

      {ungroupedOnly
        ? list(groups[0].items, false)
        : groups.length > 0 && (
            <FaqTabs
              label={t("topics")}
              tabs={groups.map((group) => ({
                key: group.id ?? "other",
                name: group.name ?? t("otherQuestions"),
                anchors: group.items.map((item) => `faq-${item.id}`),
                panel: list(group.items),
              }))}
            />
          )}
    </article>
  );
}

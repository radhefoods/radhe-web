import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FaqNav } from "@/components/faq/faq-nav";
import { TopicIcon } from "@/components/faq/topic-icon";
import { LegalText } from "@/components/legal/legal-text";
import { Disclosure } from "@/components/ui/disclosure";
import { getFaqs } from "@/features/content/data";
import { topicIcon, topicId, topicTitleId } from "@/features/content/faq-nav";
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
 * admin's groups are a row of topics in the admin's order, each with a
 * picture and its name, the questions without a group last as "Other
 * questions"; the row stays in view under the header and marks the topic
 * that is being read (`FaqNav`; owner, 2026-12-26). Under it stands every
 * topic with its questions, one under the other, each question folded.
 * Questions that have no group at all need no row.
 *
 * Every topic and every question has an anchor (`#faq-group-<id>`,
 * `#faq-<id>`), so a link can point at one; a folded answer is still in
 * the page for search engines, which also get the questions as `FAQPage`
 * data with the answers as plain words. Nothing is listed while nothing
 * is published.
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

  // The questions of one group. Under the name of a group a question is
  // a heading of the third level; without groups, of the second. An
  // address that points at a question stops clear of the row of topics.
  const list = (items: FaqItem[], headingLevel: "h2" | "h3") => (
    <div>
      {items.map((item) => (
        <Disclosure
          key={item.id}
          id={`faq-${item.id}`}
          title={item.question}
          look="row"
          headingLevel={headingLevel}
          className="scroll-mt-20"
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
  const topics = groups.map((group) => ({
    key: group.id ?? "other",
    name: group.name ?? t("otherQuestions"),
    icon: topicIcon(group.name),
    items: group.items,
  }));

  return (
    // Not one container: the row of topics is as wide as the window, so
    // that the pane it stands on while it stays in view is too.
    <article className="py-6 sm:py-10">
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
      <header className="container-page space-y-3">
        <h1 className="font-display text-ink text-3xl sm:text-4xl">
          {t("title")}
        </h1>
        <p className="text-ink-muted max-w-2xl text-lg">{t("intro")}</p>
      </header>

      {ungroupedOnly ? (
        <div className="container-page mt-7 sm:mt-8">
          {list(groups[0].items, "h2")}
        </div>
      ) : (
        topics.length > 0 && (
          <>
            <FaqNav
              label={t("topics")}
              topics={topics.map(({ key, name, icon }) => ({
                key,
                name,
                icon,
              }))}
              className="mt-4 sm:mt-5"
            />
            <div className="container-page mt-6 space-y-12 sm:mt-8 sm:space-y-14">
              {topics.map((topic) => (
                <section
                  key={topic.key}
                  id={topicId(topic.key)}
                  aria-labelledby={topicTitleId(topic.key)}
                  // Without scripts the browser jumps here by itself: the
                  // heading stops clear of the row of topics.
                  className="scroll-mt-20"
                >
                  {/* Takes the focus when its topic is pressed in the row,
                      so the keyboard goes on from here; it shows no
                      outline, being nothing to press. */}
                  <h2
                    id={topicTitleId(topic.key)}
                    tabIndex={-1}
                    className="font-display text-ink flex items-center gap-3 pb-3.5 text-2xl leading-tight outline-hidden"
                  >
                    <TopicIcon
                      icon={topic.icon}
                      className="text-leaf-600 size-6 shrink-0"
                    />
                    {topic.name}
                  </h2>
                  {list(topic.items, "h3")}
                </section>
              ))}
            </div>
          </>
        )
      )}
    </article>
  );
}

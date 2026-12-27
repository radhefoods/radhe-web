import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/catalogue/breadcrumbs";
import { SectionCards } from "@/components/home/section-cards";
import {
  SectionGridItem,
  sectionGridStyles,
} from "@/components/home/section-grid";
import { getHomepage } from "@/features/catalogue/data";
import { homepageSections, sectionHref } from "@/features/catalogue/homepage";
import { localeOf } from "@/i18n/locale";
import type { Locale } from "@/i18n/routing";
import { alternates, sameHref } from "@/lib/seo/alternates";
import { titleOnce } from "@/lib/seo/title";

type Props = PageProps<"/[locale]/selection/[id]">;

// Like the home page: read at every visit, from the catalogue's cache of
// five minutes, so a section the admin changed or took down shows as soon
// as the home page shows it.
export const revalidate = 0;

/** How many of the first pictures load at once: the first lines of the grid. */
const EAGER = 5;

/** The live section of the address, or none. */
async function sectionOf(id: string, locale: Locale) {
  const sections = homepageSections(await getHomepage(locale));
  return sections.find((section) => section.id === id) ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await localeOf(params);
  const { id } = await params;
  const section = await sectionOf(id, locale);
  if (!section) return {};
  return {
    title: titleOnce(section.title),
    // The items stand on the home page and in the lists of the shop
    // already, and the address ends with the section: not a page to file.
    robots: { index: false, follow: true },
    alternates: alternates(locale, sameHref(sectionHref(id))),
  };
}

/**
 * One section of the admin's homepage (doc 30) with all its items at once
 * (owner, 2026-12-27): where "View all" of a row leads when the admin
 * named no address and the shop has no other list of what the section
 * holds (`viewAllLink`). The section's title as the heading and its items
 * as the grid of a section, each the card of the home page, in the order
 * and the number the API answered: nothing is asked for again, sorted,
 * filtered or cut, and the page says no count.
 *
 * A section that is not live (switched off, over, emptied, deleted, or
 * the whole homepage switched off) has no page: "not found".
 */
export default async function SelectionPage({ params }: Props) {
  const locale = await localeOf(params);
  const { id } = await params;
  const section = await sectionOf(id, locale);
  if (!section) notFound();

  return (
    <div className="container-page space-y-5 py-5 sm:py-6">
      <Breadcrumbs categories={[]} current={section.title} />
      <h1 className="font-display text-ink text-3xl sm:text-4xl">
        {section.title}
      </h1>
      <ul data-layout="grid" className={sectionGridStyles}>
        <SectionCards
          section={section}
          Item={SectionGridItem}
          // A card of the grid: two on phones, then three, four, five.
          imageSizes="(min-width: 1344px) 228px, (min-width: 1280px) 18vw, (min-width: 1024px) 22vw, (min-width: 640px) 30vw, 46vw"
          eager={EAGER}
          headingLevel="h2"
        />
      </ul>
    </div>
  );
}

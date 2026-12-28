import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CategoryCard } from "./category-card";
import { CategoryDirectory } from "./category-directory";
import type { ApiImage, Category } from "@/lib/api/types";

// The cards of a category as the server sends them: the name and the
// tagline, and not how many products the category holds (owner,
// 2026-12-25). The number stays in the data, where the shop reads it to
// leave out a category without products.

// The shop's link puts the language before a path; here its target is
// written out as it was given.
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    className,
  }: {
    href: { params: { slug: string } };
    children: ReactNode;
    className?: string;
  }) => (
    <a href={`/category/${href.params.slug}`} className={className}>
      {children}
    </a>
  ),
}));

const category = (name: string, productCount: number): Category =>
  ({
    id: name.toLowerCase(),
    slug: name.toLowerCase(),
    slugs: { en: name.toLowerCase(), de: name.toLowerCase() },
    name,
    tagline: `All kinds of ${name.toLowerCase()}`,
    description: null,
    parentId: null,
    level: 1,
    listingView: "variants",
    image: null,
    productCount,
    seo: { title: null, description: null },
    children: [],
  }) as unknown as Category;

// Text as a reader has it: the tags taken out.
const words = (markup: string) => markup.replace(/<[^>]+>/g, " ");

describe("a card of a category", () => {
  it("shows the name and the tagline, and no count of products", () => {
    const card = renderToStaticMarkup(
      <CategoryCard category={category("Rice", 35)} sizes="20vw" />,
    );
    expect(card).toContain('href="/category/rice"');
    expect(words(card)).toContain("Rice");
    expect(words(card)).toContain("All kinds of rice");
    expect(words(card)).not.toMatch(/\d/);
  });

  it("is the same on the page of all categories, whatever the count", () => {
    const page = renderToStaticMarkup(
      <CategoryDirectory
        categories={[category("Rice", 35), category("Spices", 1)]}
      />,
    );
    expect(page.match(/<li/g)).toHaveLength(2);
    expect(words(page)).toContain("Spices");
    expect(words(page)).not.toMatch(/\d/);
    expect(words(page)).not.toMatch(/products?/i);
  });
});

// What the picture of a card says of itself (owner, 2026-12-28): the
// admin's words for it, else the name of the category. The tile is not
// read aloud, because the name stands right under it.
describe("the picture of a category card", () => {
  const picture = (alt: string): ApiImage => {
    const size = (width: number) => ({
      url: `https://cdn.test/rice-${width}.webp`,
      width,
      height: Math.round(width * 0.75),
    });
    return {
      id: "p1",
      alt,
      isPrimary: true,
      url: size(1600).url,
      sizes: { small: size(320), medium: size(800), large: size(1600) },
    };
  };
  const altsOf = (markup: string) =>
    [...markup.matchAll(/<img[^>]*\salt="([^"]*)"/g)].map((match) => match[1]);

  it("carries the words the admin wrote for it", () => {
    const card = renderToStaticMarkup(
      <CategoryCard
        category={{ ...category("Rice", 35), image: picture("Sacks of rice") }}
        sizes="20vw"
      />,
    );
    expect(altsOf(card)).toEqual(["Sacks of rice"]);
  });

  it("is named after the category without words of the admin", () => {
    const card = renderToStaticMarkup(
      <CategoryCard
        category={{ ...category("Rice", 35), image: picture(" ") }}
        sizes="20vw"
      />,
    );
    expect(altsOf(card)).toEqual(["Rice"]);
  });

  it("is named after the category when a product stands in", () => {
    const card = renderToStaticMarkup(
      <CategoryCard
        category={category("Rice", 35)}
        standIn={picture("Akash Basmati Rice (1 kg)")}
        sizes="20vw"
      />,
    );
    expect(altsOf(card)).toEqual(["Rice"]);
  });

  it("is not read aloud, and the mark that stands in says nothing", () => {
    const withPicture = renderToStaticMarkup(
      <CategoryCard
        category={{ ...category("Rice", 35), image: picture("Sacks of rice") }}
        sizes="20vw"
      />,
    );
    expect(withPicture).toMatch(/<span aria-hidden="true"[^>]*><img/);
    const without = renderToStaticMarkup(
      <CategoryCard category={category("Rice", 35)} sizes="20vw" />,
    );
    expect(altsOf(without)).toEqual([""]);
  });
});

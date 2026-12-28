import { NextIntlClientProvider } from "next-intl";
import type { ComponentType, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import { ProductCard } from "@/components/catalogue/product-card";
import type {
  CategoryEntry,
  HomepageBrand,
  HomepageSection,
  Ordering,
  ProductSummary,
} from "@/lib/api/types";
import { ProductRowItem } from "./product-row";
import { SectionCards } from "./section-cards";
import { SectionGridItem } from "./section-grid";

// The mark of a bestseller on the cards of a section of the admin's
// homepage (homepage.md 1.5; owner, 2026-12-28): the section's
// `bestsellerTag` of the API decides, for every card of that section and
// for no other card. As markup, the way the server sends the page.

// The parts of a card that work in the browser (the cart, the wishlist,
// "Notify me") and the pictures stand here as plain marks: the test is
// about which cards carry the mark and where it stands.
vi.mock("@/components/catalogue/add-to-cart", () => ({
  AddToCart: ({ ordering }: { ordering: Ordering | null }) =>
    ordering && !ordering.canOrder ? (
      <span data-sold-out="">Sold out</span>
    ) : (
      <button type="button">Add</button>
    ),
}));
vi.mock("@/components/catalogue/wishlist-button", () => ({
  WishlistButton: () => <button type="button">Heart</button>,
}));
vi.mock("@/components/catalogue/notify-me", () => ({
  NotifyMeBell: () => null,
}));
vi.mock("@/components/catalogue/product-image", () => ({
  ProductImage: () => <img alt="" />,
}));
vi.mock("@/components/catalogue/category-card", () => ({
  CategoryCard: ({ category }: { category: CategoryEntry }) => (
    <a data-category="">{category.name}</a>
  ),
}));
vi.mock("@/components/catalogue/brand-card", () => ({
  BrandCard: ({ brand }: { brand: HomepageBrand }) => (
    <a data-brand="">{brand.name}</a>
  ),
}));
vi.mock("@/components/catalogue/intent-link", () => ({
  IntentLink: ({
    children,
    className,
    ...rest
  }: {
    children: ReactNode;
    className?: string;
    "aria-hidden"?: "true";
  }) => (
    <a className={className} aria-hidden={rest["aria-hidden"]}>
      {children}
    </a>
  ),
}));

const canOrder: Ordering = {
  canOrder: true,
  reason: null,
  minQuantity: 1,
  maxQuantity: 20,
  remaining: 50,
};
const soldOut: Ordering = {
  canOrder: false,
  reason: "sold_out",
  minQuantity: 1,
  maxQuantity: 0,
  remaining: 0,
};

const product = (
  id: string,
  fields: { ordering?: Ordering; reduced?: boolean } = {},
): ProductSummary =>
  ({
    id,
    variantId: `${id}-v`,
    slug: id,
    name: `Product ${id}`,
    displayName: `Product ${id} 500g`,
    brand: null,
    packSize: { value: 500, unit: "g", label: "500 g" },
    pricing: {
      currency: "EUR",
      price: fields.reduced ? 399 : 499,
      regularPrice: 499,
      salePrice: fields.reduced ? 399 : null,
      onSale: fields.reduced === true,
      discountPercent: fields.reduced ? 20 : 0,
      discountAmount: fields.reduced ? 100 : 0,
      vatIncluded: true,
      vatRate: "reduced",
      vatPercent: 7,
      vatAmount: 33,
      basePrice: { amount: 998, per: "kg" },
    },
    ordering: fields.ordering ?? canOrder,
    image: null,
    tags: ["bestseller"],
  }) as unknown as ProductSummary;

const section = (fields: Partial<HomepageSection> = {}): HomepageSection =>
  ({
    id: "s1",
    type: "products",
    source: "manual",
    title: "A section",
    displayLayout: "horizontal_scroll",
    seeAll: null,
    category: null,
    items: [product("a"), product("b"), product("c")],
    ...fields,
  }) as HomepageSection;

const render = (
  node: ReactNode,
  locale: "en" | "de" = "en",
  messages: typeof en = en,
) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages}>
      {node}
    </NextIntlClientProvider>,
  );

const cards = (
  of: HomepageSection,
  Item: ComponentType<{ children: ReactNode }> = ProductRowItem,
  locale: "en" | "de" = "en",
) =>
  render(
    <ul>
      <SectionCards section={of} Item={Item} imageSizes="20vw" />
    </ul>,
    locale,
    locale === "de" ? (de as typeof en) : en,
  );

/** The column of marks in the upper left corner of the picture. */
const MARKS_CORNER = "absolute top-2 left-2 flex flex-col items-start gap-1";

/** How many cards of the markup carry the mark. */
const marked = (markup: string) =>
  (markup.match(/data-bestseller/g) ?? []).length;

/** The cards of the markup, one piece of markup each. */
const each = (markup: string) => markup.split("<article").slice(1);

/** What a screen reader has: the links hidden from it taken out, then the tags. */
const heard = (markup: string) =>
  markup
    .replace(/<a[^>]*aria-hidden="true"[^>]*>.*?<\/a>/gs, " ")
    .replace(/<[^>]+>/g, " ");

describe("the mark of a bestseller on the cards of a section", () => {
  it("stands on every card of a section the API marks", () => {
    const markup = cards(section({ bestsellerTag: true }));
    expect(each(markup)).toHaveLength(3);
    for (const card of each(markup)) expect(marked(card)).toBe(1);
  });

  it("stands on no card of a section the API does not mark", () => {
    expect(marked(cards(section({ bestsellerTag: false })))).toBe(0);
  });

  it("stands on the cards of a Bestsellers section, which the API answers with true", () => {
    const markup = cards(
      section({ source: "bestsellers", bestsellerTag: true }),
    );
    expect(marked(markup)).toBe(3);
  });

  it("is not made up from the source, the title or a product: the API decides", () => {
    // An API that does not send the field yet, also for such a section.
    expect(marked(cards(section({ source: "bestsellers" })))).toBe(0);
    expect(marked(cards(section({ title: "Bestsellers" })))).toBe(0);
    // The products of this test all carry the tag "bestseller".
    expect(marked(cards(section({ source: "featured" })))).toBe(0);
  });

  it("reads a missing field, and anything that is not true, as no mark", () => {
    expect(marked(cards(section()))).toBe(0);
    for (const other of [null, "true", 1, {}]) {
      expect(marked(cards(section({ bestsellerTag: other as never })))).toBe(0);
    }
  });

  it("looks the same in a row and in a grid", () => {
    const yes = section({ bestsellerTag: true });
    expect(marked(cards(yes, ProductRowItem))).toBe(3);
    expect(marked(cards(yes, SectionGridItem))).toBe(3);
    expect(
      marked(cards({ ...yes, displayLayout: "full_grid" }, SectionGridItem)),
    ).toBe(3);
    const no = section({ bestsellerTag: false, displayLayout: "full_grid" });
    expect(marked(cards(no, SectionGridItem))).toBe(0);
  });

  it("never stands on categories or brands, whatever the answer says", () => {
    const categories = section({
      type: "categories",
      bestsellerTag: true,
      items: [{ id: "c1", name: "Rice" }] as CategoryEntry[],
    } as Partial<HomepageSection>);
    const brands = section({
      type: "brands",
      bestsellerTag: true,
      items: [{ name: "MDH", productCount: 3, image: null }],
    } as Partial<HomepageSection>);
    expect(cards(categories)).toContain("data-category");
    expect(marked(cards(categories))).toBe(0);
    expect(cards(brands)).toContain("data-brand");
    expect(marked(cards(brands))).toBe(0);
  });

  it("belongs to the section: the same product in another section has none", () => {
    const same = [product("a")];
    expect(marked(cards(section({ bestsellerTag: true, items: same })))).toBe(
      1,
    );
    expect(marked(cards(section({ id: "s2", items: same })))).toBe(0);
  });

  it("is text a screen reader says, in both languages", () => {
    const yes = section({ bestsellerTag: true, items: [product("a")] });
    expect(heard(cards(yes))).toContain(en.product.badge.bestseller);
    expect(heard(cards(yes, ProductRowItem, "de"))).toContain(
      de.product.badge.bestseller,
    );
    expect(heard(cards(section({ items: [product("a")] })))).not.toContain(
      en.product.badge.bestseller,
    );
  });

  it("heads the marks in the upper left corner: the offer and the few left stand under it", () => {
    const [card] = each(
      cards(
        section({
          bestsellerTag: true,
          items: [
            product("a", {
              reduced: true,
              ordering: { ...canOrder, remaining: 3 },
            }),
          ],
        }),
      ),
    );
    // One column of marks in that corner, each on a line of its own.
    expect(card.split(MARKS_CORNER)).toHaveLength(2);
    const marks = card.slice(card.indexOf(MARKS_CORNER), card.indexOf("</a>"));
    const mark = marks.indexOf("data-bestseller");
    const offer = marks.indexOf("deal-shimmer");
    const few = marks.indexOf("3 left");
    expect(mark).toBeGreaterThan(-1);
    expect(offer).toBeGreaterThan(mark);
    expect(few).toBeGreaterThan(offer);
    // The mark has no place of its own any more: it is one of the column.
    expect(card).not.toMatch(/data-bestseller[^>]*class="[^"]*\babsolute\b/);
  });

  it("stands alone in that corner on a card without another mark", () => {
    const [card] = each(
      cards(section({ bestsellerTag: true, items: [product("a")] })),
    );
    const marks = card.slice(card.indexOf(MARKS_CORNER), card.indexOf("</a>"));
    expect(marks).toContain("data-bestseller");
    expect(marks).not.toContain("deal-shimmer");
    // A card of a section without the tag and without an offer has no column.
    const [plain] = each(cards(section({ items: [product("a")] })));
    expect(plain).not.toContain(MARKS_CORNER);
  });

  it("is the word alone, without an icon", () => {
    const [card] = each(
      cards(section({ bestsellerTag: true, items: [product("a")] })),
    );
    const tag = /<span data-bestseller[^>]*>(.*?)<\/span>/s.exec(card);
    expect(tag?.[1]).toBe(en.product.badge.bestseller);
  });

  it("stands on a sold-out card too, clear of its pill", () => {
    const [card] = each(
      cards(
        section({
          bestsellerTag: true,
          items: [product("a", { ordering: soldOut, reduced: true })],
        }),
      ),
    );
    expect(marked(card)).toBe(1);
    expect(card).toContain("data-sold-out");
    // The mark in the upper left corner, the pill at the lower edge; a
    // size that cannot be ordered shows no offer.
    const marks = card.slice(card.indexOf(MARKS_CORNER), card.indexOf("</a>"));
    expect(marks).toContain("data-bestseller");
    expect(marks).not.toContain("deal-shimmer");
    expect(marks).not.toContain("data-sold-out");
  });
});

describe("a product card outside a marked section", () => {
  it("carries no mark unless it is told to: the lists of the shop tell it nothing", () => {
    const plain = render(<ProductCard product={product("a")} />);
    expect(marked(plain)).toBe(0);
    expect(
      marked(render(<ProductCard product={product("a")} bestseller />)),
    ).toBe(1);
  });
});

import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import type { ChatProduct, ChatReply, ChatSupport } from "@/lib/api/types";
import {
  ChatProducts,
  ChatReplyBlock,
  ChatSupportDetails,
  ReplyText,
} from "./chat-messages";

// What stands in the chat window, as markup: the text of a reply is
// printed as text and never as HTML, its links lead where they should,
// the product cards show what the API answered, the contact details
// leave out what the shop does not state, and the thumbs stand only
// under a reply that can be rated.

// The shop's link puts the language before a path; here the page it
// names stands as it is given.
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    className,
  }: {
    href: unknown;
    children: ReactNode;
    className?: string;
  }) => (
    <a
      data-router="shop"
      href={typeof href === "string" ? href : JSON.stringify(href)}
      className={className}
    >
      {children}
    </a>
  ),
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: ReactNode;
    className?: string;
  }) => (
    <a data-router="next" href={href} className={className}>
      {children}
    </a>
  ),
}));

const HOSTS = ["www.radhefoods.de"];

function render(node: ReactNode, locale: "en" | "de" = "en"): string {
  const messages = locale === "en" ? en : de;
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{ chat: messages.chat, product: messages.product }}
    >
      {node}
    </NextIntlClientProvider>,
  );
}

/** The words of a piece of HTML, as they are read. */
function words(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

const rice: ChatProduct = {
  productId: "6950f0a1b2c3d4e5f6a7b8c9",
  variantId: "6950f0a1b2c3d4e5f6a7b8ca",
  slug: "daawat-basmati-rice-1-kg",
  name: "Basmati Rice",
  displayName: "Daawat Basmati Rice 1 kg",
  brand: "Daawat",
  packSize: { value: 1, unit: "kg", label: "1 kg" },
  pricing: {
    currency: "EUR",
    price: 499,
    regularPrice: 499,
    onSale: false,
    discountPercent: 0,
  },
  canOrder: true,
  image: null,
};

const support: ChatSupport = {
  name: "Radhe Foods",
  email: "info@radhefoods.de",
  phone: "+49 155 12345678",
  openingDays: "Monday to Friday",
  openingHours: "9:00 to 17:00",
};

function reply(over: Partial<ChatReply> = {}): ChatReply {
  return {
    id: "b7TqY1nWc0Rd",
    role: "assistant",
    kind: "answer",
    text: "Yes.",
    products: [],
    support: null,
    helpful: null,
    at: "2026-12-28T10:15:02.000Z",
    ...over,
  };
}

describe("the text of a reply", () => {
  it("is printed as text, never as HTML", () => {
    const html = render(
      <ReplyText
        text={'<img src=x onerror="alert(1)"> <b>bold</b> & more'}
        shopHosts={HOSTS}
      />,
    );
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;img src=x onerror=");
    expect(words(html)).toBe(
      "<img src=x onerror=&quot;alert(1)&quot;> <b>bold</b> & more",
    );
  });

  it("keeps its line breaks", () => {
    const html = render(<ReplyText text={"One\nTwo"} shopHosts={HOSTS} />);
    expect(html).toContain("whitespace-pre-wrap");
    expect(html).toContain("One\nTwo");
  });

  it("opens a page of the shop the router knows through the router", () => {
    const html = render(
      <ReplyText
        text="See https://www.radhefoods.de/products/ghee-500ml and https://www.radhefoods.de/faq."
        shopHosts={HOSTS}
      />,
    );
    expect(html).toContain(
      `data-router="shop" href="${JSON.stringify({
        pathname: "/products/[slug]",
        params: { slug: "ghee-500ml" },
      }).replace(/"/g, "&quot;")}"`,
    );
    expect(html).toContain('data-router="shop" href="/faq"');
    expect(html).not.toContain("_blank");
  });

  it("opens any other path of the shop in the same tab, as it is", () => {
    const html = render(
      <ReplyText
        text="https://www.radhefoods.de/account/orders/RF-1084 https://www.radhefoods.de/de/produkte/ghee"
        shopHosts={HOSTS}
      />,
    );
    expect(html).toContain('data-router="next" href="/account/orders/RF-1084"');
    expect(html).toContain('data-router="next" href="/de/produkte/ghee"');
    expect(html).not.toContain("_blank");
  });

  it("opens another site in a new tab, without telling it where from", () => {
    const html = render(
      <ReplyText
        text="Track: https://www.dhl.de/verfolgen?piececode=0034"
        shopHosts={HOSTS}
      />,
    );
    expect(html).toContain(
      'href="https://www.dhl.de/verfolgen?piececode=0034" target="_blank" rel="noopener noreferrer"',
    );
    expect(words(html)).toContain("(opens in a new tab)");
  });
});

describe("the product cards of a reply", () => {
  it("show the name and the price, and lead to the product page", () => {
    const html = render(<ChatProducts products={[rice]} />);
    // Named as the product lists of the shop name it.
    expect(words(html)).toContain("Basmati Rice (1kg)");
    expect(words(html)).not.toContain("Daawat Basmati Rice 1 kg");
    expect(words(html)).toContain("€4.99");
    expect(html).toContain(
      JSON.stringify({
        pathname: "/products/[slug]",
        params: { slug: "daawat-basmati-rice-1-kg" },
      }).replace(/"/g, "&quot;"),
    );
    expect(html).not.toMatch(/<s[ >]/);
    expect(words(html)).not.toContain("Sold out");
    // No picture: the mark of the shop stands in.
    expect(html).toContain("/brand/radhe-logo-240.webp");
  });

  it("strike the regular price through and name the percent while reduced", () => {
    const html = render(
      <ChatProducts
        products={[
          {
            ...rice,
            pricing: {
              currency: "EUR",
              price: 399,
              regularPrice: 499,
              onSale: true,
              discountPercent: 20,
            },
          },
        ]}
      />,
      "de",
    );
    const read = words(html);
    expect(read).toContain("3,99 €");
    expect(html).toMatch(/<s[^>]*>4,99\u00a0€<\/s>/);
    expect(read).toContain("−20 %");
  });

  it('say "Sold out" for a product that cannot be ordered', () => {
    expect(
      words(render(<ChatProducts products={[{ ...rice, canOrder: false }]} />)),
    ).toContain("Sold out");
    expect(
      words(
        render(
          <ChatProducts products={[{ ...rice, canOrder: false }]} />,
          "de",
        ),
      ),
    ).toContain("Ausverkauft");
  });

  it("show the picture of the API", () => {
    const size = (width: number) => ({
      url: `https://cdn.radhefoods.de/rice-${width}.webp`,
      width,
      height: width,
    });
    const html = render(
      <ChatProducts
        products={[
          {
            ...rice,
            image: {
              id: "1",
              alt: "A bag of rice",
              isPrimary: true,
              url: size(1600).url,
              sizes: { small: size(320), medium: size(800), large: size(1600) },
            },
          },
        ]}
      />,
    );
    expect(html).toContain('src="https://cdn.radhefoods.de/rice-800.webp"');
  });

  it("are four at most, and none without a product", () => {
    const many = Array.from({ length: 6 }, (_, index) => ({
      ...rice,
      variantId: `v${index}`,
    }));
    expect(render(<ChatProducts products={many} />).match(/<li/g)).toHaveLength(
      4,
    );
    expect(render(<ChatProducts products={[]} />)).toBe("");
  });
});

describe("the contact details of customer support", () => {
  it("show the address, the number and the hours", () => {
    const html = render(<ChatSupportDetails support={support} />);
    expect(html).toContain('href="mailto:info@radhefoods.de"');
    expect(html).toContain('href="tel:+4915512345678"');
    expect(words(html)).toContain("Monday to Friday, 9:00 to 17:00");
  });

  it("leave out what the shop does not state", () => {
    const html = render(
      <ChatSupportDetails
        support={{ ...support, phone: null, openingDays: null }}
      />,
    );
    expect(html).toContain("mailto:");
    expect(html).not.toContain("tel:");
    expect(words(html)).toContain("9:00 to 17:00");
    expect(words(html)).not.toContain("Monday");
  });

  it("show nothing when the shop states nothing", () => {
    const nothing = {
      name: "Radhe Foods",
      email: null,
      phone: null,
      openingDays: null,
      openingHours: null,
    };
    expect(render(<ChatSupportDetails support={nothing} />)).toBe("");
    expect(render(<ChatSupportDetails support={null} />)).toBe("");
  });
});

describe("a reply", () => {
  it("has its thumbs when it can be rated, with the rating given", () => {
    const html = render(
      <ChatReplyBlock
        reply={reply({ helpful: false })}
        name="Radhe Assistant"
        shopHosts={HOSTS}
        onRate={() => {}}
      />,
    );
    expect(html).toContain(
      'aria-label="This answer helped" aria-pressed="false"',
    );
    expect(html).toContain(
      'aria-label="This answer did not help" aria-pressed="true"',
    );
  });

  it("has no thumbs without an id", () => {
    const html = render(
      <ChatReplyBlock
        reply={reply({ id: null, kind: "fallback", support })}
        name="Radhe Assistant"
        shopHosts={HOSTS}
        onRate={() => {}}
      />,
    );
    expect(html).not.toContain("aria-pressed");
    // A fallback points to customer support: the contact details show.
    expect(html).toContain("mailto:info@radhefoods.de");
    expect(html).toContain('data-chat-reply="fallback"');
  });

  it("says who speaks, for a customer who does not see the sides", () => {
    const html = render(
      <ChatReplyBlock
        reply={reply()}
        name="Radhe Assistant"
        shopHosts={HOSTS}
      />,
    );
    expect(words(html)).toContain("Radhe Assistant: Yes.");
  });
});

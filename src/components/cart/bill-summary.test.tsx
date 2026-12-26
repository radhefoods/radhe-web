import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import type { Totals } from "@/lib/api/types";
import { BillTotals } from "./bill-summary";
import { DiscountTag } from "./discount-tag";

// The rows of the bill as the page shows them (doc 8.1 and 9.2): every
// amount is a field of the API's totals, and nothing is worked out.

/** The worked example of the invoice (invoices.md 2), in cents. */
const TOTALS: Totals = {
  currency: "EUR",
  regularSubtotal: 4329,
  productDiscount: 210,
  subtotal: 4119,
  discount: 300,
  deliveryFee: 499,
  total: 4318,
  netTotal: 4036,
  vatTotal: 282,
  vat: [],
};

function render(node: React.ReactNode, locale: "en" | "de" = "en"): string {
  const messages = locale === "en" ? en : de;
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{ cart: messages.cart, shipping: messages.shipping }}
    >
      {node}
    </NextIntlClientProvider>,
  );
}

/** The rows as "label amount", in the order of the page. */
function rows(markup: string): string[] {
  return [...markup.matchAll(/<dt[^>]*>(.*?)<\/dt><dd[^>]*>(.*?)<\/dd>/g)].map(
    ([, label, amount]) =>
      `${label} ${amount}`
        .replace(/<span class="text-ink-muted text-sm">.*?<\/span>/, "")
        .replace(/<[^>]+>/g, "")
        .replace(/\u00a0/g, " ")
        .trim(),
  );
}

describe("BillTotals", () => {
  it("shows Subtotal, Product discount, the code, the delivery and the total from the totals", () => {
    expect(
      rows(render(<BillTotals totals={TOTALS} discountCode="WELCOME3" />)),
    ).toEqual([
      "Subtotal €43.29",
      "Product discount −€2.10",
      "Discount code WELCOME3 −€3.00",
      "Delivery €4.99",
      "Total €43.18",
    ]);
  });

  it("says the same in German", () => {
    expect(
      rows(
        render(<BillTotals totals={TOTALS} discountCode="WELCOME3" />, "de"),
      ),
    ).toEqual([
      "Zwischensumme 43,29 €",
      "Produktrabatt −2,10 €",
      "Rabattcode WELCOME3 −3,00 €",
      "Lieferung 4,99 €",
      "Gesamtsumme 43,18 €",
    ]);
  });

  it("has no row for reduced products when nothing is reduced, and none for a code without one", () => {
    const markup = render(
      <BillTotals
        totals={{
          ...TOTALS,
          regularSubtotal: 2000,
          productDiscount: 0,
          subtotal: 2000,
          discount: 0,
          total: 2499,
        }}
      />,
    );
    expect(rows(markup)).toEqual([
      "Subtotal €20.00",
      "Delivery €4.99",
      "Total €24.99",
    ]);
  });

  it("shows the coins as a row of their own", () => {
    const markup = render(
      <BillTotals
        totals={{ ...TOTALS, rewards: 150, total: 4168 }}
        coins={150}
      />,
    );
    expect(rows(markup)[3]).toBe("Coins redeemed (150) −€1.50");
  });

  it("never takes the product discount off the subtotal a second time", () => {
    // `subtotal` holds the reduced prices already: the first row is the
    // regular prices, not `subtotal` plus or minus anything.
    const markup = render(<BillTotals totals={TOTALS} />);
    expect(markup).toContain("€43.29");
    expect(markup).not.toContain("€41.19");
    expect(markup).not.toContain("€39.09");
    expect(markup).not.toContain("€45.39");
  });

  it("begins with the subtotal of an API that does not send the new fields yet", () => {
    const { regularSubtotal: _r, productDiscount: _p, ...older } = TOTALS;
    expect(
      rows(render(<BillTotals totals={older} discountCode="WELCOME3" />)),
    ).toEqual([
      "Subtotal €41.19",
      "Discount code WELCOME3 −€3.00",
      "Delivery €4.99",
      "Total €43.18",
    ]);
  });

  it("does not say that a discount is included in prices", () => {
    for (const locale of ["en", "de"] as const) {
      const markup = render(<BillTotals totals={TOTALS} />, locale);
      expect(markup).not.toMatch(
        /included in prices|in den Preisen enthalten/i,
      );
    }
  });
});

describe("DiscountTag", () => {
  it("is a pill with the code in bold capitals and what it took off the row", () => {
    const markup = render(<DiscountTag code="welcome3" amount={29} />);
    expect(markup).toContain("data-discount-tag");
    expect(markup).toContain("rounded-full");
    expect(markup).toContain("bg-leaf-50");
    expect(markup).toMatch(
      /<b class="[^"]*font-bold[^"]*uppercase[^"]*">welcome3<\/b>/,
    );
    expect(markup).toContain("−€0.29");
    expect(markup).toContain("Discount code: ");
  });

  it("says it in German", () => {
    const markup = render(<DiscountTag code="WELCOME3" amount={29} />, "de");
    expect(markup).toContain("Rabattcode: ");
    expect(markup.replace(/\u00a0/g, " ")).toContain("−0,29 €");
  });

  it("is nothing on a row the code did not reach, and without a code", () => {
    expect(render(<DiscountTag code="WELCOME3" amount={0} />)).toBe("");
    expect(render(<DiscountTag code={null} amount={29} />)).toBe("");
    expect(render(<DiscountTag code={undefined} amount={undefined} />)).toBe(
      "",
    );
  });
});

import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import type { Totals } from "@/lib/api/types";
import { BillTotals } from "./bill-summary";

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
      "Discount WELCOME3 −€3.00",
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
      "Rabatt WELCOME3 −3,00 €",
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
      "Discount WELCOME3 −€3.00",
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

  it('names the row of a code "Discount" and the code, never "Discount code"', () => {
    // discount-codes.md 10 (the owner, 2026-12-30): "Discount DWARKA5",
    // in German "Rabatt DWARKA5", the code as the API answers it.
    const english = render(
      <BillTotals totals={TOTALS} discountCode="DWARKA5" />,
    );
    expect(english).toContain(">Discount DWARKA5</dt>");
    expect(english).not.toContain("Discount code");
    const german = render(
      <BillTotals totals={TOTALS} discountCode="DWARKA5" />,
      "de",
    );
    expect(german).toContain(">Rabatt DWARKA5</dt>");
    expect(german).not.toContain("Rabattcode");
    // The row of the reduced prices keeps its name.
    expect(english).toContain(">Product discount</dt>");
    expect(german).toContain(">Produktrabatt</dt>");
  });
});

describe("the line under the total", () => {
  /** The words under "Total", without the space that does not break. */
  const note = (markup: string) =>
    markup
      .match(/<span class="text-ink-muted text-sm">(.*?)<\/span>/)?.[1]
      .replace(/\u00a0/g, " ");

  it('reads "Tax included." where no amount is asked for: the cart, an order', () => {
    expect(note(render(<BillTotals totals={TOTALS} />))).toBe("Tax included.");
    expect(note(render(<BillTotals totals={TOTALS} />, "de"))).toBe(
      "Inkl. MwSt.",
    );
  });

  it("says the tax of the total as an amount on the checkout page: the API's vatTotal (owner, 2027-01-02)", () => {
    expect(note(render(<BillTotals totals={TOTALS} withTax />))).toBe(
      "Including €2.82 in taxes",
    );
    expect(note(render(<BillTotals totals={TOTALS} withTax />, "de"))).toBe(
      "Inkl. 2,82 € MwSt.",
    );
    // The brief's own example.
    const small = { ...TOTALS, vatTotal: 49 };
    expect(note(render(<BillTotals totals={small} withTax />))).toBe(
      "Including €0.49 in taxes",
    );
    expect(note(render(<BillTotals totals={small} withTax />, "de"))).toBe(
      "Inkl. 0,49 € MwSt.",
    );
  });

  it("prints the field as it came, and works nothing out", () => {
    // Not the sum of the groups, not the total less the net total.
    const totals: Totals = {
      ...TOTALS,
      netTotal: 1,
      vatTotal: 777,
      vat: [{ vatRate: 700, gross: 4318, net: 4036, vat: 282 }],
    };
    expect(note(render(<BillTotals totals={totals} withTax />))).toBe(
      "Including €7.77 in taxes",
    );
  });

  it("follows the bill: another total, another amount", () => {
    const after = { ...TOTALS, discount: 0, total: 4618, vatTotal: 302 };
    expect(note(render(<BillTotals totals={after} withTax />))).toBe(
      "Including €3.02 in taxes",
    );
  });

  it('stays "Tax included." for totals that do not carry the field', () => {
    const without = { ...TOTALS, vatTotal: undefined } as unknown as Totals;
    expect(note(render(<BillTotals totals={without} withTax />))).toBe(
      "Tax included.",
    );
  });
});

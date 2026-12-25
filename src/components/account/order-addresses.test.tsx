import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import type { OrderAddress } from "@/lib/api/types";
import { OrderAddresses } from "./order-addresses";

// The two addresses of an order page (doc 32), as the page writes them.

const delivery: OrderAddress = {
  firstName: "Anna",
  lastName: "Schmidt",
  street: "Hauptstraße",
  houseNumber: "12a",
  postalCode: "60311",
  city: "Frankfurt am Main",
  countryCode: "DE",
  phone: "+4915112345678",
};

const billing: OrderAddress = {
  firstName: "Bina",
  lastName: "Payer",
  company: "Payer & Töchter",
  street: "Rechnungsweg",
  houseNumber: "7",
  additionalLine: "c/o Buchhaltung",
  postalCode: "80331",
  city: "München",
  countryCode: "DE",
};

function page(
  order: Parameters<typeof OrderAddresses>[0]["order"],
  locale: "en" | "de" = "en",
) {
  const messages = locale === "en" ? en : de;
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{ orders: messages.orders }}
    >
      <OrderAddresses order={order} />
    </NextIntlClientProvider>,
  );
}

/** The text of the block under a headline, up to the end of its section. */
function blockOf(html: string, title: string): string {
  const at = html.indexOf(`>${title}</h2>`);
  expect(at).toBeGreaterThan(-1);
  const start = at + 1;
  return html
    .slice(start, html.indexOf("</section>", start))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

describe("the addresses of an order", () => {
  it("shows the shipping address, and says that the billing address is the same", () => {
    const html = page({
      deliveryAddress: delivery,
      billingAddress: delivery,
      billingSameAsDelivery: true,
    });
    expect(blockOf(html, "Shipping address")).toBe(
      "Shipping address Anna Schmidt Hauptstraße 12a 60311 Frankfurt am Main +4915112345678",
    );
    expect(blockOf(html, "Billing address")).toBe(
      "Billing address Same as shipping address",
    );
    // The one address is not written twice.
    expect(html.split("Anna Schmidt")).toHaveLength(2);
  });

  it("shows a billing address of its own under its own headline", () => {
    const html = page({
      deliveryAddress: delivery,
      billingAddress: billing,
      billingSameAsDelivery: false,
    });
    expect(blockOf(html, "Shipping address")).toBe(
      "Shipping address Anna Schmidt Hauptstraße 12a 60311 Frankfurt am Main +4915112345678",
    );
    expect(blockOf(html, "Billing address")).toBe(
      "Billing address Bina Payer Payer &amp; Töchter Rechnungsweg 7 c/o Buchhaltung 80331 München",
    );
    expect(html).not.toContain("Same as shipping address");
  });

  it("takes an order without the two fields, of an older API, as one address", () => {
    const html = page({ deliveryAddress: delivery });
    expect(blockOf(html, "Billing address")).toBe(
      "Billing address Same as shipping address",
    );
  });

  it("speaks German", () => {
    const same = page(
      {
        deliveryAddress: delivery,
        billingAddress: delivery,
        billingSameAsDelivery: true,
      },
      "de",
    );
    expect(blockOf(same, "Lieferadresse")).toContain("Anna Schmidt");
    expect(blockOf(same, "Rechnungsadresse")).toBe(
      "Rechnungsadresse Entspricht der Lieferadresse",
    );
    const apart = page(
      {
        deliveryAddress: delivery,
        billingAddress: billing,
        billingSameAsDelivery: false,
      },
      "de",
    );
    expect(blockOf(apart, "Rechnungsadresse")).toContain("Bina Payer");
  });

  it("names each block for a screen reader", () => {
    const html = page({
      deliveryAddress: delivery,
      billingAddress: billing,
      billingSameAsDelivery: false,
    });
    expect(html).toContain('aria-labelledby="order-address"');
    expect(html).toContain('aria-labelledby="order-billing"');
  });
});

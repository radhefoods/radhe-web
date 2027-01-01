import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import type { OrderDetail, PaymentBlock } from "@/lib/api/types";
import { PaymentPanel } from "./order-payment";
import { OrderLegalTexts } from "./order-withdrawal";

// Two things an order page no longer shows (owner, 2026-12-28): the number
// of a version beside the name of a legal text, and the link to the
// receipt of Stripe. The texts stay linked as they were on the day of the
// order, and Radhe's own invoice stays.

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
  }: {
    href: { pathname: string; query?: Record<string, unknown> } | string;
    children: ReactNode;
  }) => (
    <a
      href={
        typeof href === "string"
          ? href
          : `${href.pathname}?${new URLSearchParams(
              Object.entries(href.query ?? {}).map(([key, value]) => [
                key,
                String(value),
              ]),
            )}`
      }
    >
      {children}
    </a>
  ),
  useRouter: () => ({}),
  usePathname: () => "/",
}));
vi.mock("@/lib/api/browser", () => ({ api: {} }));
vi.mock("@/features/payments/payment-ways", () => ({
  usePaymentList: () => [],
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({}),
  useQueryClient: () => ({}),
}));

const render = (node: ReactNode, locale: "en" | "de" = "en") => {
  const messages = locale === "en" ? en : de;
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{ orders: messages.orders, payment: messages.payment }}
    >
      {node}
    </NextIntlClientProvider>,
  );
};

const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

describe("the legal texts of an order", () => {
  const order = {
    acceptedTerms: {
      at: "2026-12-26T10:00:00.000Z",
      documents: [
        { type: "terms", version: 1 },
        { type: "privacy", version: 4 },
      ],
      applicable: [{ type: "withdrawal", version: 2 }],
    },
  } as unknown as OrderDetail;

  it("names each text without the number of its version", () => {
    const text = textOf(render(<OrderLegalTexts order={order} />));
    expect(text).toContain("Terms and Conditions");
    expect(text).toContain("Privacy Policy");
    expect(text).toContain("Right of withdrawal");
    expect(text).not.toMatch(/version/i);
    expect(text).not.toMatch(/\d/);
  });

  it("does so in German too", () => {
    const text = textOf(render(<OrderLegalTexts order={order} />, "de"));
    expect(text).toContain("AGB");
    expect(text).toContain("Datenschutzerklärung");
    expect(text).not.toMatch(/version/i);
    expect(text).not.toMatch(/\d/);
  });

  it("still links each text as it was on the day of the order", () => {
    const html = render(<OrderLegalTexts order={order} />);
    expect(html).toContain('href="/legal/terms?version=1"');
    expect(html).toContain('href="/legal/privacy?version=4"');
    expect(html).toContain('href="/legal/withdrawal?version=2"');
  });

  // The shipping information and the refund policy were legal pages until
  // 2027-01-01 (store-api.md 40). An order placed before may name them.
  const old = {
    acceptedTerms: {
      at: "2026-12-26T10:00:00.000Z",
      documents: [{ type: "terms", version: 1 }],
      applicable: [
        { type: "withdrawal", version: 2 },
        { type: "shipping", version: 2 },
        { type: "refund", version: 1 },
        // A type the shop has never heard of.
        { type: "returns", version: 3 },
        // A name every object carries is no type.
        { type: "toString", version: 1 },
      ],
    },
  } as unknown as OrderDetail;

  it("names a page that was removed since as plain text, without a link", () => {
    for (const [locale, shipping, refund] of [
      ["en", "Shipping information", "Refund policy"],
      ["de", "Versandinformationen", "Rückerstattung"],
    ] as const) {
      const html = render(<OrderLegalTexts order={old} />, locale);
      const text = textOf(html);
      expect(text).toContain(shipping);
      expect(text).toContain(refund);
      // The pages that exist are linked as before; nothing else is.
      expect(html.match(/<a /g)).toHaveLength(2);
      expect(html).toContain('href="/legal/terms?version=1"');
      expect(html).toContain('href="/legal/withdrawal?version=2"');
      expect(html).not.toMatch(
        /href="[^"]*(shipping|refund|versand|rueckerstattung)/i,
      );
    }
  });

  // The cookie policy is a legal page of the API since 2026-12-31 and of
  // the shop since 2027-01-01: an order placed since names it.
  it("names the cookie policy among the texts in force, with its link", () => {
    const since = {
      acceptedTerms: {
        at: "2026-12-31T20:00:00.000Z",
        documents: [
          { type: "terms", version: 4 },
          { type: "privacy", version: 3 },
        ],
        applicable: [
          { type: "imprint", version: 2 },
          { type: "cookies", version: 1 },
        ],
      },
    } as unknown as OrderDetail;
    const en = render(<OrderLegalTexts order={since} />);
    expect(en).toMatch(
      /<a href="\/legal\/cookies\?version=1"[^>]*>Cookie Policy<\/a>/,
    );
    const de = render(<OrderLegalTexts order={since} />, "de");
    expect(de).toMatch(
      /<a href="\/legal\/cookies\?version=1"[^>]*>Cookie-Richtlinie<\/a>/,
    );
    expect(textOf(en)).not.toMatch(/\d/);
  });

  it("leaves out a type it has neither a page nor a name for, and does not fail on it", () => {
    const html = render(<OrderLegalTexts order={old} />);
    expect(html.match(/<li/g)).toHaveLength(4);
    expect(html).not.toContain("returns");
    expect(html).not.toContain("toString");
    // An order that names nothing the shop knows shows no list at all.
    const unknown = {
      acceptedTerms: {
        at: "2026-12-26T10:00:00.000Z",
        documents: [],
        applicable: [{ type: "returns", version: 3 }],
      },
    } as unknown as OrderDetail;
    expect(render(<OrderLegalTexts order={unknown} />)).toBe("");
  });
});

describe("the payment of an order", () => {
  const payment = {
    status: "paid",
    amount: 1608,
    paidAmount: 1608,
    creditedAmount: 0,
    refundedAmount: 0,
    method: "card",
    wallet: null,
    paidAt: "2026-12-26T10:00:00.000Z",
    receiptUrl: "https://pay.stripe.com/receipts/abc",
    invoice: {
      number: "INV-2026-000057",
      issuedAt: "2026-12-26T10:00:00.000Z",
      pdfPath: "/v1/store/orders/RF-1132/invoice",
    },
    canPayOnline: false,
    checkout: null,
  } as unknown as PaymentBlock;
  const order = { orderNumber: "RF-1132", payment } as unknown as OrderDetail;
  const state = {
    status: "paid",
    payment,
    checking: false,
    slow: false,
    error: null,
    refetch: () => {},
  } as unknown as Parameters<typeof PaymentPanel>[0]["state"];
  const panel = (locale: "en" | "de" = "en") =>
    render(
      <PaymentPanel
        order={order}
        state={state}
        access={{ kind: "account" } as never}
      />,
      locale,
    );

  it("has no link to the receipt of Stripe, whatever the API sends", () => {
    for (const locale of ["en", "de"] as const) {
      const html = panel(locale);
      expect(html).not.toContain("stripe.com");
      expect(html).not.toContain('target="_blank"');
      expect(textOf(html)).not.toMatch(/Receipt|Beleg/);
    }
  });

  it("keeps the link to Radhe's own invoice", () => {
    const html = panel();
    expect(html).toContain('href="#order-documents"');
    expect(textOf(html)).toContain("Invoice INV-2026-000057");
  });
});

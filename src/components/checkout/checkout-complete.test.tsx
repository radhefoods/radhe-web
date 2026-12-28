import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import { CheckoutResult, type CheckoutShown } from "./checkout-complete";

// The page the customer comes back to from Stripe's page (store-api.md
// 37), state by state, as the browser draws it. No call is made here;
// which state follows which answer is `completeView` (complete.test.ts).

vi.mock("@/lib/api/browser", () => ({ api: {} }));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace: () => {}, push: () => {} }),
  Link: ({
    href,
    children,
    className,
  }: {
    href:
      | string
      | {
          pathname: string;
          params?: Record<string, string>;
          query?: Record<string, string>;
        };
    children: React.ReactNode;
    className?: string;
  }) => {
    let address: string;
    if (typeof href === "string") address = href;
    else {
      address = href.pathname;
      for (const [name, value] of Object.entries(href.params ?? {})) {
        address = address.replace(`[${name}]`, value);
      }
      const query = new URLSearchParams(href.query ?? {}).toString();
      if (query) address += `?${query}`;
    }
    return (
      <a href={address} className={className}>
        {children}
      </a>
    );
  },
}));

function page(shown: CheckoutShown, locale: "en" | "de" = "en"): string {
  const messages = locale === "en" ? en : de;
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{
        checkout: messages.checkout,
        common: messages.common,
        errors: messages.errors,
      }}
    >
      <CheckoutResult shown={shown} />
    </NextIntlClientProvider>,
  );
}

/** The links of the page as "text → address". */
const links = (markup: string) =>
  [...markup.matchAll(/<a href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map(
    ([, href, text]) => `${text.replace(/<[^>]+>/g, "")} → ${href}`,
  );

describe("the page after the payment", () => {
  it("waits while the payment is being confirmed", () => {
    const markup = page({ view: "confirming" });
    expect(markup).toContain("One moment, we are confirming your payment");
    expect(links(markup)).toEqual([]);
    expect(page({ view: "confirming" }, "de")).toContain(
      "Einen Moment, wir bestätigen Ihre Zahlung",
    );
  });

  it("thanks for the order of an account and leads to it in the account", () => {
    const markup = page({
      view: "completed",
      order: { orderNumber: "RF-1090", isGuest: false },
    });
    expect(markup).toContain("Thank you for your order");
    expect(markup).toContain("Order RF-1090");
    expect(markup).toContain(
      "We sent the confirmation and your invoice by email.",
    );
    expect(links(markup)).toEqual([
      "View your order → /account/orders/RF-1090",
      "Back to the shop → /",
    ]);
  });

  it("leads a guest to the order with its token, by the shop's own route", () => {
    const markup = page(
      {
        view: "completed",
        order: {
          orderNumber: "RF-1091",
          isGuest: true,
          token: "tok_en-123",
          // The address of the emails is not what the page links.
          url: "https://elsewhere.example/orders/RF-1091",
        },
      },
      "de",
    );
    expect(markup).toContain("Vielen Dank für Ihre Bestellung");
    expect(markup).toContain("Bestellung RF-1091");
    expect(links(markup)).toEqual([
      "Zur Bestellung → /guest/orders/RF-1091?token=tok_en-123",
      "Zurück zum Shop → /",
    ]);
    expect(markup).not.toContain("elsewhere.example");
  });

  it("offers no button to a guest order without its token", () => {
    const markup = page({
      view: "completed",
      order: { orderNumber: "RF-1092", isGuest: true, token: null },
    });
    expect(links(markup)).toEqual(["Back to the shop → /"]);
  });

  it("says that the order is not paid, with the way back to the payment page and to the cart", () => {
    const markup = page({
      view: "unpaid",
      url: "https://checkout.stripe.com/c/pay/cs_test_1",
    });
    expect(markup).toContain("Your order has not been paid yet");
    expect(links(markup)).toEqual([
      "Back to the payment page → https://checkout.stripe.com/c/pay/cs_test_1",
      "To the cart → /cart",
    ]);
    // An address that is not a secure web address is no button.
    expect(links(page({ view: "unpaid", url: "javascript:alert(1)" }))).toEqual(
      ["To the cart → /cart"],
    );
    expect(links(page({ view: "unpaid", url: null }))).toEqual([
      "To the cart → /cart",
    ]);
  });

  it("says that the order was refused and nothing was charged, with the reason", () => {
    const sentences: Record<string, [string, string]> = {
      discount_unavailable: [
        "The discount code was no longer available.",
        "Der Rabattcode war nicht mehr verfügbar.",
      ],
      rewards_unavailable: [
        "Your coins were no longer available.",
        "Ihre Coins waren nicht mehr verfügbar.",
      ],
      sold_out: [
        "A product sold out before your payment was completed.",
        "Ein Produkt war ausverkauft, bevor Ihre Zahlung abgeschlossen war.",
      ],
      address_unusable: [
        "We cannot deliver to the address you entered.",
        "An die eingegebene Adresse können wir nicht liefern.",
      ],
      customer_blocked: [
        "This account cannot place orders. Please contact us.",
        "Mit diesem Konto kann nicht bestellt werden. Bitte kontaktieren Sie uns.",
      ],
      other: [
        "The payment could not be completed.",
        "Die Zahlung konnte nicht abgeschlossen werden.",
      ],
    };
    for (const [reason, [english, german]] of Object.entries(sentences)) {
      const shown = { view: "failed", reason } as CheckoutShown;
      const markup = page(shown);
      expect(markup).toContain("We could not accept your order");
      expect(markup).toContain("You have not been charged.");
      expect(markup).toContain(english);
      expect(links(markup)).toEqual(["To the cart → /cart"]);
      const inGerman = page(shown, "de");
      expect(inGerman).toContain("Ihnen wurde nichts berechnet.");
      expect(inGerman).toContain(german);
    }
  });

  it("says that the payment is still being confirmed after the minute", () => {
    const markup = page({ view: "late" });
    expect(markup).toContain("We are still confirming your payment");
    expect(markup).toContain("You get an email as soon as it is done.");
    expect(links(markup)).toEqual(["Back to the shop → /"]);
  });

  it("says that the checkout cannot be found, with the cart and the orders", () => {
    const markup = page({ view: "missing" });
    expect(markup).toContain("We cannot find this checkout");
    expect(links(markup)).toEqual([
      "To the cart → /cart",
      "To my orders → /account/orders",
    ]);
    expect(page({ view: "missing" }, "de")).toContain(
      "Wir können diesen Bestellvorgang nicht finden",
    );
  });

  it("offers a new try when the API could not be asked", () => {
    const markup = page({
      view: "error",
      error: new Error("offline"),
      onRetry: () => {},
    });
    expect(markup).toContain("We could not check your payment.");
    expect(markup).toContain("<button");
  });
});

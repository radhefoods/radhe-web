import { beforeEach, describe, expect, it, vi } from "vitest";
import { routing } from "@/i18n/routing";

// The checkout page is gone (store-api.md 37): its two addresses,
// `/en/checkout` and `/de/kasse`, lead to the cart in their language.
// The page Stripe sends the customer back to has one path in both.

const redirect = vi.hoisted(() => vi.fn());
vi.mock("@/i18n/navigation", () => ({ redirect }));
vi.mock("@/i18n/locale", () => ({
  localeOf: async (params: Promise<{ locale: string }>) =>
    (await params).locale,
}));

describe("the old checkout addresses", () => {
  beforeEach(() => redirect.mockClear());

  it("are still addresses of the shop", () => {
    expect(routing.pathnames["/checkout"]).toEqual({
      en: "/checkout",
      de: "/kasse",
    });
  });

  it.each(["en", "de"])("lead to the cart (%s)", async (locale) => {
    const { default: CheckoutPage } = await import("./page");
    await CheckoutPage({ params: Promise.resolve({ locale }) } as never);
    expect(redirect).toHaveBeenCalledTimes(1);
    expect(redirect).toHaveBeenCalledWith({ href: "/cart", locale });
  });
});

describe("the addresses Stripe uses", () => {
  it("the page after the payment has one path in both languages", () => {
    expect(routing.pathnames["/checkout/complete"]).toBe("/checkout/complete");
  });

  it("the cart and the legal pages answer under their English paths in German too", () => {
    // Stripe goes to `/de/cart?checkout=cancelled` and links
    // `/de/legal/terms`: the proxy sends an internal path that has a German
    // name to that name, with its query. They must stay addresses of the
    // shop for that.
    for (const path of [
      "/cart",
      "/legal/terms",
      "/legal/privacy",
      "/legal/withdrawal",
    ] as const) {
      expect(routing.pathnames[path]).toMatchObject({ en: path });
    }
  });
});

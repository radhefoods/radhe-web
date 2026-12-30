import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { routing } from "@/i18n/routing";
import { CLIENT_NAMESPACES } from "@/i18n/client-messages";

// The checkout page of the shop (store-api.md 38) answers under
// `/en/checkout` and `/de/kasse`. The page after the payment has one path
// in both languages, and stays where it was.

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));

describe("the addresses of the checkout", () => {
  it("are /en/checkout and /de/kasse", () => {
    expect(routing.pathnames["/checkout"]).toEqual({
      en: "/checkout",
      de: "/kasse",
    });
  });

  it("is a page of its own frame, and no longer a way to the cart", () => {
    expect(existsSync(file("./page.tsx"))).toBe(true);
    expect(existsSync(file("../layout.tsx"))).toBe(true);
    // One page per address: the redirect of 2026-12-28 is gone.
    expect(existsSync(file("../../(shop)/checkout/page.tsx"))).toBe(false);
  });

  it("the page after the payment stays in the frame of the shop", () => {
    expect(existsSync(file("../../(shop)/checkout/complete/page.tsx"))).toBe(
      true,
    );
  });

  it("brings the texts of an address and of the boxes of a bill", () => {
    for (const namespace of ["checkout", "address", "shipping"] as const) {
      expect(CLIENT_NAMESPACES).toContain(namespace);
    }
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

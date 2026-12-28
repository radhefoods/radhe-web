import { describe, expect, it } from "vitest";
import { withoutCancelledCheckout } from "./cancelled";

// The cart says once that nothing was charged, and takes the parameter
// out of the address (store-api.md 37).

describe("withoutCancelledCheckout", () => {
  it("is the cart's address without the parameter", () => {
    expect(
      withoutCancelledCheckout(
        "https://www.radhefoods.de/en/cart?checkout=cancelled",
      ),
    ).toBe("/en/cart");
    expect(
      withoutCancelledCheckout(
        "https://www.radhefoods.de/de/warenkorb?checkout=cancelled",
      ),
    ).toBe("/de/warenkorb");
  });

  it("keeps what else the address holds", () => {
    expect(
      withoutCancelledCheckout(
        "https://www.radhefoods.de/en/cart?utm_source=mail&checkout=cancelled#cart-way-on",
      ),
    ).toBe("/en/cart?utm_source=mail#cart-way-on");
  });

  it("is nothing for any other address", () => {
    expect(
      withoutCancelledCheckout("https://www.radhefoods.de/en/cart"),
    ).toBeNull();
    expect(
      withoutCancelledCheckout(
        "https://www.radhefoods.de/en/cart?checkout=complete",
      ),
    ).toBeNull();
    expect(withoutCancelledCheckout("not an address")).toBeNull();
  });
});

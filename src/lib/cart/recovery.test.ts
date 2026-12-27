import { describe, expect, it } from "vitest";
import { CART_MAX_LINES } from "./guest-cart";
import { missingFromCart, recoveryMove, recoveryTokenOf } from "./recovery";

const A = "66f700000000000000000001";
const B = "66f700000000000000000002";
const C = "66f700000000000000000003";
const PRODUCT = "66f600000000000000000001";

describe("missingFromCart", () => {
  it("gives the whole cart of the reminder to an empty cart", () => {
    expect(
      missingFromCart(
        [
          { productId: PRODUCT, variantId: A, quantity: 2 },
          { productId: PRODUCT, variantId: B, quantity: 1 },
        ],
        [],
      ),
    ).toEqual([
      { variantId: A, quantity: 2 },
      { variantId: B, quantity: 1 },
    ]);
  });

  it("adds only the pack sizes the cart does not hold", () => {
    expect(
      missingFromCart(
        [
          { productId: PRODUCT, variantId: A, quantity: 2 },
          { productId: PRODUCT, variantId: B, quantity: 1 },
        ],
        [{ variantId: A, quantity: 5 }],
      ),
    ).toEqual([{ variantId: B, quantity: 1 }]);
  });

  it("never lowers and never raises a quantity the cart holds", () => {
    // Fewer in the cart than in the reminder: the later choice counts.
    expect(
      missingFromCart(
        [{ productId: PRODUCT, variantId: A, quantity: 9 }],
        [{ variantId: A, quantity: 1 }],
      ),
    ).toEqual([]);
    expect(
      missingFromCart(
        [{ productId: PRODUCT, variantId: A, quantity: 1 }],
        [{ variantId: A, quantity: 9 }],
      ),
    ).toEqual([]);
  });

  it("drops what is no line of a cart", () => {
    expect(
      missingFromCart(
        [
          { variantId: "not-an-id", quantity: 1 },
          { variantId: A, quantity: 0 },
          { variantId: B, quantity: 1.5 },
          { variantId: C, quantity: 3 },
          { variantId: C, quantity: 7 },
          null,
          "text",
        ],
        [],
      ),
    ).toEqual([{ variantId: C, quantity: 3 }]);
    expect(missingFromCart(undefined, [])).toEqual([]);
    expect(missingFromCart({ items: [] }, [])).toEqual([]);
  });

  it("adds no more lines than a cart may hold", () => {
    const held = Array.from({ length: CART_MAX_LINES - 1 }, (_, index) => ({
      variantId: `66f8${String(index).padStart(20, "0")}`,
      quantity: 1,
    }));
    expect(
      missingFromCart(
        [
          { variantId: A, quantity: 1 },
          { variantId: B, quantity: 1 },
        ],
        held,
      ),
    ).toEqual([{ variantId: A, quantity: 1 }]);
  });
});

describe("recoveryMove", () => {
  const items = [{ productId: PRODUCT, variantId: A, quantity: 2 }];
  const empty = { ready: true, items: [] };

  it("says in place that the cart was ordered, whoever is here", () => {
    for (const who of ["loading", "guest", "customer"] as const) {
      expect(
        recoveryMove(
          { status: "ordered", signInRequired: false, items: [] },
          who,
          { ready: false, items: [] },
        ),
      ).toEqual({ kind: "ordered" });
    }
  });

  it("opens the cart for a cart with nothing left, and adds nothing", () => {
    expect(
      recoveryMove(
        { status: "empty", signInRequired: false, items: [] },
        "loading",
        { ready: false, items: [] },
      ),
    ).toEqual({ kind: "cart", add: [] });
  });

  it("sends the cart of an account to the sign-in, or to the cart when signed in", () => {
    const account = {
      status: "ready" as const,
      signInRequired: true,
      items: [],
    };
    expect(recoveryMove(account, "loading", empty)).toEqual({ kind: "wait" });
    expect(recoveryMove(account, "guest", empty)).toEqual({ kind: "signIn" });
    expect(recoveryMove(account, "customer", empty)).toEqual({
      kind: "cart",
      add: [],
    });
  });

  it("puts nothing of an account's answer into a cart", () => {
    // The API sends no items for an account; if it did, they stay out.
    expect(
      recoveryMove(
        { status: "ready", signInRequired: true, items },
        "customer",
        empty,
      ),
    ).toEqual({ kind: "cart", add: [] });
  });

  it("waits for the cart of the browser before adding a guest's cart", () => {
    const guest = { status: "ready", signInRequired: false, items } as const;
    expect(recoveryMove(guest, "guest", { ready: false, items: [] })).toEqual({
      kind: "wait",
    });
    expect(recoveryMove(guest, "guest", empty)).toEqual({
      kind: "cart",
      add: [{ variantId: A, quantity: 2 }],
    });
  });

  it("adds to a cart that holds something only what it does not hold", () => {
    expect(
      recoveryMove(
        {
          status: "ready",
          signInRequired: false,
          items: [
            { productId: PRODUCT, variantId: A, quantity: 2 },
            { productId: PRODUCT, variantId: B, quantity: 4 },
          ],
        },
        "guest",
        { ready: true, items: [{ variantId: A, quantity: 1 }] },
      ),
    ).toEqual({ kind: "cart", add: [{ variantId: B, quantity: 4 }] });
  });

  it("opens the cart for a status it does not know", () => {
    expect(
      recoveryMove(
        { status: "paused" as never, signInRequired: false, items },
        "guest",
        empty,
      ),
    ).toEqual({ kind: "cart", add: [] });
  });
});

describe("recoveryTokenOf", () => {
  it("reads the token as it came", () => {
    expect(recoveryTokenOf("?token=abc.DEF-123_x")).toBe("abc.DEF-123_x");
    expect(recoveryTokenOf("?utm_source=mail&token=abc")).toBe("abc");
  });

  it("says null when there is none", () => {
    expect(recoveryTokenOf("")).toBeNull();
    expect(recoveryTokenOf("?token=")).toBeNull();
    expect(recoveryTokenOf("?token=%20")).toBeNull();
    expect(recoveryTokenOf("?other=1")).toBeNull();
  });
});

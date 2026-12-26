import { describe, expect, it } from "vitest";
import {
  CART_KEY_KEY,
  cartSignature,
  cartToSend,
  forgetCartKey,
  loadCartKey,
  newCartKey,
  saveCartKey,
} from "./cart-key";

const A = "66f4a0c1e4b0f1a2b3c4d5e7";
const B = "66f6a0c1e4b0f1a2b3c4d5e9";
const KEY = "5e0c2a0e-4b6b-4c53-9b0a-7d2f6a1c9e10";

function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

describe("cartSignature", () => {
  it("is the same for the same cart in another order", () => {
    expect(
      cartSignature([
        { variantId: A, quantity: 2 },
        { variantId: B, quantity: 1 },
      ]),
    ).toBe(
      cartSignature([
        { variantId: B, quantity: 1 },
        { variantId: A, quantity: 2 },
      ]),
    );
  });

  it("changes with a quantity, and is empty for an empty cart", () => {
    expect(cartSignature([{ variantId: A, quantity: 2 }])).not.toBe(
      cartSignature([{ variantId: A, quantity: 3 }]),
    );
    expect(cartSignature([])).toBe("");
  });
});

describe("cartToSend", () => {
  const cart = [{ variantId: A, quantity: 2 }];

  it("sends a cart that was never sent", () => {
    expect(cartToSend(cart, null)).toEqual({ signature: `${A}:2` });
    expect(cartToSend(cart, { key: KEY, sent: null })).toEqual({
      signature: `${A}:2`,
    });
  });

  it("begins no record with an empty cart", () => {
    expect(cartToSend([], null)).toBeNull();
    expect(cartToSend([], { key: KEY, sent: null })).toBeNull();
  });

  it("does not send a cart again unchanged", () => {
    expect(cartToSend(cart, { key: KEY, sent: `${A}:2` })).toBeNull();
  });

  it("sends a changed cart, and a recorded cart that was emptied", () => {
    expect(cartToSend(cart, { key: KEY, sent: `${A}:1` })).toEqual({
      signature: `${A}:2`,
    });
    expect(cartToSend([], { key: KEY, sent: `${A}:2` })).toEqual({
      signature: "",
    });
    expect(cartToSend([], { key: KEY, sent: "" })).toBeNull();
  });
});

describe("the kept key", () => {
  it("is made as a UUID", () => {
    expect(newCartKey()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(newCartKey()).not.toBe(newCartKey());
  });

  it("is kept with what was sent, and dropped", () => {
    const storage = memory();
    expect(loadCartKey(storage)).toBeNull();
    expect(saveCartKey({ key: KEY, sent: null }, storage)).toBe(true);
    expect(loadCartKey(storage)).toEqual({ key: KEY, sent: null });
    saveCartKey({ key: KEY, sent: `${A}:2` }, storage);
    expect(loadCartKey(storage)).toEqual({ key: KEY, sent: `${A}:2` });
    forgetCartKey(storage);
    expect(loadCartKey(storage)).toBeNull();
    expect(storage.data.has(CART_KEY_KEY)).toBe(false);
  });

  it("is none for what storage holds by mistake, and without storage", () => {
    const storage = memory();
    storage.setItem(CART_KEY_KEY, "not json");
    expect(loadCartKey(storage)).toBeNull();
    storage.setItem(CART_KEY_KEY, JSON.stringify({ key: "abc" }));
    expect(loadCartKey(storage)).toBeNull();
    expect(loadCartKey(null)).toBeNull();
    expect(saveCartKey({ key: KEY, sent: null }, null)).toBe(false);
  });
});

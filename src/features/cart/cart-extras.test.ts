import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CART_EXTRAS_STORAGE,
  NOTE_MAX,
  NO_EXTRAS,
  cartExtras,
  forgetCartExtras,
  parseCartExtras,
  resetCartExtrasForTests,
  updateCartExtras,
} from "./cart-extras";

// What the cart keeps beside its products until the order is paid
// (store-api.md 37): a visitor's code with the address confirmed for it,
// the note and the box for news.

function fakeSession() {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  };
}

describe("parseCartExtras", () => {
  it("reads nothing from nothing, and from what is not the shop's", () => {
    expect(parseCartExtras(null)).toEqual(NO_EXTRAS);
    expect(parseCartExtras("")).toEqual(NO_EXTRAS);
    expect(parseCartExtras("{not json")).toEqual(NO_EXTRAS);
    expect(parseCartExtras('"a text"')).toEqual(NO_EXTRAS);
    expect(parseCartExtras("null")).toEqual(NO_EXTRAS);
  });

  it("keeps what it knows and drops the rest", () => {
    expect(
      parseCartExtras(
        JSON.stringify({
          discountCode: " DIWALI10 ",
          email: "priya@example.com",
          emailToken: "proof-of-the-address",
          note: "Ring twice",
          news: true,
          somethingElse: "x",
        }),
      ),
    ).toEqual({
      discountCode: "DIWALI10",
      email: "priya@example.com",
      emailToken: "proof-of-the-address",
      note: "Ring twice",
      news: true,
    });
  });

  it("keeps no address without a code and no proof without an address", () => {
    expect(
      parseCartExtras(
        JSON.stringify({ email: "priya@example.com", emailToken: "proof" }),
      ),
    ).toEqual(NO_EXTRAS);
    expect(
      parseCartExtras(
        JSON.stringify({ discountCode: "VIP", emailToken: "proof" }),
      ),
    ).toEqual({ ...NO_EXTRAS, discountCode: "VIP" });
  });

  it("never ticks the box by itself and cuts a note at 500 characters", () => {
    expect(parseCartExtras(JSON.stringify({ news: "yes" })).news).toBe(false);
    expect(parseCartExtras(JSON.stringify({ news: 1 })).news).toBe(false);
    const long = parseCartExtras(JSON.stringify({ note: "x".repeat(600) }));
    expect(long.note).toHaveLength(NOTE_MAX);
  });
});

describe("the extras of the cart", () => {
  let session: ReturnType<typeof fakeSession>;

  beforeEach(() => {
    session = fakeSession();
    vi.stubGlobal("window", { sessionStorage: session });
    resetCartExtrasForTests();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    resetCartExtrasForTests();
  });

  it("start empty and are kept for the tab", () => {
    expect(cartExtras()).toEqual(NO_EXTRAS);
    updateCartExtras({ note: "Ring twice", news: true });
    expect(cartExtras()).toMatchObject({ note: "Ring twice", news: true });
    expect(JSON.parse(session.entries.get(CART_EXTRAS_STORAGE)!)).toMatchObject(
      { note: "Ring twice", news: true },
    );
    // A new page of the same tab (the way back from Stripe) finds them.
    resetCartExtrasForTests();
    expect(cartExtras()).toMatchObject({ note: "Ring twice", news: true });
  });

  it("change one thing and keep the rest", () => {
    updateCartExtras({ discountCode: "VIP", note: "Hinterhaus" });
    updateCartExtras({ email: "priya@example.com" });
    updateCartExtras({ emailToken: "proof" });
    expect(cartExtras()).toEqual({
      discountCode: "VIP",
      email: "priya@example.com",
      emailToken: "proof",
      note: "Hinterhaus",
      news: false,
    });
    // Another address: the proof of the first one goes.
    updateCartExtras({ email: "other@example.com", emailToken: null });
    expect(cartExtras().emailToken).toBeNull();
    // The code goes: its address and proof go with it; the note stays.
    updateCartExtras({ discountCode: null });
    expect(cartExtras()).toEqual({ ...NO_EXTRAS, note: "Hinterhaus" });
  });

  it("are forgotten once the order is paid, and leave no entry", () => {
    updateCartExtras({ discountCode: "VIP", note: "x", news: true });
    forgetCartExtras();
    expect(cartExtras()).toEqual(NO_EXTRAS);
    expect(session.entries.has(CART_EXTRAS_STORAGE)).toBe(false);
  });

  it("leave no entry when everything is taken back", () => {
    updateCartExtras({ note: "x" });
    updateCartExtras({ note: "" });
    expect(session.entries.has(CART_EXTRAS_STORAGE)).toBe(false);
  });

  it("live in memory when the storage is blocked", () => {
    vi.stubGlobal("window", {
      get sessionStorage(): Storage {
        throw new Error("blocked");
      },
    });
    resetCartExtrasForTests();
    updateCartExtras({ note: "still here" });
    expect(cartExtras().note).toBe("still here");
  });
});

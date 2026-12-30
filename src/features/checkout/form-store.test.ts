import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHECKOUT_FORM_STORAGE,
  checkoutForm,
  forgetCheckoutForm,
  parseCheckoutForm,
  resetCheckoutFormForTests,
  updateCheckoutForm,
} from "./form-store";
import { EMPTY_CHECKOUT_FORM, NO_ADDRESS } from "./form-values";

// The form of the checkout page, kept for the tab (store-api.md 38): a
// page that is loaded again finds the form as it was typed.

function fakeSession() {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  };
}

const address = {
  ...NO_ADDRESS,
  firstName: "Anna",
  lastName: "Berg",
  street: "Am Alten Markt",
  houseNumber: "12 a",
  postalCode: "60313",
  city: "Frankfurt am Main",
  phone: "0151 1234567",
};

describe("parseCheckoutForm", () => {
  it("reads an empty form from nothing, and from what is not the shop's", () => {
    for (const raw of [null, "", "{not json", '"a text"', "null", "[]"]) {
      expect(parseCheckoutForm(raw)).toEqual(EMPTY_CHECKOUT_FORM);
    }
  });

  it("keeps what it knows and drops the rest", () => {
    expect(
      parseCheckoutForm(
        JSON.stringify({
          email: "anna@example.com",
          address: { ...address, label: "Home", isDefault: true, extra: "x" },
          billingSame: false,
          billing: { ...address, firstName: "Berta" },
          clientSecret: "cs_test_x_secret_y",
          card: "4242",
        }),
      ),
    ).toEqual({
      email: "anna@example.com",
      address,
      billingSame: false,
      // A billing address has no phone number.
      billing: { ...address, firstName: "Berta", phone: "" },
    });
  });

  it("has the box ticked unless the customer unticked it", () => {
    expect(parseCheckoutForm("{}").billingSame).toBe(true);
    expect(parseCheckoutForm('{"billingSame":"no"}').billingSame).toBe(true);
    expect(parseCheckoutForm('{"billingSame":false}').billingSame).toBe(false);
  });

  it("cuts a field to what the form allows", () => {
    const parsed = parseCheckoutForm(
      JSON.stringify({
        email: "x".repeat(300),
        address: { firstName: "a".repeat(200), postalCode: "603131234" },
      }),
    );
    expect(parsed.email).toHaveLength(254);
    expect(parsed.address.firstName).toHaveLength(80);
    expect(parsed.address.postalCode).toBe("60313");
  });

  it("takes no value that is not a text", () => {
    expect(
      parseCheckoutForm(
        JSON.stringify({ email: 5, address: { city: ["x"] }, billing: "x" }),
      ),
    ).toEqual(EMPTY_CHECKOUT_FORM);
  });
});

describe("the form kept for the tab", () => {
  let session: ReturnType<typeof fakeSession>;

  beforeEach(() => {
    session = fakeSession();
    vi.stubGlobal("window", { sessionStorage: session });
    resetCheckoutFormForTests();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    resetCheckoutFormForTests();
  });

  it("is empty at first", () => {
    expect(checkoutForm()).toEqual(EMPTY_CHECKOUT_FORM);
    expect(session.entries.size).toBe(0);
  });

  it("keeps a change in session storage, and the rest of the form with it", () => {
    updateCheckoutForm({ email: "anna@example.com" });
    updateCheckoutForm({ address });
    expect(checkoutForm()).toEqual({
      ...EMPTY_CHECKOUT_FORM,
      email: "anna@example.com",
      address,
    });
    expect(JSON.parse(session.entries.get(CHECKOUT_FORM_STORAGE)!)).toEqual(
      checkoutForm(),
    );
  });

  it("is there again after the page was loaded again", () => {
    updateCheckoutForm({ address, billingSame: false });
    resetCheckoutFormForTests();
    expect(checkoutForm()).toEqual({
      ...EMPTY_CHECKOUT_FORM,
      address,
      billingSame: false,
    });
  });

  it("is forgotten once the order is paid", () => {
    updateCheckoutForm({ address });
    forgetCheckoutForm();
    expect(checkoutForm()).toEqual(EMPTY_CHECKOUT_FORM);
    expect(session.entries.has(CHECKOUT_FORM_STORAGE)).toBe(false);
  });

  it("lives in memory when the storage is blocked", () => {
    vi.stubGlobal("window", {
      get sessionStorage(): Storage {
        throw new Error("blocked");
      },
    });
    resetCheckoutFormForTests();
    updateCheckoutForm({ email: "anna@example.com" });
    expect(checkoutForm().email).toBe("anna@example.com");
  });
});

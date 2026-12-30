import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import {
  EMPTY_CHECKOUT_FORM,
  checkoutFormErrors,
  checkoutFormInput,
  formProblemOf,
  formStamp,
  isValidForm,
  refusedFields,
  type CheckoutFormValues,
} from "./form";
import { NO_ADDRESS } from "./form-values";

// The form of the checkout page of the shop (store-api.md 38): what is
// not valid yet, what the form call sends, and what each refusal of that
// call means for the page.

const address = {
  ...NO_ADDRESS,
  firstName: " Anna Maria ",
  lastName: "van der Berg",
  street: "Am Alten Markt",
  houseNumber: "12 a",
  additionalLine: "3. OG",
  postalCode: "60313",
  city: "Frankfurt am Main",
  phone: "0151 1234 5678",
};

const billing = {
  ...NO_ADDRESS,
  firstName: "Berta",
  lastName: "Berg",
  company: "Berg GmbH",
  street: "Kaiserstraße",
  houseNumber: "5",
  postalCode: "60311",
  city: "Frankfurt am Main",
};

const filled: CheckoutFormValues = {
  email: " Anna@Example.com ",
  address,
  billingSame: true,
  billing: NO_ADDRESS,
};

const nothing = { note: "", news: false };
const visitor = { needsEmail: true, asksForNews: true };
const customer = { needsEmail: false, asksForNews: true };

function error(status: number, code: string, details?: unknown): ApiError {
  return new ApiError({ status, code, message: code, details });
}

describe("what is wrong with the form", () => {
  it("nothing, for a form that is filled in", () => {
    const errors = checkoutFormErrors(filled, { needsEmail: true });
    expect(errors).toEqual({ address: {}, billing: {} });
    expect(isValidForm(errors)).toBe(true);
  });

  it("every required field of an empty form, and the email of a visitor", () => {
    const errors = checkoutFormErrors(EMPTY_CHECKOUT_FORM, {
      needsEmail: true,
    });
    expect(errors.email).toBe("emailInvalid");
    expect(errors.address).toEqual({
      firstName: "required",
      lastName: "required",
      street: "required",
      houseNumber: "required",
      postalCode: "postalCode",
      city: "required",
    });
    // The box "the same as the delivery address" is ticked: nothing to fill in.
    expect(errors.billing).toEqual({});
    expect(isValidForm(errors)).toBe(false);
  });

  it("no email is asked of a signed-in customer", () => {
    const errors = checkoutFormErrors(
      { ...filled, email: "" },
      { needsEmail: false },
    );
    expect(errors.email).toBeUndefined();
    expect(isValidForm(errors)).toBe(true);
  });

  it("takes a phone number typed the German way, and none at all", () => {
    for (const phone of [
      "0151 1234 5678",
      "+49 151 12345678",
      "0049 151 12345678",
      "",
    ]) {
      const errors = checkoutFormErrors(
        { ...filled, address: { ...address, phone } },
        { needsEmail: true },
      );
      expect(errors.address).toEqual({});
    }
    expect(
      checkoutFormErrors(
        { ...filled, address: { ...address, phone: "12" } },
        { needsEmail: true },
      ).address,
    ).toEqual({ phone: "phone" });
  });

  it("checks the billing address only while the box is not ticked", () => {
    const errors = checkoutFormErrors(
      { ...filled, billingSame: false, billing: { ...billing, city: " " } },
      { needsEmail: true },
    );
    expect(errors.billing).toEqual({ city: "required" });
    expect(isValidForm(errors)).toBe(false);
    expect(
      isValidForm(
        checkoutFormErrors(
          { ...filled, billingSame: false, billing },
          { needsEmail: true },
        ),
      ),
    ).toBe(true);
  });

  it("a five-digit postal code is asked for", () => {
    expect(
      checkoutFormErrors(
        { ...filled, address: { ...address, postalCode: "6031" } },
        { needsEmail: true },
      ).address,
    ).toEqual({ postalCode: "postalCode" });
  });
});

describe("the body of the form call", () => {
  it("is the whole form: the email of a visitor, the address field by field, no billing address", () => {
    expect(checkoutFormInput(filled, nothing, visitor)).toEqual({
      email: "anna@example.com",
      address: {
        firstName: "Anna Maria",
        lastName: "van der Berg",
        company: null,
        street: "Am Alten Markt",
        houseNumber: "12 a",
        additionalLine: "3. OG",
        postalCode: "60313",
        city: "Frankfurt am Main",
        countryCode: "DE",
        // Typed the German way, sent in the international format.
        phone: "+4915112345678",
      },
      billingAddress: null,
      marketingOptIn: false,
      note: null,
    });
  });

  it("does not compose a name or a street line: the fields travel as they are", () => {
    const { address: sent } = checkoutFormInput(filled, nothing, visitor);
    expect(sent).not.toHaveProperty("name");
    expect(sent).not.toHaveProperty("line1");
    expect(sent.street).toBe("Am Alten Markt");
    expect(sent.houseNumber).toBe("12 a");
  });

  it("leaves the email out where the API does not look at it", () => {
    expect(checkoutFormInput(filled, nothing, customer)).not.toHaveProperty(
      "email",
    );
  });

  it("an empty phone number is no phone number", () => {
    expect(
      checkoutFormInput(
        { ...filled, address: { ...address, phone: "  " } },
        nothing,
        visitor,
      ).address.phone,
    ).toBeNull();
  });

  it("sends the billing address while the box is not ticked, without a phone number", () => {
    const { billingAddress } = checkoutFormInput(
      {
        ...filled,
        billingSame: false,
        billing: { ...billing, phone: "+4915112345678" },
      },
      nothing,
      visitor,
    );
    expect(billingAddress).toEqual({
      firstName: "Berta",
      lastName: "Berg",
      company: "Berg GmbH",
      street: "Kaiserstraße",
      houseNumber: "5",
      postalCode: "60311",
      city: "Frankfurt am Main",
      countryCode: "DE",
    });
  });

  it("sends no billing address while the box is ticked, whatever its fields hold", () => {
    expect(
      checkoutFormInput(
        { ...filled, billingSame: true, billing },
        nothing,
        visitor,
      ).billingAddress,
    ).toBeNull();
  });

  it("carries the note as it stands, and null when there is none", () => {
    expect(
      checkoutFormInput(
        filled,
        { note: "  Ring twice \n", news: false },
        visitor,
      ).note,
    ).toBe("Ring twice");
    expect(
      checkoutFormInput(filled, { note: "   ", news: false }, visitor).note,
    ).toBeNull();
  });

  it("carries the box as it stands while the page has it, and not at all otherwise", () => {
    expect(
      checkoutFormInput(filled, { note: "", news: true }, visitor)
        .marketingOptIn,
    ).toBe(true);
    // Ticked and unticked again: said, so the tick of before is taken back.
    expect(
      checkoutFormInput(filled, { note: "", news: false }, visitor)
        .marketingOptIn,
    ).toBe(false);
    // The box is not on the page (the newsletter is off, or the customer
    // said yes before): a tick kept from before does not travel.
    expect(
      checkoutFormInput(
        filled,
        { note: "", news: true },
        { needsEmail: true, asksForNews: false },
      ),
    ).not.toHaveProperty("marketingOptIn");
  });

  it("has the same stamp for the same form, another for a changed one", () => {
    const one = formStamp(checkoutFormInput(filled, nothing, visitor));
    expect(formStamp(checkoutFormInput({ ...filled }, nothing, visitor))).toBe(
      one,
    );
    expect(
      formStamp(
        checkoutFormInput(
          { ...filled, address: { ...address, city: "Offenbach" } },
          nothing,
          visitor,
        ),
      ),
    ).not.toBe(one);
    expect(
      formStamp(
        checkoutFormInput(filled, { note: "Hi", news: false }, visitor),
      ),
    ).not.toBe(one);
  });
});

describe("an error of the form call", () => {
  it("400 VALIDATION_FAILED: the fields the API names, with its words", () => {
    const refused = error(400, "VALIDATION_FAILED", [
      {
        field: "address.postalCode",
        problems: ["postalCode must be 5 digits"],
      },
      { field: "billingAddress.city", problems: ["city should not be empty"] },
      { field: "email", problems: ["email must be an email"] },
      { field: "note", problems: ["note is too long"] },
      // Not a field of this form.
      { field: "address.label", problems: ["nope"] },
      { field: "billingAddress.phone", problems: ["nope"] },
    ]);
    expect(formProblemOf(refused)).toEqual({
      kind: "fields",
      fields: {
        email: ["email must be an email"],
        note: ["note is too long"],
        address: { postalCode: ["postalCode must be 5 digits"] },
        billing: { city: ["city should not be empty"] },
      },
    });
  });

  it("names the country of an address", () => {
    expect(
      refusedFields(
        error(400, "VALIDATION_FAILED", [
          { field: "address.countryCode", problems: ["must be DE"] },
        ]),
      ).address,
    ).toEqual({ countryCode: ["must be DE"] });
  });

  it("403 CUSTOMER_BLOCKED: the account or the address cannot place orders", () => {
    expect(formProblemOf(error(403, "CUSTOMER_BLOCKED"))).toEqual({
      kind: "blocked",
    });
  });

  it("409 DELIVERY_COUNTRY_NOT_SERVED", () => {
    expect(
      formProblemOf(
        error(409, "DELIVERY_COUNTRY_NOT_SERVED", {
          countryCode: "DE",
          countries: ["AT"],
        }),
      ),
    ).toEqual({ kind: "country" });
  });

  it.each(["completed", "processing"])(
    "409 CHECKOUT_NOT_OPEN (%s): the page after the payment",
    (status) => {
      expect(
        formProblemOf(error(409, "CHECKOUT_NOT_OPEN", { status })),
      ).toEqual({ kind: "complete" });
    },
  );

  it.each(["replaced", "expired", "failed", "open"])(
    "409 CHECKOUT_NOT_OPEN (%s): a new checkout",
    (status) => {
      expect(
        formProblemOf(error(409, "CHECKOUT_NOT_OPEN", { status })),
      ).toEqual({ kind: "restart" });
    },
  );

  it("409 CHECKOUT_NOT_OPEN without details: a new checkout", () => {
    expect(formProblemOf(error(409, "CHECKOUT_NOT_OPEN"))).toEqual({
      kind: "restart",
    });
  });

  it("404 CHECKOUT_NOT_FOUND: a new checkout", () => {
    expect(formProblemOf(error(404, "CHECKOUT_NOT_FOUND"))).toEqual({
      kind: "restart",
    });
  });

  it("the API was not reached: the form is sent again later", () => {
    expect(formProblemOf(error(0, "NETWORK_ERROR"))).toEqual({
      kind: "unavailable",
    });
  });

  it("anything else is said by its own text", () => {
    const limited = error(429, "RATE_LIMITED");
    expect(formProblemOf(limited)).toEqual({ kind: "other", error: limited });
    const thrown = new Error("boom");
    expect(formProblemOf(thrown)).toEqual({ kind: "other", error: thrown });
  });
});

import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import {
  BILLING_FIELDS,
  EMPTY_ADDRESS,
  addressSchema,
  addressToFormValues,
  billingValuesOf,
  checkoutAddressSchema,
  refusedBillingFields,
  toAddressInput,
  toBillingAddressInput,
  toCheckoutAddressInput,
  type AddressFormValues,
} from "./address-schema";

const valid: AddressFormValues = {
  ...EMPTY_ADDRESS,
  firstName: "Max",
  lastName: "Müller",
  street: "Hauptstraße",
  houseNumber: "12a",
  postalCode: "60311",
  city: "Frankfurt am Main",
};

function problems(values: AddressFormValues): Record<string, string> {
  const result = addressSchema.safeParse(values);
  if (result.success) return {};
  return Object.fromEntries(
    result.error.issues.map((issue) => [issue.path.join("."), issue.message]),
  );
}

describe("address form", () => {
  it("accepts a complete German address", () => {
    expect(problems(valid)).toEqual({});
  });

  it("asks for every required field", () => {
    expect(problems(EMPTY_ADDRESS)).toEqual({
      firstName: "required",
      lastName: "required",
      street: "required",
      houseNumber: "required",
      postalCode: "postalCode",
      city: "required",
    });
  });

  it("wants exactly five digits as postcode", () => {
    expect(problems({ ...valid, postalCode: "6031" })).toHaveProperty(
      "postalCode",
    );
    expect(problems({ ...valid, postalCode: "603111" })).toHaveProperty(
      "postalCode",
    );
    expect(problems({ ...valid, postalCode: "6O311" })).toHaveProperty(
      "postalCode",
    );
    expect(problems({ ...valid, postalCode: " 60311 " })).toEqual({});
  });

  it("respects the lengths of the API", () => {
    expect(problems({ ...valid, firstName: "x".repeat(81) })).toEqual({
      firstName: "tooLong",
    });
    expect(problems({ ...valid, houseNumber: "x".repeat(21) })).toEqual({
      houseNumber: "tooLong",
    });
    expect(problems({ ...valid, company: "x".repeat(121) })).toEqual({
      company: "tooLong",
    });
  });

  it("accepts a phone number as people type it, with country code", () => {
    expect(problems({ ...valid, phone: "+49 151 1234-5678" })).toEqual({});
    expect(problems({ ...valid, phone: "0151 12345678" })).toEqual({
      phone: "phone",
    });
    expect(problems({ ...valid, phone: "+49" })).toEqual({ phone: "phone" });
  });
});

describe("toAddressInput", () => {
  it("sends null for empty optional fields and a clean phone number", () => {
    expect(
      toAddressInput({ ...valid, phone: "+49 (151) 1234-5678", company: " " }),
    ).toEqual({
      label: null,
      firstName: "Max",
      lastName: "Müller",
      company: null,
      street: "Hauptstraße",
      houseNumber: "12a",
      additionalLine: null,
      postalCode: "60311",
      city: "Frankfurt am Main",
      countryCode: "DE",
      phone: "+4915112345678",
      isDefault: false,
    });
  });

  it("trims what was typed", () => {
    expect(toAddressInput({ ...valid, city: "  Berlin " }).city).toBe("Berlin");
  });

  it("keeps a label of up to 30 characters, empty as null", () => {
    expect(toAddressInput({ ...valid, label: " Mummy " }).label).toBe("Mummy");
    expect(problems({ ...valid, label: "x".repeat(31) })).toEqual({
      label: "tooLong",
    });
  });
});

describe("addressToFormValues", () => {
  it("fills the form from a stored address", () => {
    expect(
      addressToFormValues({
        id: "66e1a2b3c4d5e6f7a8b9c0d1",
        label: null,
        firstName: "Max",
        lastName: "Müller",
        company: null,
        street: "Hauptstraße",
        houseNumber: "12a",
        additionalLine: "2. OG",
        postalCode: "60311",
        city: "Frankfurt am Main",
        countryCode: "DE",
        phone: null,
        isDefault: true,
      }),
    ).toEqual({
      ...valid,
      additionalLine: "2. OG",
      isDefault: true,
    });
  });
});

describe("the address of a guest order", () => {
  it("goes without label and standard flag, empty optional fields as null", async () => {
    const { toGuestAddressInput } = await import("./address-schema");
    const input = toGuestAddressInput({ ...valid, isDefault: true });
    expect(input).toEqual({
      firstName: valid.firstName,
      lastName: valid.lastName,
      company: valid.company || null,
      street: valid.street,
      houseNumber: valid.houseNumber,
      additionalLine: valid.additionalLine || null,
      postalCode: valid.postalCode,
      city: valid.city,
      countryCode: "DE",
      phone: valid.phone ? valid.phone.replace(/[\s\-()/.]/g, "") : null,
    });
    expect(input).not.toHaveProperty("label");
    expect(input).not.toHaveProperty("isDefault");
  });
});

describe("the delivery address of the checkout page (store-api.md 38)", () => {
  it("takes a phone number typed the German way, which the address book does not", () => {
    const typed = { ...valid, phone: "0151 1234567" };
    expect(checkoutAddressSchema.safeParse(typed).success).toBe(true);
    expect(addressSchema.safeParse(typed).success).toBe(false);
  });

  it("refuses what is no phone number, and has the other rules of a saved address", () => {
    expect(
      checkoutAddressSchema.safeParse({ ...valid, phone: "12" }).success,
    ).toBe(false);
    expect(
      checkoutAddressSchema.safeParse({ ...valid, postalCode: "6031" }).success,
    ).toBe(false);
    expect(checkoutAddressSchema.safeParse(valid).success).toBe(true);
  });

  it("is sent like the address of a guest order, with the phone number in the international format", () => {
    expect(
      toCheckoutAddressInput({
        ...valid,
        label: "Home",
        isDefault: true,
        phone: "0151 1234567",
      }),
    ).toEqual({
      firstName: "Max",
      lastName: "Müller",
      company: null,
      street: "Hauptstraße",
      houseNumber: "12a",
      additionalLine: null,
      postalCode: "60311",
      city: "Frankfurt am Main",
      countryCode: "DE",
      phone: "+491511234567",
    });
  });

  it("has no phone number when none was typed", () => {
    expect(toCheckoutAddressInput(valid).phone).toBeNull();
    expect(toCheckoutAddressInput({ ...valid, phone: "  " }).phone).toBeNull();
  });
});

describe("the billing address of an order", () => {
  it("is the eight fields and the country, and nothing the API refuses", () => {
    const input = toBillingAddressInput({
      ...valid,
      label: "Office",
      company: " Payer & Töchter ",
      additionalLine: "c/o Buchhaltung",
      phone: "+49 151 12345678",
      isDefault: true,
    });
    expect(input).toEqual({
      firstName: "Max",
      lastName: "Müller",
      company: "Payer & Töchter",
      street: "Hauptstraße",
      houseNumber: "12a",
      additionalLine: "c/o Buchhaltung",
      postalCode: "60311",
      city: "Frankfurt am Main",
      countryCode: "DE",
    });
    // The API answers 400 for any of these (doc 32).
    expect(input).not.toHaveProperty("phone");
    expect(input).not.toHaveProperty("label");
    expect(input).not.toHaveProperty("isDefault");
  });

  it("leaves an empty company and an empty second line out", () => {
    const input = toBillingAddressInput(valid);
    expect(Object.keys(input).sort()).toEqual(
      [
        "city",
        "countryCode",
        "firstName",
        "houseNumber",
        "lastName",
        "postalCode",
        "street",
      ].sort(),
    );
  });

  it("is refused by the rules of a delivery address", () => {
    expect(() =>
      toBillingAddressInput({ ...valid, postalCode: "6031" }),
    ).toThrow();
    expect(() => toBillingAddressInput({ ...valid, city: " " })).toThrow();
  });

  it("is filled from a saved address without its label, phone and standard", () => {
    const values = billingValuesOf({
      id: "66e1a2b3c4d5e6f7a8b9c0d1",
      label: "Work",
      firstName: "Max",
      lastName: "Müller",
      company: "Müller GmbH",
      street: "Hauptstraße",
      houseNumber: "12a",
      additionalLine: null,
      postalCode: "60311",
      city: "Frankfurt am Main",
      countryCode: "DE",
      phone: "+4915112345678",
      isDefault: true,
    });
    expect(values).toEqual({
      ...valid,
      company: "Müller GmbH",
      label: "",
      phone: "",
      isDefault: false,
    });
  });

  it("names the fields the API refused, in the order of the form", () => {
    const refusal = new ApiError({
      status: 400,
      code: "VALIDATION_FAILED",
      message: "The request contains invalid data.",
      details: [
        { field: "billingAddress.postalCode", problems: ["five digits"] },
        { field: "billingAddress.firstName", problems: ["too long"] },
        { field: "expectedTotal", problems: ["must be an integer"] },
        { field: "billingAddress.phone", problems: ["should not exist"] },
      ],
    });
    expect(refusedBillingFields(refusal)).toEqual(["firstName", "postalCode"]);
  });

  it("names none for a refusal about something else", () => {
    expect(
      refusedBillingFields(
        new ApiError({
          status: 400,
          code: "VALIDATION_FAILED",
          message: "The request contains invalid data.",
          details: [{ field: "postalCode", problems: ["five digits"] }],
        }),
      ),
    ).toEqual([]);
    expect(
      refusedBillingFields(
        new ApiError({
          status: 409,
          code: "ORDER_TOTAL_CHANGED",
          message: "The total has changed.",
          details: { expectedTotal: 1, total: 2 },
        }),
      ),
    ).toEqual([]);
    expect(refusedBillingFields(new Error("offline"))).toEqual([]);
  });

  it("has no phone number, label or standard among its fields", () => {
    expect([...BILLING_FIELDS]).toEqual([
      "firstName",
      "lastName",
      "company",
      "street",
      "houseNumber",
      "additionalLine",
      "postalCode",
      "city",
    ]);
  });
});

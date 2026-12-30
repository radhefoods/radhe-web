import { z } from "zod";
import { fieldProblems } from "@/lib/api/errors";
import type {
  Address,
  AddressInput,
  BillingAddressInput,
  GuestAddressInput,
} from "@/lib/api/types";
import { internationalPhone, normalizePhone } from "@/lib/format/phone";

// The delivery address form. The rules mirror the API (doc 3), so the form
// catches what the API would refuse; the messages are keys of
// `address.errors` in the translations.

const required = (max: number) =>
  z.string().trim().min(1, "required").max(max, "tooLong");
const optional = (max: number) => z.string().trim().max(max, "tooLong");

// From a module of its own: the profile page needs the helper, not zod.
export { normalizePhone };

const PHONE = /^\+[1-9]\d{6,14}$/;

export const addressSchema = z.object({
  /** The customer's own word for the address ("Home", "Work"), up to 30 characters. */
  label: optional(30),
  firstName: required(80),
  lastName: required(80),
  company: optional(120),
  street: required(120),
  houseNumber: required(20),
  additionalLine: optional(120),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{5}$/, "postalCode"),
  city: required(80),
  phone: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || PHONE.test(normalizePhone(value)),
      "phone",
    ),
  isDefault: z.boolean(),
});

export type AddressFormValues = z.infer<typeof addressSchema>;

/**
 * The delivery address of the checkout page (store-api.md 38): the rules
 * of a saved address, and a phone number that may be typed the German way
 * (`0151 1234567`); it is sent in the international format.
 */
export const checkoutAddressSchema = addressSchema.extend({
  phone: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || PHONE.test(internationalPhone(value)),
      "phone",
    ),
});

export const EMPTY_ADDRESS: AddressFormValues = {
  label: "",
  firstName: "",
  lastName: "",
  company: "",
  street: "",
  houseNumber: "",
  additionalLine: "",
  postalCode: "",
  city: "",
  phone: "",
  isDefault: false,
};

/** The address of a guest order (doc 20): a saved address without `label` and `isDefault`. */
export function toGuestAddressInput(
  values: AddressFormValues,
): GuestAddressInput {
  const input = toAddressInput(values);
  return {
    firstName: input.firstName,
    lastName: input.lastName,
    company: input.company,
    street: input.street,
    houseNumber: input.houseNumber,
    additionalLine: input.additionalLine,
    postalCode: input.postalCode,
    city: input.city,
    countryCode: "DE",
    phone: input.phone,
  };
}

/**
 * The delivery address of the form of the checkout page (doc 38): the
 * address of a guest order, with the phone number in the international
 * format whichever way it was typed.
 */
export function toCheckoutAddressInput(
  values: AddressFormValues,
): GuestAddressInput {
  const phone = values.phone.trim();
  return toGuestAddressInput({
    ...values,
    label: "",
    isDefault: false,
    phone: phone ? internationalPhone(phone) : "",
  });
}

/**
 * The fields of a billing address (doc 32), in the order of the form: a
 * delivery address without the label, the phone number and the standard.
 */
export const BILLING_FIELDS = [
  "firstName",
  "lastName",
  "company",
  "street",
  "houseNumber",
  "additionalLine",
  "postalCode",
  "city",
] as const satisfies readonly (keyof AddressFormValues)[];

export type BillingField = (typeof BILLING_FIELDS)[number];

/**
 * The billing address of a checkout (doc 32), from the form: its eight
 * fields and the country. The API refuses `phone`, `label` and `isDefault`
 * here, so none of them is sent, whatever the form holds; an empty
 * optional field is left out.
 */
export function toBillingAddressInput(
  values: AddressFormValues,
): BillingAddressInput {
  const input = toAddressInput({
    ...values,
    label: "",
    phone: "",
    isDefault: false,
  });
  return {
    firstName: input.firstName,
    lastName: input.lastName,
    ...(input.company && { company: input.company }),
    street: input.street,
    houseNumber: input.houseNumber,
    ...(input.additionalLine && { additionalLine: input.additionalLine }),
    postalCode: input.postalCode,
    city: input.city,
    countryCode: "DE",
  };
}

/**
 * A saved address as the values of the billing form: what the customer
 * fills the fields from. The label, the phone number and the standard
 * stay behind.
 */
export function billingValuesOf(address: Address): AddressFormValues {
  return {
    ...addressToFormValues(address),
    label: "",
    phone: "",
    isDefault: false,
  };
}

/**
 * The fields of the billing form a `VALIDATION_FAILED` names: the API
 * says `billingAddress.postalCode` (doc 32). In the order of the form;
 * empty when the refusal is about something else.
 */
export function refusedBillingFields(error: unknown): BillingField[] {
  const problems = fieldProblems(error);
  return BILLING_FIELDS.filter((name) => `billingAddress.${name}` in problems);
}

export function addressToFormValues(address: Address): AddressFormValues {
  return {
    label: address.label ?? "",
    firstName: address.firstName,
    lastName: address.lastName,
    company: address.company ?? "",
    street: address.street,
    houseNumber: address.houseNumber,
    additionalLine: address.additionalLine ?? "",
    postalCode: address.postalCode,
    city: address.city,
    phone: address.phone ?? "",
    isDefault: address.isDefault,
  };
}

/** What the API gets: empty optional fields become `null` (which clears them). */
export function toAddressInput(values: AddressFormValues): AddressInput {
  const parsed = addressSchema.parse(values);
  return {
    label: parsed.label || null,
    firstName: parsed.firstName,
    lastName: parsed.lastName,
    company: parsed.company || null,
    street: parsed.street,
    houseNumber: parsed.houseNumber,
    additionalLine: parsed.additionalLine || null,
    postalCode: parsed.postalCode,
    city: parsed.city,
    countryCode: "DE",
    phone: parsed.phone ? normalizePhone(parsed.phone) : null,
    isDefault: parsed.isDefault,
  };
}

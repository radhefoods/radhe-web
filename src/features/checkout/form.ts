import type { CartExtras } from "@/features/cart/cart-extras";
import { checkEmail, normalizeEmail } from "@/features/auth/validation";
import { fieldProblems, hasErrorCode, isApiError } from "@/lib/api/errors";
import type { CheckoutFormInput } from "@/lib/api/types";
import {
  BILLING_FIELDS,
  addressSchema,
  checkoutAddressSchema,
  toBillingAddressInput,
  toCheckoutAddressInput,
  type AddressFormValues,
  type BillingField,
} from "./address-schema";
import type { CheckoutFormValues } from "./form-values";

export { EMPTY_CHECKOUT_FORM, type CheckoutFormValues } from "./form-values";

/**
 * The form of the checkout page of the shop (store-api.md 38): what the
 * customer typed, what of it is not valid yet, what the form call sends,
 * and what an answer of that call that is not the form means for the
 * page. Nothing here asks the API or Stripe.js; the page does.
 */

/** The fields of the delivery address, in the order of the form. */
export const DELIVERY_FIELDS = [
  "firstName",
  "lastName",
  "company",
  "street",
  "houseNumber",
  "additionalLine",
  "postalCode",
  "city",
  "phone",
] as const satisfies readonly (keyof AddressFormValues)[];

export type DeliveryField = (typeof DELIVERY_FIELDS)[number];

/**
 * What is wrong with the form, by field: the key of a message of
 * `address.errors` for a field of an address, of `auth` for the email.
 * Empty: the form can be sent.
 */
export interface CheckoutFormErrors {
  email?: string;
  address: Partial<Record<DeliveryField, string>>;
  billing: Partial<Record<BillingField, string>>;
}

function addressErrors<Field extends string>(
  schema: typeof addressSchema,
  values: AddressFormValues,
  fields: readonly Field[],
): Partial<Record<Field, string>> {
  const result = schema.safeParse(values);
  if (result.success) return {};
  const errors: Partial<Record<Field, string>> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (
      typeof field === "string" &&
      (fields as readonly string[]).includes(field) &&
      !(field in errors)
    ) {
      errors[field as Field] = issue.message;
    }
  }
  return errors;
}

/**
 * Checks the form the way the API will (the rules of a saved address, doc
 * 3; the billing address without a phone number, doc 32).
 *
 * @param needsEmail a visitor types the address of the order; a signed-in
 *                   customer and a visitor who confirmed an address for a
 *                   discount code do not
 */
export function checkoutFormErrors(
  values: CheckoutFormValues,
  { needsEmail }: { needsEmail: boolean },
): CheckoutFormErrors {
  const email = needsEmail ? checkEmail(values.email) : null;
  return {
    ...(email && { email }),
    address: addressErrors(
      checkoutAddressSchema,
      // What this form does not ask can never be wrong.
      { ...values.address, label: "", isDefault: false },
      DELIVERY_FIELDS,
    ),
    billing: values.billingSame
      ? {}
      : addressErrors(
          addressSchema,
          { ...values.billing, label: "", phone: "", isDefault: false },
          BILLING_FIELDS,
        ),
  };
}

export function isValidForm(errors: CheckoutFormErrors): boolean {
  return (
    errors.email === undefined &&
    Object.keys(errors.address).length === 0 &&
    Object.keys(errors.billing).length === 0
  );
}

/**
 * The body of the form call: the whole form as it stands. Only for a form
 * without errors (`checkoutFormErrors`).
 *
 * - `email` only where the API looks at it (`needsEmail`), trimmed and in
 *   lower case;
 * - `billingAddress` is `null` while the box "the same as the delivery
 *   address" is ticked, whatever its fields hold;
 * - `note` is `null` when none is typed, which takes an earlier one off;
 * - `marketingOptIn` only while the page has the box, as it stands: a box
 *   that was ticked and unticked again says `false`.
 */
export function checkoutFormInput(
  values: CheckoutFormValues,
  extras: Pick<CartExtras, "note" | "news">,
  { needsEmail, asksForNews }: { needsEmail: boolean; asksForNews: boolean },
): CheckoutFormInput {
  const note = extras.note.trim();
  return {
    ...(needsEmail && { email: normalizeEmail(values.email) }),
    address: toCheckoutAddressInput(values.address),
    billingAddress: values.billingSame
      ? null
      : toBillingAddressInput(values.billing),
    ...(asksForNews && { marketingOptIn: extras.news }),
    note: note || null,
  };
}

/**
 * A form as one text: two forms that send the same have the same stamp,
 * so the page sends a form again only when it changed.
 */
export function formStamp(input: CheckoutFormInput): string {
  return JSON.stringify(input);
}

/** What an answer of the form call that is not the form means for the page. */
export type FormProblem =
  /** `400 VALIDATION_FAILED`: shown at the fields the API names. */
  | { kind: "fields"; fields: RefusedFields }
  /** `403 CUSTOMER_BLOCKED`: the account or the address cannot place orders; no payment. */
  | { kind: "blocked" }
  /** `409 DELIVERY_COUNTRY_NOT_SERVED`. */
  | { kind: "country" }
  /** The checkout was paid or is being made into an order: the page after the payment says how it stands. */
  | { kind: "complete" }
  /** The checkout is closed, replaced or unknown: a new one is started, the form stays. */
  | { kind: "restart" }
  /** The API could not be reached; the form is sent again with the next change or the click. */
  | { kind: "unavailable" }
  /** Anything else, said by its own text (the rate limit). */
  | { kind: "other"; error: unknown };

/** The fields a `VALIDATION_FAILED` of the form call names, each with the API's own words. */
export interface RefusedFields {
  email?: string[];
  note?: string[];
  address: Partial<Record<DeliveryField | "countryCode", string[]>>;
  billing: Partial<Record<BillingField | "countryCode", string[]>>;
}

/**
 * The fields of the form a refusal names: `email`, `note`,
 * `address.postalCode`, `billingAddress.city` (store-api.md 38). A field
 * the page does not have is left out.
 */
export function refusedFields(error: unknown): RefusedFields {
  const problems = fieldProblems(error);
  const refused: RefusedFields = { address: {}, billing: {} };
  for (const [field, words] of Object.entries(problems)) {
    if (field === "email" || field === "note") {
      refused[field] = words;
      continue;
    }
    const [group, name] = field.split(".");
    if (group === "address" && isOneOf(name, DELIVERY_FIELDS)) {
      refused.address[name] = words;
    } else if (group === "billingAddress" && isOneOf(name, BILLING_FIELDS)) {
      refused.billing[name] = words;
    }
  }
  return refused;
}

function isOneOf<Field extends string>(
  name: string | undefined,
  fields: readonly Field[],
): name is Field | "countryCode" {
  return (
    name === "countryCode" || (fields as readonly string[]).includes(name ?? "")
  );
}

/** What an error of the form call means for the page (the table of store-api.md 38). */
export function formProblemOf(error: unknown): FormProblem {
  if (hasErrorCode(error, "VALIDATION_FAILED")) {
    return { kind: "fields", fields: refusedFields(error) };
  }
  if (hasErrorCode(error, "CUSTOMER_BLOCKED")) return { kind: "blocked" };
  if (hasErrorCode(error, "DELIVERY_COUNTRY_NOT_SERVED")) {
    return { kind: "country" };
  }
  if (hasErrorCode(error, "CHECKOUT_NOT_OPEN")) {
    const status = error.details?.status;
    return status === "completed" || status === "processing"
      ? { kind: "complete" }
      : // `replaced`, `expired`, `failed`; `open` is a checkout of Stripe's
        // page, which this page never starts: a new one either way.
        { kind: "restart" };
  }
  if (hasErrorCode(error, "CHECKOUT_NOT_FOUND")) return { kind: "restart" };
  if (isApiError(error) && error.code === "NETWORK_ERROR") {
    return { kind: "unavailable" };
  }
  return { kind: "other", error };
}

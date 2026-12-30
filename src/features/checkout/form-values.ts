import type { AddressFormValues } from "./address-schema";

/**
 * What the customer types on the checkout page of the shop (store-api.md
 * 38), beside the note and the box for marketing emails, which the cart
 * keeps (`cart-extras`). In a module of its own, without the rules of the
 * form: what keeps the form for the tab needs the shape, not the library
 * that validates it.
 */
export interface CheckoutFormValues {
  /** A visitor's address for the order emails; not asked of a signed-in customer. */
  email: string;
  /** Where the goods go. `label` and `isDefault` are not part of this form. */
  address: AddressFormValues;
  /** "Billing address is the same as shipping address": ticked at the start. */
  billingSame: boolean;
  /** Who the invoice is made out to, while the box is not ticked. No phone number. */
  billing: AddressFormValues;
}

/** An address with nothing typed (`EMPTY_ADDRESS` of the address form). */
export const NO_ADDRESS: AddressFormValues = Object.freeze({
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
});

export const EMPTY_CHECKOUT_FORM: CheckoutFormValues = Object.freeze({
  email: "",
  address: NO_ADDRESS,
  billingSame: true,
  billing: NO_ADDRESS,
});

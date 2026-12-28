import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import { AddressForm } from "./address-form";

// The three uses of the address form, as the server writes them: which
// fields each has, and what the browser is told about them.

function markup(mode: "saved" | "order" | "billing") {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={{ address: en.address }}>
      <AddressForm idPrefix="form" mode={mode} look="float" />
    </NextIntlClientProvider>,
  );
}

/** The ids of the form's fields, in the order of the page. */
const fieldsOf = (html: string) =>
  [...html.matchAll(/<input id="form-([A-Za-z]+)"/g)].map((match) => match[1]);

describe("the address form", () => {
  it("as a billing address has the eight fields of an invoice and nothing to save", () => {
    const html = markup("billing");
    expect(fieldsOf(html)).toEqual([
      "firstName",
      "lastName",
      "company",
      "street",
      "houseNumber",
      "additionalLine",
      "postalCode",
      "city",
    ]);
    // The company is there without asking, and nothing is stored.
    expect(html).not.toContain("Add a company");
    expect(html).not.toContain("Save address");
    expect(html).not.toContain('type="checkbox"');
    expect(html).not.toContain("Country");
  });

  it("tells the browser that billing fields are a billing address", () => {
    const html = markup("billing");
    for (const token of [
      "given-name",
      "family-name",
      "organization",
      "address-line1",
      "address-line2",
      "postal-code",
      "address-level2",
    ]) {
      expect(html).toContain(`autoComplete="billing ${token}"`);
    }
    expect(markup("order")).not.toContain("billing ");
    expect(markup("saved")).not.toContain("billing ");
  });

  it("as a guest's delivery address keeps the phone number and offers the company", () => {
    const html = markup("order");
    expect(fieldsOf(html)).toEqual([
      "firstName",
      "lastName",
      "street",
      "houseNumber",
      "additionalLine",
      "postalCode",
      "city",
      "phone",
    ]);
    expect(html).toContain("Add a company");
    expect(html).not.toContain("Save address");
  });

  it("as a saved address has the label and is saved", () => {
    const html = markup("saved");
    expect(fieldsOf(html)).toEqual([
      "label",
      "firstName",
      "lastName",
      "street",
      "houseNumber",
      "additionalLine",
      "postalCode",
      "city",
      "phone",
    ]);
    expect(html).toContain("Save address");
  });
});

import type { FooterContact } from "@/features/footer/contact";

// The ways to reach the shop inside a text of the shop's own files (the
// legal guarantee, the accessibility statement): the file names them as
// `{{email}}`, `{{phone}}`, `{{hours}}` and `{{address}}`, and the values
// are the admin's, read with the settings like the footer's. No detail is
// written into a file.

const TOKEN = /\{\{(email|phone|hours|address)\}\}/g;

/**
 * A text with its contact details filled in. A line that names a detail
 * the settings do not hold is left out whole: a list of ways to reach the
 * shop then simply has one way fewer, and no sentence ends in a gap. A
 * detail in brackets that is not stated goes with its brackets
 * ("{{phone}} ({{hours}})" without opening times is the number alone).
 *
 * @param country the country in the page's language; the settings hold
 *                the address without it
 */
export function fillContact(
  text: string,
  contact: FooterContact,
  country: string,
): string {
  if (!text.includes("{{")) return text;
  const values = {
    email: contact.email,
    phone: contact.phone?.text ?? null,
    hours: contact.hours,
    address:
      contact.address.length > 0
        ? [...contact.address, country].join(", ")
        : null,
  };
  return text
    .split("\n")
    .flatMap((line) => {
      // What stands in brackets is an addition: it may be missing.
      const plain = line.replace(
        / \(\{\{(email|phone|hours|address)\}\}\)/g,
        (_, name: keyof typeof values) =>
          values[name] === null ? "" : ` (${values[name]})`,
      );
      let missing = false;
      const filled = plain.replace(TOKEN, (_, name: keyof typeof values) => {
        const value = values[name];
        if (value === null) missing = true;
        return value ?? "";
      });
      return missing ? [] : [filled];
    })
    .join("\n");
}

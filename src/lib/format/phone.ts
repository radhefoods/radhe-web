/** Spaces, hyphens and brackets are fine to type; the API wants none. */
export function normalizePhone(value: string): string {
  return value.replace(/[\s\-()/.]/g, "");
}

/**
 * A phone number in the international format the API takes (`+49…`), from
 * the German way of typing one (the checkout page, store-api.md 38): a
 * number that starts with one zero is a German number (`0151 1234567`
 * becomes `+491511234567`), two zeros stand for the plus (`0049 151 …`),
 * and a number that starts with a plus stays as it is. Anything else comes
 * back without its separators, for the form to refuse.
 */
export function internationalPhone(value: string): string {
  const typed = normalizePhone(value.trim());
  if (typed.startsWith("+")) return typed;
  if (typed.startsWith("00")) return `+${typed.slice(2)}`;
  if (typed.startsWith("0")) return `+49${typed.slice(1)}`;
  return typed;
}

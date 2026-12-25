/**
 * An action that is its words and its icon, without a pill, a border or a
 * shadow around them (owner, 2026-12-25: "Back to the cart" and "Add an
 * address" of the checkout stood in boxes). The words are leaf, a shade
 * deeper under the pointer, where a line also shows under them; the row is
 * 44 px high, so a finger finds it. For a link or a button: the classes go
 * on the element, `textActionLabel` on the words inside it.
 */
export const textAction =
  "group/action text-leaf-700 hover:text-leaf-800 inline-flex min-h-11 w-fit cursor-pointer items-center gap-1.5 rounded-xs font-semibold transition-colors duration-200 ease-[var(--ease-glass)]";

/** The words of a `textAction`: underlined while the pointer is on it. */
export const textActionLabel =
  "underline-offset-4 group-hover/action:underline";

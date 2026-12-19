import type { Category } from "@/lib/api/types";
import type { NavGroupId } from "./navigation";

// The small icon beside a category in the menus of the header and in the
// suggestions of the search (owner, 2026-11-30, with the header "Frosted
// Bar"). The API gives a category a picture, not an icon, so the shop
// chooses one by the words of the English slug, the way `navigation.ts`
// finds its group: a category the admin adds or renames gets an icon
// without a change here as long as it is named in the usual words, and a
// plain tag otherwise.

export type CategoryIconKey =
  | "grain"
  | "pulses"
  | "spices"
  | "oil"
  | "pantry"
  | "pickles"
  | "ready"
  | "papad"
  | "snacks"
  | "sweets"
  | "drinks"
  | "frozen"
  | "fresh"
  | "dairy"
  | "world"
  | "sun"
  | "care"
  | "festival"
  | "household"
  | "tag";

/** The first rule that knows one of the words of the slug decides. */
const RULES: readonly (readonly [CategoryIconKey, readonly string[]])[] = [
  ["frozen", ["frozen"]],
  ["fresh", ["fresh", "vegetables", "fruit", "fruits", "herbs"]],
  ["dairy", ["dairy", "milk", "paneer", "chilled"]],
  ["grain", ["rice", "atta", "flour", "flours", "grains", "millets", "rava"]],
  ["pulses", ["dal", "dals", "pulses", "lentils", "beans"]],
  ["spices", ["spices", "spice", "masala", "masalas"]],
  ["oil", ["oil", "oils", "ghee"]],
  ["pickles", ["pickles", "pickle", "chutneys", "sauces", "pastes"]],
  ["ready", ["instant", "ready", "noodles", "meals"]],
  ["papad", ["papad", "khakhra", "fryums"]],
  ["snacks", ["snacks", "namkeen", "chips"]],
  ["sweets", ["sweets", "biscuits", "chocolate", "mithai"]],
  ["drinks", ["beverages", "drinks", "tea", "coffee", "juices"]],
  ["pantry", ["pantry", "baking", "nuts", "dry", "sugar", "salt"]],
  ["sun", ["african", "caribbean"]],
  ["world", ["asian", "world", "international"]],
  ["care", ["care", "beauty", "hair", "skin"]],
  ["festival", ["pooja", "puja", "festival", "incense"]],
  ["household", ["household", "kitchen", "utensils", "home"]],
];

/** The icon of a category of any level. */
export function categoryIconKey(
  category: Pick<Category, "slugs">,
): CategoryIconKey {
  const words = category.slugs.en.split("-");
  for (const [key, known] of RULES) {
    if (words.some((word) => known.includes(word))) return key;
  }
  return "tag";
}

/** The icon of a group of the navigation; "tag" for what no group knows. */
export const GROUP_ICON: Record<NavGroupId, CategoryIconKey> = {
  staples: "grain",
  cooking: "spices",
  snacks: "snacks",
  fresh: "fresh",
  world: "world",
  home: "household",
};

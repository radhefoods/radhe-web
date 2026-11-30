import {
  Coffee,
  Cookie,
  CookingPot,
  Droplets,
  Flame,
  Gift,
  Globe,
  LeafyGreen,
  Milk,
  Nut,
  Salad,
  Snowflake,
  Soup,
  Sparkle,
  Sparkles,
  Store,
  Sun,
  Tag,
  Utensils,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import type { CategoryIconKey } from "@/features/catalogue/category-icon";

const ICONS: Record<CategoryIconKey, LucideIcon> = {
  grain: Wheat,
  pulses: Soup,
  spices: Flame,
  oil: Droplets,
  pantry: Nut,
  pickles: Salad,
  ready: CookingPot,
  papad: Cookie,
  snacks: Utensils,
  sweets: Gift,
  drinks: Coffee,
  frozen: Snowflake,
  fresh: LeafyGreen,
  dairy: Milk,
  world: Globe,
  sun: Sun,
  care: Sparkles,
  festival: Sparkle,
  household: Store,
  tag: Tag,
};

/**
 * The icon the shop gives a category or a group of the navigation
 * (`categoryIconKey`). For the eye only: the name stands beside it.
 */
export function CategoryIcon({
  name,
  className,
}: {
  name: CategoryIconKey;
  className?: string;
}) {
  const Icon = ICONS[name];
  return <Icon aria-hidden="true" className={className} />;
}

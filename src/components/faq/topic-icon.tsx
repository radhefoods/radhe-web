import {
  CircleQuestionMark,
  CreditCard,
  Gift,
  Headset,
  Mail,
  Package,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Undo2,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { TopicIcon as TopicIconName } from "@/features/content/faq-nav";

/** The drawing of each picture, from the icon set of the whole shop. */
const ICONS: Record<TopicIconName, LucideIcon> = {
  orders: ShoppingBag,
  payment: CreditCard,
  delivery: Truck,
  returns: Undo2,
  products: Package,
  account: UserRound,
  contact: Headset,
  rewards: Gift,
  newsletter: Mail,
  privacy: ShieldCheck,
  other: CircleQuestionMark,
};

/**
 * The picture of a topic of the FAQ, beside its name in the row of topics
 * and before the heading of its questions. It says nothing the name does
 * not say, so it is hidden from assistive technology.
 */
export function TopicIcon({
  icon,
  className,
}: {
  icon: TopicIconName;
  className?: string;
}) {
  const Icon = ICONS[icon];
  return <Icon aria-hidden="true" className={className} strokeWidth={2} />;
}

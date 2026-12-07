"use client";

import { ShoppingCart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCart } from "@/features/cart/cart";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { countBadge, iconControl } from "./icon-control";

/** The number of units on the cart icon. Nothing while the cart is empty. */
export function CartBadge({ className }: { className?: string }) {
  const { units, ready } = useCart();
  if (!ready || units === 0) return null;
  return (
    <span aria-hidden="true" className={cn(countBadge, className)}>
      {units > 99 ? "99+" : units}
    </span>
  );
}

/**
 * The cart in the header: the icon with the number of units at its corner,
 * and a link to the cart page in the language of the page (owner,
 * 2026-12-07: a press leads straight to the cart; from 2026-11-30 until
 * then it was a button that opened a panel with the cart at a glance,
 * over a dimmed page). The spoken label carries the count, which follows
 * the cart as it changes. The icon bobs when a product is added
 * (`leaf-burst.ts`).
 */
export function CartLink({ className }: { className?: string }) {
  const t = useTranslations("nav");
  const { units, ready } = useCart();
  const count = ready ? units : 0;
  return (
    <Link
      href="/cart"
      aria-label={t("cartWithCount", { count })}
      data-cart-target=""
      className={cn(iconControl, "group/cart", className)}
    >
      <ShoppingCart
        aria-hidden="true"
        className="group-hover/cart:animate-wiggle size-[1.375rem]"
      />
      <CartBadge />
    </Link>
  );
}

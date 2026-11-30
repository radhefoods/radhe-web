"use client";

import { Heart } from "lucide-react";
import { useTranslations } from "next-intl";
import { Tooltip } from "@/components/ui/tooltip";
import { useWishlist } from "@/features/wishlist/wishlist";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { countBadge, iconControl } from "./icon-control";

/** The number of saved products on the heart. Nothing while none is. */
export function WishlistBadge({ className }: { className?: string }) {
  const { count, ready } = useWishlist();
  if (!ready || count === 0) return null;
  return (
    <span aria-hidden="true" className={cn(countBadge, className)}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * The wishlist in the header: the heart with the number of saved products
 * at its corner, as the cart has, for everyone (doc 16: a visitor keeps a
 * list in the browser, a customer on the server). The spoken label carries
 * the count. It leads to the wishlist page; under the pointer the heart
 * blushes.
 */
export function WishlistLink({ className }: { className?: string }) {
  const t = useTranslations("nav");
  const { count, ready } = useWishlist();
  return (
    <Tooltip label={t("wishlist")}>
      <Link
        href="/wishlist"
        aria-label={t("wishlistWithCount", { count: ready ? count : 0 })}
        className={cn(iconControl, "group/wish hover:text-red-600", className)}
      >
        <Heart
          aria-hidden="true"
          className="size-[1.375rem] transition-[fill] duration-200 group-hover/wish:fill-red-600/16"
        />
        <WishlistBadge />
      </Link>
    </Tooltip>
  );
}

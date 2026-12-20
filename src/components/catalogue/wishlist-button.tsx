"use client";

import { Heart } from "lucide-react";
import { useTranslations } from "next-intl";
import { memo, useEffect, useRef, useState } from "react";
import { useWishlist } from "@/features/wishlist/wishlist";
import type { Id } from "@/lib/api/types";
import { cn } from "@/lib/cn";

/** How long the spoken "Saved" stays for screen readers. */
const ANNOUNCED_FOR_MS = 1500;

/**
 * The heart that saves a product to the wishlist (doc 16): on the top
 * corner of a card's tile (`tile`), at the end of the buying row of the
 * product page (`row`, as high as the button beside it; it also remembers
 * the pack size that is open), or at the end of a line of the cart
 * (`plain`). The
 * heart fills red when the product is saved; a tap toggles it at once, and
 * the store talks to the API (or to local storage) and turns it back when
 * the call fails. The change is spoken once.
 */
export function WishlistButton(props: WishlistButtonProps) {
  // The list tells every heart on the page about every change; this part
  // reads the one answer that is its own, and the heart below (`memo`)
  // renders again only when that answer changed.
  const { has, save, remove } = useWishlist();
  return (
    <WishlistHeart
      {...props}
      saved={has(props.productId)}
      save={save}
      remove={remove}
    />
  );
}

interface WishlistButtonProps {
  productId: Id;
  /** The pack size the customer has open: remembered with the product. */
  variantId?: Id;
  /** The name with the size, for the spoken labels. */
  name: string;
  /** `plain`: a quiet round button of a cart line, beside the bin. */
  look?: "tile" | "row" | "plain";
  className?: string;
}

const WishlistHeart = memo(function WishlistHeart({
  productId,
  variantId,
  name,
  look = "tile",
  className,
  saved,
  save,
  remove,
}: WishlistButtonProps & {
  saved: boolean;
  save: (productId: Id, variantId?: Id) => void;
  remove: (productId: Id) => void;
}) {
  const t = useTranslations("product");
  // "Saved" or "Removed", spoken once per tap.
  const [announced, setAnnounced] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const toggle = () => {
    if (saved) remove(productId);
    else save(productId, variantId);
    setAnnounced(saved ? t("wishlistRemoved") : t("wishlistSaved"));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAnnounced(""), ANNOUNCED_FOR_MS);
  };

  return (
    <>
      <button
        type="button"
        aria-pressed={saved}
        aria-label={
          saved ? t("wishlistRemove", { name }) : t("wishlistSave", { name })
        }
        onClick={toggle}
        className={cn(
          "text-ink ease-glass grid shrink-0 place-items-center rounded-full transition-[color,box-shadow,background-color,transform,translate,scale] duration-200 hover:text-red-600 active:scale-90",
          look === "tile"
            ? "glass-soft hover:shadow-lift size-9 hover:bg-white"
            : look === "plain"
              ? "text-ink-muted size-9 hover:bg-red-50"
              : cn(
                  "size-[3.375rem]",
                  saved
                    ? "bg-red-50 shadow-[inset_0_0_0_1.5px_rgb(191_60_29/0.35)]"
                    : "bg-white/80 shadow-[inset_0_0_0_1.5px_var(--color-line-strong)] hover:shadow-[inset_0_0_0_1.5px_var(--color-ink-subtle)]",
                ),
          saved && "text-red-600",
          className,
        )}
      >
        <Heart
          aria-hidden="true"
          // Mounted afresh when it fills, so the heart pops once.
          key={saved ? "saved" : "plain"}
          className={cn(
            look === "row" ? "size-5" : "size-[18px]",
            saved && "animate-count-pop fill-current",
          )}
          strokeWidth={2.25}
        />
      </button>
      {/* Always in the tree, so that the change of its text is read out. */}
      <span role="status" className="sr-only">
        {announced}
      </span>
    </>
  );
});

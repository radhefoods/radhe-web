"use client";

import { ShoppingCart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { useCart } from "@/features/cart/cart";
import { cn } from "@/lib/cn";
import { countBadge, iconControl } from "./icon-control";
import { PageDim } from "./page-dim";
import { usePopover } from "./use-popover";

type Panel = typeof import("./cart-menu-panel").CartMenuPanel;

let loading: Promise<Panel> | null = null;
/** Fetches the panel once; every later call answers the same promise. */
function loadPanel(): Promise<Panel> {
  loading ??= import("./cart-menu-panel").then(
    (module) => module.CartMenuPanel,
  );
  // A failed download (connection lost) may be tried again with the next press.
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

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
 * The cart in the header (owner, 2026-11-30: header "Frosted Bar"): the
 * icon with the number of units at its corner; the spoken label carries
 * the count. It is where a product lands when added (fly-to-cart). A
 * press opens a panel under it with the cart at a glance: its lines, what
 * is missing for free delivery, the total, and the ways to the cart page
 * and to the checkout. The panel's code and the bill are fetched with the
 * first touch, not with every page.
 */
export function CartMenu({ className }: { className?: string }) {
  const t = useTranslations("nav");
  const tCart = useTranslations("cart");
  const { units, ready } = useCart();
  const { open, close, toggle, root, button } = usePopover();
  const [Panel, setPanel] = useState<Panel | null>(null);
  const panelId = useId();
  const count = ready ? units : 0;

  const warmUp = () => void loadPanel().catch(() => {});
  const press = () => {
    toggle();
    loadPanel()
      .then((panel) => setPanel(() => panel))
      .catch(close);
  };

  return (
    <div ref={root} className={cn("relative", className)}>
      <button
        ref={button}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open && Panel ? panelId : undefined}
        aria-label={t("cartWithCount", { count })}
        data-cart-target=""
        onPointerEnter={warmUp}
        onFocus={warmUp}
        onClick={press}
        className={cn(iconControl, "group/cart")}
      >
        <ShoppingCart
          aria-hidden="true"
          className="group-hover/cart:animate-wiggle size-[1.375rem]"
        />
        <CartBadge />
      </button>
      {open && Panel && (
        <>
          <div
            id={panelId}
            role="group"
            aria-label={tCart("title")}
            className="glass-pop animate-pop-in absolute top-[calc(100%+0.75rem)] right-0 z-50 w-[23.75rem] max-w-[calc(100vw-2rem)] origin-top-right rounded-[1.625rem] p-[1.125rem] text-left text-[0.90625rem]"
          >
            <Panel onClose={close} />
          </div>
          <PageDim />
        </>
      )}
    </div>
  );
}

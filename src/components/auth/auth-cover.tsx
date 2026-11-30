"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export type AuthSide = "in" | "up";

/** How long after leaving one of the pages the next one still counts as "came from there". */
const DIRECT_MS = 1500;

/** The side of the sign-in page that was left last, and when. */
let left: { side: AuthSide; at: number } | null = null;

/**
 * The green cover of the sign-in pages. Signing in and creating an
 * account are two pages with two addresses, and the cover lies on the
 * other half on each of them: a customer who goes from one to the other
 * sees it slide across, as if the two forms shared one slab. It slides
 * only on that way (never on a first visit), only where the halves stand
 * side by side, and not for a customer who asked for less motion.
 */
export function AuthCover({
  side,
  className,
  children,
}: {
  /** The side of the page: its form is on this half, the cover on the other. */
  side: AuthSide;
  className?: string;
  children: ReactNode;
}) {
  const cover = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = cover.current;
    const from = left;
    if (
      node &&
      from &&
      from.side !== side &&
      performance.now() - from.at < DIRECT_MS &&
      window.matchMedia("(min-width: 64rem)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      // It comes over from the half it covered on the page before.
      node.animate(
        [
          { transform: `translateX(${side === "up" ? "100%" : "-100%"})` },
          { transform: "translateX(0)" },
        ],
        { duration: 720, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
      );
    }
    return () => {
      left = { side, at: performance.now() };
    };
  }, [side]);

  return (
    <div ref={cover} className={className}>
      {children}
    </div>
  );
}

"use client";

import { useEffect, useState, type ReactNode } from "react";

/** Past this many pixels the bar draws itself together … */
const SCROLLED_AFTER = 48;
/** … and back near the top it opens again. The gap between the two keeps
    the bar from flickering when its own change of height moves the page. */
const AT_TOP_BEFORE = 8;

/**
 * The bar of the header: sticky from medium screens on, and told whether
 * the page is scrolled (`data-scrolled`), so that its glass turns milkier
 * and its first row a little lower once the page moves under it (owner,
 * 2026-11-30: header "Frosted Bar"). The glass is the plate behind the
 * content, not the bar itself: a blurred ancestor would switch off the
 * blur of the menus that hang out of it.
 */
export function HeaderBar({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled((was) =>
        y > SCROLLED_AFTER ? true : y < AT_TOP_BEFORE ? false : was,
      );
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      // The mark by which a row that stays in view under the header (the
      // topics of the FAQ) finds it and measures its height.
      data-shop-header=""
      data-scrolled={scrolled ? "" : undefined}
      // On a phone one step above the chat button, which floats at the
      // same height of the stack: the panel of the search hangs out of the
      // header down to the tab bar, and the button stood on its last row.
      className="group/header relative isolate z-41 md:sticky md:top-0 md:z-40"
    >
      <span
        aria-hidden="true"
        className="glass-bar pointer-events-none absolute inset-0 -z-10 group-data-scrolled/header:bg-white/82"
      />
      {children}
    </header>
  );
}

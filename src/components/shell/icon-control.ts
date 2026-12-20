/**
 * The tools of the header (wishlist, account, cart): a round 44 px hit
 * area that takes a breath of grey under the pointer and
 * while its panel is open, and presses down a touch (owner, 2026-11-30:
 * header "Frosted Bar"; icon-only and minimal since 2026-10-16).
 */
export const iconControl =
  "relative inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full px-2.5 text-ink transition-[background-color,color,transform,translate,scale] duration-200 ease-glass hover:bg-ink/7 aria-expanded:bg-ink/7 active:scale-[0.94]";

/**
 * The count at the corner of a tool: white numerals on leaf, parted from
 * the icon by a ring of white.
 */
export const countBadge =
  "bg-leaf-600 pointer-events-none absolute top-px right-0 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full px-[0.3125rem] text-[0.6875rem] leading-none font-bold text-white tabular-nums shadow-[0_0_0_2px_rgb(255_255_255/0.92)]";

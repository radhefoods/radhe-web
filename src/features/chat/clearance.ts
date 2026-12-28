// The chat button floats in the bottom right corner of the page, and on
// a phone the foot of the page is taken: by the tab bar, by the line of
// the cart above it, by the buying bar of a product page, and by the
// cookie banner while it asks. The button and the window stand clear of
// whatever is there now, measured on the page rather than assumed.

/** The edges of something on the screen, as `getBoundingClientRect` gives them. */
export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * How many pixels at the foot of the window are taken within a strip at
 * its right edge: the distance from the bottom of the window to the top
 * of the highest thing that stands in the strip. `0`: the strip is free.
 *
 * Something that leaves less than `needed` above it (a cookie banner as
 * high as the screen of a small phone) cannot be stood clear of: it is
 * left out, and the chat stays at the foot, under it, until it goes.
 *
 * @param stripWidth how far the strip reaches in from the right edge
 * @param needed     the room that must stay above what is stood clear of
 */
export function footClearance(
  obstacles: readonly Box[],
  viewport: { width: number; height: number },
  stripWidth: number,
  needed = 0,
): number {
  const stripLeft = viewport.width - stripWidth;
  let top = viewport.height;
  for (const box of obstacles) {
    // Not drawn (`display: none` measures as nothing).
    if (box.right - box.left <= 0 || box.bottom - box.top <= 0) continue;
    // Beside the strip, or not on the screen.
    if (box.right <= stripLeft || box.left >= viewport.width) continue;
    if (box.bottom <= 0 || box.top >= viewport.height) continue;
    if (box.top < needed) continue;
    top = Math.min(top, Math.max(0, box.top));
  }
  return Math.round(viewport.height - top);
}

/** What can stand at the foot of a shop page, by the marks the parts carry. */
export const FOOT_OBSTACLES =
  "[data-tab-bar], [data-foot-bar], [data-cookie-banner]";

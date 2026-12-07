/**
 * What happens on the tap of "add to cart" (owner, 2026-12-07: "Leaf
 * Burst", design M06 of the Product Card Lab; from 2026-10-16 until then
 * the picture flew into the cart): nine small leaves in the greens and the
 * wheat of the shop burst from the button in a fan, turn, fall a little
 * and fade. A moment after the tap the cart of the header (on phones: the
 * cart tab) bobs, as it did when the picture landed. Nothing leaves the
 * place of the button, so the same happens on a card, on the product page
 * and in the bar of a phone.
 *
 * Plain DOM and the Web Animations API, nothing in React state: the real
 * cart count has already changed by then. Only transforms and opacity
 * move, on one layer that takes no click and is removed when the leaves
 * are gone. Still for a customer who asked for less motion.
 *
 * Markup contract: the cart controls carry `[data-cart-target]`, and the
 * visible one bobs.
 */

/** How many leaves, how long they are in the air, when the cart answers. */
const LEAVES = 9;
const BURST_MS = 780;
const CART_AFTER_MS = 220;
const CART_BOB_MS = 360;
/** The side of a leaf, in px. */
const LEAF_PX = 10;
/** The greens and the wheat of the shop, leaf by leaf. */
const COLOURS = [
  "var(--color-leaf-500)",
  "var(--color-leaf-300)",
  "var(--color-wheat-500)",
] as const;

function cartTarget(): HTMLElement | null {
  for (const candidate of document.querySelectorAll("[data-cart-target]")) {
    if (!(candidate instanceof HTMLElement)) continue;
    const rect = candidate.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return candidate;
  }
  return null;
}

/** The cart nods once: something was put into it. */
function bobCart(): void {
  cartTarget()?.animate(
    [
      { transform: "scale(1)" },
      { transform: "scale(1.12)", offset: 0.4 },
      { transform: "scale(1)" },
    ],
    { duration: CART_BOB_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
  );
}

/**
 * Where leaf `index` flies to from the middle of the button, in px: the
 * leaves fan out over the upper half, a little more than a right angle to
 * either side, and every third reaches as far as the next two do not.
 */
export function leafPath(index: number): { x: number; y: number } {
  const angle = -Math.PI * (0.08 + (0.84 * index) / (LEAVES - 1));
  const reach = 36 + (index % 3) * 13;
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
}

/** Bursts the leaves from the button. Call on the tap. */
export function leafBurst(button: HTMLElement): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = button.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return;

  // One layer at the middle of the button, as the tap found it: the
  // button itself may be gone a moment later (a stepper takes its place).
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.dataset.leafBurst = "";
  Object.assign(layer.style, {
    position: "fixed",
    left: `${box.left + box.width / 2}px`,
    top: `${box.top + box.height / 2}px`,
    width: "0",
    height: "0",
    pointerEvents: "none",
    zIndex: "50",
  });

  for (let index = 0; index < LEAVES; index += 1) {
    const { x, y } = leafPath(index);
    const leaf = document.createElement("span");
    Object.assign(leaf.style, {
      position: "absolute",
      left: `${-LEAF_PX / 2}px`,
      top: `${-LEAF_PX / 2}px`,
      width: `${LEAF_PX}px`,
      height: `${LEAF_PX}px`,
      // Two round corners and two pointed ones: a leaf.
      borderRadius: "0 80% 0 80%",
      background: COLOURS[index % COLOURS.length],
      willChange: "transform, opacity",
    });
    layer.append(leaf);
    leaf.animate(
      [
        { transform: "translate(0, 0) rotate(0deg) scale(0.4)", opacity: 1 },
        {
          transform: `translate(${(x * 0.85).toFixed(1)}px, ${(y * 0.85).toFixed(1)}px) rotate(${120 + index * 30}deg) scale(1)`,
          opacity: 1,
          offset: 0.5,
        },
        {
          // Past the top of its way the leaf falls a little.
          transform: `translate(${x.toFixed(1)}px, ${(y + 26).toFixed(1)}px) rotate(${250 + index * 40}deg) scale(0.7)`,
          opacity: 0,
        },
      ],
      {
        duration: BURST_MS,
        easing: "cubic-bezier(0.2, 0.7, 0.3, 1)",
        fill: "forwards",
      },
    );
  }

  document.body.append(layer);
  window.setTimeout(() => layer.remove(), BURST_MS + 60);
  window.setTimeout(bobCart, CART_AFTER_MS);
}

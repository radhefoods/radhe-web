/**
 * The slot at the end of a product card's price row: the room the price
 * leaves, with whatever stands in it at its right end (the add button, the
 * stepper that unfolds in its place, or the bell of "Notify me"). Never
 * narrower than the stepper; on a card narrower than 14 rem it is a row of
 * its own under the price. Why it is built this way is told in
 * `product-card.tsx`.
 */
export const cardSlot =
  "flex h-10 w-full min-w-20 items-center justify-end sm:min-w-21 @min-[14rem]:w-auto @min-[14rem]:flex-1";

/**
 * The slot of the "Notify me" pill, which is wider than the add button: as
 * wide as the pill and at the right end of the price row, and a row of its
 * own under the price where the two do not fit side by side (the price row
 * of such a card wraps, `product-card.tsx`).
 */
export const notifySlot =
  "flex h-10 w-full min-w-0 items-center justify-end @min-[14rem]:ml-auto @min-[14rem]:w-auto @min-[14rem]:max-w-full";

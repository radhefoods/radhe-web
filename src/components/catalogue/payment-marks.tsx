import { paymentMarks } from "@/features/payments/payment-methods";
import type { Locale } from "@/i18n/routing";
import type { PaymentWay } from "@/lib/api/types";
import { cn } from "@/lib/cn";

/**
 * The marks of the ways of paying the payment page offers now, in the
 * order of the API's answer (`GET /v1/store/payment-methods`, doc 10.6):
 * for cards the marks of their networks, for every other way its own. A
 * row of small white chips, or of white pills (`pill`: in the delivery
 * and payment card of the product page).
 *
 * The pills are all of one width (70 px) and stand in a grid, by the
 * room of the nearest container (`@container`): all in one line (up to
 * six) from 450 px, three to a line from 222 px, two under that (owner,
 * 2026-12-29: the marks fit neatly). The chips wrap as they come.
 *
 * The marks are the official artwork of each brand, files of the
 * repository that are shown as they are: nothing is drawn or coloured
 * here, and each stands in its chip with the clear space its brand asks
 * for (docs/design-system/icons-and-images.md). The text alternative of a
 * mark is the name the API gives the way of paying, in the language of
 * the page; for a card network its own name.
 *
 * Without a way of paying that has a mark there is no row: the shop shows
 * no marks of its own when the API could not be asked.
 *
 * @param ways  the ways of paying of the answer (`getPaymentWays` on the
 *              server, `usePaymentWays` in the browser)
 * @param label the spoken name of the list: "Accepted payment methods"
 */
export function PaymentMarks({
  ways,
  locale,
  label,
  look = "chip",
  className,
}: {
  ways: readonly PaymentWay[];
  locale: Locale;
  label: string;
  look?: "chip" | "pill";
  className?: string;
}) {
  const marks = paymentMarks(ways, locale);
  if (marks.length === 0) return null;
  return (
    <ul
      aria-label={label}
      data-payment-marks=""
      className={cn(
        look === "pill"
          ? // Six pills of 70 px and five gaps are 450 px (28.125rem),
            // three and two gaps 222 px (13.875rem), two and a gap 146 px.
            "grid max-w-[9.125rem] grid-cols-2 gap-1.5 @[13.875rem]:max-w-[13.875rem] @[13.875rem]:grid-cols-3 @[28.125rem]:max-w-[28.125rem] @[28.125rem]:grid-cols-6"
          : "flex flex-wrap items-center gap-1.5",
        className,
      )}
    >
      {marks.map((mark) => (
        <li
          key={mark.key}
          className={cn(
            "flex items-center justify-center overflow-hidden bg-white ring-1",
            look === "pill"
              ? // As wide as its cell of the grid (70 px): the room at a
                // mark's sides is the cell's, so a pill takes no padding.
                "ring-ink/9 h-[2.125rem] min-w-0 rounded-full shadow-[0_1px_2px_rgb(23_33_27/0.06)]"
              : "ring-ink/8 h-8 min-w-12 shrink-0 rounded-lg shadow-[0_1px_2px_rgb(23_33_27/0.05)]",
            // A mark whose file holds its clear space fills the chip.
            !mark.bleed && look === "chip" && "px-1.5",
          )}
        >
          {/* A small SVG of the shop's own files: nothing to optimise. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={mark.src}
            alt={mark.alt}
            width={mark.width}
            height={mark.height}
            loading="lazy"
            decoding="async"
            draggable={false}
            className={cn("block max-w-none select-none", mark.size)}
          />
        </li>
      ))}
    </ul>
  );
}

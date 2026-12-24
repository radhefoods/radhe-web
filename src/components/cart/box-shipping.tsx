import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import {
  isBoxFull,
  shippingMessageOf,
  shippingProgressOf,
} from "@/features/cart/shipping";
import type { Locale } from "@/i18n/routing";
import type { BillShipping } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format/money";
import { formatWeight } from "@/lib/format/weight";

/**
 * Boxes that show at once; a longer list of pills scrolls inside. Three,
 * since a pill takes the width of the summary (2026-12-24, with the longer
 * "Free shipping" / "Kostenloser Versand").
 */
const VISIBLE_BOXES = 3;

/**
 * The boxes of an order, inside the summary of the cart and of the
 * checkout, under the button (owner, 2026-11-30, after the design "Box
 * Pills" of the lab; the card "Two Meters" of 2026-11-24 before). Every
 * box is a small pill: its place ("Your box", "2nd box"), what its
 * delivery costs or that it ships free, what it weighs of what it may
 * weigh, and a line along its foot that fills as the box fills. Under the
 * pills one sentence on the room in the box the next goods go into and on
 * what is missing for the next free box, with a thin meter for that way.
 *
 * The wording is the owner's: "Free shipping" / "Kostenloser Versand" in a
 * pill (2026-12-24; "Ships free" before), "… space available in the 2nd
 * box", "Add … more to unlock free shipping for the next box"; never
 * "1 box free". A pill is at least 15 rem wide, so that the name of a box
 * and that text stand on one line in both languages: one pill in a line
 * of the summary beside the list and on a phone, two or more where the
 * summary takes the width of the page.
 *
 * Every weight, fee and amount is the API's (`bill.shipping`,
 * doc/BOX_BASED_SHIPPING_WEB_INTEGRATION.md 5 and 6); only the length of
 * the meter is worked out here, by the document's formula. The room in a
 * box is a guide, not a promise (the next pack may be heavier than the
 * room and start a new box), so it is rounded down. Nothing while there
 * is nothing to deliver, and nothing under the flat fee: the caller shows
 * this only for a bill with `shipping`.
 */
export function BoxShipping({
  shipping,
  code,
  className,
}: {
  shipping: BillShipping;
  /** The free-delivery code of the bill, to name it; `null` without one. */
  code: string | null;
  className?: string;
}) {
  const t = useTranslations("shipping");
  const locale = useLocale() as Locale;
  const titleId = useId();
  const message = shippingMessageOf(shipping, code);
  if (message.kind === "none") return null;

  const money = (cents: number) => formatMoney(cents, locale);
  const weight = (grams: number) => formatWeight(grams, locale);
  const b = (chunks: ReactNode) => (
    <b className="text-ink font-semibold">{chunks}</b>
  );
  const { boxes, currentBox, requiredBoxes: count } = shipping;
  const more = count - boxes.length;
  const scrolls = boxes.length > VISIBLE_BOXES;

  // The way to the next free box: a sentence and a meter while a box is
  // still paid for and the value of the goods can make it free.
  const missing = shipping.missingForNextFreeBox;
  const progress = shippingProgressOf(shipping);
  const toUnlock =
    (message.kind === "oneBox" ||
      message.kind === "noneFree" ||
      message.kind === "someFree") &&
    missing !== null &&
    missing > 0;

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "text-ink-muted grid gap-2.5 text-[0.84375rem] leading-snug tabular-nums",
        className,
      )}
    >
      <h3 id={titleId} className="sr-only">
        {t("boxesTitle", { count })}
      </h3>
      <ul
        // A list that scrolls must be reachable without a mouse.
        tabIndex={scrolls ? 0 : undefined}
        aria-labelledby={scrolls ? titleId : undefined}
        className={cn(
          // Rows as tall as their pills: a pill clips its fill line, and a
          // clipped item would otherwise be squeezed by the list's height.
          // Wide enough for "2. Box" beside "Kostenloser Versand"; never
          // wider than the list itself.
          "grid auto-rows-max grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-2",
          // Three rows and the top of a fourth, which says there is more.
          scrolls &&
            "-mr-2 max-h-[13.75rem] scrollbar-thin overflow-y-auto pr-2",
        )}
      >
        {boxes.map((box) => (
          <li
            key={box.number}
            className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-px overflow-hidden rounded-[0.875rem] bg-white/55 px-3 pt-[0.5625rem] pb-3 shadow-[inset_0_0_0_1px_rgb(23_33_27/0.09)]"
          >
            <span className="text-ink truncate text-[0.8125rem] font-semibold">
              {box.separate
                ? t("separate")
                : count === 1
                  ? t("boxesTitle", { count: 1 })
                  : t("pillBox", { number: box.number })}
            </span>
            <span
              className={cn(
                "flex items-center gap-[0.1875rem] text-[0.78125rem] font-semibold whitespace-nowrap",
                box.free ? "text-leaf-700" : "text-ink",
              )}
            >
              {box.free ? (
                <>
                  <Check
                    aria-hidden="true"
                    strokeWidth={2.75}
                    className="size-[0.8125rem]"
                  />
                  {t("pillFree")}
                </>
              ) : (
                money(box.fee)
              )}
            </span>
            <span className="text-ink-subtle col-span-2 text-xs">
              {box.separate
                ? weight(box.weight)
                : t("pillWeight", {
                    weight: weight(box.weight),
                    max: weight(shipping.box.maxWeight),
                  })}
            </span>
            {/* How full the box is: the text above says it in numbers. */}
            <i
              aria-hidden="true"
              className="bg-leaf-500/75 ease-glass absolute bottom-0 left-0 h-[3px] transition-[width] duration-500"
              style={{
                width: `${Math.round(Math.max(0, Math.min(100, box.utilization)))}%`,
              }}
            />
          </li>
        ))}
      </ul>
      {more > 0 && <p>{t("more", { count: more })}</p>}

      <p>
        {message.kind === "freeByCode" && (
          <>{t("byCode", { code: message.code })} </>
        )}
        {currentBox &&
          (isBoxFull(currentBox)
            ? t("spaceFullIn", { count, number: currentBox.number })
            : t.rich("spaceIn", {
                count,
                number: currentBox.number,
                room: formatWeight(currentBox.remaining, locale, {
                  round: "down",
                }),
                b,
              }))}
        {toUnlock && (
          <> {t.rich("unlock", { count, amount: money(missing), b })}</>
        )}
        {shipping.weight.estimated && <> {t("approximate")}</>}
      </p>

      {toUnlock && progress !== null && (
        <span
          aria-hidden="true"
          className="bg-ink/9 block h-[3px] overflow-hidden rounded-full"
        >
          <span
            className="bg-leaf-600 ease-glass block h-full rounded-full transition-[width] duration-500"
            style={{
              width: `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`,
            }}
          />
        </span>
      )}
    </section>
  );
}

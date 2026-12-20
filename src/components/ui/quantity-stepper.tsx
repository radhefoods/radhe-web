"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";

export interface StepperLabels {
  decrease: string;
  increase: string;
  remove: string;
  quantity: string;
}

export interface QuantityStepperProps {
  value: number;
  min?: number;
  max?: number | null;
  onChange: (quantity: number) => void;
  labels: StepperLabels;
  /**
   * At the minimum, minus becomes "remove" and calls `onChange(0)`. Switch
   * it off where a separate remove button exists: minus then stops at the
   * minimum.
   */
  removeAtMin?: boolean;
  /**
   * `xs`: the slim one of a cart line. `card`: the one in the price row
   * of a product card: 28 px buttons and a narrow number, 80 px wide on
   * phones and 84 px from `sm`, the width of the slot the card keeps for
   * it, so that the price beside it keeps its place (owner, 2026-10-29).
   * `lg`: the one of the product page's buying row, 54 px high like the
   * button beside it; its buttons give way a little in a narrow row.
   */
  size?: "xs" | "sm" | "md" | "lg" | "card";
  /**
   * `solid`: the leaf pill that takes the place of "Add to cart".
   * `outline`: a slim white pill with a hairline, for a line of the cart
   * where the number is one fact among others (owner, 2026-10-22).
   * `field`: a white pill with the border of a field, beside the button
   * of the product page (owner, 2026-11-30).
   */
  look?: "solid" | "outline" | "field";
  className?: string;
}

const BUTTON_SIZE = {
  xs: "size-7",
  sm: "size-8",
  md: "size-9",
  // 44 px, down to 38 px where the row it stands in is narrow.
  lg: "h-11 w-[clamp(2.375rem,12cqw,2.75rem)]",
  card: "size-7",
} as const;

/** Minus, the number, plus. */
export function QuantityStepper({
  value,
  min = 1,
  max = null,
  onChange,
  labels,
  removeAtMin = true,
  size = "md",
  look = "solid",
  className,
}: QuantityStepperProps) {
  const atMin = value <= min;
  const atMax = max !== null && value >= max;
  const removes = atMin && removeAtMin;
  const outline = look === "outline";
  const field = look === "field";
  const button = cn(
    "grid shrink-0 place-items-center rounded-full transition-[background-color,color,transform,translate,scale] duration-150 active:scale-90 disabled:hover:bg-transparent disabled:active:scale-100",
    // Inside the pill, with a hair of the pill's colour around each button.
    size === "lg" ? "m-[0.3125rem]" : "m-0.5",
    BUTTON_SIZE[size],
    field
      ? "text-ink hover:bg-ink/7 disabled:text-ink-subtle/45"
      : outline
        ? "text-ink-muted hover:bg-white/80 hover:text-ink disabled:text-ink-subtle/50"
        : "text-white hover:bg-white/20 disabled:text-white/45",
  );
  const icon =
    size === "xs"
      ? "size-3.5"
      : size === "card"
        ? "size-3.5 sm:size-4"
        : size === "lg"
          ? "size-[1.125rem]"
          : "size-4";
  return (
    <div
      role="group"
      aria-label={labels.quantity}
      className={cn(
        "inline-flex w-full items-center justify-between rounded-full font-bold",
        field
          ? "text-ink bg-white/80 shadow-[inset_0_0_0_1.5px_var(--color-line-strong)]"
          : outline
            ? "glass-soft text-ink"
            : "leaf-gradient shadow-leaf text-white",
        className,
      )}
    >
      <button
        type="button"
        className={button}
        aria-label={removes ? labels.remove : labels.decrease}
        disabled={atMin && !removeAtMin}
        onClick={() => onChange(removes ? 0 : value - 1)}
      >
        {removes ? (
          <Trash2 aria-hidden="true" className={icon} />
        ) : (
          <Minus aria-hidden="true" className={icon} />
        )}
      </button>
      <span
        aria-live="polite"
        className={cn(
          "text-center tabular-nums",
          size === "xs"
            ? "min-w-7 text-[0.9375rem]"
            : size === "card"
              ? "min-w-4 text-[0.9375rem] sm:min-w-5 sm:text-base"
              : size === "lg"
                ? "min-w-6 text-base"
                : "min-w-8",
        )}
      >
        {/* Mounted afresh on every change, so the number pops each time. */}
        <span key={value} className="animate-count-pop inline-block">
          {value}
        </span>
      </span>
      <button
        type="button"
        className={button}
        aria-label={labels.increase}
        disabled={atMax}
        onClick={() => onChange(value + 1)}
      >
        <Plus aria-hidden="true" className={icon} />
      </button>
    </div>
  );
}

"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * The digits of an emailed code as a row of boxes (the sign-in pages,
 * 2026-11-30, after design 03 of the Glass System Lab). It is one input,
 * not six: a customer pastes the code, a phone offers it from the
 * message, a screen reader announces one field with one label, and
 * Backspace does what it does everywhere. The input lies over the row and
 * shows nothing itself; the boxes under it show what it holds, and the
 * box that takes the next digit carries the mark of the focus.
 */
export function CodeField({
  id,
  label,
  value,
  onChange,
  length = 6,
  hint,
  error,
  autoFocus = false,
  className,
}: {
  /** Also the base of the ids of hint and error. */
  id: string;
  label: ReactNode;
  /** Digits only, at most `length` of them. */
  value: string;
  onChange: (value: string) => void;
  length?: number;
  hint?: ReactNode;
  /** Shown instead of the hint, and marks the field as invalid. */
  error?: ReactNode;
  autoFocus?: boolean;
  className?: string;
}) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  // The box the next digit goes into; the last one when the code is whole.
  const at = Math.min(value.length, length - 1);
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={length}
          required
          autoFocus={autoFocus}
          value={value}
          onChange={(event) =>
            onChange(event.target.value.replace(/\D/g, "").slice(0, length))
          }
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          // Seen through: the boxes show the digits. 16 px keeps iOS from
          // zooming into the field.
          className="peer absolute inset-0 z-1 size-full cursor-text rounded-[0.9375rem] border-0 bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent"
        />
        <div
          aria-hidden="true"
          data-bad={error ? "" : undefined}
          style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}
          className="group/boxes data-bad:animate-shake grid gap-2 sm:gap-[0.5625rem] peer-focus:[&>[data-at]]:-translate-y-0.5 peer-focus:[&>[data-at]]:bg-white peer-focus:[&>[data-at]]:shadow-[inset_0_0_0_2px_var(--color-leaf-600),0_0_0_4px_rgb(21_122_75/0.16)] peer-focus:[&>[data-at]>i]:block"
        >
          {Array.from({ length }, (_, index) => (
            <span
              key={index}
              data-at={index === at ? "" : undefined}
              className="ease-glass text-ink relative grid h-14 place-items-center rounded-[0.9375rem] bg-white/78 text-[1.625rem] font-semibold tabular-nums shadow-[inset_0_0_0_1.5px_rgb(23_33_27/0.16)] transition-[box-shadow,transform,translate,scale,background-color] duration-200 group-data-bad/boxes:shadow-[inset_0_0_0_2px_var(--color-red-600)] sm:h-[3.875rem]"
            >
              {value[index] ?? ""}
              {/* The caret of the box that waits for its digit. */}
              {index === value.length && (
                <i className="bg-leaf-600 animate-caret absolute hidden h-7 w-0.5 rounded-full" />
              )}
            </span>
          ))}
        </div>
      </div>
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-sm font-semibold text-red-800"
        >
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-ink-muted text-sm">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

"use client";

import { ArrowUp } from "lucide-react";

/**
 * The way back to the top of the page, at the foot of the footer: a round
 * button of clear white with a leaf arrow that lifts under the pointer,
 * drawn round by a hairline of ink that shows on the leaf of the footer.
 * The page glides up, or jumps for a customer who asked for less motion.
 */
export function BackToTop({ label }: { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() =>
        window.scrollTo({
          top: 0,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "auto"
            : "smooth",
        })
      }
      className="group/top ease-glass text-leaf-700 grid size-[2.625rem] shrink-0 place-items-center rounded-full bg-white/75 shadow-[0_0_0_1px_rgb(23_33_27/0.07)] transition-[background-color,transform,translate,scale] duration-200 hover:bg-white/95 active:scale-95"
    >
      <ArrowUp
        aria-hidden="true"
        strokeWidth={2.25}
        className="ease-glass size-[1.125rem] transition-transform duration-200 group-hover/top:-translate-y-[3px]"
      />
    </button>
  );
}

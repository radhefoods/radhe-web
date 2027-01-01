import { useId } from "react";
import { cn } from "@/lib/cn";

/**
 * A star of four rays with hollow flanks, around (`cx`, `cy`) on the
 * field of 24 by 24: each flank is one curve that leaves a tip steeply
 * and turns in close to the middle, so the rays are slim and the waist
 * is narrow.
 */
function star(cx: number, cy: number, r: number): string {
  const near = r * 0.1;
  const far = r * 0.3;
  const n = (value: number) => Number(value.toFixed(2));
  const flank = (sx: number, sy: number, upright: boolean) => {
    // From a tip on the upright axis to one on the level axis, or back.
    const [first, second] = upright ? [near, far] : [far, near];
    const [endX, endY] = upright ? [cx + sx * r, cy] : [cx, cy + sy * r];
    return `C${n(cx + sx * first)} ${n(cy + sy * second)} ${n(cx + sx * second)} ${n(cy + sy * first)} ${n(endX)} ${n(endY)}`;
  };
  return [
    `M${n(cx)} ${n(cy - r)}`,
    flank(1, -1, true),
    flank(1, 1, false),
    flank(-1, 1, true),
    flank(-1, -1, false),
    "Z",
  ].join("");
}

const LARGE = star(10.5, 13.5, 9.5);
const SMALL = star(19.25, 4.75, 3.75);

/**
 * The spark of the chat button (owner, 2027-01-01): a star of four rays
 * with a small one at its shoulder, filled with one sweep of emerald,
 * turquoise, blue and a little purple from the lower left to the upper
 * right, lit white at its heart, with a soft glow around it. Drawn here
 * because the icons of the library take one colour only. The colours
 * are the light tints `spark-*` of the theme: the spark stands on the
 * leaf green of the button, whatever the page behind the button looks
 * like. A picture without a name: the button says what it is.
 */
export function AiSpark({ className }: { className?: string }) {
  const id = useId();
  const sweep = `${id}-sweep`;
  const heart = `${id}-heart`;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      data-ai-spark=""
      className={cn(
        "overflow-visible [filter:drop-shadow(0_0_1px_rgb(255_255_255/0.5))_drop-shadow(0_0_5px_rgb(127_245_214/0.6))]",
        className,
      )}
    >
      <defs>
        <linearGradient
          id={sweep}
          gradientUnits="userSpaceOnUse"
          x1="3"
          y1="21"
          x2="21"
          y2="3"
        >
          <stop
            offset="0"
            className="[stop-color:var(--color-spark-emerald)]"
          />
          <stop
            offset="0.3"
            className="[stop-color:var(--color-spark-turquoise)]"
          />
          <stop
            offset="0.58"
            className="[stop-color:var(--color-spark-blue)]"
          />
          <stop
            offset="0.86"
            className="[stop-color:var(--color-spark-purple)]"
          />
        </linearGradient>
        <radialGradient
          id={heart}
          gradientUnits="userSpaceOnUse"
          cx="10.5"
          cy="13.5"
          r="5"
        >
          <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g
        fill={`url(#${sweep})`}
        stroke={`url(#${sweep})`}
        strokeWidth="0.9"
        strokeLinejoin="round"
      >
        <path d={LARGE} />
        <path d={SMALL} />
      </g>
      <path d={LARGE} fill={`url(#${heart})`} />
    </svg>
  );
}

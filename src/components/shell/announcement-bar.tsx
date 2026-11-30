"use client";

import { X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * The line above the header with the promises of the shop (owner,
 * 2026-11-30: header "Frosted Bar"): a band that runs from leaf through
 * wheat and back, the lines side by side with a small dot between them,
 * and a cross that folds the band away. Folded away it stays so until the
 * page is loaded anew: nothing about it is kept in the browser. Wide
 * screens only, as the strip before it.
 *
 * The lines are the server's (`children`, the items of the list); only the
 * folding happens here.
 */
export function AnnouncementBar({
  label,
  hideLabel,
  children,
}: {
  /** Names the region for a screen reader. */
  label: string;
  hideLabel: string;
  children: ReactNode;
}) {
  const [hidden, setHidden] = useState(false);
  return (
    <section
      aria-label={label}
      inert={hidden}
      className={cn(
        "ease-glass from-leaf-300/32 via-wheat-400/60 to-leaf-300/32 text-leaf-900 hidden bg-linear-to-r transition-[grid-template-rows,opacity] duration-300 lg:grid",
        hidden ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
      )}
    >
      <div className="relative min-h-0 overflow-hidden">
        <ul className="container-page flex min-h-[2.375rem] items-center justify-center text-[0.8125rem] font-semibold [&>li]:flex [&>li]:items-center [&>li]:gap-2 [&>li]:whitespace-nowrap [&>li+li]:before:mx-5 [&>li+li]:before:size-1 [&>li+li]:before:rounded-full [&>li+li]:before:bg-current [&>li+li]:before:opacity-35 [&>li+li]:before:content-['']">
          {children}
        </ul>
        <button
          type="button"
          aria-label={hideLabel}
          onClick={() => setHidden(true)}
          className="absolute top-1/2 right-[1.125rem] grid size-[1.875rem] -translate-y-1/2 place-items-center rounded-full opacity-75 transition-[background-color,opacity] duration-150 hover:bg-white/45 hover:opacity-100"
        >
          <X aria-hidden="true" strokeWidth={2.25} className="size-3.5" />
        </button>
      </div>
    </section>
  );
}

"use client";

import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

/**
 * The page behind, dimmed while a menu or a panel of the header is open;
 * the header stays clear above it. Seen only, never in the pointer's way:
 * what closes the panel is its own listening for a press elsewhere.
 */
export function PageDim({ className }: { className?: string }) {
  return createPortal(
    <div
      aria-hidden="true"
      className={cn(
        "bg-ink/24 animate-overlay-in pointer-events-none fixed inset-0 z-30",
        className,
      )}
    />,
    document.body,
  );
}

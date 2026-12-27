"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * The result of something the visitor just did (a call that answered): it
 * takes the focus when it appears, so that a screen reader reads it and
 * the keyboard goes on from it, not from a button that is gone. What is
 * inside says what it is itself (an `Alert` is a `status` or an `alert`).
 */
export function Announced({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
  }, []);
  return (
    <div ref={box} tabIndex={-1} className={cn("rounded-lg", className)}>
      {children}
    </div>
  );
}

import { useEffect, useState } from "react";

// The wait before a code can be sent again: the sign-up's code (doc 1) and
// the code that confirms a guest's email address for a discount code
// (discount-codes.md 5.1).

/** The seconds until a moment, never below zero. */
export function secondsUntil(at: number, now: number): number {
  return Math.max(0, Math.ceil((at - now) / 1000));
}

/** A clock that ticks once a second until a moment, then stops by itself. */
export function useNow(until: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = Date.now();
      setNow(next);
      if (next >= until) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [until]);
  return now;
}

"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { FOOT_OBSTACLES, footClearance } from "./clearance";

/** The chat button with its words ("Ask Radhe", "Radhe fragen") and the room around it. */
const BUTTON_STRIP = 200;
/** The chat window of a wide screen (380 px) with the room around it. */
const WINDOW_STRIP = 420;
/** What must stay above a bar for the button to stand there. */
const BUTTON_NEEDS = 88;
/** The same for the window: less, and nothing could be read in it. */
const WINDOW_NEEDS = 320;

export interface FootRoom {
  /** Pixels taken at the foot of the page where the button stands. */
  button: number;
  /** The same where the window of a wide screen stands. */
  window: number;
}

/**
 * How much of the foot of the page is taken where the chat stands, kept
 * up to date while the page changes: a bar comes or goes (the cart gets
 * its first product, the cookie banner is answered), the window is
 * resized. `null` until the page was measured.
 */
export function useFootRoom(active: boolean): FootRoom | null {
  const [room, setRoom] = useState<FootRoom | null>(null);

  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const watched = new Set<Element>();
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    };
    const sizes = new ResizeObserver(schedule);
    function measure() {
      frame = 0;
      const found = [...document.querySelectorAll(FOOT_OBSTACLES)];
      for (const bar of found) {
        if (watched.has(bar)) continue;
        watched.add(bar);
        sizes.observe(bar);
      }
      for (const bar of watched) {
        if (bar.isConnected) continue;
        watched.delete(bar);
        sizes.unobserve(bar);
      }
      const boxes = found.map((bar) => bar.getBoundingClientRect());
      const viewport = {
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
      };
      const next = {
        button: footClearance(boxes, viewport, BUTTON_STRIP, BUTTON_NEEDS),
        window: footClearance(boxes, viewport, WINDOW_STRIP, WINDOW_NEEDS),
      };
      setRoom((before) =>
        before?.button === next.button && before.window === next.window
          ? before
          : next,
      );
    }
    // A bar that comes or goes is a change of the page's elements.
    const page = new MutationObserver(schedule);
    page.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      page.disconnect();
      sizes.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [active]);

  return room;
}

/** Below `sm`: the chat window takes the whole screen. */
const PHONE = "(max-width: 39.99rem)";

function subscribePhone(onChange: () => void): () => void {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Whether the screen is as narrow as a phone's; `false` on the server. */
export function usePhone(): boolean {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}

function subscribeScreen(onChange: () => void): () => void {
  const view = window.visualViewport;
  if (!view) return () => {};
  view.addEventListener("resize", onChange);
  view.addEventListener("scroll", onChange);
  return () => {
    view.removeEventListener("resize", onChange);
    view.removeEventListener("scroll", onChange);
  };
}

/** Where the visible part begins and how high it is, as one text. */
function screenNow(): string {
  const view = window.visualViewport;
  return view ? `${Math.round(view.offsetTop)}|${Math.round(view.height)}` : "";
}

/**
 * The part of the screen that can be seen, for the chat window of a
 * phone: with the keyboard open it ends above the keyboard, so the
 * window is sized to it and the field stays in view. `null` while not
 * needed, or in a browser that does not say.
 */
export function useVisibleScreen(
  active: boolean,
): { top: number; height: number } | null {
  const now = useSyncExternalStore(subscribeScreen, screenNow, () => "");
  if (!active || now === "") return null;
  const [top, height] = now.split("|").map(Number);
  return { top, height };
}

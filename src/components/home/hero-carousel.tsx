"use client";

import { Pause, Play } from "lucide-react";
import NextLink from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type TransitionEvent,
} from "react";
import {
  advanced,
  grabbed,
  nearShown,
  released,
  settled,
  slideOf,
  type Track,
} from "@/features/catalogue/carousel-track";
import { Link } from "@/i18n/navigation";
import type { Banner } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { shopHref } from "@/lib/navigation/shop-link";

/** The slideshow moves on by itself every six seconds (doc 17). */
const AUTOPLAY_MS = 6000;
/** How long a slide takes to glide into place, and its easing (expo out). */
const GLIDE_MS = 700;
const GLIDE_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";
/** A pointer that moved this far is dragging, not clicking. */
const DRAG_PX = 6;
/** A drag of a fifth of the width, or a quick flick, turns the slide. */
const TURN_SHARE = 0.2;
const FLICK_PX_PER_MS = 0.5;

export interface CarouselLabels {
  /** The spoken name of the carousel. */
  region: string;
  /** "Slide 1 of 3", one per banner. */
  slides: string[];
  /** "Radhe banner 1 of 3": a picture the admin gave no description. */
  pictures: string[];
  /** "Go to slide 1 of 3", one per banner. */
  goTo: string[];
  /** The button that stops the slideshow, and the one that starts it again. */
  pause: string;
  play: string;
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeMotion(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function subscribeLoaded(onChange: () => void): () => void {
  window.addEventListener("load", onChange);
  return () => window.removeEventListener("load", onChange);
}

/** How wide the carousel is shown: the whole width of the window. */
const SIZES = "100vw";

/**
 * One banner: the picture in a box of its own ratio, never cropped, so the
 * text the admin put on it stays whole on every screen (doc 17). Linked as
 * the API says: a path of the shop navigates in the shop, an address opens
 * in a new tab; without a link the picture just shows.
 */
function Slide({
  banner,
  first,
  ahead,
  label,
}: {
  banner: Banner;
  first: boolean;
  /** Fetch the picture now, before the slide is on its way into view. */
  ahead: boolean;
  /** What the picture is called when the admin gave it no description. */
  label: string;
}) {
  const { image, linkUrl, isExternal } = banner;
  const { small, medium, large } = image.sizes;
  const picture = (
    <span
      className="bg-mist block w-full"
      style={{ aspectRatio: `${image.width} / ${image.height}` }}
    >
      {/* The API's ready-made sizes, as for the product pictures. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={medium.url}
        srcSet={`${small.url} ${small.width}w, ${medium.url} ${medium.width}w, ${large.url} ${large.width}w`}
        sizes={SIZES}
        width={image.width}
        height={image.height}
        // The admin's words for the picture; without them it is at least
        // named, and a linked picture is never a link without a name.
        alt={image.alt?.trim() || label}
        // A picture that waited for the slide to come into view was not
        // there yet when it did: the slide glided in as empty ground.
        loading={first || ahead ? "eager" : "lazy"}
        fetchPriority={first ? "high" : undefined}
        decoding={first ? "async" : undefined}
        draggable={false}
        className="block size-full object-contain"
      />
    </span>
  );
  // The whole picture is the link, with the hand of a link over it. The
  // outline of a focused link stays inside the rounded box.
  const link = "block cursor-pointer focus-visible:outline-offset-[-4px]";
  if (!linkUrl) return picture;
  if (isExternal) {
    return (
      <a
        href={linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        draggable={false}
        className={link}
      >
        {picture}
      </a>
    );
  }
  const href = shopHref(linkUrl);
  return href ? (
    <Link href={href} draggable={false} className={link}>
      {picture}
    </Link>
  ) : (
    // A path the shop does not know by name: the proxy adds the language.
    <NextLink href={linkUrl} draggable={false} className={link}>
      {picture}
    </NextLink>
  );
}

/**
 * The hero of the home page (doc 17; owner, 2026-10-19: in the place of
 * the woven band): one slide per live banner, in the admin's order, each
 * keeping its picture's ratio, across the whole width of the window
 * (owner, 2026-10-21). The slides sit on one track that moves by a
 * transform (owner, later that night: a fluid, premium slide): a change
 * glides with an expo easing, a finger or a mouse drags the track one to
 * one and lets it settle on the next, the previous or the same slide, and
 * a drag never counts as a click on the banner's link. The track loops
 * without a seam: a copy of the last slide stands before the first and
 * one of the first after the last, and the moment the track reaches a
 * copy it jumps, unseen, to the real slide (`carousel-track.ts`). The
 * dots turn it; the dot of the shown slide fills up while the next one is
 * on its way. It moves on by itself every six seconds, also under a
 * pointer that rests on it (owner, 2026-12-25: it waited there before,
 * and began its six seconds anew when the pointer left) and after a swipe
 * or a dot (owner, 2026-12-26: it stopped for good then), which begin the
 * six seconds anew. It waits while a drag is under way, while something
 * in it has the keyboard's focus, while the tab is hidden, or when the
 * visitor asked for less motion (then every change jumps). With one slide
 * there is nothing to turn. Not rendered at all when there is no banner
 * (the page decides).
 *
 * A button before the dots stops it and starts it again (accessibility
 * audit of 2026-12-26, WCAG 2.2.2): "Pause" holds the slides until
 * "Play" is pressed, whatever else happens; the dots and the hand still
 * turn them. Each dot says which slide of how many it leads to, the
 * shown one is marked, and while nothing moves by itself a screen reader
 * is told the slide that came ("Slide 2 of 3"). A copy of a slide for
 * the loop is hidden from it and cannot be reached.
 *
 * The track can be taken at any moment, in the middle of a glide too: it
 * is read where it stands, wrapped back among the real slides and carried
 * on from there, and it settles at most one slide from where it was
 * taken. Until 2026-12-26 a glide that was cut short by a press left the
 * track on a copy, and the next step went past it, onto the empty ground
 * behind the last picture.
 */
export function HeroCarousel({
  banners,
  labels,
  className,
}: {
  banners: Banner[];
  labels: CarouselLabels;
  className?: string;
}) {
  const count = banners.length;
  const viewport = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const [track, setTrack] = useState<Track>({ position: 0, glide: true });
  /** The hand's offset while dragging, in pixels. */
  const [dragPx, setDragPx] = useState(0);
  const [dragging, setDragging] = useState(false);
  // Something in it has the focus: the autoplay waits, so that a slide
  // does not leave while the keyboard is on its link. A pointer that rests
  // on it is no reason to wait (owner, 2026-12-25).
  const [focused, setFocused] = useState(false);
  // Counts the dots that were pressed: each one begins the six seconds
  // anew, so a slide the visitor chose is not taken away a moment later.
  const [restarts, setRestarts] = useState(0);
  // The visitor stopped the slideshow with its button: it stays stopped
  // until the button is pressed again.
  const [paused, setPaused] = useState(false);
  const drag = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startedAt: number;
    /** The slide the hand took, and how far the track stood from it (px). */
    position: number;
    base: number;
    width: number;
    moved: boolean;
    gaveUp: boolean;
  } | null>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
  const visible = useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === "visible",
    () => true,
  );
  // The page has loaded: the pictures of the neighbouring slides may be
  // fetched now, without standing in the way of the first one.
  const loaded = useSyncExternalStore(
    subscribeLoaded,
    () => document.readyState === "complete",
    () => false,
  );

  /** The slide the dots name: the position brought back into the range. */
  const index = slideOf(track.position, count);
  /** The copies that make the loop seamless, only when there is a loop. */
  const looped = count > 1;

  const glideTo = useCallback((position: number) => {
    setTrack({ position, glide: true });
  }, []);

  // At a copy, jump to the real slide without anyone seeing it; the next
  // change glides again.
  const settle = useCallback(() => {
    setTrack((current) => settled(current, count));
  }, [count]);
  const onGlideEnd = (event: TransitionEvent<HTMLDivElement>) => {
    // The track's own glide, not a transition of something inside a slide.
    if (event.target !== event.currentTarget) return;
    if (event.propertyName !== "transform") return;
    settle();
  };
  // The end of a glide is not always told (a glide that was cut short, a
  // tab that went to the background): a track left on a copy is brought
  // back after the time a glide takes, whatever was told.
  const onCopy = looped && (track.position < 0 || track.position >= count);
  useEffect(() => {
    if (!onCopy || dragging) return;
    const timer = window.setTimeout(settle, GLIDE_MS + 80);
    return () => window.clearTimeout(timer);
  }, [onCopy, dragging, settle]);
  useEffect(() => {
    if (track.glide) return;
    const frame = window.requestAnimationFrame(() =>
      setTrack((current) => ({ ...current, glide: true })),
    );
    return () => window.cancelAnimationFrame(frame);
  }, [track.glide]);

  /** Whether the slides would move by themselves at all. */
  const autoplays = looped && !reducedMotion;
  const playing = autoplays && !paused && !focused && !dragging && visible;
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(
      () => setTrack((current) => advanced(current, count)),
      AUTOPLAY_MS,
    );
    return () => window.clearInterval(timer);
    // `restarts`: a dot that was pressed begins the six seconds anew.
  }, [playing, count, restarts]);

  // --- The hand drags the track ------------------------------------------

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (count < 2 || (event.pointerType === "mouse" && event.button !== 0)) {
      return;
    }
    // Wherever the track is on its way, it now follows the hand from
    // there: read where it stands (at rest or in the middle of a glide),
    // take the slide nearest to that place, and keep the distance to it.
    const width = event.currentTarget.getBoundingClientRect().width;
    const element = rail.current;
    let taken = { position: index, offset: 0 };
    if (element && width > 0) {
      const { transform } = window.getComputedStyle(element);
      const x =
        transform && transform !== "none"
          ? new DOMMatrixReadOnly(transform).m41
          : -(track.position + 1) * width;
      taken = grabbed(-x / width - 1, count);
    }
    const base = -taken.offset * width;
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startedAt: event.timeStamp,
      position: taken.position,
      base,
      width,
      moved: false,
      gaveUp: false,
    };
    // The pointer is not taken yet: a press that never moves is a click,
    // and a click goes to what was pressed, the banner's link. A captured
    // pointer would send it here instead, and the link would never hear
    // of it (owner, 2026-12-31: the banners could not be clicked with a
    // mouse).
    setDragging(true);
    setDragPx(base);
    setTrack({ position: taken.position, glide: false });
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state || state.gaveUp || state.pointerId !== event.pointerId) return;
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    if (!state.moved) {
      if (Math.abs(dx) < DRAG_PX && Math.abs(dy) < DRAG_PX) return;
      // A finger that goes up or down wants the page, not the slides.
      if (Math.abs(dy) > Math.abs(dx)) {
        state.gaveUp = true;
        setDragging(false);
        setDragPx(0);
        setTrack((current) => ({ ...current, glide: true }));
        return;
      }
      state.moved = true;
      // Now it is a drag: the track follows the pointer wherever it goes,
      // also beyond the carousel, until it is let go.
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    // Never further than one slide to either side: beyond the copies
    // there is no picture.
    const reach = state.width || 1;
    setDragPx(Math.max(-reach, Math.min(reach, state.base + dx)));
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    drag.current = null;
    const element = event.currentTarget;
    if (element.hasPointerCapture(event.pointerId)) {
      element.releasePointerCapture(event.pointerId);
    }
    if (state.gaveUp) return;
    const width = state.width || 1;
    const dx = event.clientX - state.startX;
    const elapsed = Math.max(1, event.timeStamp - state.startedAt);
    let turn: -1 | 0 | 1 = 0;
    if (
      state.moved &&
      (Math.abs(dx) > width * TURN_SHARE ||
        Math.abs(dx) / elapsed > FLICK_PX_PER_MS)
    ) {
      turn = dx < 0 ? 1 : -1;
    }
    const offset = Math.max(-width, Math.min(width, state.base + dx));
    const target = released(
      state.position - offset / width,
      state.position,
      turn,
    );
    setDragPx(0);
    setDragging(false);
    setTrack({ position: target, glide: true });
    // A click that was really a drag must not open the banner's link.
    if (state.moved) {
      element.dataset.dragged = "";
      window.setTimeout(() => delete element.dataset.dragged, 0);
    }
  };

  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (event.currentTarget.dataset.dragged !== undefined) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const onFocusChange = (event: FocusEvent<HTMLElement>, inside: boolean) => {
    const next = event.relatedTarget;
    // Only a focus that shows (the keyboard's): a press of the mouse on a
    // banner puts the focus on its link too, and is no reason to wait.
    if (inside) {
      if (event.target.matches(":focus-visible")) setFocused(true);
    } else if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
      setFocused(false);
    }
  };

  const trackStyle: CSSProperties = {
    transform: `translate3d(calc(${-(track.position + (looped ? 1 : 0)) * 100}% + ${dragPx}px), 0, 0)`,
    transition:
      track.glide && !dragging
        ? `transform ${GLIDE_MS}ms ${GLIDE_EASING}`
        : "none",
  };

  // Not list items: a slide is a `group` with its own name, and a list
  // may hold nothing but list items.
  const slide = (banner: Banner, position: number, copy: boolean) => (
    <div
      key={copy ? `copy-${banner.id}-${position}` : banner.id}
      role={copy ? undefined : "group"}
      aria-roledescription={copy ? undefined : "slide"}
      aria-label={copy ? undefined : labels.slides[position]}
      aria-hidden={copy || undefined}
      // Only the shown slide can be tabbed into; the others wait for the dots.
      inert={copy || position !== index}
      className="w-full shrink-0"
    >
      <Slide
        banner={banner}
        first={!copy && position === 0}
        ahead={loaded && nearShown(position, index, count)}
        label={labels.pictures[position]}
      />
    </div>
  );

  return (
    <section
      aria-roledescription="carousel"
      aria-label={labels.region}
      onFocus={(event) => onFocusChange(event, true)}
      onBlur={(event) => onFocusChange(event, false)}
      className={cn("group/hero relative", className)}
    >
      <div
        ref={viewport}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        // A press that left the carousel before it became a drag is let
        // go elsewhere: it ends here. A drag holds the pointer and ends
        // where it is let go (taking the pointer is itself told as a
        // leaving of the picture under it).
        onPointerLeave={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            endDrag(event);
          }
        }}
        onClickCapture={onClickCapture}
        className={cn(
          // Edge to edge on phones; from `sm` a rounded glass-edged tile
          // inside the page, as the cards under it (2026-10-31).
          "bg-mist/60 touch-pan-y overflow-hidden select-none sm:rounded-3xl sm:shadow-[0_0_0_1px_rgb(23_33_27/0.06),0_24px_60px_-28px_rgb(23_33_27/0.35)]",
          looped && (dragging ? "cursor-grabbing" : "md:cursor-grab"),
        )}
      >
        <div
          ref={rail}
          onTransitionEnd={onGlideEnd}
          style={trackStyle}
          className="flex items-center will-change-transform"
        >
          {looped && slide(banners[count - 1], count - 1, true)}
          {banners.map((banner, position) => slide(banner, position, false))}
          {looped && slide(banners[0], 0, true)}
        </div>
      </div>

      {/* Which slide is shown, for a screen reader: said when the visitor
          turned the slides, not each time they turn by themselves. */}
      {looped && (
        <p aria-live={playing ? "off" : "polite"} className="sr-only">
          {labels.slides[index]}
        </p>
      )}

      {looped && (
        /* The controls on a dark glass pill over the foot of the picture,
           where the admin keeps no text (doc 17): the button that stops
           and starts the slideshow, then the dots. */
        <div className="glass-dark absolute bottom-2.5 left-1/2 z-10 flex -translate-x-1/2 items-center rounded-full px-1.5 py-1 sm:bottom-4">
          {/* Nothing to stop where nothing moves by itself. */}
          {autoplays && (
            <button
              type="button"
              // The name says what a press does; it changes with the state.
              aria-label={paused ? labels.play : labels.pause}
              title={paused ? labels.play : labels.pause}
              data-carousel-toggle={paused ? "paused" : "playing"}
              onClick={() => {
                // "Play" begins the six seconds anew.
                setRestarts((before) => before + 1);
                setPaused((before) => !before);
              }}
              className="grid size-6 place-items-center rounded-full text-white hover:bg-white/20"
            >
              {paused ? (
                <Play aria-hidden="true" className="size-3 fill-current" />
              ) : (
                <Pause aria-hidden="true" className="size-3 fill-current" />
              )}
            </button>
          )}
          <ul className="flex items-center">
            {banners.map((banner, position) => {
              const current = position === index;
              return (
                <li key={banner.id}>
                  <button
                    type="button"
                    aria-label={labels.goTo[position]}
                    aria-current={current ? "true" : undefined}
                    onClick={() => {
                      setRestarts((before) => before + 1);
                      glideTo(position);
                    }}
                    className="grid h-6 min-w-6 place-items-center px-0.5"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "relative block h-2 overflow-hidden rounded-full transition-[width,background-color] duration-300",
                        current
                          ? "w-7 bg-white/35"
                          : "w-2 bg-white/60 hover:bg-white",
                      )}
                    >
                      {/* Fills up while the next slide is on its way. */}
                      {current && playing && (
                        <span
                          // Anew for every slide and every dot pressed, not
                          // for the unseen jump from a copy to its slide.
                          key={`${index}:${restarts}`}
                          className="animate-dot-fill absolute inset-0 origin-left rounded-full bg-white"
                          style={{ animationDuration: `${AUTOPLAY_MS}ms` }}
                        />
                      )}
                      {current && !playing && (
                        <span className="absolute inset-0 rounded-full bg-white" />
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

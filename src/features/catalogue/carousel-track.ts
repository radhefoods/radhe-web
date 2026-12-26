// Where the track of the banner carousel stands and where it goes next.
//
// The slides sit side by side on one track. So that the last slide can be
// followed by the first without a seam, a copy of the last stands before
// the first and a copy of the first after the last: position -1 and
// position `count`. The track may rest on a real slide only; on a copy it
// is brought back to the slide the copy shows, unseen, because both look
// the same. Nothing may ever move the track past a copy: there is no
// picture there, only the empty ground of the carousel.

/** Where the track stands, and whether a change glides or jumps. */
export interface Track {
  /** 0 … count-1 are the slides; -1 and `count` are the two copies. */
  position: number;
  /** Whether a change of position glides (transition) or jumps (none). */
  glide: boolean;
}

/** The slide a position shows, whatever copy it is on. */
export function slideOf(position: number, count: number): number {
  if (count <= 0) return 0;
  return ((Math.round(position) % count) + count) % count;
}

/** Whether a position is one of the slides themselves, not a copy. */
function onSlide(position: number, count: number): boolean {
  return Number.isInteger(position) && position >= 0 && position < count;
}

/**
 * The track at rest: on a copy (or, should it ever happen, beyond one) it
 * jumps to the slide that is shown there; on a slide it stays as it is.
 */
export function settled(track: Track, count: number): Track {
  if (onSlide(track.position, count)) return track;
  return { position: slideOf(track.position, count), glide: false };
}

/**
 * The next step of the slideshow: one slide on, gliding; from the last
 * slide onto the copy of the first. A track that still stands on a copy
 * is brought back first and moves on with the step after this one, so the
 * slideshow can never walk off the end of the track.
 */
export function advanced(track: Track, count: number): Track {
  if (count < 2) return track;
  if (!onSlide(track.position, count)) return settled(track, count);
  return { position: track.position + 1, glide: true };
}

/**
 * A hand takes the track where it stands at this moment, at rest or in
 * the middle of a glide. `visual` is that place in slides: 0 is the first
 * slide exactly, 0.4 is four tenths of the way to the second, -1 and
 * `count` are the copies.
 *
 * The answer is the slide nearest to that place and how far the track
 * stands from it (`offset`, in slides, from -0.5 up to 0.5), so that the
 * track does not move when it is taken. The place is wrapped among the
 * slides first: half way from the last slide to the copy of the first is
 * the same sight as half way from the copy of the last to the first, and
 * from there the hand has a picture at both sides.
 */
export function grabbed(
  visual: number,
  count: number,
): { position: number; offset: number } {
  if (count <= 0 || !Number.isFinite(visual)) return { position: 0, offset: 0 };
  const wrapped = ((((visual + 0.5) % count) + count) % count) - 0.5;
  // `+ 0` turns the -0 of `Math.round(-0.5)` into 0.
  const position = Math.min(count - 1, Math.round(wrapped) + 0);
  return { position, offset: wrapped - position };
}

/**
 * Where the track comes to rest when the hand lets go. `visual` is where
 * it stands then (in slides), `position` the slide the hand took, `turn`
 * what the hand asked for: 1 the next slide, -1 the one before, 0 the
 * nearest. Never further than one slide from the one that was taken, so
 * never past a copy.
 */
export function released(
  visual: number,
  position: number,
  turn: -1 | 0 | 1,
): number {
  const nearest = 0.001;
  const wanted =
    turn > 0
      ? Math.floor(visual + nearest) + 1
      : turn < 0
        ? Math.ceil(visual - nearest) - 1
        : Math.round(visual);
  return Math.max(position - 1, Math.min(position + 1, wanted)) + 0;
}

/**
 * Whether the picture of a slide is fetched ahead: the slide that shows
 * and its two neighbours, around the ends too. The others wait until the
 * slideshow comes near them.
 */
export function nearShown(
  position: number,
  shown: number,
  count: number,
): boolean {
  if (count <= 3) return true;
  const distance = Math.abs(position - shown);
  return Math.min(distance, count - distance) <= 1;
}

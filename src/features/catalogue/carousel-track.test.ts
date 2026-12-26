import { describe, expect, it } from "vitest";
import {
  advanced,
  grabbed,
  nearShown,
  released,
  settled,
  slideOf,
  type Track,
} from "./carousel-track";

// The track of the banner carousel (owner, 2026-12-26: after two or three
// swipes the carousel showed an empty area, and it no longer moved on by
// itself). Three slides stand at 0, 1 and 2; -1 is the copy of the last
// before the first, 3 the copy of the first after the last. Beyond the
// copies there is no picture.

const COUNT = 3;

describe("slideOf", () => {
  it("names the slide a position shows, on a copy too", () => {
    expect([-1, 0, 1, 2, 3].map((p) => slideOf(p, COUNT))).toEqual([
      2, 0, 1, 2, 0,
    ]);
  });

  it("answers the first slide when there is none", () => {
    expect(slideOf(4, 0)).toBe(0);
  });
});

describe("settled", () => {
  it("leaves a track on a slide as it is", () => {
    const track: Track = { position: 1, glide: true };
    expect(settled(track, COUNT)).toBe(track);
  });

  it("jumps from a copy to the slide it shows, without a glide", () => {
    expect(settled({ position: 3, glide: true }, COUNT)).toEqual({
      position: 0,
      glide: false,
    });
    expect(settled({ position: -1, glide: true }, COUNT)).toEqual({
      position: 2,
      glide: false,
    });
  });

  it("brings a track back that stands beyond a copy", () => {
    expect(settled({ position: 4, glide: true }, COUNT)).toEqual({
      position: 1,
      glide: false,
    });
  });
});

describe("advanced", () => {
  it("glides one slide on, from the last onto the copy of the first", () => {
    expect(advanced({ position: 0, glide: true }, COUNT)).toEqual({
      position: 1,
      glide: true,
    });
    expect(advanced({ position: 2, glide: false }, COUNT)).toEqual({
      position: 3,
      glide: true,
    });
  });

  it("never walks past a copy: a track left there is brought back first", () => {
    // The fault of 2026-12-26: a glide onto the copy was cut short by a
    // press, the track stayed at 3, and the next step made it 4.
    let track: Track = { position: 3, glide: true };
    for (let step = 0; step < 20; step += 1) {
      track = advanced(track, COUNT);
      expect(track.position).toBeGreaterThanOrEqual(0);
      expect(track.position).toBeLessThanOrEqual(COUNT);
    }
    expect(advanced({ position: 3, glide: true }, COUNT)).toEqual({
      position: 0,
      glide: false,
    });
  });

  it("does nothing with a single slide", () => {
    const track: Track = { position: 0, glide: true };
    expect(advanced(track, 1)).toBe(track);
  });
});

describe("grabbed", () => {
  it("takes a track at rest on the slide where it stands", () => {
    expect(grabbed(1, COUNT)).toEqual({ position: 1, offset: 0 });
  });

  it("takes a track at rest on a copy on the slide the copy shows", () => {
    expect(grabbed(3, COUNT)).toEqual({ position: 0, offset: 0 });
    expect(grabbed(-1, COUNT)).toEqual({ position: 2, offset: 0 });
  });

  it("keeps the place of a track taken in the middle of a glide", () => {
    const early = grabbed(0.25, COUNT);
    expect(early.position).toBe(0);
    expect(early.offset).toBeCloseTo(0.25);
    const late = grabbed(0.75, COUNT);
    expect(late.position).toBe(1);
    expect(late.offset).toBeCloseTo(-0.25);
  });

  it("wraps a glide onto the copy of the first to the first itself", () => {
    // Between the last slide and the copy of the first is the same sight
    // as between the copy of the last and the first.
    const nearly = grabbed(2.8, COUNT);
    expect(nearly.position).toBe(0);
    expect(nearly.offset).toBeCloseTo(-0.2);
    const begun = grabbed(2.3, COUNT);
    expect(begun.position).toBe(2);
    expect(begun.offset).toBeCloseTo(0.3);
  });

  it("always answers a slide, never a copy", () => {
    for (let visual = -1; visual <= COUNT; visual += 0.05) {
      const { position, offset } = grabbed(visual, COUNT);
      expect(Number.isInteger(position)).toBe(true);
      expect(position).toBeGreaterThanOrEqual(0);
      expect(position).toBeLessThan(COUNT);
      expect(Math.abs(offset)).toBeLessThanOrEqual(0.5);
    }
  });

  it("answers the first slide when the place cannot be read", () => {
    expect(grabbed(Number.NaN, COUNT)).toEqual({ position: 0, offset: 0 });
  });
});

describe("released", () => {
  it("settles on the nearest slide when the hand asked for none", () => {
    expect(released(1, 1, 0)).toBe(1);
    expect(released(1.1, 1, 0)).toBe(1);
    expect(released(0.9, 1, 0)).toBe(1);
  });

  it("goes to the next slide and to the one before", () => {
    expect(released(1.3, 1, 1)).toBe(2);
    expect(released(0.7, 1, -1)).toBe(0);
    // From the ends onto the copies, which is where the loop turns.
    expect(released(2.3, 2, 1)).toBe(3);
    expect(released(-0.3, 0, -1)).toBe(-1);
  });

  it("goes on in the direction of a glide that was taken half way", () => {
    // Taken at 0.4 on the way from the first to the second, pushed on.
    expect(released(0.7, 0, 1)).toBe(1);
    // Taken at 0.6 (nearest: the second), pushed back.
    expect(released(0.55, 1, -1)).toBe(0);
  });

  it("never rests further than one slide from the one that was taken", () => {
    expect(released(2, 1, 1)).toBe(2);
    expect(released(0, 1, -1)).toBe(0);
    expect(released(3, 2, 1)).toBe(3);
    expect(released(-1, 0, -1)).toBe(-1);
  });
});

describe("nearShown", () => {
  it("fetches every picture of a short slideshow ahead", () => {
    expect([0, 1, 2].map((p) => nearShown(p, 0, 3))).toEqual([
      true,
      true,
      true,
    ]);
  });

  it("fetches the shown slide and its neighbours, around the ends", () => {
    expect([0, 1, 2, 3, 4, 5].map((p) => nearShown(p, 0, 6))).toEqual([
      true,
      true,
      false,
      false,
      false,
      true,
    ]);
    expect([0, 1, 2, 3, 4, 5].map((p) => nearShown(p, 5, 6))).toEqual([
      true,
      false,
      false,
      false,
      true,
      true,
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { footClearance, type Box } from "./clearance";

// The chat button stands clear of what is at the foot of the page.

const PHONE = { width: 390, height: 844 };
const DESK = { width: 1280, height: 800 };

/** A bar across the foot of a phone, `height` high, `above` the bottom. */
function bar(height: number, above = 0, inset = 0): Box {
  return {
    left: inset,
    right: PHONE.width - inset,
    top: PHONE.height - above - height,
    bottom: PHONE.height - above,
  };
}

describe("the room at the foot of the page", () => {
  it("is free where nothing stands", () => {
    expect(footClearance([], DESK, 96)).toBe(0);
  });

  it("ends above the tab bar of a phone", () => {
    expect(footClearance([bar(68)], PHONE, 96)).toBe(68);
  });

  it("ends above the highest of several bars", () => {
    // The tab bar, and the line of the cart above it.
    expect(footClearance([bar(68), bar(44, 76, 16)], PHONE, 96)).toBe(120);
  });

  it("ends above the cookie banner of a phone while it asks", () => {
    expect(footClearance([bar(68), bar(230, 76, 12)], PHONE, 96)).toBe(306);
  });

  it("ignores the cookie banner of a wide screen, which stands at the left", () => {
    const banner: Box = { left: 20, right: 468, top: 560, bottom: 780 };
    expect(footClearance([banner], DESK, 96)).toBe(0);
    expect(footClearance([banner], DESK, 420)).toBe(0);
  });

  it("lifts the window of a narrow wide screen over a banner it would cover", () => {
    const tablet = { width: 768, height: 1024 };
    const banner: Box = { left: 20, right: 468, top: 784, bottom: 1004 };
    // The button stands beside the banner, the window would not.
    expect(footClearance([banner], tablet, 96)).toBe(0);
    expect(footClearance([banner], tablet, 420)).toBe(240);
  });

  it("stays at the foot under a banner that leaves no room above it", () => {
    // A small phone: the banner begins 40 px under the top of the screen.
    const small = { width: 320, height: 480 };
    const tabBar: Box = { left: 0, right: 320, top: 412, bottom: 480 };
    const banner: Box = { left: 12, right: 308, top: 40, bottom: 404 };
    expect(footClearance([tabBar, banner], small, 96)).toBe(440);
    expect(footClearance([tabBar, banner], small, 96, 88)).toBe(68);
    // With room enough above it, the banner is stood clear of.
    expect(
      footClearance([tabBar, { ...banner, top: 200 }], small, 96, 88),
    ).toBe(280);
  });

  it("ignores what is not drawn or not on the screen", () => {
    const hidden: Box = { left: 0, right: 0, top: 0, bottom: 0 };
    const below: Box = { left: 0, right: 390, top: 900, bottom: 960 };
    expect(footClearance([hidden, below], PHONE, 96)).toBe(0);
  });
});

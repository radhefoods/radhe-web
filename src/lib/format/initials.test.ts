import { describe, expect, it } from "vitest";
import { initialsOf } from "./initials";

describe("initialsOf", () => {
  it("takes the first letter of both names", () => {
    expect(
      initialsOf({ firstName: "meera", lastName: "Joshi", email: "m@x.de" }),
    ).toBe("MJ");
  });

  it("makes do with one name", () => {
    expect(
      initialsOf({ firstName: " Anika ", lastName: null, email: "a@x.de" }),
    ).toBe("A");
  });

  it("falls back to the first letter of the address", () => {
    expect(initialsOf({ firstName: "", lastName: "", email: "zoe@x.de" })).toBe(
      "Z",
    );
    expect(initialsOf({ email: "ömer@x.de" })).toBe("Ö");
  });

  it("keeps a letter outside the basic plane whole", () => {
    expect(
      initialsOf({ firstName: "𝒜da", lastName: "Ünal", email: "a@x.de" }),
    ).toBe("𝒜Ü");
  });
});

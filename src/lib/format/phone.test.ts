import { describe, expect, it } from "vitest";
import { internationalPhone, normalizePhone } from "./phone";

describe("normalizePhone", () => {
  it("takes out what is fine to type and the API does not want", () => {
    expect(normalizePhone("+49 (151) 123-45.67/8")).toBe("+4915112345678");
  });
});

// The phone number of the checkout page (store-api.md 38): typed the
// German way, sent in the international format.
describe("internationalPhone", () => {
  it("reads a number that starts with one zero as a German number", () => {
    expect(internationalPhone("0151 1234567")).toBe("+491511234567");
    expect(internationalPhone("069 / 123 45-67")).toBe("+49691234567");
    expect(internationalPhone(" (030) 1234567 ")).toBe("+49301234567");
  });

  it("reads two zeros as the plus", () => {
    expect(internationalPhone("0049 151 1234567")).toBe("+491511234567");
    expect(internationalPhone("0043 1 2345678")).toBe("+4312345678");
  });

  it("leaves a number in the international format as it is, without its separators", () => {
    expect(internationalPhone("+49 151 1234567")).toBe("+491511234567");
    expect(internationalPhone("+43-1-2345678")).toBe("+4312345678");
  });

  it("gives back what is no number for the form to refuse", () => {
    expect(internationalPhone("151 1234567")).toBe("1511234567");
    expect(internationalPhone("")).toBe("");
    expect(internationalPhone("abc")).toBe("abc");
  });
});

import { describe, expect, it } from "vitest";
import type { FooterContact } from "@/features/footer/contact";
import { fillContact } from "./contact-tokens";

const full: FooterContact = {
  email: "hello@example.com",
  phone: { text: "+49 30 1234567", dial: "+49301234567" },
  hours: "Monday to Friday, 9:00 to 17:00",
  address: ["Musterstraße 1", "12345 Musterstadt"],
  social: [],
};
const none: FooterContact = {
  email: null,
  phone: null,
  hours: null,
  address: [],
  social: [],
};

const TEXT = [
  "Write to us or call us.",
  "",
  "- By email: {{email}}",
  "- By phone: {{phone}} ({{hours}})",
  "- By letter: {{address}}",
  "",
  "We answer quickly.",
].join("\n");

describe("fillContact", () => {
  it("fills in what the settings hold", () => {
    expect(fillContact(TEXT, full, "Germany")).toBe(
      [
        "Write to us or call us.",
        "",
        "- By email: hello@example.com",
        "- By phone: +49 30 1234567 (Monday to Friday, 9:00 to 17:00)",
        "- By letter: Musterstraße 1, 12345 Musterstadt, Germany",
        "",
        "We answer quickly.",
      ].join("\n"),
    );
  });

  it("leaves out the line of a detail that is not stated, and no gap in a sentence", () => {
    expect(fillContact(TEXT, none, "Germany")).toBe(
      ["Write to us or call us.", "", "", "We answer quickly."].join("\n"),
    );
    expect(
      fillContact(TEXT, { ...none, email: "hello@example.com" }, "Germany"),
    ).toContain("- By email: hello@example.com\n\nWe answer quickly.");
  });

  it("drops opening times in brackets with their brackets", () => {
    expect(fillContact(TEXT, { ...full, hours: null }, "Germany")).toContain(
      "- By phone: +49 30 1234567\n",
    );
  });

  it("leaves a text without a detail as it is", () => {
    const plain = "No cookies are set.\n\n| a | b |";
    expect(fillContact(plain, none, "Germany")).toBe(plain);
  });
});

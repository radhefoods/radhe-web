import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PaymentWay } from "@/lib/api/types";
import { PaymentMarks } from "./payment-marks";

const ALL: PaymentWay[] = [
  {
    id: "card",
    name: { en: "Credit or debit card", de: "Kredit- oder Debitkarte" },
    kind: "card",
    brands: ["visa", "mastercard", "amex"],
  },
  {
    id: "apple_pay",
    name: { en: "Apple Pay", de: "Apple Pay" },
    kind: "wallet",
  },
  { id: "paypal", name: { en: "PayPal", de: "PayPal" }, kind: "redirect" },
  { id: "klarna", name: { en: "Klarna", de: "Klarna" }, kind: "redirect" },
  {
    id: "google_pay",
    name: { en: "Google Pay", de: "Google Pay" },
    kind: "wallet",
  },
  { id: "link", name: { en: "Link", de: "Link" }, kind: "wallet" },
];

const html = (ways: PaymentWay[], look?: "chip" | "pill") =>
  renderToStaticMarkup(
    <PaymentMarks
      ways={ways}
      locale="en"
      label="Accepted payment methods"
      look={look}
    />,
  );

const names = (markup: string) =>
  [...markup.matchAll(/<img[^>]* alt="([^"]*)"/g)].map((match) => match[1]);

const MARKS = fileURLToPath(
  new URL("../../../public/payment-marks/", import.meta.url),
);

describe("PaymentMarks", () => {
  it("shows one mark per way of paying, in the order of the answer", () => {
    const markup = html(ALL);
    expect(markup).toContain('aria-label="Accepted payment methods"');
    expect(names(markup)).toEqual([
      "Visa",
      "Mastercard",
      "American Express",
      "Apple Pay",
      "PayPal",
      "Klarna",
      "Google Pay",
      "Link",
    ]);
    expect(
      [...markup.matchAll(/ src="([^"]*)"/g)].map((match) => match[1]),
    ).toEqual([
      "/payment-marks/visa.svg",
      "/payment-marks/mastercard.svg",
      "/payment-marks/amex.svg",
      "/payment-marks/apple-pay.svg",
      "/payment-marks/paypal.svg",
      "/payment-marks/klarna.svg",
      "/payment-marks/google-pay.svg",
      "/payment-marks/link.svg",
    ]);
  });

  it("shows no mark of a way of paying that is not in the answer", () => {
    const markup = html(
      ALL.filter(({ id }) => id === "card" || id === "paypal"),
    );
    expect(names(markup)).toEqual([
      "Visa",
      "Mastercard",
      "American Express",
      "PayPal",
    ]);
    expect(markup).not.toMatch(/apple|google|klarna|link\.svg/i);
  });

  it("shows nothing at all without an answer", () => {
    expect(html([])).toBe("");
    // A way of paying the shop has no mark for.
    expect(
      html([
        { id: "ideal", name: { en: "iDEAL", de: "iDEAL" }, kind: "redirect" },
      ]),
    ).toBe("");
  });

  it("draws nothing itself: every mark is a picture of a file", () => {
    const markup = html(ALL, "pill");
    expect(markup).not.toContain("<svg");
    expect(markup).not.toContain("<text");
    expect(markup.match(/<img /g)).toHaveLength(8);
    expect(markup).toContain("rounded-full");
  });

  it("sets the pills in a grid of equal cells, the chips in a row that wraps", () => {
    const pills = html(ALL, "pill");
    expect(pills).toMatch(/<ul[^>]* class="grid [^"]*grid-cols-2/);
    expect(pills).toContain("@[13.875rem]:grid-cols-3");
    expect(pills).toContain("@[28.125rem]:grid-cols-6");
    // A pill is as wide as its cell: no width and no padding of its own.
    expect(pills).not.toMatch(/<li[^>]* class="[^"]*\bpx-/);
    expect(pills).not.toContain("min-w-[3.375rem]");

    const chips = html(ALL);
    expect(chips).toMatch(/<ul[^>]* class="flex flex-wrap /);
    expect(chips).toContain("min-w-12");
    expect(chips).not.toContain("grid-cols");
  });

  it("keeps the official artwork of each brand unchanged", () => {
    // The files as each brand hands them out (where from and when:
    // docs/design-system/icons-and-images.md). A file that is edited, or
    // replaced by a drawing of the shop's own, fails here.
    const sha = (name: string) =>
      createHash("sha256")
        .update(readFileSync(`${MARKS}${name}`))
        .digest("hex");
    expect(
      Object.fromEntries(
        readdirSync(MARKS)
          .sort()
          .map((name) => [name, sha(name)]),
      ),
    ).toEqual({
      "amex.svg":
        "028f643755987211bf2f3add6c62ae1870a888cf2f4fe3040a4fac7dce2543ab",
      "apple-pay.svg":
        "66baf110b86c1f1ae01a0e28985970d3827465e6aba6be54d5142a6d1eaa803c",
      "google-pay.svg":
        "9ddde73a0e3e8b16e7c518f00380c542c96dbec8b0f80363d5037d905f0bba9d",
      "klarna.svg":
        "9051989102a5cbe0bbd5b951db523fd8c7761a238e4148a9e89b072efdd7bba2",
      "link.svg":
        "787703351da7e8b7986b0eb8a421e9389906289dd0a11064261168278d68285b",
      "mastercard.svg":
        "05df092590d7d56dd1531f25c8830ba2507d3d3aa2d19ad1649a59ce5a1a16f8",
      "paypal.svg":
        "cda7704463471358975d47c1934b73ae57baea4741abb04c0abfe9e9ebb20659",
      "visa.svg":
        "eff70aaab94e01d4b1ae2271d2056078686667eb834e3efcdd7b10cc20350523",
    });
  });
});

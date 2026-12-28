import { describe, expect, it } from "vitest";
import type { PackSize } from "@/lib/api/types";
import {
  brandOf,
  formatPackSize,
  formatProductName,
  ownImageAlt,
  productImageAlt,
  productTitle,
} from "./product-name";

const size = (value: number, unit: PackSize["unit"], label: string) => ({
  value,
  unit,
  label,
});

describe("formatProductName", () => {
  it("puts the alternative name after a slash", () => {
    expect(formatProductName("Guava (Jamfal)")).toBe("Guava / Jamfal");
    expect(formatProductName("Indian Gooseberry (Amla)")).toBe(
      "Indian Gooseberry / Amla",
    );
  });

  it("leaves a plain name alone", () => {
    expect(formatProductName("Basmati Rice")).toBe("Basmati Rice");
  });

  it("copes with several brackets, odd spacing and empty ones", () => {
    expect(formatProductName("Chana Dal (Split) (Organic)")).toBe(
      "Chana Dal / Split / Organic",
    );
    expect(formatProductName("Guava  ( Jamfal )")).toBe("Guava / Jamfal");
    expect(formatProductName("Guava ()")).toBe("Guava");
    expect(formatProductName("(Jamfal) Guava")).toBe("Jamfal Guava");
  });
});

describe("formatPackSize", () => {
  it("closes the gap before a unit of weight or volume", () => {
    expect(formatPackSize(size(500, "g", "500 g"))).toBe("500g");
    expect(formatPackSize(size(1, "kg", "1 kg"))).toBe("1kg");
    expect(formatPackSize(size(0.5, "kg", "0,5 kg"))).toBe("0,5kg");
    expect(formatPackSize(size(500, "ml", "500 ml"))).toBe("500ml");
    expect(formatPackSize(size(1, "l", "1 l"))).toBe("1l");
  });

  it("keeps the gap before pieces, in both languages", () => {
    expect(formatPackSize(size(1, "pcs", "1 pcs"))).toBe("1 pcs");
    expect(formatPackSize(size(6, "pcs", "6 Stk."))).toBe("6 Stk.");
  });
});

describe("productTitle", () => {
  it("is the name with the size, in the shop's form", () => {
    expect(productTitle("Guava (Jamfal)", size(500, "g", "500 g"))).toBe(
      "Guava / Jamfal (500g)",
    );
    expect(productTitle("Mango (Keri)", size(1, "pcs", "1 pcs"))).toBe(
      "Mango / Keri (1 pcs)",
    );
    expect(productTitle("Basmati Rice", size(1, "kg", "1 kg"))).toBe(
      "Basmati Rice (1kg)",
    );
  });
});

describe("brandOf", () => {
  it("keeps a brand, trimmed", () => {
    expect(brandOf("India Gate")).toBe("India Gate");
    expect(brandOf("  MDH ")).toBe("MDH");
  });

  it("reads the admin's placeholders as no brand", () => {
    for (const placeholder of [
      "",
      "   ",
      "N/A",
      "n/a",
      "NA",
      "-",
      "–",
      "none",
    ]) {
      expect(brandOf(placeholder), placeholder).toBeNull();
    }
    expect(brandOf(null)).toBeNull();
    expect(brandOf(undefined)).toBeNull();
  });
});

describe("productImageAlt", () => {
  it("names the product as the shop writes it, with its size", () => {
    expect(
      productImageAlt({
        name: "Akash Basmati Rice",
        packSize: size(1, "kg", "1 kg"),
        brand: "Akash",
      }),
    ).toBe("Akash Basmati Rice (1kg)");
    expect(
      productImageAlt({
        name: "Guava (Jamfal)",
        packSize: size(500, "g", "500 g"),
      }),
    ).toBe("Guava / Jamfal (500g)");
  });

  it("puts the brand first where the name does not carry it", () => {
    expect(
      productImageAlt({
        name: "Chana Dal",
        packSize: size(500, "g", "500 g"),
        brand: "TRS",
      }),
    ).toBe("TRS Chana Dal (500g)");
  });

  it("never says a brand twice, and never a placeholder", () => {
    expect(
      productImageAlt({
        name: "india gate Brown Basmati Rice",
        packSize: size(1, "kg", "1 kg"),
        brand: "India Gate",
      }),
    ).toBe("india gate Brown Basmati Rice (1kg)");
    expect(
      productImageAlt({
        name: "Mango (Keri)",
        packSize: size(1, "pcs", "1 pcs"),
        brand: "N/A",
      }),
    ).toBe("Mango / Keri (1 pcs)");
  });

  it("is in the language of the name it is given", () => {
    expect(
      productImageAlt({
        name: "Akash Basmati-Reis",
        packSize: size(0.5, "kg", "0,5 kg"),
        brand: "Akash",
      }),
    ).toBe("Akash Basmati-Reis (0,5kg)");
  });
});

describe("ownImageAlt", () => {
  const product = {
    name: "Akash Basmati Rice",
    packSize: size(1, "kg", "1 kg"),
  };

  it("keeps the words the admin wrote for a picture", () => {
    expect(
      ownImageAlt("  Back of the pack with the  cooking steps ", product),
    ).toBe("Back of the pack with the cooking steps");
  });

  it("reads the stand-in of the API as no words of the admin", () => {
    expect(ownImageAlt("Akash Basmati Rice (1 kg)", product)).toBeNull();
    expect(ownImageAlt("akash basmati rice", product)).toBeNull();
    expect(ownImageAlt("", product)).toBeNull();
    expect(ownImageAlt(null, product)).toBeNull();
    expect(ownImageAlt(undefined, product)).toBeNull();
  });
});

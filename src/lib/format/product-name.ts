import type { PackSize } from "@/lib/api/types";

// How a product is named in the shop (owner, 2026-10-18). The admin writes
// the alternative name in brackets, "Guava (Jamfal)"; the shop shows it
// after a slash. The pack size loses the space before a unit of weight or
// volume, not before pieces: "Guava / Jamfal (500g)", "Mango / Keri (1 pcs)".
// The API's `displayName` is never shown as it comes; `name` and
// `packSize` are, through these.

/** "Guava (Jamfal)" → "Guava / Jamfal"; a name without brackets stays. */
export function formatProductName(name: string): string {
  return name
    .replace(/\s*\(([^()]*)\)/g, (_, inner: string) => {
      const alternative = inner.trim();
      return alternative ? ` / ${alternative}` : "";
    })
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\/ /, "");
}

/** "500 g" → "500g", "0,5 kg" → "0,5kg"; "1 pcs" and "6 Stk." keep the space. */
export function formatPackSize(packSize: PackSize): string {
  const label = packSize.label.trim();
  return packSize.unit === "pcs"
    ? label.replace(/\s+/g, " ")
    : label.replace(/\s+/g, "");
}

/** The title of a pack size: "Guava / Jamfal (500g)". */
export function productTitle(name: string, packSize: PackSize): string {
  return `${formatProductName(name)} (${formatPackSize(packSize)})`;
}

/** What an admin types into the brand field when there is no brand. */
const NO_BRAND = new Set([
  "",
  "n/a",
  "na",
  "n.a.",
  "-",
  "–",
  "—",
  "none",
  "null",
  "unknown",
  "keine",
  "ohne",
]);

/**
 * The brand of a product as the shop shows it, or `null` when the admin
 * left the field empty or wrote a placeholder ("N/A", "-"): a placeholder
 * is not a brand and must never stand over a product name.
 */
export function brandOf(brand: string | null | undefined): string | null {
  const trimmed = (brand ?? "").trim();
  return NO_BRAND.has(trimmed.toLowerCase()) ? null : trimmed;
}

/** A text as it is compared: without regard to case and spacing. */
const plain = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * The description of a product picture (`alt`; owner, 2026-12-28), made
 * from what the shop knows of the product: its name as the shop writes it
 * with the pack size, and the brand before it where the name does not
 * carry it already ("Akash Basmati Rice (1kg)", "TRS Chana Dal (500g)").
 * The name and the size are the API's in the language of the page, so the
 * description is too. It says what is on the picture once, and is no list
 * of search words.
 */
export function productImageAlt(product: {
  name: string;
  packSize: PackSize;
  brand?: string | null;
}): string {
  const title = productTitle(product.name, product.packSize);
  const brand = brandOf(product.brand);
  return brand && !plain(title).includes(plain(brand))
    ? `${brand} ${title}`
    : title;
}

/**
 * The description the admin wrote for one picture of a product, or `null`
 * when the API sent its stand-in: without words of the admin it answers
 * the name of the product, alone or with the pack size in brackets.
 */
export function ownImageAlt(
  alt: string | null | undefined,
  product: { name: string; packSize: PackSize },
): string | null {
  const own = (alt ?? "").replace(/\s+/g, " ").trim();
  if (!own) return null;
  const given = plain(own);
  return given === plain(product.name) ||
    given === plain(`${product.name} (${product.packSize.label})`)
    ? null
    : own;
}

import { describe, expect, it } from "vitest";
import type { ShopFooter, ShopSettings } from "@/lib/api/types";
import { dialNumber, footerContact, hasContactRows } from "./contact";

const FOOTER: ShopFooter = {
  company: {
    name: "Radhe Foods",
    email: "info@radhefoods.de",
    phone: "+49 155 12345678",
    addressLines: ["Hauptstraße 1", "67655 Kaiserslautern"],
  },
  openingDays: { en: "Monday to Friday", de: "Montag bis Freitag" },
  openingHours: { en: "9:00 to 17:00", de: "9:00 bis 17:00 Uhr" },
  socialLinks: [
    { network: "reddit", url: "https://www.reddit.com/user/radhefoods/" },
    { network: "instagram", url: "https://www.instagram.com/radhefoods.de/" },
  ],
};

/** Settings whose footer is the sample with these parts changed. */
const settings = (
  changes: Partial<Omit<ShopFooter, "company">> & {
    company?: Partial<ShopFooter["company"]>;
  } = {},
) =>
  ({
    footer: {
      ...FOOTER,
      ...changes,
      company: { ...FOOTER.company, ...changes.company },
    },
  }) as ShopSettings;

describe("dialNumber", () => {
  it("keeps the digits and a leading +", () => {
    expect(dialNumber("+49 155 12345678")).toBe("+4915512345678");
    expect(dialNumber("  +49 (0) 631 / 123-45 ")).toBe("+49063112345");
    expect(dialNumber("(0631) 123-45")).toBe("063112345");
    // A + that does not lead is no part of the number.
    expect(dialNumber("0631 12+34")).toBe("06311234");
  });

  it("answers none for a text without a digit", () => {
    expect(dialNumber("on request")).toBeNull();
    expect(dialNumber("+")).toBeNull();
  });
});

describe("footerContact", () => {
  it("shows what the answer holds", () => {
    expect(footerContact(settings(), "en")).toEqual({
      email: "info@radhefoods.de",
      phone: { text: "+49 155 12345678", dial: "+4915512345678" },
      hours: "Monday to Friday, 9:00 to 17:00",
      address: ["Radhe Foods", "Hauptstraße 1", "67655 Kaiserslautern"],
      social: [
        { network: "reddit", url: "https://www.reddit.com/user/radhefoods/" },
        {
          network: "instagram",
          url: "https://www.instagram.com/radhefoods.de/",
        },
      ],
    });
  });

  it("words the opening times in the language of the page", () => {
    expect(footerContact(settings(), "de").hours).toBe(
      "Montag bis Freitag, 9:00 bis 17:00 Uhr",
    );
    // English stands in where an answer carries no German.
    expect(
      footerContact(
        settings({
          openingDays: {
            en: "Monday to Saturday",
          } as ShopFooter["openingDays"],
        }),
        "de",
      ).hours,
    ).toBe("Monday to Saturday, 9:00 bis 17:00 Uhr");
  });

  it("shows the days or the hours alone, and no row without both", () => {
    expect(footerContact(settings({ openingHours: null }), "en").hours).toBe(
      "Monday to Friday",
    );
    expect(footerContact(settings({ openingDays: null }), "en").hours).toBe(
      "9:00 to 17:00",
    );
    expect(
      footerContact(settings({ openingDays: null, openingHours: null }), "en")
        .hours,
    ).toBeNull();
  });

  it("leaves out a row whose value is null or empty", () => {
    const bare = footerContact(
      settings({
        company: { email: null, phone: "  ", addressLines: [] },
      }),
      "en",
    );
    expect(bare.email).toBeNull();
    expect(bare.phone).toBeNull();
    // The name alone is no address.
    expect(bare.address).toEqual([]);
    expect(
      footerContact(settings({ company: { email: "" } }), "en").email,
    ).toBeNull();
  });

  it("shows a number without a digit as plain text", () => {
    expect(
      footerContact(settings({ company: { phone: "on request" } }), "en").phone,
    ).toEqual({ text: "on request", dial: null });
  });

  it("puts the name before the address lines, and skips an empty line", () => {
    expect(
      footerContact(
        settings({
          company: { addressLines: ["Hauptstraße 1", " ", "Mainz"] },
        }),
        "en",
      ).address,
    ).toEqual(["Radhe Foods", "Hauptstraße 1", "Mainz"]);
    expect(
      footerContact(settings({ company: { name: "" } }), "en").address,
    ).toEqual(["Hauptstraße 1", "67655 Kaiserslautern"]);
  });

  it("keeps the profiles in the order answered", () => {
    const links = [
      { network: "x", url: "https://x.com/radhefoods_de" },
      { network: "facebook", url: "https://www.facebook.com/radhe" },
      { network: "instagram", url: "https://www.instagram.com/radhe/" },
    ];
    expect(
      footerContact(settings({ socialLinks: links }), "en").social,
    ).toEqual(links);
    expect(footerContact(settings({ socialLinks: [] }), "en").social).toEqual(
      [],
    );
  });

  it("leaves out a site without a mark, an address that is not https, and a site named twice", () => {
    expect(
      footerContact(
        settings({
          socialLinks: [
            { network: "tiktok", url: "https://www.tiktok.com/@radhe" },
            { network: "x", url: "http://x.com/radhefoods_de" },
            { network: "facebook", url: "javascript:alert(1)" },
            { network: "reddit", url: "https://www.reddit.com/user/one/" },
            { network: "reddit", url: "https://www.reddit.com/user/two/" },
          ],
        }),
        "en",
      ).social,
    ).toEqual([{ network: "reddit", url: "https://www.reddit.com/user/one/" }]);
  });

  it("shows nothing when the settings could not be read or carry no footer", () => {
    const none = {
      email: null,
      phone: null,
      hours: null,
      address: [],
      social: [],
    };
    expect(footerContact(null, "en")).toEqual(none);
    expect(footerContact(undefined, "de")).toEqual(none);
    // An API older than 2026-12-20.
    expect(footerContact({} as ShopSettings, "en")).toEqual(none);
    // An answer that is not what the document says.
    expect(footerContact({ footer: { company: null } } as never, "en")).toEqual(
      none,
    );
  });
});

describe("hasContactRows", () => {
  it("says whether the column has a way to reach the shop", () => {
    expect(hasContactRows(footerContact(settings(), "en"))).toBe(true);
    expect(hasContactRows(footerContact(null, "en"))).toBe(false);
    // The profiles are not rows of the column.
    expect(
      hasContactRows(
        footerContact(
          settings({
            company: { email: null, phone: null, addressLines: [] },
            openingDays: null,
            openingHours: null,
          }),
          "en",
        ),
      ),
    ).toBe(false);
    // Opening times stand under the phone number and an address is not
    // shown in the footer: neither makes a row by itself.
    expect(
      hasContactRows(
        footerContact(
          settings({
            company: {
              email: null,
              phone: null,
              addressLines: ["Musterstraße 1", "12345 Musterstadt"],
            },
          }),
          "en",
        ),
      ),
    ).toBe(false);
    for (const company of [
      { email: "hello@example.com", phone: null, addressLines: [] },
      { email: null, phone: "+49 30 1234567", addressLines: [] },
    ]) {
      expect(hasContactRows(footerContact(settings({ company }), "en"))).toBe(
        true,
      );
    }
  });
});

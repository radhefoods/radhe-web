import { describe, expect, it } from "vitest";
import { footerContact } from "../src/features/footer/contact.ts";
import { startMockApi } from "./testing.ts";

// What the footer says about the company (footer.md) through the shop's
// API client: `footer` of the settings as the admin keeps it in the panel,
// and what the shop makes of it (`footerContact`).

const mock = startMockApi();

const footer = async () => (await mock.guestApi().getSettings()).footer;
const shown = async (locale: "en" | "de" = "en") =>
  footerContact(await mock.guestApi().getSettings(), locale);

describe("the footer of the settings", () => {
  it("answers the company, the opening times and the links that are on", async () => {
    expect(await footer()).toEqual({
      company: {
        name: "Radhe Foods",
        email: "info@radhefoods.de",
        phone: "+49 155 12345678",
        addressLines: ["Hauptstraße 1", "67655 Kaiserslautern"],
      },
      openingDays: { en: "Monday to Friday", de: "Montag bis Freitag" },
      openingHours: { en: "9:00 to 17:00", de: "9:00 bis 17:00 Uhr" },
      socialLinks: [
        {
          network: "instagram",
          url: "https://www.instagram.com/radhefoods.de/",
        },
        {
          network: "facebook",
          url: "https://www.facebook.com/profile.php?id=61594678580069",
        },
        { network: "x", url: "https://x.com/radhefoods_de" },
        { network: "reddit", url: "https://www.reddit.com/user/radhefoods/" },
      ],
    });
  });

  it("answers only the links that are switched on, in the admin's order", async () => {
    await mock.control("footer", {
      socialLinks: [
        { network: "reddit", url: "https://www.reddit.com/user/radhefoods/" },
        {
          network: "x",
          url: "https://x.com/radhefoods_de",
          isActive: false,
        },
        {
          network: "instagram",
          url: "https://www.instagram.com/radhefoods.de/",
        },
      ],
    });
    expect((await footer())?.socialLinks).toEqual([
      { network: "reddit", url: "https://www.reddit.com/user/radhefoods/" },
      { network: "instagram", url: "https://www.instagram.com/radhefoods.de/" },
    ]);
    expect((await shown()).social.map((link) => link.network)).toEqual([
      "reddit",
      "instagram",
    ]);

    await mock.control("footer", { socialLinks: [] });
    expect((await footer())?.socialLinks).toEqual([]);
    expect((await shown()).social).toEqual([]);
  });

  it("gives both languages of an opening time, German falling back to English", async () => {
    await mock.control("footer", {
      openingDays: { en: "Monday to Saturday" },
      openingHours: null,
    });
    const answered = await footer();
    expect(answered?.openingDays).toEqual({
      en: "Monday to Saturday",
      de: "Monday to Saturday",
    });
    expect(answered?.openingHours).toBeNull();
    expect((await shown("de")).hours).toBe("Monday to Saturday");
  });

  it("keeps a part that a change leaves out", async () => {
    await mock.control("footer", { company: { phone: null } });
    const answered = await footer();
    expect(answered?.company).toEqual({
      name: "Radhe Foods",
      email: "info@radhefoods.de",
      phone: null,
      addressLines: ["Hauptstraße 1", "67655 Kaiserslautern"],
    });
    expect(answered?.openingDays?.en).toBe("Monday to Friday");
    expect(answered?.socialLinks).toHaveLength(4);
  });

  it("shows a change of the panel at the next read", async () => {
    await mock.control("footer", {
      company: {
        name: "Radhe Foods GmbH",
        email: "hello@radhefoods.de",
        phone: "0631 123 45",
        addressLines: ["Marktplatz 5", "55116 Mainz"],
      },
      openingDays: { en: "Every day", de: "Täglich" },
      openingHours: { en: "8:00 to 20:00", de: "8:00 bis 20:00 Uhr" },
    });
    expect(await shown("de")).toMatchObject({
      email: "hello@radhefoods.de",
      phone: { text: "0631 123 45", dial: "063112345" },
      hours: "Täglich, 8:00 bis 20:00 Uhr",
      address: ["Radhe Foods GmbH", "Marktplatz 5", "55116 Mainz"],
    });
  });

  it("leaves the rows out that the company does not state", async () => {
    await mock.control("footer", {
      company: { email: null, phone: null, addressLines: [] },
      openingDays: null,
      openingHours: null,
      socialLinks: [],
    });
    expect(await shown()).toEqual({
      email: null,
      phone: null,
      hours: null,
      address: [],
      social: [],
    });
  });

  it("is missing from an API that does not know it, and the shop shows nothing", async () => {
    await mock.control("footer", { answered: false });
    expect(await footer()).toBeUndefined();
    expect(await shown()).toEqual({
      email: null,
      phone: null,
      hours: null,
      address: [],
      social: [],
    });
  });

  it("is back at its start after a reset", async () => {
    // The test before switched it off; every test starts from a reset.
    expect((await footer())?.company.phone).toBe("+49 155 12345678");
  });
});

/**
 * How to reach Radhe Foods, as the owner gave it on 2026-12-18. Shown in
 * the footer of every shop page. The opening hours and the country are
 * texts (`footer.hoursValue`, `footer.country`), since they read
 * differently in each language.
 */
export const CONTACT = {
  email: "info@radhefoods.de",
  /** As it is printed, and as a `tel:` link dials it. */
  phone: { display: "+49 155 67735485", dial: "+4915567735485" },
  /** The lines of the postal address, without the country. */
  address: [
    "Radhe Foods",
    "Albert-Schweitzer-Straße 60",
    "67655 Kaiserslautern",
  ],
} as const;

export type SocialNetwork = "instagram" | "facebook" | "youtube" | "whatsapp";

/**
 * The profiles of the shop, in the order the footer shows them. Empty
 * until the owner names their addresses: the footer shows a round button
 * per entry and no row at all without one, so no button leads nowhere.
 *
 * @example { network: "instagram", href: "https://www.instagram.com/…" }
 */
export const SOCIAL_PROFILES: readonly {
  network: SocialNetwork;
  href: string;
}[] = [];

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

export type SocialNetwork = "instagram" | "facebook" | "x" | "reddit";

/**
 * The profiles of the shop on other sites, as the owner gave them on
 * 2026-12-20, in the order the footer shows them: one round button per
 * entry (`SocialLinks`), and no row at all for an empty list. A further
 * network needs its name and its mark there.
 */
export const SOCIAL_PROFILES: readonly {
  network: SocialNetwork;
  href: string;
}[] = [
  { network: "instagram", href: "https://www.instagram.com/radhefoods.de/" },
  {
    network: "facebook",
    href: "https://www.facebook.com/profile.php?id=61594678580069",
  },
  { network: "x", href: "https://x.com/radhefoods_de" },
  { network: "reddit", href: "https://www.reddit.com/user/radhefoods/" },
];

// The configuration of the shop, read once from the environment. Every value
// here is public: the shop has no secrets. `NEXT_PUBLIC_` variables are
// replaced at build time, so each one is named in full below.

function withoutTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function flag(value: string | undefined): boolean {
  return value === "true";
}

/**
 * The shop answers at `https://www.radhefoods.de`; the bare domain redirects
 * there (the owner, 2026-11-16). A setting that names the bare domain, or
 * `http`, would put an address that redirects into every canonical link,
 * every `hreflang` link, `robots.txt` and the sitemap, and a search engine
 * does not index from those. So such a value is read as the address it
 * redirects to. Any other address (a preview, localhost) stays as it is.
 */
export function primarySiteUrl(value: string): string {
  return withoutTrailingSlash(value.trim()).replace(
    /^https?:\/\/(?:www\.)?radhefoods\.de(?=$|[/?#])/i,
    "https://www.radhefoods.de",
  );
}

const siteUrl = primarySiteUrl(
  process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3001",
);

const apiUrl = withoutTrailingSlash(
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000",
);

export const env = {
  /** Public address of the shop, no trailing slash. */
  siteUrl,
  /** Address of the API as the browser reaches it, no trailing slash, no `/v1`. */
  apiUrl,
  /**
   * Address of the API as the Next.js server reaches it. Server only: the
   * variable is not exposed to the browser, where this equals `apiUrl`.
   */
  apiInternalUrl: withoutTrailingSlash(process.env.API_INTERNAL_URL || apiUrl),
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "",
  /**
   * The publishable key of the Stripe account (`pk_test_…`, `pk_live_…`),
   * which is no secret. The checkout page opens Stripe.js with the key
   * the API answers (`publishableKey`, store-api.md 38); this one is used
   * only when the API answers none. Empty: the shop has none of its own.
   */
  stripePublishableKey: (
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || ""
  ).trim(),
  features: {
    /**
     * WhatsApp opt-in in the account preferences. The API stores the
     * preference already; sending is switched on later by Radhe Foods.
     */
    whatsapp: flag(process.env.NEXT_PUBLIC_FEATURE_WHATSAPP),
  },
} as const;

export type FeatureName = keyof typeof env.features;

export function isFeatureEnabled(name: FeatureName): boolean {
  return env.features[name];
}

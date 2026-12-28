import type { MetadataRoute } from "next";
import { env } from "@/config/env";

// `/robots.txt`. Search engines may read everything; the pages that belong
// to one visitor (cart, checkout, account, sign-in) say `noindex` themselves,
// which only works when they may be read. Only the pages behind the links in
// emails, and the page after the payment, are closed: their addresses carry
// a personal token.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/unsubscribe/",
          "/*/unsubscribe/",
          "/reset-password",
          "/*/reset-password",
          "/stock-alerts/",
          "/*/stock-alerts/",
          "/newsletter/",
          "/*/newsletter/",
          "/withdrawal/",
          "/*/withdrawal/",
          "/cart/recover",
          "/*/cart/recover",
          // The page Stripe sends the customer back to: its address carries
          // the token of the checkout (store-api.md 37).
          "/checkout/complete",
          "/*/checkout/complete",
          "/*/guest/",
        ],
      },
    ],
    sitemap: `${env.siteUrl}/sitemap.xml`,
  };
}

import { availableParallelism } from "node:os";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

/**
 * What a page of the shop may load and where it may send data. The shop's
 * own files, the API (the browser calls it with the session cookies) and
 * pictures over https (the API's CDN, and pictures an editor puts into a
 * blog post or a legal text). No plugins, no forms to other sites.
 *
 * Stripe (the checkout page, store-api.md 38): the payment fields and the
 * wallet buttons are drawn by Stripe.js inside the page, so the policy
 * allows what Stripe's security guide lists
 * (docs.stripe.com/security/guide#content-security-policy, read on
 * 2026-12-30): the script and its frames from `js.stripe.com`, the frames
 * of a bank's own check and of a redirect from `hooks.stripe.com`, calls
 * to `api.stripe.com`, and the frames and calls of Link (`link.com`),
 * which is one of the buttons at the top. No other frame is allowed. The
 * policy is the same on every page: the cart leads to the checkout
 * without loading a new document, and the policy of a document does not
 * change afterwards.
 *
 * Scripts: Next.js writes the page's data into inline scripts that differ
 * with every render, and most pages are prerendered, so they cannot carry a
 * nonce: `'unsafe-inline'` stays, and the policy still keeps scripts from
 * other origins out. Styles: React writes `style` attributes, and the
 * sheets of the menus lock scrolling with a `<style>` element.
 *
 * `next dev` needs `eval` and a WebSocket for its tooling; Vercel's preview
 * deployments load the comment toolbar from vercel.live.
 */
const STRIPE_SCRIPTS = "https://js.stripe.com https://*.js.stripe.com";
const STRIPE_FRAMES = `${STRIPE_SCRIPTS} https://hooks.stripe.com`;
const STRIPE_CALLS = "https://api.stripe.com";
const LINK = "https://link.com https://*.link.com";

function contentSecurityPolicy(): string {
  const dev = process.env.NODE_ENV !== "production";
  const preview = process.env.VERCEL_ENV === "preview";
  const api = originOf(
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000",
  );
  const directives: Record<string, (string | false)[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      dev && "'unsafe-eval'",
      STRIPE_SCRIPTS,
      preview && "https://vercel.live",
    ],
    "style-src": [
      "'self'",
      "'unsafe-inline'",
      preview && "https://vercel.live",
    ],
    "img-src": ["'self'", "data:", "blob:", "https:", api],
    "font-src": [
      "'self'",
      preview && "https://vercel.live https://assets.vercel.com",
    ],
    "connect-src": [
      "'self'",
      api,
      STRIPE_CALLS,
      LINK,
      dev && "ws://localhost:* ws://127.0.0.1:*",
      preview && "https://vercel.live wss://ws-us3.pusher.com",
    ],
    "frame-src": [STRIPE_FRAMES, LINK, preview && "https://vercel.live"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.filter(Boolean).join(" ")}`)
    .join("; ");
}

/**
 * The shop answers at one address (`NEXT_PUBLIC_SITE_URL`). When that is a
 * `www` address, a request for the bare domain is sent there for good,
 * with its path and query. Vercel does this itself, before the shop is
 * asked; on a Node.js host (Hostinger) nothing else does, and the shop
 * would answer at two addresses. The rule mirrors `primarySiteUrl` in
 * `src/config/env.ts`, and is written out here because this file is read
 * by the build tools of the host, on its own.
 */
function bareDomainRedirect() {
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "")
    .trim()
    .replace(
      /^https?:\/\/(?:www\.)?radhefoods\.de(?=$|[/?#])/i,
      "https://www.radhefoods.de",
    );
  let url: URL;
  try {
    url = new URL(site);
  } catch {
    return [];
  }
  if (url.protocol !== "https:" || !url.hostname.startsWith("www.")) return [];
  const bare = url.hostname.slice("www.".length);
  return [
    {
      source: "/:path*",
      has: [{ type: "host" as const, value: bare.replace(/\./g, "\\.") }],
      destination: `${url.origin}/:path*`,
      permanent: true,
    },
  ];
}

/**
 * How many processes `next build` starts to collect and write the pages.
 * Next.js starts one per processor, less one, and each of them starts a
 * thread per processor when it loads the native part of Next.js. On a
 * computer or on Vercel's build machine that is a handful. Hostinger builds
 * on a shared server with 56 processors and a limit of threads for the
 * account: 55 processes asked for about 3,000 threads, and the build ended
 * with "OS can't spawn worker thread: Resource temporarily unavailable"
 * (2026-11-22). Four are plenty for the 72 pages written ahead.
 * `NEXT_BUILD_WORKERS` in the environment of a host sets another number
 * without a change of the code.
 */
function buildWorkers(): number {
  const wanted = Number(process.env.NEXT_BUILD_WORKERS);
  if (Number.isInteger(wanted) && wanted > 0) return wanted;
  return Math.min(4, Math.max(1, availableParallelism() - 1));
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: { cpus: buildWorkers() },
  // `NEXT_OUTPUT=standalone` builds the server that runs without
  // `node_modules`, in `.next/standalone`. Hostinger sets this output for
  // every Next.js app by itself; the variable is for building the same
  // thing elsewhere (the build check, a trial on a computer). Vercel and
  // `npm run start` use the ordinary output: leave the variable out.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // The legal pages read their Markdown files from `content/`: make sure
  // the files are part of what a host deploys (Vercel's functions, the
  // standalone server on Hostinger).
  outputFileTracingIncludes: {
    "/[locale]/legal/*": ["./content/legal/**/*"],
  },
  // Product images are served by the API's CDN as ready-made WebP variants
  // (320 / 800 / 1600 px). They are rendered with a plain srcset, so the
  // Next.js image optimizer is not involved and no remote patterns are needed.
  // The pre-order terms were a page of their own until 2026-10-16 and were
  // in the sitemap: the old address leads to the terms, for good.
  async redirects() {
    return [
      ...bareDomainRedirect(),
      {
        source: "/legal/preorder-terms",
        destination: "/en/legal/terms",
        permanent: true,
      },
      {
        source: "/en/legal/preorder-terms",
        destination: "/en/legal/terms",
        permanent: true,
      },
      {
        source: "/de/rechtliches/vorbestellbedingungen",
        destination: "/de/rechtliches/agb",
        permanent: true,
      },
      // The shipping information and the refund policy were legal pages
      // until 2027-01-01 (store-api.md 40). What the first would have said
      // is on the page on delivery and payment; money is given back under
      // the right of withdrawal. Each old address leads there, in its
      // language, for good.
      {
        source: "/en/legal/shipping",
        destination: "/en/delivery-and-payment",
        permanent: true,
      },
      {
        source: "/de/rechtliches/versand",
        destination: "/de/lieferung-und-zahlung",
        permanent: true,
      },
      {
        source: "/en/legal/refund-policy",
        destination: "/en/legal/withdrawal",
        permanent: true,
      },
      {
        source: "/de/rechtliches/rueckerstattung",
        destination: "/de/rechtliches/widerruf",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        // The logo, the icons and the picture for shared links: files that
        // keep their names. Without this the browser asks for each of them
        // again on every page; a day in the browser, renewed in the
        // background for a week after that.
        source: "/brand/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy(),
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          // Browsers that have seen the shop over https never try http
          // again. Ignored on plain http (local development).
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000",
          },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), browsing-topics=()",
          },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);

import type { ComponentProps } from "react";
import type { Link } from "@/i18n/navigation";

type Href = ComponentProps<typeof Link>["href"];

const SLUG = "([a-z0-9]+(?:-[a-z0-9]+)*)";
const PRODUCT = new RegExp(`^/products/${SLUG}/?$`, "i");
const CATEGORY = new RegExp(`^/categor(?:y|ies)/${SLUG}/?$`, "i");
const POST = new RegExp(`^/blog/${SLUG}/?$`, "i");

/**
 * A path of the shop as the API hands it out without a language (the
 * `linkUrl` of a banner, doc 17), as a link of the shop's router, which
 * adds the language and the localized address: `/products/basmati-rice-1kg`
 * becomes `/de/produkte/basmati-rice-1kg` (the product page then moves to
 * the German slug). `/categories/<slug>`, as the admin's documentation
 * words it, and `/category/<slug>` both lead to the category. Anything
 * else answers `null`: the caller then uses the path as it is, and the
 * proxy sends it to the customer's language.
 */
export function shopHref(path: string): Href | null {
  const plain = path.replace(/\/+$/, "") || "/";
  switch (plain) {
    case "/":
    case "/products":
    case "/categories":
    case "/how-it-works":
    case "/delivery-and-payment":
    case "/faq":
    case "/blog":
      return plain;
  }
  const post = POST.exec(path);
  if (post) {
    return { pathname: "/blog/[slug]", params: { slug: post[1] } };
  }
  const product = PRODUCT.exec(path);
  if (product) {
    return { pathname: "/products/[slug]", params: { slug: product[1] } };
  }
  const category = CATEGORY.exec(path);
  if (category) {
    return { pathname: "/category/[slug]", params: { slug: category[1] } };
  }
  return null;
}

/**
 * A link that is not one of the router's: a path of the shop the router
 * does not know by name (the proxy sends it to the customer's language),
 * or, with `external`, an address of another site, which opens in a new tab.
 */
export interface PlainLink {
  url: string;
  external: boolean;
}

/** Where a link of the API leads: a page of the router, or a plain address. */
export type ShopLink = Href | PlainLink;

export function isPlainLink(link: ShopLink): link is PlainLink {
  return typeof link === "object" && "url" in link;
}

/**
 * A path of the shop as the API hands it out, with the query string it may
 * carry ("See all" of a homepage section, doc 30: `/products?onSale=1`):
 * the path becomes a link of the router as in `shopHref`, and the query
 * string goes with it. A path the shop does not know by name, or one with
 * a fragment, is a plain link to the path as it is. Anything that is not
 * a path of the shop (no leading `/`, or `//host`) answers `null`.
 */
export function shopLink(path: string): ShopLink | null {
  if (!/^\/(?!\/)/.test(path)) return null;
  const plain: PlainLink = { url: path, external: false };
  if (path.includes("#")) return plain;
  const mark = path.indexOf("?");
  if (mark === -1) return shopHref(path) ?? plain;
  const href = shopHref(path.slice(0, mark));
  if (!href) return plain;
  const query: Record<string, string | string[]> = {};
  for (const [key, value] of new URLSearchParams(path.slice(mark + 1))) {
    const before = query[key];
    query[key] =
      before === undefined
        ? value
        : Array.isArray(before)
          ? [...before, value]
          : [before, value];
  }
  if (Object.keys(query).length === 0) return href;
  return (
    typeof href === "string" ? { pathname: href, query } : { ...href, query }
  ) as Href;
}

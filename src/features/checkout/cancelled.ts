/**
 * The address of the cart after the customer turned back on Stripe's page
 * (`…/cart?checkout=cancelled`, store-api.md 37), without that parameter:
 * the path, what else the query holds and the fragment. `null` when the
 * address does not say that a checkout was cancelled.
 *
 * @param href the full address of the page
 */
export function withoutCancelledCheckout(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.searchParams.get("checkout") !== "cancelled") return null;
  url.searchParams.delete("checkout");
  return `${url.pathname}${url.search}${url.hash}`;
}

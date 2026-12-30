import type { Stripe } from "@stripe/stripe-js";
import { loadStripe } from "@stripe/stripe-js/pure";
import type { Locale } from "@/i18n/routing";

/**
 * Stripe.js for the checkout page (store-api.md 38). The script is loaded
 * from Stripe (`js.stripe.com`, the release the installed package names:
 * dahlia), never bundled with the shop and never served by it, and only
 * when the checkout page asks for it: `@stripe/stripe-js/pure` adds
 * nothing to a page by being imported.
 *
 * One Stripe object per key and language: a page that starts a new
 * checkout (the cart changed) opens the new session with the same object.
 */
const loaded = new Map<string, Promise<Stripe | null>>();

/**
 * @param publishableKey the key of `publishableKeyOf`
 * @param locale         the language of the page: Stripe's fields and its
 *                       error texts follow it
 */
export function stripeFor(
  publishableKey: string,
  locale: Locale,
): Promise<Stripe | null> {
  const id = `${locale}:${publishableKey}`;
  let stripe = loaded.get(id);
  if (!stripe) {
    stripe = loadStripe(publishableKey, { locale }).catch(() => {
      // The script did not arrive (offline, blocked): the next try asks again.
      loaded.delete(id);
      return null;
    });
    loaded.set(id, stripe);
  }
  return stripe;
}

import type { Metadata } from "next";
import { localeOf } from "@/i18n/locale";
import { redirect } from "@/i18n/navigation";

// Nothing for a search engine: the address only leads on.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * `/en/checkout` and `/de/kasse`, the checkout page until 2026-12-28. The
 * order is placed and paid on Stripe's page since (store-api.md 37): what
 * that page cannot ask stands in the cart, and the way to it starts
 * there. The two addresses stay for the links and bookmarks that know
 * them and lead to the cart, in the language of the address.
 * `/checkout/complete`, where Stripe sends the customer afterwards, is a
 * page of its own under this folder.
 */
export default async function CheckoutPage({
  params,
}: PageProps<"/[locale]/checkout">) {
  const locale = await localeOf(params);
  redirect({ href: "/cart", locale });
}

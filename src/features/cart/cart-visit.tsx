"use client";

import { useEffect } from "react";
import { useConsent } from "@/features/consent/consent-provider";
import {
  beginVisit,
  forgetVisit,
  visitSourceOf,
} from "@/lib/cart/visit-source";

// What the shop keeps of the visit a cart belongs to (shopping-carts.md 6,
// points 5 to 8; store-api.md 34): where the visit came from. Nothing here
// is seen by a customer. That the customer went on to pay is not said from
// here any more: the call that starts the checkout on Stripe's page
// records it (store-api.md 37), so the shop sends no step of its own.

/**
 * Keeps where the visit came from, and only while the cookie choice
 * allows analytics: on the first page of the visit, or on the page that
 * is open when the yes is given. A later page changes nothing. Without
 * the yes there is no entry, and one that exists is deleted the moment
 * the yes is taken back.
 */
export function VisitSourceKeeper() {
  const consent = useConsent();
  const known = consent.ready;
  const allowed = consent.allowed.analytics;

  useEffect(() => {
    if (!known) return;
    if (!allowed) {
      forgetVisit();
      return;
    }
    beginVisit(
      visitSourceOf(
        document.referrer,
        window.location.href,
        window.location.origin,
      ),
    );
  }, [known, allowed]);

  return null;
}

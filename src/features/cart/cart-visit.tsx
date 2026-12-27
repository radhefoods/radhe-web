"use client";

import { useEffect, useRef } from "react";
import { useConsent } from "@/features/consent/consent-provider";
import { consentIdNow } from "@/features/consent/store";
import { api } from "@/lib/api/browser";
import type { CartItemInput } from "@/lib/api/types";
import { loadCartKey, newCartKey, saveCartKey } from "@/lib/cart/cart-key";
import {
  beginVisit,
  forgetVisit,
  visitSourceOf,
} from "@/lib/cart/visit-source";
import { useCart } from "./cart";
import { visitToShare } from "./cart-visit-share";

// What the shop says of the visit a cart belongs to (shopping-carts.md 6,
// points 5 to 8; store-api.md 34): where the visit came from, and that the
// checkout page was opened. Nothing here is seen by a customer. Every call
// starts after the page did its work, is awaited by nobody, shows no
// message and is not sent again when it fails.

const swallow = () => {
  // Never the cart's or the checkout's problem.
};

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

function tellCheckoutOpenedByCustomer(): void {
  try {
    const visit = visitToShare();
    const consentId = consentIdNow();
    // The step is said with or without a yes to analytics: it reads and
    // stores nothing on the device. The source goes with it only with one.
    api
      .recordCartVisit({
        ...(visit && consentId && { ...visit, consentId }),
        step: "checkout",
      })
      .catch(swallow);
  } catch {
    swallow();
  }
}

function tellCheckoutOpenedByVisitor(
  items: readonly CartItemInput[],
  consentId: string,
): void {
  try {
    const record = loadCartKey();
    const key = record?.key ?? newCartKey();
    if (!key) return;
    // A cart that was not sent yet gets its key here; the tracker sends
    // the cart under the same one.
    if (!record) saveCartKey({ key, sent: null });
    api
      .trackCart({
        cartKey: key,
        consentId,
        items: [...items],
        visit: { ...visitToShare(), step: "checkout" },
      })
      .catch(swallow);
  } catch {
    swallow();
  }
}

/**
 * Says that the checkout page was opened with a cart, once per opening
 * of the page: a visitor sends the unchanged cart once more with
 * `visit.step: "checkout"`, and only while analytics are allowed; a
 * customer sends `{ step: "checkout" }` either way. A visitor who signs
 * in on the page is said once more as the customer, after the cart was
 * handed over.
 *
 * @param who who the checkout page knows is here (it asks the API even
 *   in a browser that never signed in); nothing is said while it asks
 */
export function useCheckoutOpened(who: "loading" | "guest" | "customer"): void {
  const consent = useConsent();
  const cart = useCart();
  const said = useRef({ visitor: false, customer: false });
  const { items, mode } = cart;
  const withCart = cart.ready && items.length > 0;
  const analytics = consent.ready && consent.allowed.analytics;
  const consentId = consent.kept?.consentId ?? null;

  useEffect(() => {
    if (!withCart) return;
    if (who === "customer" && mode === "customer") {
      if (said.current.customer) return;
      said.current.customer = true;
      tellCheckoutOpenedByCustomer();
    } else if (who === "guest" && mode === "guest") {
      if (said.current.visitor || !analytics || !consentId) return;
      said.current.visitor = true;
      tellCheckoutOpenedByVisitor(items, consentId);
    }
  }, [withCart, who, mode, analytics, consentId, items]);
}

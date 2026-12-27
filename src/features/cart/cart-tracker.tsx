"use client";

import { useEffect } from "react";
import { useConsent } from "@/features/consent/consent-provider";
import { useSession } from "@/features/session/session";
import { api } from "@/lib/api/browser";
import {
  cartToSend,
  forgetCartKey,
  loadCartKey,
  newCartKey,
  saveCartKey,
} from "@/lib/cart/cart-key";
import { useCart } from "./cart";
import { visitToShare } from "./cart-visit-share";

/** How long after the last change of the cart it is sent (doc 34). */
const SEND_AFTER_MS = 1000;

/**
 * Sends the cart of a visitor to the API's record of carts
 * (`POST /v1/store/cart/track`, shopping-carts.md 6), and only while
 * nobody is signed in **and** the cookie choice allows analytics: about a
 * second after every change (a product added or removed, a quantity, the
 * cart emptied) the whole cart goes out with the key of the cart and the
 * id of the cookie choice. A cart that was filled before analytics were
 * allowed is sent once when they are. With the cart goes where the visit
 * came from (`visit`), while the browser keeps an entry of it. The cart of
 * a signed-in customer is recorded by the cart routes themselves.
 *
 * The call is nothing the cart waits for: it starts after the cart has
 * changed on the screen, its answer is not read, and a failure is
 * swallowed. When analytics are refused (or the banner is switched off),
 * the key is removed from the browser.
 */
export function CartTracker() {
  const consent = useConsent();
  const cart = useCart();
  const session = useSession();
  const consentId = consent.kept?.consentId ?? null;
  const allowed = consent.ready && consent.allowed.analytics;
  // The settings are known and do not allow it: what the kind had set goes.
  const refused =
    consent.ready && consent.settings !== null && !consent.allowed.analytics;
  const visitor = session.status === "guest";
  const { ready, items } = cart;

  useEffect(() => {
    if (refused) forgetCartKey();
  }, [refused]);

  useEffect(() => {
    if (!allowed || !consentId || !visitor || !ready) return;
    const record = loadCartKey();
    const next = cartToSend(items, record);
    if (!next) return;
    const timer = window.setTimeout(() => {
      // Read again: the checkout page may have made the key in between.
      const known = loadCartKey();
      const key = known?.key ?? newCartKey();
      if (!key) return;
      // The key is kept before the call, so that every later call names
      // the same cart; what was sent, once the API took it.
      saveCartKey({ key, sent: known?.sent ?? null });
      // Where the visit came from goes with the cart while there is an
      // entry of it; the API keeps the first source it is told.
      const visit = visitToShare();
      api
        .trackCart({
          cartKey: key,
          consentId,
          items: [...items],
          ...(visit && { visit }),
        })
        .then(() => {
          // Dropped in the meantime (a sign-in, an order, a refusal)?
          if (loadCartKey()?.key === key) {
            saveCartKey({ key, sent: next.signature });
          }
        })
        .catch(() => {
          // Never the cart's problem: sent again with the next change.
        });
    }, SEND_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [allowed, consentId, visitor, ready, items]);

  return null;
}

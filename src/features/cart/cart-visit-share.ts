import { allowsNow, consentIdNow } from "@/features/consent/store";
import { api } from "@/lib/api/browser";
import {
  loadVisit,
  markVisitTold,
  sourceOfVisit,
  type VisitSource,
} from "@/lib/cart/visit-source";

// The source of the visit for the calls that carry it (shopping-carts.md
// 6, point 5), for code outside a component. Fire and forget: nothing
// here is awaited, shown or sent again.

const swallow = () => {
  // Never the cart's problem.
};

/**
 * The source of this visit for a call that carries it, or `undefined`:
 * it travels only while the visitor allows analytics.
 */
export function visitToShare(): VisitSource | undefined {
  if (!allowsNow("analytics")) return undefined;
  const visit = loadVisit();
  return visit ? sourceOfVisit(visit) : undefined;
}

/**
 * A signed-in customer put a product into the cart, and the answer of
 * the cart call is there: says once per visit where the visit came from
 * (`POST /v1/store/cart/visit`), with the id of the cookie choice. The
 * API keeps the source only when that choice allows analytics.
 */
export function tellCustomerVisit(): void {
  try {
    if (!allowsNow("analytics")) return;
    const visit = loadVisit();
    const consentId = consentIdNow();
    // No id yet: the choice is on its way to the API. The next product
    // of the visit says it.
    if (!visit || visit.told || !consentId) return;
    // Noted before the call: it is not sent again, whatever it answers.
    markVisitTold();
    api.recordCartVisit({ ...sourceOfVisit(visit), consentId }).catch(swallow);
  } catch {
    swallow();
  }
}

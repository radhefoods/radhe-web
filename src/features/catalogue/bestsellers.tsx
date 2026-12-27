"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Id } from "@/lib/api/types";

// Which products carry the "Bestseller" tag (owner, 2026-12-27). The
// server reads them with the frame of the page from the admin's homepage
// (`bestsellerIds`: the products of its live "Bestsellers" sections) and
// hands them down here, so that a card says it wherever it stands: in a
// list the server renders, and in one the browser fills (the wishlist, a
// row that loads further cards). Nothing is asked for in the browser.

const BestsellersContext = createContext<ReadonlySet<Id>>(new Set());

/**
 * @param ids the products that are bestsellers now; none while the
 *            homepage has no such section or could not be read
 */
export function BestsellersProvider({
  ids,
  children,
}: {
  ids: readonly Id[];
  children: ReactNode;
}) {
  // The list is small and arrives anew with every page: compared by content.
  const key = ids.join(" ");
  const set = useMemo(() => new Set(key ? key.split(" ") : []), [key]);
  return (
    <BestsellersContext.Provider value={set}>
      {children}
    </BestsellersContext.Provider>
  );
}

/** Whether the product is one of the bestsellers. */
export function useIsBestseller(productId: Id): boolean {
  return useContext(BestsellersContext).has(productId);
}

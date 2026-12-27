"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { CartProvider } from "@/features/cart/cart";
import { CartTracker } from "@/features/cart/cart-tracker";
import { VisitSourceKeeper } from "@/features/cart/cart-visit";
import { ConsentProvider } from "@/features/consent/consent-provider";
import { WishlistProvider } from "@/features/wishlist/wishlist";
import {
  forgetCachedData,
  SESSION_QUERY_KEY,
  setSessionHint,
} from "@/features/session/session";
import { session } from "@/lib/api/browser";
import { isRetryable } from "@/lib/api/errors";
import type { CookieConsentSettings } from "@/lib/api/types";

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Ask again only when asking again can help: network, 429, 502-504.
        retry: (failures, error) => failures < 2 && isRetryable(error),
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
      },
      mutations: { retry: false },
    },
  });
}

/**
 * Everything that lives in the browser: data cache, session, the cookie
 * choice, cart, wishlist.
 *
 * @param cookieConsent what the cookie banner asks, as the server read it
 *                      for this page (`getCookieConsent`); `null` when the
 *                      API did not say
 */
export function Providers({
  cookieConsent,
  children,
}: {
  cookieConsent: CookieConsentSettings | null;
  children: ReactNode;
}) {
  const [client] = useState(createQueryClient);

  useEffect(
    () =>
      // The refresh was refused: the session is over on this device, and
      // nothing the customer loaded stays in memory for the next one (0.5).
      session.onSessionEnded(() => {
        setSessionHint(false);
        client.setQueryData(SESSION_QUERY_KEY, null);
        forgetCachedData(client);
      }),
    [client],
  );

  return (
    <QueryClientProvider client={client}>
      <ConsentProvider initial={cookieConsent}>
        <CartProvider>
          {/* The cart of a visitor who allows analytics (doc 34). */}
          <CartTracker />
          {/* Where the visit came from, only with a yes to analytics. */}
          <VisitSourceKeeper />
          <WishlistProvider>{children}</WishlistProvider>
        </CartProvider>
      </ConsentProvider>
    </QueryClientProvider>
  );
}

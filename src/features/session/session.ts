"use client";

import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { forgetChatOfSession } from "@/features/chat/storage";
import { api } from "@/lib/api/browser";
import { hasErrorCode } from "@/lib/api/errors";
import type { Customer } from "@/lib/api/types";

// Who is signed in. The session itself lives in httpOnly cookies the shop
// cannot read, so `GET /v1/store/me` is the only way to know. Asking on
// every page view would mean two failing requests for every visitor who is
// not signed in. Therefore the browser keeps a hint ("this browser signed
// in before"): without it the shop does not ask, except on pages that need
// an account (`force`).

export const SESSION_QUERY_KEY = ["session"] as const;
const HINT_KEY = "rf.session.v1";
const HINT_EVENT = "rf:session-hint";

function readHint(): boolean {
  try {
    return window.localStorage.getItem(HINT_KEY) === "1";
  } catch {
    return false;
  }
}

/** Remembers (or forgets) that this browser has a session. */
export function setSessionHint(signedIn: boolean): void {
  try {
    if (signedIn) window.localStorage.setItem(HINT_KEY, "1");
    else window.localStorage.removeItem(HINT_KEY);
  } catch {
    // Storage blocked: pages that need an account still ask the API.
  }
  // The conversation with the AI assistant of an account does not open
  // without its session (doc 36): its key goes with the session.
  if (!signedIn) forgetChatOfSession();
  window.dispatchEvent(new Event(HINT_EVENT));
}

function subscribeHint(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(HINT_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(HINT_EVENT, onChange);
  };
}

async function fetchCustomer(): Promise<Customer | null> {
  try {
    const { customer } = await api.getMe();
    setSessionHint(true);
    return customer;
  } catch (error) {
    if (
      hasErrorCode(error, "AUTH_TOKEN_INVALID") ||
      hasErrorCode(error, "CUSTOMER_NOT_FOUND")
    ) {
      setSessionHint(false);
      return null;
    }
    throw error;
  }
}

/**
 * Drops everything the cache holds besides the session itself. The query
 * keys do not name the customer, so what one customer loaded (orders,
 * addresses, the cart) must go when the session ends or changes hands.
 */
export function forgetCachedData(client: QueryClient): void {
  client.removeQueries({
    predicate: (query) => query.queryKey[0] !== SESSION_QUERY_KEY[0],
  });
}

export type SessionStatus = "loading" | "guest" | "customer";

export interface Session {
  status: SessionStatus;
  customer: Customer | null;
  /** The API could not be asked (network, server). */
  error: unknown;
}

/**
 * The signed-in customer.
 * @param force ask the API even without the hint (account and checkout pages)
 */
export function useSession({ force = false } = {}): Session {
  const hinted = useSyncExternalStore(subscribeHint, readHint, () => false);
  const enabled = force || hinted;
  const query = useQuery({
    queryKey: SESSION_QUERY_KEY,
    queryFn: fetchCustomer,
    enabled,
    staleTime: 5 * 60_000,
  });
  if (!enabled) return { status: "guest", customer: null, error: null };
  if (query.isPending)
    return { status: "loading", customer: null, error: null };
  return {
    status: query.data ? "customer" : "guest",
    customer: query.data ?? null,
    error: query.error,
  };
}

/**
 * Who is here, for an action that cannot wait until the page knows (a tap
 * while "who is here" is still being asked): the answer in memory, or the
 * one that is on its way. `null`: a visitor, also when the API could not
 * be asked. A browser without the hint is a visitor without a call.
 */
export function customerNow(client: QueryClient): Promise<Customer | null> {
  if (!readHint()) return Promise.resolve(null);
  return client
    .fetchQuery({
      queryKey: SESSION_QUERY_KEY,
      queryFn: fetchCustomer,
      staleTime: 5 * 60_000,
    })
    .catch(() => null);
}

/**
 * Who is here, asked now and not taken from memory: for a call to a route
 * that is open to everybody and treats an expired session as a visitor
 * instead of refusing it (the chat of the AI assistant, doc 36). The
 * access cookie lives fifteen minutes; asking renews it when it has run
 * out, so that the call after it is the customer's. A browser without
 * the hint is a visitor without a call; `null` also when the API could
 * not be asked.
 */
export function customerFresh(client: QueryClient): Promise<Customer | null> {
  if (!readHint()) return Promise.resolve(null);
  return client
    .fetchQuery({
      queryKey: SESSION_QUERY_KEY,
      queryFn: fetchCustomer,
      staleTime: 0,
      retry: false,
    })
    .catch(() => null);
}

/**
 * For the sign-in flows. Signing out needs none: it loads the page anew
 * (`sign-out.tsx`), which empties the memory.
 */
export function useSessionActions() {
  const client = useQueryClient();
  const signedIn = useCallback(
    (customer: Customer) => {
      // Called after a sign-in and after the profile was saved: only another
      // customer than the one in memory empties the cache.
      const before = client.getQueryData<Customer | null>(SESSION_QUERY_KEY);
      if (before?.id !== customer.id) forgetCachedData(client);
      setSessionHint(true);
      client.setQueryData(SESSION_QUERY_KEY, customer);
    },
    [client],
  );
  return { signedIn };
}

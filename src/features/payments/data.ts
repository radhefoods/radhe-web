import { cache } from "react";
import { REVALIDATE, TAGS, serverApi } from "@/lib/api/server";
import type { PaymentWay } from "@/lib/api/types";
import { paymentWaysOf } from "./payment-methods";

/**
 * The ways of paying the payment page offers now (doc 10.6), read in this
 * one place: at most once per page, and kept for the five minutes the API
 * allows. A change in the Stripe account shows in the shop within about
 * ten minutes, without a release.
 *
 * Part of the frame of the shop, so it never takes a page down: when the
 * call fails, the list is empty, and the pages show no mark and name no
 * way of paying. The shop has no list of its own to fall back to.
 */
export const getPaymentWays = cache(async (): Promise<PaymentWay[]> => {
  try {
    return paymentWaysOf(
      await serverApi.listPaymentMethods({
        next: { revalidate: REVALIDATE.payments, tags: [TAGS.payments] },
      }),
    );
  } catch {
    return [];
  }
});

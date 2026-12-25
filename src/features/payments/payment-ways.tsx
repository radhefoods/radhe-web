"use client";

import { useLocale, useTranslations } from "next-intl";
import { createContext, useContext, type ReactNode } from "react";
import type { Locale } from "@/i18n/routing";
import type { PaymentWay } from "@/lib/api/types";
import { paymentList } from "./payment-methods";

const NONE: readonly PaymentWay[] = [];

const PaymentWaysContext = createContext<readonly PaymentWay[]>(NONE);

/**
 * Hands the ways of paying the layout read (`getPaymentWays`) to the parts
 * of the page that run in the browser: the cart, the checkout, the payment
 * of an order. Without it the list is empty, and nothing is named.
 */
export function PaymentWaysProvider({
  ways,
  children,
}: {
  ways: readonly PaymentWay[];
  children: ReactNode;
}) {
  return (
    <PaymentWaysContext.Provider value={ways}>
      {children}
    </PaymentWaysContext.Provider>
  );
}

/** The ways of paying offered now, in the order to show them. */
export function usePaymentWays(): readonly PaymentWay[] {
  return useContext(PaymentWaysContext);
}

/**
 * The ways of paying as the part of a sentence, in the language of the
 * page ("credit or debit card, Apple Pay or PayPal"); `null` without one,
 * and the sentence then names no way of paying.
 */
export function usePaymentList(): string | null {
  const ways = usePaymentWays();
  const locale = useLocale() as Locale;
  const t = useTranslations("common");
  return paymentList(ways, locale, t("listOr"));
}

"use client";

import {
  CheckoutElementsProvider,
  ExpressCheckoutElement,
  PaymentElement,
  useCheckoutElements,
} from "@stripe/react-stripe-js/checkout";
import type {
  Appearance,
  AvailablePaymentMethods,
  StripeCheckoutElementsSdkOptions,
  StripeCheckoutExpressCheckoutElementOptions,
  StripeCheckoutPaymentElementOptions,
  StripeExpressCheckoutElementConfirmEvent,
} from "@stripe/stripe-js";
import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import type { CheckoutActions, SessionTotal } from "@/features/checkout/stripe";
import { stripeFor } from "@/features/checkout/stripe-loader";
import type { Locale } from "@/i18n/routing";

/** What Stripe.js gives the page once the session is open: its actions and its total. */
export type StripeSession = CheckoutActions & SessionTotal;

/** How far Stripe.js is with the session of the page. */
export type StripeState = "loading" | "ready" | "error";

/**
 * The look of Stripe's fields, after the fields of the shop
 * (`controlStyles`): white, the same border and radius, the leaf line with
 * the focus, the shop's reds for what is refused. The fields are drawn by
 * Stripe inside its own frames, so the colours are written out here: a
 * frame of another origin cannot read the tokens of `globals.css`, nor
 * the shop's font, which the shop serves itself.
 */
const APPEARANCE: Appearance = {
  theme: "stripe",
  labels: "floating",
  variables: {
    colorPrimary: "#157a4b",
    colorBackground: "#ffffff",
    colorText: "#17211b",
    colorTextSecondary: "#475149",
    colorTextPlaceholder: "#5c665e",
    colorDanger: "#bf3c1d",
    fontFamily:
      'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    fontSizeBase: "16px",
    borderRadius: "16px",
    spacingUnit: "4px",
  },
  rules: {
    ".Input": {
      border: "1.5px solid #7f8b81",
      boxShadow: "inset 0 1px 2px rgb(23 33 27 / 0.04)",
    },
    ".Input:hover": { borderColor: "#5c665e" },
    ".Input:focus": {
      borderColor: "#157a4b",
      boxShadow: "0 0 0 1px #157a4b",
    },
    ".Input--invalid": {
      borderColor: "#bf3c1d",
      boxShadow: "none",
    },
    ".Label": { color: "#5c665e", fontWeight: "500" },
    ".AccordionItem": {
      border: "1.5px solid #c6d4c5",
      boxShadow: "none",
    },
    ".AccordionItem--selected": { borderColor: "#157a4b" },
    ".Error": { color: "#9a2f14", fontWeight: "600" },
  },
};

/**
 * Stripe decides which ways of paying it offers (the brief: "do not list
 * ways yourself"); the page asks for no billing details, because the form
 * of the shop has them and hands them over.
 */
const PAYMENT_OPTIONS: StripeCheckoutPaymentElementOptions = {
  layout: { type: "accordion", defaultCollapsed: false, radios: "always" },
  fields: { billingDetails: "never" },
};

/** The buttons at the top: Apple Pay, Klarna, Link, in this order, and no others. */
const EXPRESS_OPTIONS: StripeCheckoutExpressCheckoutElementOptions = {
  buttonHeight: 48,
  buttonTheme: undefined,
  buttonType: undefined,
  layout: { maxColumns: 3, maxRows: 1 },
  paymentMethodOrder: ["apple_pay", "klarna", "link"],
  paymentMethods: {
    applePay: "auto",
    klarna: "auto",
    link: "auto",
    googlePay: "never",
    paypal: "never",
    amazonPay: "never",
  },
};

/** Whether Stripe shows a wallet button, as it says so when the buttons are ready. */
const anyOf = (available: AvailablePaymentMethods | undefined): boolean =>
  available !== undefined && Object.values(available).some(Boolean);

/** The same, as Stripe says it when what it can show changes. */
const anyAvailable = (
  methods: Record<string, { available: boolean } | undefined> | undefined,
): boolean =>
  methods !== undefined &&
  Object.values(methods).some((method) => method?.available === true);

/**
 * Tells the page what Stripe.js holds: its actions and its session once
 * they are there, and how far it is.
 */
function Bridge({
  onState,
  onSession,
}: {
  onState: (state: StripeState) => void;
  onSession: (session: StripeSession | null) => void;
}) {
  const result = useCheckoutElements();
  const session = result.type === "success" ? result.checkout : null;
  useEffect(() => {
    onSession(session);
    return () => onSession(null);
  }, [session, onSession]);
  const state: StripeState = result.type === "success" ? "ready" : result.type;
  useEffect(() => {
    onState(state);
  }, [state, onState]);
  return null;
}

/**
 * Stripe's part of the checkout page (store-api.md 38): the session of
 * one checkout, opened with its `clientSecret`, with the wallet buttons
 * and the payment fields drawn into the two places the page gives. The
 * places are far apart on the page (the buttons at the top, the fields
 * near the end), and the form of the shop between them must not be
 * mounted anew when the session is: so the two are portals.
 *
 * One session per mount: the page gives a new `key` with every
 * `clientSecret`, because an open session cannot be given another one.
 * The secret stays in memory: it is in no address, no storage and no log.
 */
export function StripeFields({
  publishableKey,
  clientSecret,
  locale,
  expressSlot,
  paymentSlot,
  onState,
  onSession,
  onExpressAvailable,
  onPaymentComplete,
  onWalletConfirm,
}: {
  publishableKey: string;
  clientSecret: string;
  locale: Locale;
  /** Where the wallet buttons go; `null` until the page has the place. */
  expressSlot: HTMLElement | null;
  paymentSlot: HTMLElement | null;
  onState: (state: StripeState) => void;
  onSession: (session: StripeSession | null) => void;
  /** Whether Stripe shows a wallet button at all: without one the row is hidden. */
  onExpressAvailable: (available: boolean) => void;
  /** Whether the payment fields are filled in. */
  onPaymentComplete: (complete: boolean) => void;
  onWalletConfirm: (event: StripeExpressCheckoutElementConfirmEvent) => void;
}) {
  const stripe = useMemo(
    () => stripeFor(publishableKey, locale),
    [publishableKey, locale],
  );
  // The script did not arrive (offline, blocked): Stripe.js never opens.
  useEffect(() => {
    let current = true;
    void stripe.then((loaded) => {
      if (current && loaded === null) onState("error");
    });
    return () => {
      current = false;
    };
  }, [stripe, onState]);
  // A new session starts without buttons and with empty fields.
  useEffect(
    () => () => {
      onExpressAvailable(false);
      onPaymentComplete(false);
      onState("loading");
    },
    [onExpressAvailable, onPaymentComplete, onState],
  );
  const options = useMemo<StripeCheckoutElementsSdkOptions>(
    () => ({
      clientSecret,
      elementsOptions: { appearance: APPEARANCE, loader: "auto" },
    }),
    [clientSecret],
  );

  return (
    <CheckoutElementsProvider stripe={stripe} options={options}>
      <Bridge onState={onState} onSession={onSession} />
      {expressSlot &&
        createPortal(
          <ExpressCheckoutElement
            options={EXPRESS_OPTIONS}
            onReady={(event) =>
              onExpressAvailable(anyOf(event.availablePaymentMethods))
            }
            onAvailablePaymentMethodsChange={(event) =>
              onExpressAvailable(anyAvailable(event.paymentMethods))
            }
            onConfirm={onWalletConfirm}
          />,
          expressSlot,
        )}
      {paymentSlot &&
        createPortal(
          <PaymentElement
            options={PAYMENT_OPTIONS}
            onChange={(event) => onPaymentComplete(event.complete)}
            onLoadError={() => onState("error")}
          />,
          paymentSlot,
        )}
    </CheckoutElementsProvider>
  );
}

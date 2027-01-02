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
import {
  type CheckoutActions,
  EXPRESS_METHOD_ORDER,
  expressWallets,
  hasApplePay,
  type SessionTotal,
} from "@/features/checkout/stripe";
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
      // Written with commas: Stripe takes no "/" in a colour.
      boxShadow: "inset 0 1px 2px rgba(23, 33, 27, 0.04)",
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
    // One row per way of paying, after the delivery method above them:
    // a quiet line around each, the leaf line and the pale leaf ground
    // for the one that is chosen.
    ".AccordionItem": {
      border: "1.5px solid #c6d4c5",
      boxShadow: "none",
      fontSize: "16px",
      fontWeight: "600",
    },
    ".AccordionItem:hover": { borderColor: "#7f8b81" },
    ".AccordionItem--selected": {
      borderColor: "#157a4b",
      backgroundColor: "#f3f9f4",
      boxShadow: "0 0 0 1px #157a4b",
    },
    ".AccordionItem--selected:hover": { borderColor: "#157a4b" },
    ".RadioIconOuter": { stroke: "#7f8b81" },
    ".RadioIconOuter--checked": { stroke: "#157a4b" },
    ".RadioIconInner--checked": { fill: "#157a4b" },
    ".Error": { color: "#9a2f14", fontWeight: "600" },
  },
};

/**
 * The order of the ways of paying in the list, as the owner asked for it
 * on 2027-01-01: card, Apple Pay, Klarna, Google Pay, PayPal. By the
 * names Stripe has for them.
 */
export const PAYMENT_METHOD_ORDER = [
  "card",
  "apple_pay",
  "klarna",
  "google_pay",
  "paypal",
] as const;

/**
 * The list of the ways of paying: one row with a radio button each, in
 * the order above, all of them in view (no "More"). Which of them are in
 * the list Stripe decides for this customer: the session of the API
 * allows the ways of the shop, and Stripe leaves out what the device, the
 * browser, the country or the account cannot use. The page asks for no
 * billing details, because the form of the shop has them and hands them
 * over.
 *
 * Link is one of the buttons above the list and no part of it
 * (`wallets.link: "never"`). Left to itself, Stripe looks up the email
 * address of the customer at Link as soon as the page has handed it over
 * (`consumers/sessions/lookup`): for a customer who has a Link account it
 * then puts Link's screen for a one-time code into the row of the card,
 * in the place of the card number, and for everybody else a box for a
 * new Link account. With `"never"` Stripe.js asks Link nothing, and the
 * row of the card has the card number, the expiry date and the security
 * code (seen with the real Stripe.js on 2027-01-02).
 *
 * Apple Pay and Google Pay are asked for in the list too (`"auto"`), in
 * the owner's order. Stripe shows a wallet that is one of the buttons
 * above in the buttons alone, "to avoid duplication" (its guide to the
 * Payment Element), so a wallet has a row of its own only where it is no
 * button.
 */
const PAYMENT_OPTIONS: StripeCheckoutPaymentElementOptions = {
  layout: {
    type: "accordion",
    // The first way of the list is chosen and open, as before; left out,
    // Stripe starts with none chosen.
    defaultCollapsed: false,
    radios: "always",
    spacedAccordionItems: true,
    visibleAccordionItemsCount: 0,
  },
  paymentMethodOrder: [...PAYMENT_METHOD_ORDER],
  fields: { billingDetails: "never" },
  wallets: { applePay: "auto", googlePay: "auto", link: "never" },
};

/**
 * The buttons above the list: Klarna, the wallet of the device (Apple Pay
 * in Safari and on an iPhone, Google Pay in Chrome and the other
 * browsers), Link, in this order, and no others (`EXPRESS_METHOD_ORDER`,
 * `expressWallets`). Which of them show is Stripe's to say, for this
 * customer, browser and country. All that Stripe offers are in view: side
 * by side where there is room, one under the other where there is not.
 * Stripe takes `overflow: "never"` only together with `maxRows: 0` (as
 * many rows as it needs) and draws no button at all otherwise.
 */
const expressOptions = (
  applePayBrowser: boolean,
): StripeCheckoutExpressCheckoutElementOptions => ({
  buttonHeight: 48,
  buttonTheme: undefined,
  buttonType: undefined,
  layout: { maxColumns: 3, maxRows: 0, overflow: "never" },
  paymentMethodOrder: [...EXPRESS_METHOD_ORDER],
  paymentMethods: {
    ...expressWallets(applePayBrowser),
    klarna: "auto",
    link: "auto",
    paypal: "never",
    amazonPay: "never",
  },
});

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
 * one checkout, opened with its `clientSecret`, with the express buttons
 * and the list of the ways of paying drawn into the two places the page
 * gives, both in the payment step. The form of the shop stands above
 * them and must not be mounted anew when the session is: so the two are
 * portals.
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
  busy,
  onState,
  onSession,
  onExpressAvailable,
  onPaymentComplete,
  onWalletConfirm,
}: {
  publishableKey: string;
  clientSecret: string;
  locale: Locale;
  /** Where the express buttons go; `null` until the page has the place. */
  expressSlot: HTMLElement | null;
  paymentSlot: HTMLElement | null;
  /** A payment is on its way: the way of paying cannot be changed meanwhile. */
  busy: boolean;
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
  const paymentOptions = useMemo<StripeCheckoutPaymentElementOptions>(
    () => ({ ...PAYMENT_OPTIONS, readOnly: busy }),
    [busy],
  );
  // Read once, in the browser: this part of the page is never drawn on
  // the server.
  const expressCheckoutOptions = useMemo(
    () => expressOptions(hasApplePay()),
    [],
  );

  return (
    <CheckoutElementsProvider stripe={stripe} options={options}>
      <Bridge onState={onState} onSession={onSession} />
      {expressSlot &&
        createPortal(
          <ExpressCheckoutElement
            options={expressCheckoutOptions}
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
            options={paymentOptions}
            onChange={(event) => onPaymentComplete(event.complete)}
            onLoadError={() => onState("error")}
          />,
          paymentSlot,
        )}
    </CheckoutElementsProvider>
  );
}

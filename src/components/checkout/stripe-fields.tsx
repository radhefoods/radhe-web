"use client";

import {
  CheckoutElementsProvider,
  PaymentElement,
  useCheckoutElements,
} from "@stripe/react-stripe-js/checkout";
import type {
  Appearance,
  StripeCheckoutElementsSdkOptions,
  StripeCheckoutPaymentElementOptions,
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
 * The room above and under the text of one of Stripe's fields (the card
 * number, the expiry date, the security code), which makes the field as
 * tall as the shop's own: 56 px. Stripe adds the height of the floating
 * label (20 px) to the room above, and the line of the text is 20 px:
 * 7 + 20 + 20 + 9. (It starts from 12 px above and under: 64 px.)
 */
const INPUT_PADDING = { top: "7px", bottom: "9px" } as const;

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
    // As tall as a field of the shop's form (56 px, `TextField` with
    // `look="float"`; owner, 2027-01-02). Left to itself Stripe makes a
    // field with a floating label 64 px tall: 32 px above the text and
    // 12 px under it.
    ".Input": {
      border: "1.5px solid #7f8b81",
      // Written with commas: Stripe takes no "/" in a colour.
      boxShadow: "inset 0 1px 2px rgba(23, 33, 27, 0.04)",
      paddingTop: INPUT_PADDING.top,
      paddingBottom: INPUT_PADDING.bottom,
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
 * the order above, all of them in view (no "More"). It is the one place
 * of the page where a way of paying is chosen: the express buttons that
 * stood above the contact are gone (owner, 2027-01-02, the fifth brief of
 * that day). Which ways are in the list Stripe decides for this customer:
 * the session of the API allows the ways of the shop, and Stripe leaves
 * out what the device, the browser, the country or the account cannot
 * use. The page asks for no billing details, because the form of the shop
 * has them and hands them over.
 *
 * Apple Pay and Google Pay are rows of the list (`"auto"`, the only
 * choice beside `"never"`): Stripe shows each where the browser supports
 * the wallet and the customer has a card in it. The list knows no
 * `"always"`, as the buttons did: a customer without a card in the
 * wallet, Apple Pay in Chrome, Edge or Firefox on a computer and Google
 * Pay in Safari or Firefox get no row.
 *
 * Link is not on the page (`wallets.link: "never"`; the owner chose so on
 * 2027-01-02). Stripe has no row for Link: left to itself it puts Link
 * into the row of the card, as a box for a new Link account and, for a
 * customer who has one, as Link's screen for a one-time code in the place
 * of the card number, and it looks up the email address of the customer
 * at Link for that (`consumers/sessions/lookup`). With `"never"` Stripe.js
 * asks Link nothing, and the row of the card has the card number, the
 * expiry date and the security code (seen with the real Stripe.js on
 * 2027-01-02).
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
 * one checkout, opened with its `clientSecret`, with the list of the ways
 * of paying drawn into the place the page gives, in the payment step.
 * The form of the shop stands around it and must not be mounted anew when
 * the session is: so the list is a portal.
 *
 * One session per mount: the page gives a new `key` with every
 * `clientSecret`, because an open session cannot be given another one.
 * The secret stays in memory: it is in no address, no storage and no log.
 */
export function StripeFields({
  publishableKey,
  clientSecret,
  locale,
  paymentSlot,
  busy,
  onState,
  onSession,
  onPaymentComplete,
}: {
  publishableKey: string;
  clientSecret: string;
  locale: Locale;
  /** Where the list goes; `null` until the page has the place. */
  paymentSlot: HTMLElement | null;
  /** A payment is on its way: the way of paying cannot be changed meanwhile. */
  busy: boolean;
  onState: (state: StripeState) => void;
  onSession: (session: StripeSession | null) => void;
  /** Whether the payment fields are filled in. */
  onPaymentComplete: (complete: boolean) => void;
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
  // A new session starts with empty fields.
  useEffect(
    () => () => {
      onPaymentComplete(false);
      onState("loading");
    },
    [onPaymentComplete, onState],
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
  return (
    <CheckoutElementsProvider stripe={stripe} options={options}>
      <Bridge onState={onState} onSession={onSession} />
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

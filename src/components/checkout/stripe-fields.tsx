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
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  type CheckoutActions,
  EXPRESS_BUTTON_TYPES,
  EXPRESS_METHOD_ORDER,
  EXPRESS_METHODS,
  EXPRESS_ROW_FROM,
  type SessionTotal,
} from "@/features/checkout/stripe";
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
 * Apple Pay and Google Pay are asked for in the list (`"auto"`, the only
 * choice beside `"never"`), in the owner's order. Both are express
 * buttons at the top of the page, and Stripe shows a wallet that is a
 * button in the buttons alone, "to avoid duplication" (its guide to the
 * Payment Element): the list has a row for one of them only where that
 * one is no button. The shop cannot have a wallet in both places.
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
 * The express buttons at the top of the page: Apple Pay, Google Pay,
 * Klarna, Link, in this order, and no others (`EXPRESS_METHOD_ORDER`,
 * `EXPRESS_METHODS`). Which of them show is Stripe's to say, for this
 * customer, browser and country. All that Stripe offers are in view.
 * Stripe takes `overflow: "never"` only together with `maxRows: 0` (as
 * many rows as it needs) and draws no button at all otherwise.
 *
 * On a phone, as before: up to three side by side where Stripe finds the
 * room, the rest under them.
 */
const EXPRESS_OPTIONS: StripeCheckoutExpressCheckoutElementOptions = {
  buttonHeight: 48,
  buttonTheme: undefined,
  buttonType: undefined,
  layout: { maxColumns: 3, maxRows: 0, overflow: "never" },
  paymentMethodOrder: [...EXPRESS_METHOD_ORDER],
  paymentMethods: { ...EXPRESS_METHODS },
};

/**
 * From `EXPRESS_ROW_FROM` (a tablet, a computer): every button in one row
 * (owner, 2027-01-02), equally wide, as Stripe divides the row.
 *
 * How many buttons Stripe sets side by side it works out from the width
 * of the row and from the widest room one of the buttons asks for, and
 * `maxColumns` only caps that. Google Pay asks for the most: its button
 * with words ("Buy with G Pay", Stripe's default) asks for 152 px and,
 * for a customer who is signed in to Google in the browser, shows the
 * card of the wallet and asks for 240 px. Three such columns need 744 px
 * and the row has less, so the third button stood under the other two.
 * With the mark alone (`EXPRESS_BUTTON_TYPES`), as the buttons of Apple
 * Pay and Link are, Google Pay asks for 90 px: four buttons then fit
 * from 432 px, which the row has from this width on. So the row holds as
 * many columns as there are ways to ask for.
 */
const EXPRESS_ROW_OPTIONS: StripeCheckoutExpressCheckoutElementOptions = {
  ...EXPRESS_OPTIONS,
  buttonType: { ...EXPRESS_BUTTON_TYPES },
  layout: {
    maxColumns: EXPRESS_METHOD_ORDER.length,
    maxRows: 0,
    overflow: "never",
  },
};

/** Tells when the window crosses the width from which the buttons are one row. */
function subscribeRow(onChange: () => void): () => void {
  const query = window.matchMedia(EXPRESS_ROW_FROM);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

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
 * gives: the buttons above the contact, the list in the payment step.
 * The form of the shop stands between them and must not be mounted anew
 * when the session is: so the two are portals.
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
  // Wide enough for the express buttons to stand in one row. This part of
  // the page is drawn in the browser alone, once the checkout is there.
  const row = useSyncExternalStore(
    subscribeRow,
    () => window.matchMedia(EXPRESS_ROW_FROM).matches,
    () => false,
  );

  return (
    <CheckoutElementsProvider stripe={stripe} options={options}>
      <Bridge onState={onState} onSession={onSession} />
      {expressSlot &&
        createPortal(
          <ExpressCheckoutElement
            // The look of a button is set when Stripe makes it: a window
            // that crosses the width gets the buttons anew.
            key={row ? "row" : "stack"}
            options={row ? EXPRESS_ROW_OPTIONS : EXPRESS_OPTIONS}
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

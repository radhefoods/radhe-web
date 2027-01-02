import type { Page } from "@playwright/test";

// A stand-in for Stripe.js in the browser tests of the checkout page
// (store-api.md 38). The checkout page loads Stripe.js from
// `js.stripe.com` and lets it draw the payment fields; the mock API has no
// session at Stripe, so the real script could open none. The tests answer
// the request for the script with this one instead.
//
// It keeps to what the shop uses of Stripe.js (the release dahlia):
// `Stripe(key).initCheckoutElementsSdk({ clientSecret })`, `loadActions()`,
// the three updates, `confirm`, the Payment Element and the Express
// Checkout Element. Nothing is charged: `confirm` tells the mock API that
// the session was paid (`POST /__mock/checkout`), as Stripe's notification
// would, and the mock makes the order of the form that was sent last.
//
// The stand-in asks for no card number: its payment "fields" are one box
// to tick. What the page handed over is noted in `window.__stripeStub`.

/** What the stand-in notes, read by a test with `stripeStub(page)`. */
export interface StripeStubState {
  /** The publishable keys Stripe.js was opened with. */
  keys: string[];
  /** The options of `Stripe(key, options)`: the language of the fields. */
  locales: (string | undefined)[];
  /** The client secrets of the sessions that were opened. */
  sessions: string[];
  /** Every action the page called, in order, with what it handed over. */
  calls: [name: string, value: unknown][];
  /** The options the two elements were made with. */
  payment: unknown;
  express: unknown;
}

/** Set by a test before the page loads, to change how the stand-in behaves. */
export interface StripeStubOptions {
  /** Express buttons Stripe "offers" in the payment step; none by default, as on localhost. */
  wallets?: ("applePay" | "googlePay" | "klarna" | "link")[];
  /** The payment is taken and the order takes a moment: the checkout is `processing` first. */
  slow?: boolean;
  /** What `confirm` answers instead of paying, in Stripe's words. */
  decline?: string;
  /** The session reports this total instead of the checkout's. */
  total?: number;
}

function stub(mock: string, options: StripeStubOptions) {
  type Handler = (payload?: unknown) => void;
  const state: StripeStubState = {
    keys: [],
    locales: [],
    sessions: [],
    calls: [],
    payment: null,
    express: null,
  };
  (window as unknown as { __stripeStub: StripeStubState }).__stripeStub = state;

  /** An element of Stripe.js: something that is mounted and reports events. */
  function element(draw: (node: HTMLElement, emit: Handler) => unknown) {
    const handlers: Record<string, Handler[]> = {};
    let node: HTMLElement | null = null;
    const emit = (event: string, payload?: unknown) =>
      (handlers[event] ?? []).slice().forEach((handler) => handler(payload));
    const api = {
      mount(target: HTMLElement | string) {
        node =
          typeof target === "string"
            ? document.querySelector<HTMLElement>(target)
            : target;
        if (!node) return;
        const ready = draw(node, (payload) => emit("change", payload));
        window.setTimeout(() => emit("ready", ready), 0);
      },
      on(event: string, handler: Handler) {
        (handlers[event] ??= []).push(handler);
        return api;
      },
      once(event: string, handler: Handler) {
        return api.on(event, handler);
      },
      off(event: string, handler?: Handler) {
        handlers[event] = (handlers[event] ?? []).filter(
          (entry) => entry !== handler,
        );
        return api;
      },
      update: () => api,
      focus: () => undefined,
      blur: () => undefined,
      clear: () => undefined,
      unmount() {
        if (node) node.innerHTML = "";
      },
      destroy() {
        if (node) node.innerHTML = "";
      },
      emit,
    };
    return api;
  }

  function Stripe(key: string, stripeOptions?: { locale?: string }) {
    state.keys.push(key);
    state.locales.push(stripeOptions?.locale);
    return {
      _registerWrapper: () => undefined,
      registerAppInfo: () => undefined,
      // Stripe's React package takes an object for Stripe only with
      // these four; the checkout page calls none of them.
      elements: () => undefined,
      createToken: () => undefined,
      createPaymentMethod: () => undefined,
      confirmCardPayment: () => undefined,
      initCheckoutElementsSdk({ clientSecret }: { clientSecret: string }) {
        state.sessions.push(clientSecret);
        let complete = false;
        let session = {
          currency: "eur",
          minorUnitsAmountDivisor: 100,
          total: { total: { minorUnitsAmount: 0, amount: "" } },
          canConfirm: true,
        };
        const loaded = fetch(
          `${mock}/__mock/checkout-session?clientSecret=${encodeURIComponent(clientSecret)}`,
        )
          .then((response) => response.json())
          .then((answer: { total: number }) => {
            session = {
              ...session,
              total: {
                total: {
                  minorUnitsAmount: options.total ?? answer.total,
                  amount: "",
                },
              },
            };
          });
        const ok = () => ({ type: "success" as const, session });
        const noted =
          (name: string) =>
          async (value: unknown): Promise<ReturnType<typeof ok>> => {
            state.calls.push([name, value]);
            return ok();
          };
        const pay = async (wallet?: string) => {
          if (options.decline) {
            return {
              type: "error" as const,
              error: { message: options.decline, code: "card_declined" },
            };
          }
          const response = await fetch(`${mock}/__mock/checkout`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              clientSecret,
              pay: true,
              ...(options.slow && { slow: true }),
              ...(wallet && { wallet }),
            }),
          });
          return response.ok
            ? ok()
            : {
                type: "error" as const,
                error: { message: "The payment could not be made.", code: "" },
              };
        };
        const actions = {
          getSession: () => session,
          updateEmail: noted("updateEmail"),
          updateShippingAddress: noted("updateShippingAddress"),
          updateBillingAddress: noted("updateBillingAddress"),
          async confirm(args?: {
            redirect?: string;
            expressCheckoutConfirmEvent?: { expressPaymentType?: string };
          }) {
            const wallet =
              args?.expressCheckoutConfirmEvent?.expressPaymentType;
            state.calls.push([
              "confirm",
              { redirect: args?.redirect, wallet: wallet ?? null },
            ]);
            if (!wallet && !complete) {
              return {
                type: "error" as const,
                error: {
                  message: "Please fill in your payment details.",
                  code: "incomplete",
                },
              };
            }
            return pay(wallet);
          },
        };
        return {
          on: () => undefined,
          loadActions: () =>
            loaded.then(
              () => ({ type: "success" as const, actions }),
              () => ({
                type: "error" as const,
                error: { message: "The session could not be opened." },
              }),
            ),
          changeAppearance: () => undefined,
          loadFonts: () => undefined,
          createPaymentElement(elementOptions: unknown) {
            state.payment = elementOptions;
            return element((node, change) => {
              node.innerHTML =
                '<label style="display:flex;gap:.75rem;align-items:center;padding:1rem;border:1.5px solid #c6d4c5;border-radius:16px;background:#fff">' +
                '<input type="checkbox" data-stripe-stub="payment" style="width:1.25rem;height:1.25rem">' +
                "<span>Test payment details (stand-in for Stripe)</span></label>";
              node
                .querySelector("input")!
                .addEventListener("change", (event) => {
                  complete = (event.target as HTMLInputElement).checked;
                  change({ complete, empty: !complete });
                });
              return undefined;
            });
          },
          createExpressCheckoutElement(elementOptions: unknown) {
            state.express = elementOptions;
            const wallets = options.wallets ?? [];
            const express = element((node) => {
              node.innerHTML = wallets
                .map(
                  (wallet) =>
                    `<button type="button" data-stripe-stub="${wallet}" style="min-height:48px;margin-right:.5rem;padding:0 1.5rem;border-radius:999px;background:#17211b;color:#fff">${wallet}</button>`,
                )
                .join("");
              node
                .querySelectorAll<HTMLButtonElement>("button")
                .forEach((button) =>
                  button.addEventListener("click", () =>
                    express.emit("confirm", {
                      expressPaymentType: {
                        applePay: "apple_pay",
                        googlePay: "google_pay",
                        klarna: "klarna",
                        link: "link",
                      }[button.dataset.stripeStub as "applePay"],
                      paymentFailed: () => undefined,
                    }),
                  ),
                );
              return {
                elementType: "expressCheckout",
                availablePaymentMethods:
                  wallets.length === 0
                    ? undefined
                    : {
                        applePay: wallets.includes("applePay"),
                        klarna: wallets.includes("klarna"),
                        link: wallets.includes("link"),
                        googlePay: wallets.includes("googlePay"),
                        paypal: false,
                        amazonPay: false,
                      },
              };
            });
            return express;
          },
        };
      },
    };
  }
  // The release the installed package expects.
  (Stripe as unknown as { version: string }).version = "dahlia";
  (window as unknown as { Stripe: unknown }).Stripe = Stripe;
}

/**
 * Answers the request for Stripe.js with the stand-in, on every page this
 * `page` loads from now on. Call it before the checkout page is opened.
 *
 * @param mock the address of the mock API, which the stand-in asks for
 *             the total of a session and tells that it was paid
 */
export async function stubStripe(
  page: Page,
  mock: string,
  options: StripeStubOptions = {},
) {
  await page.route("https://js.stripe.com/**", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `(${stub.toString()})(${JSON.stringify(mock)}, ${JSON.stringify(options)});`,
    }),
  );
}

/** What the stand-in noted on the page that is open now. */
export const stripeStub = (page: Page): Promise<StripeStubState> =>
  page.evaluate(
    () => (window as unknown as { __stripeStub: StripeStubState }).__stripeStub,
  );

import type { Page } from "@playwright/test";

// A stand-in for Stripe.js in the browser tests of the checkout page
// (store-api.md 38). The checkout page loads Stripe.js from
// `js.stripe.com` and lets it draw the payment fields; the mock API has no
// session at Stripe, so the real script could open none. The tests answer
// the request for the script with this one instead.
//
// It keeps to what the shop uses of Stripe.js (the release dahlia):
// `Stripe(key).initCheckoutElementsSdk({ clientSecret })`, `loadActions()`,
// the three updates, `confirm` and the Payment Element. The shop has no
// Express Checkout Element since 2027-01-02: should the page ask for one
// again, the stand-in notes it (`express`) and draws nothing.
// Nothing is charged: `confirm` tells the mock API that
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
  /** The options the Payment Element was made with. */
  payment: unknown;
  /** The options of an Express Checkout Element; `null`: the page asked for none. */
  express: unknown;
}

/** Set by a test before the page loads, to change how the stand-in behaves. */
export interface StripeStubOptions {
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
        const pay = async () => {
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
          async confirm(args?: { redirect?: string }) {
            state.calls.push(["confirm", { redirect: args?.redirect }]);
            if (!complete) {
              return {
                type: "error" as const,
                error: {
                  message: "Please fill in your payment details.",
                  code: "incomplete",
                },
              };
            }
            return pay();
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
          // Not a part of the shop's page any more: noted, and nothing drawn.
          createExpressCheckoutElement(elementOptions: unknown) {
            state.express = elementOptions;
            return element(() => undefined);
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

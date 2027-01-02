import type {
  StripeCheckoutContact,
  StripeExpressCheckoutElementConfirmEvent,
} from "@stripe/stripe-js";
import { env } from "@/config/env";
import type {
  Cents,
  CheckoutFormForStripe,
  CheckoutFormSaved,
  HostedCheckout,
} from "@/lib/api/types";

/**
 * The part of the checkout page that talks to Stripe.js (store-api.md 38;
 * Stripe Elements with the Checkout Sessions API, Stripe.js release
 * dahlia). Stripe.js draws the payment fields and the wallet buttons and
 * takes the payment; the form, the bill and the button are the shop's.
 * Here stand the steps in between, without React and without the API:
 *
 * - the form the API answered is handed to Stripe.js exactly as it came
 *   (`handOver`): the API knows the form again by these values when the
 *   payment arrives, so nothing is composed here;
 * - the total Stripe.js reports is compared with the total of the bill on
 *   the screen (`totalMatches`): both come from the same bill, and a
 *   difference means the page is out of date;
 * - the click on the button of the shop (`placeOrder`, and `confirmOrder`
 *   when the form is handed over already) and the confirmation of an
 *   express button (`confirmWallet`).
 *
 * No card data and no `clientSecret` pass through here.
 */

/**
 * The express buttons, in the order the owner asked for on 2027-01-02
 * (the third brief of that day): Apple Pay, Google Pay, Klarna, Link,
 * and no others. By the names Stripe has for them. Stripe leaves out
 * what it does not offer to this customer.
 */
export const EXPRESS_METHOD_ORDER = [
  "apple_pay",
  "google_pay",
  "klarna",
  "link",
] as const;

/**
 * Which ways may be an express button, and how each is asked for.
 *
 * - Apple Pay and Google Pay with `"always"`, in every browser. Stripe
 *   then shows each wherever it supports it, also to a customer who has
 *   no card in the wallet yet (the wallet asks to sign in). Its table of
 *   browsers has two of them "only … when … set to `always`": Apple Pay
 *   in Chrome, Edge and Firefox on a computer, where Apple shows a code
 *   to scan with an iPhone, and Google Pay in Safari, in Firefox and in
 *   the browsers of an iPhone. `"always"` forces nothing: Stripe's guide
 *   says it "still won't force them to appear on unsupported platforms"
 *   (no Apple Pay on an Android phone), and without `https`, the
 *   registered domain and a country Stripe shows the wallet in, there
 *   is no button.
 * - Klarna and Link with `"auto"`: the only choice beside `"never"`.
 * - PayPal and Amazon Pay with `"never"`: PayPal is a row of the list.
 *
 * A wallet that is a button here has no row in the list: Stripe shows it
 * in the buttons alone (`PAYMENT_OPTIONS` in `stripe-fields.tsx`).
 */
export const EXPRESS_METHODS = {
  applePay: "always",
  googlePay: "always",
  klarna: "auto",
  link: "auto",
  paypal: "never",
  amazonPay: "never",
} as const;

/**
 * From this width of the window the express buttons stand in one row
 * (owner, 2027-01-02): 40 rem, where a tablet begins. Below it, on a
 * phone, they are as they were.
 */
export const EXPRESS_ROW_FROM = "(min-width: 40rem)";

/**
 * How a button looks where the buttons stand in one row: Google Pay as
 * its mark alone, as the buttons of Apple Pay and Link are, and not with
 * the words "Buy with" or the card of the wallet, which ask for so much
 * room that the third button falls into a second row (`EXPRESS_ROW_OPTIONS`
 * in `stripe-fields.tsx`). The others keep the look Stripe gives them.
 */
export const EXPRESS_BUTTON_TYPES = { googlePay: "plain" } as const;

/** The answer of an action of Stripe.js, as far as the shop reads it. */
type ActionResult =
  | { type: "success"; session: SessionTotal }
  | { type: "error"; error: { message: string } };

/**
 * What the shop reads of the session Stripe.js holds: its total. Stripe.js
 * asks that a page which reads `minorUnitsAmount` reads the currency and
 * the divisor with it.
 */
export interface SessionTotal {
  currency: string;
  minorUnitsAmountDivisor: number;
  total: { total: { minorUnitsAmount: number } };
}

/**
 * The actions of Stripe.js the shop uses (`checkout.loadActions()`, in
 * React the value of `useCheckoutElements()`), by their names of the
 * release dahlia.
 */
export interface CheckoutActions {
  updateEmail(email: string | null): Promise<ActionResult>;
  updateShippingAddress(
    address: StripeCheckoutContact | null,
  ): Promise<ActionResult>;
  updateBillingAddress(
    address: StripeCheckoutContact | null,
  ): Promise<ActionResult>;
  confirm(args?: {
    redirect?: "always" | "if_required";
    expressCheckoutConfirmEvent?: StripeExpressCheckoutElementConfirmEvent;
  }): Promise<ActionResult>;
}

/**
 * The publishable key Stripe.js is opened with: the one the API answered
 * with the checkout, else the one of the shop's own configuration
 * (`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`), else `null`: the payment fields
 * cannot be drawn.
 */
export function publishableKeyOf(
  checkout: Pick<HostedCheckout, "publishableKey">,
  own: string = env.stripePublishableKey,
): string | null {
  return checkout.publishableKey?.trim() || own.trim() || null;
}

/** The total of a session of Stripe.js in cents, or `null` when it is not in euro. */
export function sessionTotal(session: SessionTotal): Cents | null {
  // All three are read, as Stripe.js asks.
  const { currency, minorUnitsAmountDivisor: divisor } = session;
  const amount = session.total.total.minorUnitsAmount;
  if (currency.toLowerCase() !== "eur" || !(divisor > 0)) return null;
  return Math.round((amount / divisor) * 100);
}

/** Whether Stripe.js would charge what the bill on the screen says. */
export function totalMatches(session: SessionTotal, billTotal: Cents): boolean {
  return sessionTotal(session) === billTotal;
}

export type HandOver =
  | { ok: true; session: SessionTotal }
  /** Stripe.js refused a value, in its own words. */
  | { ok: false; message: string };

/**
 * Hands the form to Stripe.js: `stripe.email`, `stripe.shipping` and
 * `stripe.billing` of the form answer, each as it came, one after the
 * other. The email is left out when the session has one already (a
 * signed-in customer, a visitor who confirmed an address for a discount
 * code): Stripe does not let it change.
 *
 * @returns the session as Stripe.js holds it after the last value
 */
export async function handOver(
  actions: Pick<
    CheckoutActions,
    "updateEmail" | "updateShippingAddress" | "updateBillingAddress"
  >,
  stripe: CheckoutFormForStripe,
  { emailFixed }: { emailFixed: boolean },
): Promise<HandOver> {
  const steps: (() => Promise<ActionResult>)[] = [
    ...(emailFixed ? [] : [() => actions.updateEmail(stripe.email)]),
    () => actions.updateShippingAddress(stripe.shipping),
    () => actions.updateBillingAddress(stripe.billing),
  ];
  let session: SessionTotal | null = null;
  for (const step of steps) {
    const result = await step();
    if (result.type === "error") {
      return { ok: false, message: result.error.message };
    }
    session = result.session;
  }
  return { ok: true, session: session! };
}

/** How the click on the button of the shop ended. */
export type PlaceOutcome =
  /** Stripe.js confirmed the payment: on to the page after the payment. */
  | { kind: "confirmed" }
  /** The form call was refused: `formProblemOf` says what that means. */
  | { kind: "form"; error: unknown }
  /**
   * Stripe.js reported an error (a declined card, a failed check of the
   * bank, a value it does not take): shown at the payment fields in
   * Stripe's words; `null` when it gave none. The page stays as it is.
   */
  | { kind: "stripe"; message: string | null }
  /** Stripe.js would charge another total than the bill shows: start again. */
  | { kind: "total_changed" };

/**
 * The click on "Buy now", once the form is valid:
 * the form is sent once more, its answer handed to Stripe.js, the total
 * compared, and the payment confirmed. A way of paying that leaves the
 * page (PayPal, Klarna, the bank's own check) does not come back here: the
 * session was made with the address of the page after the payment as its
 * return address.
 *
 * @param saveForm  the form call, with the form as it stands now
 * @param billTotal `totals.total` of the bill on the screen
 * @param onHanded  told once Stripe.js holds the form the API answered
 */
export async function placeOrder({
  saveForm,
  actions,
  billTotal,
  emailFixed,
  onHanded,
}: {
  saveForm: () => Promise<CheckoutFormSaved>;
  actions: CheckoutActions;
  billTotal: Cents;
  emailFixed: boolean;
  onHanded?: () => void;
}): Promise<PlaceOutcome> {
  let saved: CheckoutFormSaved;
  try {
    saved = await saveForm();
  } catch (error) {
    return { kind: "form", error };
  }
  let handed: HandOver;
  try {
    handed = await handOver(actions, saved.stripe, { emailFixed });
  } catch {
    // Stripe.js could not be asked (the network): nothing was confirmed.
    return { kind: "stripe", message: null };
  }
  if (!handed.ok) return { kind: "stripe", message: handed.message };
  onHanded?.();
  return confirmOrder({ actions, session: handed.session, billTotal });
}

/**
 * The click on "Buy now" when the API and Stripe.js hold the form as it
 * stands already (the page sends it whenever it changed): the total is
 * compared and the payment confirmed, with nothing to wait for in
 * between. `confirm` is called in the same moment as the click. That
 * matters for Apple Pay and Google Pay chosen in the list: a browser
 * opens the sheet of a wallet only as the direct answer to a click, and
 * not after the page waited for an answer of a server first.
 *
 * @param session   the session as Stripe.js holds it now
 * @param billTotal `totals.total` of the bill on the screen
 */
export async function confirmOrder({
  actions,
  session,
  billTotal,
}: {
  actions: Pick<CheckoutActions, "confirm">;
  session: SessionTotal;
  billTotal: Cents;
}): Promise<
  Extract<PlaceOutcome, { kind: "confirmed" | "stripe" | "total_changed" }>
> {
  if (!totalMatches(session, billTotal)) return { kind: "total_changed" };
  try {
    const result = await actions.confirm({ redirect: "if_required" });
    return result.type === "success"
      ? { kind: "confirmed" }
      : { kind: "stripe", message: result.error.message };
  } catch {
    // Stripe.js could not be asked (the network): nothing was confirmed.
    return { kind: "stripe", message: null };
  }
}

/**
 * The confirmation of an express button (Apple Pay, Google Pay, Klarna,
 * Link): the
 * payment is confirmed with the event of the button. No form is needed:
 * the wallet brings the email, the name and the addresses, and the order
 * has those.
 */
export async function confirmWallet(
  actions: Pick<CheckoutActions, "confirm">,
  event: StripeExpressCheckoutElementConfirmEvent,
): Promise<Extract<PlaceOutcome, { kind: "confirmed" | "stripe" }>> {
  try {
    const result = await actions.confirm({
      expressCheckoutConfirmEvent: event,
      redirect: "if_required",
    });
    return result.type === "success"
      ? { kind: "confirmed" }
      : { kind: "stripe", message: result.error.message };
  } catch {
    return { kind: "stripe", message: null };
  }
}

"use client";

import type { StripeExpressCheckoutElementConfirmEvent } from "@stripe/stripe-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  CreditCard,
  Lock,
  Mail,
  MapPin,
  NotebookPen,
  Plus,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AddressForm } from "@/components/account/address-form";
import { BoxShipping } from "@/components/cart/box-shipping";
import { CartBill } from "@/components/cart/cart-bill";
import { DiscountRefusal } from "@/components/cart/discount-code";
import { PaymentMarks } from "@/components/catalogue/payment-marks";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { TextField, controlStyles } from "@/components/ui/field";
import { MarketingConsentBox } from "@/components/ui/marketing-consent-box";
import { Skeleton } from "@/components/ui/skeleton";
import { textAction, textActionLabel } from "@/components/ui/text-action";
import { OVERVIEW_QUERY_KEY } from "@/features/account/overview";
import { useCart } from "@/features/cart/cart";
import {
  NOTE_MAX,
  updateCartExtras,
  useCartExtras,
} from "@/features/cart/cart-extras";
import { freeDeliveryCodeOf } from "@/features/cart/shipping";
import { useBill } from "@/features/cart/use-bill";
import { refusalText } from "@/features/cart/waiting-code";
import {
  BILLING_FIELDS,
  addressToFormValues,
  toAddressInput,
  type AddressFormValues,
} from "@/features/checkout/address-schema";
import {
  DELIVERY_FIELDS,
  checkoutFormErrors,
  checkoutFormInput,
  formProblemOf,
  formStamp,
  isValidForm,
  type CheckoutFormErrors,
  type FormProblem,
  type RefusedFields,
} from "@/features/checkout/form";
import {
  checkoutForm,
  updateCheckoutForm,
  useCheckoutForm,
} from "@/features/checkout/form-store";
import {
  useShopCheckout,
  waitingCodeOf,
} from "@/features/checkout/shop-checkout";
import {
  confirmOrder,
  confirmWallet,
  handOver,
  placeOrder,
  publishableKeyOf,
  type PlaceOutcome,
} from "@/features/checkout/stripe";
import { ADDRESSES_QUERY_KEY } from "@/features/orders/orders";
import { usePaymentWays } from "@/features/payments/payment-ways";
import { useSession } from "@/features/session/session";
import { Link, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import type { Address, HostedCheckout, Id } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format/money";
import { LEGAL_HREF } from "@/lib/legal/pages";
import {
  AccountCard,
  AddressCards,
  AddressFields,
  CheckoutSkeleton,
  addressCardColumns,
  OrderLines,
  Step,
  checkoutColumns,
} from "./checkout-parts";
import {
  StripeFields,
  type StripeSession,
  type StripeState,
} from "./stripe-fields";

/** How long the form rests after the last change before it is sent. */
const FORM_SETTLE_MS = 700;

/** The messages of `address.errors` a field of the form can carry. */
const ADDRESS_ERRORS = [
  "required",
  "tooLong",
  "postalCode",
  "phone",
  "invalid",
] as const;
type AddressError = (typeof ADDRESS_ERRORS)[number];

const isAddressError = (key: string): key is AddressError =>
  (ADDRESS_ERRORS as readonly string[]).includes(key);

/** How many addresses an account keeps (the address book's limit, and the API's). */
const ADDRESS_LIMIT = 10;

/** Whether the form holds this saved address: every field the order gets of it. */
function holdsAddress(values: AddressFormValues, saved: Address): boolean {
  const other = addressToFormValues(saved);
  return DELIVERY_FIELDS.every(
    (field) => values[field].trim() === other[field].trim(),
  );
}

/** The first field of the form that is not valid, by its id on the page. */
function firstProblem(errors: CheckoutFormErrors): string | null {
  if (errors.email) return "checkout-email";
  const delivery = DELIVERY_FIELDS.find((field) => errors.address[field]);
  if (delivery) return `checkout-address-${delivery}`;
  const billing = BILLING_FIELDS.find((field) => errors.billing[field]);
  return billing ? `checkout-billing-${billing}` : null;
}

/**
 * The checkout page of the shop (store-api.md 38, 2026-12-30): the order
 * is placed and paid here, and nobody is sent to a page at Stripe. From
 * top to bottom:
 *
 * - the express buttons of Stripe (Apple Pay, Google Pay, Klarna, Link),
 *   above the contact, while Stripe offers one; they need no form;
 * - four steps on the page, joined by a line that shows how far the
 *   customer is (`Step`): the contact (a visitor types the email address;
 *   a signed-in customer sees the account as a card, `AccountCard`; a
 *   visitor who confirmed an address for a code sees that address), the
 *   delivery address with the box for the billing
 *   address (a customer with saved addresses chooses one of them, as
 *   cards, and sees the fields of an address only to add one or to
 *   change one; everybody else types the address), the one delivery
 *   method, and the payment, which Stripe.js
 *   draws (`StripeFields`): the list of the ways of paying with a radio
 *   button each (card, Apple Pay, Klarna, Google Pay, PayPal, as far as
 *   Stripe offers them to this customer; a wallet that is an express
 *   button has no row);
 * - the summary: the lines, the discount code under them (owner,
 *   2027-01-02; the one place of the shop where a code is typed), the
 *   bill of the API, whose total says the tax it holds as an amount
 *   ("Including €0.49 in taxes", `totals.vatTotal`; owner, 2027-01-02),
 *   and under the total the coins and the note
 *   (`CartBill`). Beside the steps from `lg`, under them on a phone, so
 *   that it stands right above the button there;
 * - the box for marketing emails, the notice of the legal texts, and the
 *   button "Buy now" with the total once more.
 *
 * Nothing is computed here: every amount is the bill's. The page starts a
 * checkout for the bill on the screen (`useShopCheckout`) and a new one
 * whenever the bill changes; the form stays as typed (it is kept for the
 * tab, `form-store`). The form is sent to the API when it is valid and
 * whenever it changed, and what the API answers is handed to Stripe.js
 * unchanged. The click compares Stripe's total with the bill's and
 * confirms the payment: at once when the API and Stripe.js hold the form
 * as it stands (`confirmOrder`), else after the form was sent once more
 * (`placeOrder`). One payment at a time: while one is on its way the
 * button, the express buttons and the list take no second one.
 * Afterwards the page after the payment says how the order stands.
 */
export function CheckoutView({
  deliveryEstimate = null,
  boxBased = false,
  newsText = null,
  newsOffered = false,
}: {
  /** `delivery.estimate` of the settings in the page's language, or `null`. */
  deliveryEstimate?: string | null;
  /** `shipping.boxBased` of the settings: only sizes the placeholder. */
  boxBased?: boolean;
  /** `marketingConsent.text` of the settings in the page's language; `null`: no box. */
  newsText?: string | null;
  /** `newsletter.enabled` of the settings. */
  newsOffered?: boolean;
}) {
  const t = useTranslations("checkout.page");
  const tCheckout = useTranslations("checkout");
  const tCart = useTranslations("cart");
  const tAddress = useTranslations("address");
  const tErrors = useTranslations("errors");
  const tCommon = useTranslations("common");
  const tProduct = useTranslations("product");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const cart = useCart();
  const session = useSession();
  const extras = useCartExtras();
  const values = useCheckoutForm();
  const paymentWays = usePaymentWays();
  const { bill, loading, updating, error, refetch, replace } = useBill();
  const isCustomer = cart.mode === "customer";
  const sessionKnown = session.status !== "loading";

  // Whose email address the order has. A signed-in customer's is the
  // account's; a visitor who confirmed an address for a discount code has
  // that one, and the API takes it from the start call. Neither can be
  // changed here, and Stripe.js is not told an address it has already.
  const proven =
    !isCustomer &&
    Boolean(extras.discountCode && extras.email && extras.emailToken);
  const emailFixed = isCustomer || proven;
  const needsEmail = !emailFixed;
  const fixedEmail = isCustomer
    ? (session.customer?.email ?? null)
    : proven
      ? extras.email
      : null;
  // The box is offered while the newsletter is, with the API's words, and
  // not to a customer whose news are on already (doc 29).
  const asksForNews =
    newsText !== null &&
    newsOffered &&
    !(isCustomer && session.customer?.communication.marketingOptIn === true);

  const [touched, setTouched] = useState<Record<string, true>>({});
  const [submitted, setSubmitted] = useState(false);
  const [placing, setPlacing] = useState(false);
  /** What the API refused of a form, and of which form. */
  const [refused, setRefused] = useState<{
    of: string;
    fields: RefusedFields;
  } | null>(null);
  const [stopped, setStopped] = useState<{
    of: string;
    kind: "blocked" | "country";
  } | null>(null);
  const [offline, setOffline] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);
  const [totalChanged, setTotalChanged] = useState(false);
  /** An error of Stripe.js, in its words; `message: null` when it gave none. */
  const [paymentError, setPaymentError] = useState<{
    message: string | null;
  } | null>(null);
  const [stripeState, setStripeState] = useState<StripeState>("loading");
  const [expressAvailable, setExpressAvailable] = useState(false);
  const [paymentComplete, setPaymentComplete] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  // The two places Stripe.js draws into.
  const [expressSlot, setExpressSlot] = useState<HTMLElement | null>(null);
  const [paymentSlot, setPaymentSlot] = useState<HTMLElement | null>(null);
  const paymentStep = useRef<HTMLElement>(null);
  const deliveryStep = useRef<HTMLElement>(null);

  /**
   * A payment is on its way, from the moment of the click: what `placing`
   * says a moment later, once the page is drawn again. Two clicks in a
   * row, or the button and an express button, start one payment only.
   */
  const paying = useRef(false);
  // On the way to the page after the payment: nothing leads back to the cart.
  const leaving = useRef(false);
  const goComplete = useCallback(
    (checkout: Pick<HostedCheckout, "checkoutId" | "token">) => {
      leaving.current = true;
      router.push({
        pathname: "/checkout/complete",
        query: { checkout: checkout.checkoutId, token: checkout.token },
      });
    },
    [router],
  );

  const shop = useShopCheckout({
    bill,
    ready: cart.ready && sessionKnown && !updating,
    isCustomer,
    items: cart.items,
    extras,
    locale,
    onComplete: goComplete,
    onChanged: refetch,
  });
  const checkout = shop.checkout;
  const publishableKey = checkout ? publishableKeyOf(checkout) : null;

  // --- The form --------------------------------------------------------------

  const errors = useMemo(
    () => checkoutFormErrors(values, { needsEmail }),
    [values, needsEmail],
  );
  const valid = isValidForm(errors);
  const { note, news } = extras;
  const formInput = useMemo(
    () =>
      valid
        ? checkoutFormInput(values, { note, news }, { needsEmail, asksForNews })
        : null,
    [valid, values, note, news, needsEmail, asksForNews],
  );
  const stamp = formInput ? formStamp(formInput) : null;
  /** The form as it stands, valid or not: what a refusal of the API was about. */
  const draft = useMemo(() => JSON.stringify([values, note]), [values, note]);
  const refusedNow = refused?.of === draft ? refused.fields : null;
  const stoppedNow = stopped?.of === draft ? stopped.kind : null;

  const shows = (key: string) => submitted || touched[key] === true;
  const touch = (key: string) =>
    setTouched((before) => (before[key] ? before : { ...before, [key]: true }));

  const addressError =
    (group: "address" | "billing") =>
    (field: keyof AddressFormValues | "countryCode") => {
      const words = (
        refusedNow?.[group] as Record<string, string[] | undefined> | undefined
      )?.[field];
      if (words?.length) return words.join(" ");
      const key = (errors[group] as Record<string, string | undefined>)[field];
      if (!key || !shows(`${group}.${field}`)) return undefined;
      if (field === "phone") return t("delivery.phoneError");
      return tAddress(`errors.${isAddressError(key) ? key : "invalid"}`);
    };
  const emailError = refusedNow?.email?.length
    ? refusedNow.email.join(" ")
    : errors.email && shows("email")
      ? t("contact.emailInvalid")
      : undefined;

  // --- The saved addresses of a customer -----------------------------------------

  // A customer with saved addresses chooses one of them and types none:
  // the delivery address of the form is the chosen card's, field by
  // field. The standard address is chosen at the start; a page that is
  // loaded again finds the card the form of the tab holds.
  const client = useQueryClient();
  const addressQuery = useQuery({
    queryKey: ADDRESSES_QUERY_KEY,
    queryFn: () => api.listAddresses(),
    enabled: isCustomer && sessionKnown,
    staleTime: 60_000,
  });
  const addressesPending = isCustomer && addressQuery.isPending;
  const saved = useMemo(
    () => (isCustomer ? (addressQuery.data?.items ?? []) : []),
    [isCustomer, addressQuery.data],
  );
  const hasSaved = saved.length > 0;
  /** The card the customer chose on this page. */
  const [chosenId, setChosenId] = useState<Id | null>(null);
  /** The saved address whose form is open; `"new"`: the form of a new one. */
  const [editing, setEditing] = useState<Id | "new" | null>(null);
  /** "Buy now" was pressed while that form was open. */
  const [saveFirst, setSaveFirst] = useState(false);
  const selected =
    saved.find((address) => address.id === chosenId) ??
    saved.find((address) => holdsAddress(values.address, address)) ??
    saved.find((address) => address.isDefault) ??
    saved[0] ??
    null;
  useEffect(() => {
    if (selected && !holdsAddress(checkoutForm().address, selected)) {
      updateCheckoutForm({ address: addressToFormValues(selected) });
    }
  }, [selected, values.address]);

  const openAddress = (which: Id | "new" | null) => {
    setEditing(which);
    setSaveFirst(false);
  };
  // The cards and the form of a saved address stand in each other's
  // place: the focus goes along, to the first field of the form when it
  // opens and back to the chosen card when it closes.
  const formWasOpen = useRef(false);
  useEffect(() => {
    if (editing !== null) {
      formWasOpen.current = true;
      document.getElementById("checkout-address-label")?.focus();
    } else if (formWasOpen.current) {
      formWasOpen.current = false;
      deliveryStep.current
        ?.querySelector<HTMLInputElement>("input[type=radio]:checked")
        ?.focus();
    }
  }, [editing]);

  /** "Save address": the address book of the account gets it, and the order goes there. */
  async function saveAddress(typed: AddressFormValues) {
    const input = toAddressInput(typed);
    const known = new Set(saved.map((address) => address.id));
    // Every address call answers with the whole list.
    const list =
      editing !== null && editing !== "new"
        ? await api.updateAddress(editing, input)
        : await api.createAddress(input);
    client.setQueryData(ADDRESSES_QUERY_KEY, list);
    // The account's count of addresses and its standard address.
    void client.invalidateQueries({ queryKey: OVERVIEW_QUERY_KEY });
    const created = list.items.find((address) => !known.has(address.id));
    setChosenId(created?.id ?? (editing !== "new" ? editing : null));
    openAddress(null);
  }

  // --- Stripe.js ---------------------------------------------------------------

  const stripeSession = useRef<StripeSession | null>(null);
  const onSession = useCallback((next: StripeSession | null) => {
    stripeSession.current = next;
  }, []);
  /** The checkout on the screen, for work that ends after the page moved on. */
  const current = useRef<HostedCheckout | null>(null);
  useEffect(() => {
    current.current = checkout;
  }, [checkout]);

  /** What an answer of the form call that is not the form means here. */
  const onFormProblem = (
    problem: FormProblem,
    of: string,
    from: HostedCheckout,
    clicked: boolean,
  ) => {
    switch (problem.kind) {
      case "fields":
        setRefused({ of, fields: problem.fields });
        break;
      case "blocked":
      case "country":
        setStopped({ of, kind: problem.kind });
        break;
      case "complete":
        goComplete(from);
        break;
      case "restart":
        shop.restart();
        break;
      case "unavailable":
        // Without a click the form is sent again with the next change.
        if (clicked) setOffline(true);
        break;
      case "other":
        if (clicked) setFormError(problem.error);
        break;
    }
  };
  const formProblem = useRef(onFormProblem);
  useEffect(() => {
    formProblem.current = onFormProblem;
  });

  // The form goes to the API when it became valid and whenever it changed,
  // a moment after the last change, and what the API answers goes on to
  // Stripe.js as it came. One call after the other: the click waits for a
  // call that is on its way.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const synced = useRef<string | null>(null);
  /** The form the API and Stripe.js both hold, by its `syncKey`. */
  const handed = useRef<string | null>(null);
  /** Form calls that are on their way. */
  const formCalls = useRef(0);
  const stripeReady = stripeState === "ready";
  const syncKey =
    checkout && stamp !== null
      ? `${checkout.checkoutId}|${stripeReady}|${stamp}`
      : null;
  useEffect(() => {
    if (
      syncKey === null ||
      checkout === null ||
      formInput === null ||
      placing ||
      synced.current === syncKey
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      synced.current = syncKey;
      formCalls.current += 1;
      queue.current = queue.current.then(async () => {
        try {
          // The page moved on to another checkout meanwhile.
          if (current.current?.checkoutId !== checkout.checkoutId) return;
          const saved = await api.saveCheckoutForm(
            checkout.checkoutId,
            checkout.token,
            formInput,
          );
          const actions = stripeSession.current;
          if (actions && current.current?.checkoutId === checkout.checkoutId) {
            const result = await handOver(actions, saved.stripe, {
              emailFixed,
            });
            if (result.ok) handed.current = syncKey;
          }
        } catch (problem) {
          if (synced.current === syncKey) synced.current = null;
          if (current.current?.checkoutId !== checkout.checkoutId) return;
          formProblem.current(formProblemOf(problem), draft, checkout, false);
        } finally {
          formCalls.current -= 1;
        }
      });
    }, FORM_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [syncKey, checkout, formInput, placing, emailFixed, draft]);

  // --- The order -----------------------------------------------------------------

  const canPlace =
    !placing &&
    checkout !== null &&
    stripeReady &&
    !updating &&
    stoppedNow === null;

  async function place() {
    if (paying.current) return;
    setSubmitted(true);
    setOffline(false);
    setFormError(null);
    setTotalChanged(false);
    if (editing !== null) {
      // The form of a saved address is open: the order waits until it is
      // saved or given up, so that it goes where the customer means.
      setSaveFirst(true);
      deliveryStep.current?.scrollIntoView({ block: "start" });
      return;
    }
    if (!valid || formInput === null) {
      if (selected && Object.keys(errors.address).length > 0) {
        // A saved address the form's rules refuse has no field on the
        // page to say so: its form opens.
        openAddress(selected.id);
        deliveryStep.current?.scrollIntoView({ block: "start" });
        return;
      }
      const id = firstProblem(errors);
      if (id) document.getElementById(id)?.focus();
      return;
    }
    const actions = stripeSession.current;
    if (!bill || !checkout || !actions || !canPlace) return;
    paying.current = true;
    setPlacing(true);
    setPaymentError(null);
    const billTotal = bill.totals.total;
    let outcome: PlaceOutcome;
    if (
      syncKey !== null &&
      handed.current === syncKey &&
      formCalls.current === 0
    ) {
      // The API and Stripe.js hold this form: the payment is confirmed in
      // the moment of the click, which a wallet of the list needs to open.
      outcome = await confirmOrder({ actions, session: actions, billTotal });
    } else {
      // A call of the form that is on its way ends first.
      await queue.current.catch(() => undefined);
      outcome = await placeOrder({
        saveForm: () =>
          api.saveCheckoutForm(checkout.checkoutId, checkout.token, formInput),
        actions,
        billTotal,
        emailFixed,
        onHanded: () => {
          handed.current = syncKey;
        },
      });
    }
    switch (outcome.kind) {
      case "confirmed":
        // The button stays at work until the browser has left.
        goComplete(checkout);
        return;
      case "form":
        onFormProblem(formProblemOf(outcome.error), draft, checkout, true);
        break;
      case "stripe":
        // Shown at the payment fields, in Stripe's words.
        setPaymentError({ message: outcome.message });
        paymentStep.current?.scrollIntoView({ block: "center" });
        break;
      case "total_changed":
        // Stripe would charge another total than the bill shows: the bill
        // is read again and a new checkout started for it.
        setTotalChanged(true);
        refetch();
        shop.restart();
        break;
    }
    if (checkout) synced.current = `${checkout.checkoutId}|true|${stamp}`;
    paying.current = false;
    setPlacing(false);
  }

  /** An express button was confirmed: it brings the email and the addresses itself. */
  const onWalletConfirm = (event: StripeExpressCheckoutElementConfirmEvent) => {
    const actions = stripeSession.current;
    if (!checkout || !actions || paying.current) {
      event.paymentFailed({ reason: "fail" });
      return;
    }
    paying.current = true;
    setPlacing(true);
    setPaymentError(null);
    void confirmWallet(actions, event).then((outcome) => {
      if (outcome.kind === "confirmed") {
        goComplete(checkout);
        return;
      }
      event.paymentFailed({ reason: "fail" });
      // Said in the payment step, which is far below the buttons.
      setPaymentError({ message: outcome.message });
      paymentStep.current?.scrollIntoView({ block: "center" });
      paying.current = false;
      setPlacing(false);
    });
  };

  // --- What leads away -------------------------------------------------------------

  // Nothing to order, or a cart that cannot be ordered: the cart says why.
  const backToCart =
    (cart.ready && cart.items.length === 0) ||
    (bill !== null && !updating && !bill.canOrder) ||
    shop.problem?.kind === "not_orderable" ||
    shop.problem?.kind === "cart_empty";
  useEffect(() => {
    if (backToCart && !leaving.current) router.replace("/cart");
  }, [backToCart, router]);

  if (error && !bill) {
    return (
      <ErrorAlert error={error} title={tCart("loadError")} onRetry={refetch} />
    );
  }
  if (loading || !bill || !sessionKnown || backToCart) {
    return <CheckoutSkeleton boxes={boxBased} />;
  }

  const shipping = bill.shipping ?? null;
  // What stops this bill's checkout; a start refused for a changed cart
  // is no stop: the bill was read again (`notice`).
  const problem =
    shop.problem &&
    shop.problem.kind !== "total_changed" &&
    shop.problem.kind !== "discount" &&
    shop.problem.kind !== "rewards"
      ? shop.problem
      : null;
  const notice = shop.notice;
  // A visitor's code that waits for its address: no checkout is started
  // for this bill until it is confirmed or removed.
  const waitingCode = waitingCodeOf(bill, isCustomer);
  const total = formatMoney(bill.totals.total, locale);
  const legalLink =
    "text-leaf-700 hover:text-leaf-800 rounded-xs font-semibold underline underline-offset-2";
  const contactDone = fixedEmail !== null || (needsEmail && !errors.email);
  const deliveryDone =
    Object.keys(errors.address).length === 0 &&
    Object.keys(errors.billing).length === 0 &&
    editing === null &&
    !addressesPending;
  // What the API refused of a saved address: there is no field to say it at.
  const refusedAddress = hasSaved
    ? Object.values(refusedNow?.address ?? {}).flat()
    : [];
  const editedAddress =
    editing !== null && editing !== "new"
      ? (saved.find((address) => address.id === editing) ?? null)
      : null;

  return (
    <div className={checkoutColumns}>
      <div className="min-w-0 lg:col-start-1 lg:row-start-1">
        {/* On a phone the summary stands far below: a line that leads to it. */}
        <a
          href="#checkout-summary-panel"
          className="glass mb-7 flex min-h-12 items-center gap-2 rounded-full pr-4 pl-5 text-[0.9375rem] lg:hidden"
        >
          <span className="font-semibold">{t("toSummary")}</span>
          <ChevronDown
            aria-hidden="true"
            className="text-ink-subtle size-4 shrink-0"
          />
          <span
            className={cn(
              "bill-total ml-auto tabular-nums transition-opacity duration-200",
              updating && "opacity-50",
            )}
          >
            {total}
          </span>
        </a>

        {/* A start that the API refused because the cart was another one:
            the bill was read again and its checkout started; what
            happened stays said. */}
        {(notice || waitingCode) && (
          <div className="mb-7 grid gap-3">
            {waitingCode && (
              <Alert
                tone="warn"
                title={tCheckout("discount.pendingTitle", {
                  code: waitingCode.code,
                })}
              >
                <p>
                  <DiscountRefusal
                    reason={waitingCode.reason ?? "email_required"}
                    message={waitingCode.message}
                  />
                </p>
                <p>{tCheckout("discount.pendingText")}</p>
              </Alert>
            )}
            {notice?.kind === "total_changed" && (
              <Alert tone="warn" title={tCheckout("start.totalChangedTitle")}>
                {tCheckout("start.totalChangedText", {
                  before: formatMoney(notice.before, locale),
                  after: formatMoney(notice.after, locale),
                })}
              </Alert>
            )}
            {notice?.kind === "discount" && (
              <Alert
                tone="warn"
                title={tCheckout(
                  notice.kept
                    ? "discount.pendingTitle"
                    : "discount.removedTitle",
                  { code: notice.code },
                )}
              >
                <p>
                  <DiscountRefusal
                    reason={notice.reason}
                    message={refusalText(notice.messages, locale)}
                  />
                </p>
                <p>
                  {tCheckout(
                    notice.kept
                      ? "discount.pendingText"
                      : "discount.removedText",
                  )}
                </p>
              </Alert>
            )}
            {notice?.kind === "rewards" && (
              <Alert tone="warn" title={tCheckout("rewards.removedTitle")}>
                <p>{tCheckout(`rewards.reason.${notice.reason}`)}</p>
                <p>{tCheckout("rewards.removedText")}</p>
              </Alert>
            )}
          </div>
        )}

        {/* The express buttons of Stripe (Apple Pay, Google Pay, Klarna,
            Link), above the contact: they need no form. The row opens
            when Stripe says it has a button for this customer and stays
            shut otherwise; it takes no click while a payment is on its
            way. */}
        <div
          inert={!expressAvailable || placing}
          className={cn(
            "grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-[var(--ease-glass)] motion-reduce:transition-none",
            expressAvailable
              ? "visible grid-rows-[1fr]"
              : "invisible grid-rows-[0fr] opacity-0",
            expressAvailable && (placing ? "opacity-60" : "opacity-100"),
          )}
        >
          <div className="min-h-0 overflow-hidden">
            <section
              aria-labelledby="checkout-express"
              className="pb-8 sm:pl-[3.75rem]"
            >
              <h2
                id="checkout-express"
                className="text-ink-muted mb-3 text-center text-sm font-semibold"
              >
                {t("express.title")}
              </h2>
              <div ref={setExpressSlot} />
              <p className="text-ink-muted before:bg-line-strong after:bg-line-strong mt-6 flex items-center gap-4 text-sm before:h-px before:flex-1 after:h-px after:flex-1">
                {t("express.or")}
              </p>
            </section>
          </div>
        </div>

        <Step
          icon={Mail}
          titleId="checkout-contact"
          title={t("contact.title")}
          done={contactDone}
        >
          {isCustomer && session.customer ? (
            // A signed-in customer: the account, as one card.
            <AccountCard
              name={[session.customer.firstName, session.customer.lastName]
                .filter(Boolean)
                .join(" ")}
              email={session.customer.email}
            />
          ) : fixedEmail !== null ? (
            // A visitor's address that is confirmed for a discount code.
            <div className="flex flex-col gap-1">
              <p className="font-bold break-all">{fixedEmail}</p>
              <p className="text-ink-muted text-sm">{t("contact.confirmed")}</p>
            </div>
          ) : (
            <div className="grid gap-2.5">
              <TextField
                id="checkout-email"
                name="email"
                type="email"
                look="float"
                inputMode="email"
                autoComplete="email"
                maxLength={254}
                label={t("contact.email")}
                value={values.email}
                disabled={placing}
                hint={t("contact.emailHint")}
                error={emailError}
                onChange={(event) =>
                  updateCheckoutForm({ email: event.target.value })
                }
                onBlur={() => touch("email")}
              />
              <p className="text-ink-muted text-sm">
                {t("contact.haveAccount")}{" "}
                <Link
                  href={{ pathname: "/sign-in", query: { returnTo: "/cart" } }}
                  className={legalLink}
                >
                  {t("contact.signIn")}
                </Link>
              </p>
            </div>
          )}
        </Step>

        <Step
          icon={MapPin}
          titleId="checkout-delivery"
          title={t("delivery.title")}
          // The cards and the form of a saved address have no field for
          // the one country the shop delivers to.
          note={hasSaved ? tAddress("germany") : undefined}
          done={deliveryDone}
          stepRef={deliveryStep}
        >
          <div className="@container grid gap-5">
            {addressesPending ? (
              // The addresses of the account are on their way.
              <div aria-hidden="true" className={addressCardColumns}>
                <Skeleton className="h-28 rounded-md" />
                <Skeleton className="hidden h-28 rounded-md @[30rem]:block" />
              </div>
            ) : !hasSaved ? (
              <AddressFields
                idPrefix="checkout-address"
                section="shipping"
                values={values.address}
                withPhone
                disabled={placing}
                errorOf={addressError("address")}
                onChange={(change) =>
                  updateCheckoutForm({
                    address: { ...checkoutForm().address, ...change },
                  })
                }
                onBlur={(field) => touch(`address.${field}`)}
              />
            ) : editing !== null ? (
              // The fields of an address show only here: to add one, or
              // to change a saved one. "Save address" stores it with the
              // account, and the order goes there.
              <div
                role="group"
                aria-labelledby="checkout-address-title"
                className="animate-rise grid gap-3.5"
              >
                <h3 id="checkout-address-title" className="font-bold">
                  {tAddress(editing === "new" ? "new" : "editTitle")}
                </h3>
                {saveFirst && (
                  <Alert tone="warn">{t("delivery.saveFirst")}</Alert>
                )}
                <AddressForm
                  key={editing}
                  idPrefix="checkout-address"
                  look="float"
                  initial={
                    editedAddress
                      ? addressToFormValues(editedAddress)
                      : undefined
                  }
                  showDefault={
                    editedAddress ? !editedAddress.isDefault : hasSaved
                  }
                  onSave={saveAddress}
                  onCancel={() => openAddress(null)}
                />
              </div>
            ) : (
              <div className="grid gap-2">
                <AddressCards
                  addresses={saved}
                  selectedId={selected?.id ?? null}
                  labelledBy="checkout-delivery"
                  disabled={placing}
                  onChoose={(address) => {
                    setChosenId(address.id);
                    updateCheckoutForm({
                      address: addressToFormValues(address),
                    });
                  }}
                  onEdit={(address) => openAddress(address.id)}
                />
                {refusedAddress.length > 0 && (
                  <Alert tone="bad">{refusedAddress.join(" ")}</Alert>
                )}
                {saved.length < ADDRESS_LIMIT && (
                  <button
                    type="button"
                    disabled={placing}
                    onClick={() => openAddress("new")}
                    className={cn(
                      textAction,
                      "pr-1 text-[0.9375rem] disabled:cursor-default disabled:opacity-50",
                    )}
                  >
                    <Plus
                      aria-hidden="true"
                      className="size-[1.125rem] shrink-0"
                      strokeWidth={2.25}
                    />
                    <span className={textActionLabel}>{tAddress("add")}</span>
                  </button>
                )}
              </div>
            )}

            {/* Who the invoice is made out to (doc 32): the delivery
                address, until the customer unticks the box. Then an
                address of its own, without a phone number. */}
            <label
              htmlFor="checkout-billing-same"
              className="flex cursor-pointer items-start gap-3 py-1"
            >
              <input
                id="checkout-billing-same"
                type="checkbox"
                checked={values.billingSame}
                disabled={placing}
                onChange={(event) =>
                  updateCheckoutForm({ billingSame: event.target.checked })
                }
                className="accent-leaf-600 mt-0.5 size-5 shrink-0"
              />
              <span>{t("billing.same")}</span>
            </label>
            {!values.billingSame && (
              <div
                role="group"
                aria-labelledby="checkout-billing-title"
                className="animate-rise grid gap-3.5"
              >
                <h3 id="checkout-billing-title" className="font-bold">
                  {t("billing.title")}
                </h3>
                <AddressFields
                  idPrefix="checkout-billing"
                  section="billing"
                  values={values.billing}
                  withPhone={false}
                  disabled={placing}
                  errorOf={addressError("billing")}
                  onChange={(change) =>
                    updateCheckoutForm({
                      billing: { ...checkoutForm().billing, ...change },
                    })
                  }
                  onBlur={(field) => touch(`billing.${field}`)}
                />
              </div>
            )}
          </div>
        </Step>

        {/* One delivery method, shown as chosen: nothing to choose. */}
        <Step
          icon={Truck}
          titleId="checkout-method"
          title={t("method.title")}
          done
        >
          <div className="border-leaf-600 bg-leaf-50/80 flex items-center gap-3.5 rounded-md border-2 px-4 py-3.5">
            <span
              aria-hidden="true"
              className="border-leaf-600 size-5 shrink-0 rounded-full border-[6px] bg-white"
            />
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="font-bold">{t("method.standard")}</p>
              {deliveryEstimate && (
                <p className="text-ink-muted text-sm">{deliveryEstimate}</p>
              )}
            </div>
            <p
              className={cn(
                "shrink-0 font-bold tabular-nums transition-opacity duration-200",
                bill.totals.deliveryFee === 0 && "text-leaf-700",
                updating && "opacity-50",
              )}
            >
              {bill.totals.deliveryFee === 0
                ? tCart("deliveryFree")
                : formatMoney(bill.totals.deliveryFee, locale)}
            </p>
          </div>
        </Step>

        <Step
          icon={CreditCard}
          titleId="checkout-payment"
          title={t("payment.title")}
          done={paymentComplete}
          last
          stepRef={paymentStep}
        >
          <div className="grid gap-4">
            {shop.reopened && checkout && (
              <Alert tone="info">{t("payment.reopened")}</Alert>
            )}

            {/* Why the checkout of this bill could not be started. */}
            {problem?.kind === "too_low" && (
              <Alert tone="warn">{tCheckout("start.tooLow")}</Alert>
            )}
            {problem?.kind === "other" && <ErrorAlert error={problem.error} />}
            {(problem?.kind === "unavailable" ||
              (checkout !== null &&
                (publishableKey === null || stripeState === "error"))) && (
              <Alert tone="warn">{t("payment.unavailable")}</Alert>
            )}
            {(shop.problem !== null ||
              (checkout !== null && stripeState === "error")) && (
              <Button
                variant="secondary"
                size="sm"
                className="justify-self-start"
                onClick={shop.restart}
              >
                {tCommon("retry")}
              </Button>
            )}

            {/* Until the checkout of this bill is there. */}
            {waitingCode && !shop.problem && (
              <p className="text-ink-muted text-[0.9375rem]">
                {t("payment.waitsForCode")}
              </p>
            )}
            {checkout === null &&
              problem === null &&
              !shop.problem &&
              !waitingCode && (
                <div role="status" className="grid gap-3">
                  <span className="sr-only">{t("payment.loading")}</span>
                  <Skeleton className="h-14 rounded-md" />
                  <Skeleton className="h-14 rounded-md" />
                  <Skeleton className="h-14 rounded-md" />
                </div>
              )}
            {/* Where Stripe.js draws the list of the ways of paying. */}
            <div
              ref={setPaymentSlot}
              className={cn(checkout === null && "hidden")}
            />

            {paymentError && (
              <Alert tone="bad">
                {paymentError.message ?? t("payment.failed")}
              </Alert>
            )}
            <p className="text-ink-muted flex items-start gap-2 text-sm">
              <ShieldCheck
                aria-hidden="true"
                className="text-leaf-700 mt-0.5 size-[1.125rem] shrink-0"
              />
              {t("payment.secure")}
            </p>
          </div>
        </Step>
      </div>

      {/* The summary: beside the steps from `lg` and in view while they
          scroll, under them on a phone. */}
      <aside
        id="checkout-summary-panel"
        aria-labelledby="checkout-summary"
        className="lg:top-header min-w-0 scroll-mt-28 lg:sticky lg:col-start-2 lg:row-span-2 lg:row-start-1"
      >
        <div className="glass-strong flex flex-col gap-4 rounded-2xl p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="checkout-summary" className="font-display text-ink text-xl">
              {t("summary.title")}
            </h2>
            <Link
              href="/cart"
              className={cn(textAction, "min-h-9 text-[0.9375rem]")}
            >
              <span className={textActionLabel}>{t("summary.edit")}</span>
            </Link>
          </div>

          <OrderLines bill={bill} labelledBy="checkout-summary" />

          <CartBill
            bill={bill}
            updating={updating}
            refetch={refetch}
            replace={replace}
            // The discount code: under the lines, above the subtotal.
            withCode
            // Under the total: the tax the total holds, as an amount.
            withTax
          >
            {noteOpen || note !== "" ? (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="checkout-note"
                  className="text-sm font-semibold"
                >
                  {tCheckout("note.label")}
                </label>
                <textarea
                  id="checkout-note"
                  rows={3}
                  maxLength={NOTE_MAX}
                  value={note}
                  disabled={placing}
                  aria-invalid={refusedNow?.note?.length ? true : undefined}
                  aria-describedby="checkout-note-hint"
                  onChange={(event) =>
                    updateCartExtras({ note: event.target.value })
                  }
                  className={cn(controlStyles, "py-3")}
                />
                <p
                  id="checkout-note-hint"
                  className={cn(
                    "text-[0.8125rem]",
                    refusedNow?.note?.length
                      ? "font-semibold text-red-800"
                      : "text-ink-muted",
                  )}
                >
                  {refusedNow?.note?.length
                    ? refusedNow.note.join(" ")
                    : tCheckout("note.hint", { max: NOTE_MAX })}
                </p>
              </div>
            ) : (
              <button
                type="button"
                aria-expanded={false}
                onClick={() => setNoteOpen(true)}
                className="text-leaf-700 hover:text-leaf-800 flex min-h-10 items-center gap-2 self-start rounded-xs text-[0.9375rem] font-semibold"
              >
                <NotebookPen aria-hidden="true" className="size-[1.125rem]" />
                <span className="underline underline-offset-4">
                  {tCheckout("note.add")}
                </span>
              </button>
            )}
          </CartBill>

          {shipping && shipping.requiredBoxes > 0 && (
            <BoxShipping
              shipping={shipping}
              code={freeDeliveryCodeOf(bill)}
              className={cn(
                "transition-opacity duration-200",
                updating && "opacity-50",
              )}
            />
          )}
        </div>
      </aside>

      {/* The end of the way: the optional box, the notice of the legal
          texts, and the one button that places the order and says so
          (§ 312j BGB), with the total once more under it. */}
      <div className="flex min-w-0 flex-col gap-4 sm:pl-[3.75rem] lg:col-start-1 lg:row-start-2">
        {asksForNews && (
          <MarketingConsentBox
            id="checkout-news"
            text={newsText}
            checked={news}
            onChange={(checked) => updateCartExtras({ news: checked })}
            disabled={placing}
          />
        )}

        <div className="flex flex-col gap-3 empty:hidden">
          {submitted && !valid && <Alert tone="warn">{t("checkFields")}</Alert>}
          {stoppedNow === "blocked" && (
            <Alert tone="bad">{tErrors("CUSTOMER_BLOCKED")}</Alert>
          )}
          {stoppedNow === "country" && (
            <Alert tone="bad">{tErrors("DELIVERY_COUNTRY_NOT_SERVED")}</Alert>
          )}
          {totalChanged && <Alert tone="warn">{t("totalChanged")}</Alert>}
          {offline && <Alert tone="warn">{t("offline")}</Alert>}
          {formError !== null && <ErrorAlert error={formError} />}
        </div>

        <p className="text-ink-muted text-sm leading-relaxed">
          {t.rich("legal", {
            terms: (chunks) => (
              <Link
                href={LEGAL_HREF.terms}
                target="_blank"
                className={legalLink}
              >
                {chunks}
              </Link>
            ),
            privacy: (chunks) => (
              <Link
                href={LEGAL_HREF.privacy}
                target="_blank"
                className={legalLink}
              >
                {chunks}
              </Link>
            ),
            withdrawal: (chunks) => (
              <Link
                href={LEGAL_HREF.withdrawal}
                target="_blank"
                className={legalLink}
              >
                {chunks}
              </Link>
            ),
          })}
        </p>

        <Button
          variant="pay"
          size="lg"
          block
          loading={placing}
          disabled={!canPlace}
          onClick={() => void place()}
          className="min-h-14 text-[1.0625rem] font-bold"
        >
          {!placing && (
            <Lock
              aria-hidden="true"
              className="size-[1.125rem]"
              strokeWidth={2.25}
            />
          )}
          {t("place")}
        </Button>
        <p className="text-center text-sm leading-relaxed">
          <span
            className={cn(
              "font-bold tabular-nums transition-opacity duration-200",
              updating && "opacity-50",
            )}
          >
            {t("total", { amount: total })}
          </span>
          <span className="text-ink-muted block">{t("vat")}</span>
        </p>
        <PaymentMarks
          ways={paymentWays}
          locale={locale}
          label={tProduct("info.paymentMethods")}
          className="justify-center"
        />
      </div>

      {checkout?.clientSecret && publishableKey && (
        <StripeFields
          // One session per `clientSecret`: an open one cannot be given another.
          key={checkout.clientSecret}
          publishableKey={publishableKey}
          clientSecret={checkout.clientSecret}
          locale={locale}
          expressSlot={expressSlot}
          paymentSlot={paymentSlot}
          busy={placing}
          onState={setStripeState}
          onSession={onSession}
          onExpressAvailable={setExpressAvailable}
          onPaymentComplete={setPaymentComplete}
          onWalletConfirm={onWalletConfirm}
        />
      )}
    </div>
  );
}

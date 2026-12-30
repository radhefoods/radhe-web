"use client";

import { ArrowRight, Coins, NotebookPen } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { controlStyles } from "@/components/ui/field";
import { MarketingConsentBox } from "@/components/ui/marketing-consent-box";
import { useMyRewards } from "@/features/account/rewards";
import { useCart } from "@/features/cart/cart";
import {
  NOTE_MAX,
  updateCartExtras,
  useCartExtras,
} from "@/features/cart/cart-extras";
import { cartKeyToShare } from "@/features/cart/cart-key-share";
import { freeDeliveryCodeOf, lostFreeBoxes } from "@/features/cart/shipping";
import {
  cartStamp,
  refusalText,
  waitsForMinimum,
} from "@/features/cart/waiting-code";
import {
  attemptOf,
  checkoutInput,
  guestCheckoutInput,
  startProblemOf,
  waitsForEmail,
  type StartProblem,
} from "@/features/checkout/start";
import { isSafePaymentUrl } from "@/features/orders/payment-url";
import { useSession } from "@/features/session/session";
import { Link, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { ApiError } from "@/lib/api/errors";
import type { Bill } from "@/lib/api/types";
import { checkoutKey } from "@/lib/checkout/order-attempt";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format/money";
import { BillTotals } from "./bill-summary";
import { DiscountCode, DiscountRefusal } from "./discount-code";
import { RedeemCoins } from "./redeem-coins";

/**
 * A `DISCOUNT_NOT_APPLICABLE` as the API would answer it, from a preview
 * that says so; the bill's text for the reason goes along in the language
 * the bill was asked for.
 */
function refusedDiscount(bill: Bill, locale: Locale): ApiError | null {
  if (!bill.discount || bill.discount.applied) return null;
  return new ApiError({
    status: 400,
    code: "DISCOUNT_NOT_APPLICABLE",
    message: "This discount code cannot be applied.",
    details: {
      code: bill.discount.code,
      reason: bill.discount.reason,
      ...(bill.discount.message && {
        messages: { [locale]: bill.discount.message },
      }),
    },
  });
}

/**
 * The cart's way to the payment (store-api.md 37, 2026-12-28): the order
 * is placed and paid on Stripe's page, which asks for the email address,
 * the delivery address and the acceptance of the terms. What Stripe cannot
 * ask stands here, in the summary of the cart, from top to bottom:
 *
 * - the bill of the API (`BillTotals`): nothing is computed here;
 * - under the total (owner, 2026-12-28; above the bill until then) the
 *   discount code (9.6) and, for a customer, the coins (24). No line
 *   says that the payment page takes a code too (owner, the same day);
 * - a note for Radhe, up to 500 characters;
 * - the box for news by email (29), never ticked for the customer, with
 *   the words of the settings, while the newsletter is offered and the
 *   customer has not said yes already;
 * - the way on: one button for a customer; for a visitor the sign-in
 *   (which comes back to the cart) or the same button as a guest. Under it
 *   the sentence that names Stripe and says where the order is placed. The
 *   button does not place an order and does not say so.
 *
 * The button asks the API for the page (`POST …/checkout/sessions`) with
 * the total on screen and one `Idempotency-Key` per attempt: the same cart
 * with the same wishes sends the same key again, a changed one a new key.
 * The browser then leaves for `checkout.url`; a checkout that is paid
 * already leads to the page the customer comes back to. An answer that is
 * not a page is said here, and the cart is read again where the answer
 * means that it changed. A visitor's code, the address confirmed for it,
 * the note and the box are kept with the cart for the tab (`cart-extras`)
 * and are forgotten once the order is paid.
 */
export function CartCheckout({
  bill,
  updating,
  hasIssues,
  refetch,
  replace,
  newsLabel = null,
  newsText,
  newsOffered,
}: {
  bill: Bill;
  /** The bill on screen is not the latest yet. */
  updating: boolean;
  /** A line of the cart carries an issue. */
  hasIssues: boolean;
  refetch: () => void;
  /** A bill the API answered to a change of the code or the coins. */
  replace: (bill: Bill) => void;
  /** `marketingConsent.label` of the settings in the page's language; `null`: no heading. */
  newsLabel?: string | null;
  /** `marketingConsent.text` of the settings in the page's language; `null`: no box. */
  newsText: string | null;
  /** `newsletter.enabled` of the settings. */
  newsOffered: boolean;
}) {
  const t = useTranslations("checkout");
  const tCart = useTranslations("cart");
  const tErrors = useTranslations("errors");
  const tShipping = useTranslations("shipping");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const cart = useCart();
  const session = useSession();
  const extras = useCartExtras();
  const isCustomer = cart.mode === "customer";

  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<StartProblem | null>(null);
  // A code typed as a visitor is the visitor's: the code of an account is
  // kept by the API with its cart. After a sign-in it is forgotten, so it
  // does not come back with a sign-out in the same tab.
  const staleGuestCode = isCustomer && extras.discountCode !== null;
  useEffect(() => {
    if (staleGuestCode) updateCartExtras({ discountCode: null });
  }, [staleGuestCode]);
  // A page the browser brings back from its cache (the back button on
  // Stripe's page) would still show the button at work.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) setStarting(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  /** Free boxes a code or coins cost (BOX_BASED_SHIPPING 9), said above the bill. */
  const [boxesLostByCode, setBoxesLostByCode] = useState(0);
  const [boxesLostByCoins, setBoxesLostByCoins] = useState(0);
  const [noteOpen, setNoteOpen] = useState(false);

  const shipping = bill.shipping ?? null;
  const freeDeliveryCode = freeDeliveryCodeOf(bill);
  const missingForBox =
    shipping && shipping.paidBoxes > 0 ? shipping.missingForNextFreeBox : null;
  const lostByCode =
    bill.discount?.applied && missingForBox !== null ? boxesLostByCode : 0;
  const lostByCoins =
    bill.rewards?.applied && missingForBox !== null ? boxesLostByCoins : 0;
  // The coins this order will bring with its payment (the bill's `earn`),
  // and the days after which they can be redeemed. The bill does not name
  // the days: they are the program's (`earning.order.pendingDays`), read
  // with the customer's coins while the bill promises some; until they
  // are known the line stands without its second sentence.
  const earnedCoins = bill.rewards?.earn ?? 0;
  const pendingDays =
    useMyRewards(earnedCoins > 0).data?.program.earning.order?.pendingDays ??
    null;

  // The box is offered while the newsletter is, with the API's words, and
  // not to a customer whose news are on already (doc 29).
  const asksForNews =
    newsText !== null &&
    newsOffered &&
    !(isCustomer && session.customer?.communication.marketingOptIn === true);

  const guestItems = () => [...cart.items];

  // A visitor prices a code with the preview (doc 20): a bill whose code
  // does not apply is refused the way the account's cart would refuse it.
  // A code that waits for the visitor's address or its confirmation is
  // kept: the bill says what is missing, and the field shows the step.
  // So is a code whose minimum the cart does not reach (2026-12-29): it
  // travels with every pricing, each bill says the amount of the moment,
  // and the code applies by itself once the cart is large enough.
  async function applyGuestCode(code: string): Promise<Bill> {
    const next = await api.previewCart(guestItems(), {
      discountCode: code,
      cartKey: cartKeyToShare(),
    });
    const refused = refusedDiscount(next, locale);
    if (
      refused &&
      !waitsForEmail(next.discount?.reason) &&
      !waitsForMinimum(next.discount)
    ) {
      throw refused;
    }
    updateCartExtras({
      discountCode: next.discount?.code ?? code,
      email: "",
      emailToken: null,
    });
    return next;
  }
  async function removeGuestCode(): Promise<Bill> {
    updateCartExtras({ discountCode: null });
    return api.previewCart(guestItems(), { cartKey: cartKeyToShare() });
  }

  const canGo = bill.canOrder && !updating;

  async function start() {
    if (starting || !canGo) return;
    setStarting(true);
    setProblem(null);
    const base = checkoutInput(bill, locale, extras, asksForNews);
    try {
      let checkout;
      if (isCustomer) {
        ({ checkout } = await api.startCheckout(
          base,
          checkoutKey(attemptOf(base, bill.lines)),
        ));
      } else {
        // The key of the cart's record only while analytics are allowed
        // and the cart is recorded (doc 34).
        const input = guestCheckoutInput(
          base,
          cart.items,
          extras,
          cartKeyToShare(),
        );
        ({ checkout } = await api.startGuestCheckout(
          input,
          checkoutKey(attemptOf(input, input.items)),
        ));
      }
      if (checkout.url !== null) {
        if (!isSafePaymentUrl(checkout.url)) {
          setProblem({ kind: "unavailable" });
          setStarting(false);
          return;
        }
        // The button stays at work until the browser has left.
        window.location.assign(checkout.url);
        return;
      }
      // Paid already (the same attempt again): the page the customer
      // comes back to says how it stands.
      router.push({
        pathname: "/checkout/complete",
        query: { checkout: checkout.checkoutId, token: checkout.token },
      });
    } catch (error) {
      const next = startProblemOf(
        error,
        isCustomer ? null : extras.discountCode,
      );
      if (next.kind === "discount" && !isCustomer) {
        // A visitor whose address is not confirmed (any more: the proof
        // counts for two hours) keeps the code and confirms again; any
        // other code leaves the cart, as the API takes it off an account's.
        if (next.kept) updateCartExtras({ emailToken: null });
        else updateCartExtras({ discountCode: null });
      }
      setProblem(next);
      // The cart is not what this page shows any more.
      if (next.kind !== "unavailable" && next.kind !== "too_low") refetch();
      setStarting(false);
    }
  }

  const way = "min-h-14 text-[1.03125rem] font-bold";
  return (
    <>
      <div
        className={cn(
          "border-ink/8 border-t pt-4 transition-opacity duration-200",
          updating && "opacity-50",
        )}
        aria-busy={updating}
      >
        {(lostByCode > 0 || lostByCoins > 0) && missingForBox !== null && (
          <div className="mb-4 flex flex-col gap-3">
            {lostByCode > 0 && (
              <Alert tone="info">
                {tShipping("lostByCode", {
                  count: lostByCode,
                  amount: formatMoney(missingForBox, locale),
                })}
              </Alert>
            )}
            {lostByCoins > 0 && (
              <Alert tone="info">
                {tShipping("lostByCoins", {
                  count: lostByCoins,
                  amount: formatMoney(missingForBox, locale),
                })}
              </Alert>
            )}
          </div>
        )}
        <BillTotals
          totals={bill.totals}
          discountCode={bill.discount?.applied ? bill.discount.code : null}
          coins={bill.rewards?.applied ? bill.rewards.coins : null}
          boxes={shipping}
          freeDeliveryCode={freeDeliveryCode}
          regularDeliveryFee={shipping?.regularFee}
        />
        {earnedCoins > 0 && (
          <p className="text-leaf-700 mt-3 flex items-start gap-2 text-sm font-semibold">
            <Coins aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              {t("rewards.earn", { coins: earnedCoins })}
              {pendingDays !== null && pendingDays > 0 && (
                <> {t("rewards.earnPending", { days: pendingDays })}</>
              )}
            </span>
          </p>
        )}
      </div>
      <p className="sr-only" role="status">
        {updating ? tCart("updating") : ""}
      </p>

      {/* Under the total (owner, 2026-12-28): the code and the coins,
          then what Stripe's page cannot ask, a note and the box for
          news. */}
      <div className="border-ink/8 flex flex-col gap-3.5 border-t pt-4">
        <div className="flex flex-col gap-3">
          {/* The discount code (doc 9.6): the bill it answers replaces the
              one on the page, so the row and the total change at once. */}
          <DiscountCode
            // A code that waits is the page's state: none after a sign-out.
            key={isCustomer ? "customer" : "visitor"}
            collapsed
            discount={bill.discount}
            // What a free-delivery code saves; the API says it under the box rules.
            deliverySaving={shipping?.freeByCode ? shipping.regularFee : 0}
            onBill={(next) => {
              setProblem(null);
              // A code is taken off the goods before the boxes are counted:
              // it can cost a free box, and its removal gives it back.
              setBoxesLostByCode(lostFreeBoxes(bill, next));
              replace(next);
            }}
            apply={isCustomer ? undefined : applyGuestCode}
            remove={isCustomer ? undefined : removeGuestCode}
            // A code under its minimum waits (2026-12-29). A customer's is
            // sent again when the cart changed and its bill is there; a
            // visitor's is kept with the cart and priced with every bill.
            follow={
              isCustomer ? (updating ? null : cartStamp(bill)) : undefined
            }
            onStale={refetch}
            heldByCart={
              isCustomer
                ? undefined
                : { forget: () => updateCartExtras({ discountCode: null }) }
            }
            askEmail={
              isCustomer
                ? undefined
                : {
                    onEmail: (email) =>
                      updateCartExtras({ email, emailToken: null }),
                    pending: updating,
                  }
            }
            confirmEmail={
              isCustomer
                ? undefined
                : {
                    email: extras.email,
                    onConfirmed: (proof) => {
                      setProblem(null);
                      if (proof.email === extras.email) {
                        updateCartExtras({ emailToken: proof.token });
                      }
                    },
                    pending: updating,
                  }
            }
          />
          {/* The coins (REWARDS 8), for customers: the bill it answers
              replaces the one on the page the same way. */}
          {isCustomer && (
            <RedeemCoins
              rewards={bill.rewards}
              onBill={(next) => {
                setProblem(null);
                // Coins come off the goods too, and can cost a free box.
                setBoxesLostByCoins(lostFreeBoxes(bill, next));
                replace(next);
              }}
            />
          )}
        </div>
        {noteOpen || extras.note !== "" ? (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="cart-note"
              className="text-ink-subtle text-xs font-bold tracking-[0.1em] uppercase"
            >
              {t("note.label")}
            </label>
            <textarea
              id="cart-note"
              rows={3}
              maxLength={NOTE_MAX}
              value={extras.note}
              disabled={starting}
              aria-describedby="cart-note-hint"
              onChange={(event) =>
                updateCartExtras({ note: event.target.value })
              }
              className={cn(controlStyles, "py-3")}
            />
            <p id="cart-note-hint" className="text-ink-muted text-[0.8125rem]">
              {t("note.hint", { max: NOTE_MAX })}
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
              {t("note.add")}
            </span>
          </button>
        )}
        {asksForNews && (
          <MarketingConsentBox
            id="cart-news"
            label={newsLabel}
            text={newsText}
            checked={extras.news}
            onChange={(news) => updateCartExtras({ news })}
            disabled={starting}
          />
        )}
      </div>

      <div className="flex flex-col gap-4 empty:hidden">
        {hasIssues && <Alert tone="warn">{tCart("fixIssues")}</Alert>}
        {problem?.kind === "total_changed" && (
          <Alert tone="warn" title={t("start.totalChangedTitle")}>
            {t("start.totalChangedText", {
              before: formatMoney(problem.before, locale),
              after: formatMoney(problem.after, locale),
            })}
          </Alert>
        )}
        {problem?.kind === "not_orderable" && !hasIssues && (
          <Alert tone="warn">{t("issuesTitle")}</Alert>
        )}
        {problem?.kind === "cart_empty" && (
          <Alert tone="warn">{tErrors("CART_EMPTY")}</Alert>
        )}
        {problem?.kind === "discount" && (
          <Alert
            tone="warn"
            title={t(
              problem.kept ? "discount.pendingTitle" : "discount.removedTitle",
              { code: problem.code },
            )}
          >
            <p>
              <DiscountRefusal
                reason={problem.reason}
                message={refusalText(problem.messages, locale)}
              />
            </p>
            <p>
              {t(
                problem.kept ? "discount.pendingText" : "discount.removedText",
              )}
            </p>
          </Alert>
        )}
        {problem?.kind === "rewards" && (
          <Alert tone="warn" title={t("rewards.removedTitle")}>
            <p>{t(`rewards.reason.${problem.reason}`)}</p>
            <p>{t("rewards.removedText")}</p>
          </Alert>
        )}
        {problem?.kind === "too_low" && (
          <Alert tone="warn">{t("start.tooLow")}</Alert>
        )}
        {problem?.kind === "unavailable" && (
          <Alert tone="warn">{t("start.unavailable")}</Alert>
        )}
        {problem?.kind === "other" && <ErrorAlert error={problem.error} />}
      </div>

      {/* The way on. The button leads to the payment page; it does not
          place the order (that is Stripe's button) and does not say so. */}
      <div id="cart-way-on" className="flex scroll-mt-28 flex-col gap-3">
        {isCustomer ? (
          <Button
            size="lg"
            block
            loading={starting}
            disabled={!canGo}
            onClick={() => void start()}
            className={cn("group", way)}
          >
            {t("way.pay")}
            {!starting && (
              <ArrowRight
                aria-hidden="true"
                className="ease-glass size-[1.125rem] transition-transform duration-200 group-hover:translate-x-1"
                strokeWidth={2.25}
              />
            )}
          </Button>
        ) : (
          <>
            <Link
              href={{ pathname: "/sign-in", query: { returnTo: "/cart" } }}
              className={buttonStyles({
                size: "lg",
                block: true,
                className: way,
              })}
            >
              {t("way.signIn")}
            </Link>
            <Button
              variant="secondary"
              size="lg"
              block
              loading={starting}
              disabled={!canGo}
              onClick={() => void start()}
              className={way}
            >
              {t("way.guest")}
            </Button>
            <p className="text-ink-muted text-center text-[0.8125rem] leading-snug">
              {t("way.guestNote")}
            </p>
          </>
        )}
        <p className="text-ink-muted text-center text-[0.8125rem] leading-snug">
          {t("way.stripe")}
        </p>
      </div>
    </>
  );
}

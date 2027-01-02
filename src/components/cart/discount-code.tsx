"use client";

import { TicketPercent } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { checkEmail, normalizeEmail } from "@/features/auth/validation";
import {
  followCart,
  refusalText,
  tryCode,
  waitsForMinimum,
  type CartFollower,
} from "@/features/cart/waiting-code";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { hasErrorCode } from "@/lib/api/errors";
import type { Bill, BillDiscount, DiscountReason } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { secondsUntil, useNow } from "@/lib/countdown";
import { formatMoney } from "@/lib/format/money";

/**
 * The compact field of the summary column (owner, 2026-10-28), a size
 * smaller than the controls of a form; the text stays 16 px on phones,
 * where a smaller one makes iOS zoom. Shared with the coins (REWARDS 8).
 */
export const compactInput =
  "border-field-line text-ink placeholder:text-ink-subtle hover:border-ink-subtle focus-visible:border-leaf-600 disabled:bg-cloud disabled:text-ink-subtle min-h-10 min-w-0 flex-1 rounded-full border-[1.5px] bg-white/90 px-3.5 text-base transition-[border-color,outline-color,box-shadow] duration-200 aria-invalid:border-red-600 aria-invalid:bg-red-50 sm:text-sm";

/** A guest's proof that an email address is theirs (discount-codes.md 5.1). */
export interface EmailProof {
  /** Trimmed and in lower case, as it was confirmed. */
  email: string;
  token: string;
}

/**
 * Why a code cannot be used, as a sentence: the API's text where it sent
 * one (`discount.message` of the bill, `details.messages` of the error),
 * else the shop's own for the reason. A code for customers with an account
 * is followed by the way to the sign-in, which comes back to the cart; a
 * visitor's cart comes along (doc 20).
 */
export function DiscountRefusal({
  reason,
  message,
  linkClassName = "text-leaf-700 font-semibold underline underline-offset-4",
}: {
  reason: DiscountReason;
  message?: string | null;
  linkClassName?: string;
}) {
  const t = useTranslations("checkout.discount");
  return (
    <>
      {message?.trim() || t(`reason.${reason}`)}
      {reason === "sign_in_required" && (
        <>
          {" "}
          <Link
            href={{ pathname: "/sign-in", query: { returnTo: "/cart" } }}
            className={cn("rounded-xs", linkClassName)}
          >
            {t("signIn")}
          </Link>
        </>
      )}
    </>
  );
}

/**
 * The discount code of an order (doc 9.6), in the summary of the checkout
 * page and nowhere else (owner, 2027-01-02; the cart had it as well from
 * 2026-12-28 until then): a field with "Apply"
 * while no code is kept with the cart, both a size smaller than the
 * controls of a form (owner, 2026-10-28: compact, one line of the
 * summary); the code with what it saves and a "Remove" link once one is.
 * Every answer of the API is the full bill and is
 * handed up, so the page shows the discount row and the new total at once.
 * One code per order. A code that was applied and stopped applying (the
 * cart shrank below its minimum, the code ran out) is shown with its reason
 * until it is removed; the start of the checkout refuses it anyway.
 *
 * A free-delivery code (doc/BOX_BASED_SHIPPING_WEB_INTEGRATION.md 9,
 * 2026-11-20) takes nothing off the goods: it says "Free delivery" and,
 * where the API says what the delivery would have cost, what that saves;
 * never "You save €0.00". A type this shop does not know yet shows the
 * code, and an amount only when there is one.
 *
 * A code for some categories or brands (2026-12-14) says under its effect
 * what it is for, from `discount.scope`: the names of the categories, then
 * the brands; with both, a product must be of one of the brands in one of
 * the categories. The API names them and takes the discount off their
 * lines only; the shop decides nothing.
 *
 * Who a code is for (discount-codes.md 2.2, 2026-12-24) is the API's to
 * say, and its text is shown: a code for customers with an account sends a
 * visitor to the sign-in; a code for some email addresses waits, for a
 * guest, until an address is given and confirmed with the six digits the
 * API emails (section 5.1). The field for that address shows under such
 * a code, and only there (`AskEmail`); the confirmation follows
 * (`ConfirmEmail`), and the address then is the order's. A customer has
 * nothing to confirm: the address of the account counts. The shop never
 * learns which addresses a code is for.
 *
 * A code whose minimum the cart does not reach (2026-12-29) waits in the
 * field: the API says the amount to add, the sentence under the field
 * follows the cart, and the code applies by itself once the cart is large
 * enough (`waiting-code`). A customer's code is sent again after every
 * change of the cart (`follow`), a visitor's travels with every pricing
 * of the cart (`heldByCart`). Typing in the field ends the waiting. The
 * amount is the API's; nothing is worked out here. Since the field left
 * the cart page (2027-01-02) the cart changes on another page: a
 * customer's waiting code is the checkout page's state and is typed again
 * after the cart grew; a visitor's is kept with the cart as before.
 */
export function DiscountCode({
  discount,
  deliverySaving = 0,
  onBill,
  apply: applyCode = (code) => api.applyDiscount(code),
  remove: removeCode = () => api.removeDiscount(),
  follow,
  onStale,
  heldByCart,
  confirmEmail,
  askEmail,
  collapsed = false,
  className,
}: {
  /** `bill.discount`: the code kept with the cart, or `null`. */
  discount: BillDiscount | null;
  /** What a free-delivery code saves (`shipping.regularFee`); `0`: not known. */
  deliverySaving?: number;
  /** The bill the API answered; replaces the one on the page. */
  onBill: (bill: Bill) => void;
  /**
   * How a code is tried and taken off: the account's cart by default; a
   * guest prices the code with the preview instead (doc 20) and throws
   * `DISCOUNT_NOT_APPLICABLE` itself when the preview says it does not apply.
   */
  apply?: (code: string) => Promise<Bill>;
  remove?: () => Promise<Bill>;
  /**
   * A customer only: what the cart holds now, as one text (`cartStamp`),
   * or `null` while the bill on screen is not the latest. A code refused
   * for its minimum then waits in the field (the page's state alone: the
   * API keeps nothing with the cart) and is sent again a moment after
   * every change of the cart, until it applies or is refused for another
   * reason. Left out: nothing is sent again.
   */
  follow?: string | null;
  /** A bill came back that is older than the cart on screen: read the cart again. */
  onStale?: () => void;
  /**
   * A visitor only: the cart keeps a code that is under its minimum and
   * prices every bill with it, so `discount` says the amount of the
   * moment. Such a code shows as one that waits, in the field, not as one
   * that stopped applying; `forget` takes it off the cart when the field
   * is typed over or emptied.
   */
  heldByCart?: { forget: () => void };
  /**
   * A guest only: how the address is confirmed for a code that is for
   * some email addresses. `email` is the address the bill was priced
   * with; the proof the API answers is handed up and travels with the
   * next bill and with the start of the checkout. `pending`: that bill is
   * on its way.
   */
  confirmEmail?: {
    email: string;
    onConfirmed: (proof: EmailProof) => void;
    pending?: boolean;
  };
  /**
   * A guest only: how the address for such a code is given. The API asks
   * for it (`email_required`), and the field shows under the code;
   * `onEmail` gets a whole address, trimmed and in lower case, or `""`
   * when the guest wants to give another one.
   */
  askEmail?: {
    onEmail: (email: string) => void;
    pending?: boolean;
  };
  /**
   * Starts as one quiet line, "Add a discount code", that opens the field
   * (the checkout, after the design "Liquid Glass" of the lab): most
   * customers have no code, and an empty field asks for one.
   */
  collapsed?: boolean;
  className?: string;
}) {
  const t = useTranslations("checkout.discount");
  const locale = useLocale() as Locale;
  const [open, setOpen] = useState(!collapsed);
  const field = useRef<HTMLInputElement>(null);
  // Opened with a tap: the field takes the focus it was opened for.
  const asked = useRef(false);
  useEffect(() => {
    if (open && asked.current) {
      asked.current = false;
      field.current?.focus();
    }
  }, [open]);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  /** Why the typed code was refused (`400 DISCOUNT_NOT_APPLICABLE`), with the API's text. */
  const [refusal, setRefusal] = useState<{
    reason: DiscountReason;
    message: string | null;
  } | null>(null);
  /** Anything else that went wrong: the network, the rate limit. */
  const [error, setError] = useState<unknown>(null);

  // A visitor's code under its minimum, kept with the cart: it stands in
  // the field, and the bill says the amount with every pricing.
  const held = heldByCart && waitsForMinimum(discount) ? discount : null;
  const heldCode = held?.code ?? null;
  /** The held code the field was last filled with. */
  const [filled, setFilled] = useState<string | null>(null);
  /** The held code was typed over; the bill without it is on its way. */
  const [left, setLeft] = useState(false);
  if (heldCode !== filled) {
    setFilled(heldCode);
    setLeft(false);
    if (heldCode !== null) {
      setCode(heldCode);
      setRefusal(null);
      setOpen(true);
    } else if (code === filled) {
      // Applied, or gone with the cart's code: the field is free again.
      setCode("");
    }
  }

  // A customer's code that waits for its minimum (the page's state alone).
  const follower = useRef<CartFollower | null>(null);
  // The cart and the calls of the page as they are now, for a try that
  // is answered after the page moved on.
  const now = useRef({ cart: follow ?? null, applyCode, onBill, onStale });
  useEffect(() => {
    now.current = { cart: follow ?? null, applyCode, onBill, onStale };
  });
  useEffect(() => {
    follower.current?.look();
  }, [follow]);
  useEffect(() => {
    const waiting = follower;
    return () => waiting.current?.stop();
  }, []);

  function stopWaiting() {
    follower.current?.stop();
    follower.current = null;
  }

  /** Sends `sent` again after every change of the cart, until it is settled. */
  function wait(sent: string, tried: string | null) {
    const mine: CartFollower = followCart({
      tried,
      cart: () => now.current.cart,
      retry: () => tryCode(now.current.applyCode, sent, locale),
      onAnswer: (answer, current) => {
        const waits = follower.current === mine;
        if (answer.kind === "kept") {
          // The minimum is reached: the API keeps the code with the cart.
          if (waits) {
            follower.current = null;
            setCode("");
            setRefusal(null);
            setError(null);
          }
          const { onBill: hand, onStale: reread } = now.current;
          if (current || !reread) hand(answer.bill);
          else reread();
          return;
        }
        if (!waits) return;
        if (answer.kind === "refused") {
          // Another reason: the code no longer waits.
          follower.current = null;
          setError(null);
          setRefusal({ reason: answer.reason, message: answer.message });
          return;
        }
        // The amount of this moment. A call that failed has none: the
        // shop's own sentence stands in, and the next change tries again.
        setError(answer.kind === "failed" ? answer.error : null);
        setRefusal({
          reason: "below_minimum",
          message: answer.kind === "waiting" ? answer.message : null,
        });
      },
    });
    follower.current = mine;
  }

  async function apply(event: FormEvent) {
    event.preventDefault();
    const typed = code.trim();
    if (!typed || busy) return;
    setBusy(true);
    setRefusal(null);
    setError(null);
    // One call at a time: a try of the code that waited ends first.
    const waited = follower.current;
    stopWaiting();
    await waited?.idle();
    const tried = now.current.cart;
    // Sent as typed; the API upper-cases it.
    const answer = await tryCode(applyCode, typed, locale);
    switch (answer.kind) {
      case "kept":
        onBill(answer.bill);
        setCode("");
        setLeft(false);
        break;
      case "waiting":
        setRefusal({ reason: "below_minimum", message: answer.message });
        if (answer.bill) {
          // A visitor's: the cart keeps the code and prices it from now on.
          onBill(answer.bill);
          setLeft(false);
        } else if (follow !== undefined) {
          wait(typed, tried);
        }
        break;
      case "refused":
        setRefusal({ reason: answer.reason, message: answer.message });
        break;
      case "failed":
        setError(answer.error);
    }
    setBusy(false);
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      onBill(await removeCode());
    } catch (caught) {
      setError(caught);
    } finally {
      setBusy(false);
    }
  }

  if (discount && !held) {
    const applied = discount.applied;
    const reason = discount.reason ?? "not_found";
    // A code for some email addresses that waits for the guest's address,
    // or for its confirmation: not refused, not applied yet.
    const waiting =
      !applied &&
      (reason === "email_required" || reason === "email_verification_required");
    const title = applied
      ? "applied"
      : waiting
        ? "waiting"
        : reason === "sign_in_required" || reason === "email_not_eligible"
          ? "notUsable"
          : "notApplied";
    const toConfirm =
      !applied &&
      reason === "email_verification_required" &&
      confirmEmail &&
      confirmEmail.email !== ""
        ? confirmEmail
        : null;
    // What the applied code does, in a line. The types of a code are
    // `percent`, `fixed` and `free_delivery`; a newer API may know more.
    const type: string = discount.type;
    const saving = (amount: number) =>
      t("saving", { amount: formatMoney(amount, locale) });
    const effect =
      type === "free_delivery"
        ? deliverySaving > 0
          ? `${t("freeDelivery")} ${saving(deliverySaving)}`
          : t("freeDelivery")
        : type === "percent" || type === "fixed" || discount.amount > 0
          ? saving(discount.amount)
          : null;
    const categories = discount.scope?.categories.map((c) => c.name) ?? [];
    const brands = discount.scope?.brands ?? [];
    const validFor =
      categories.length > 0 && brands.length > 0
        ? t("validForBrandsIn", {
            brands: brands.join(", "),
            categories: categories.join(", "),
          })
        : categories.length + brands.length > 0
          ? t("validFor", { names: [...categories, ...brands].join(", ") })
          : null;
    return (
      <div className={cn("flex flex-col gap-2", className)}>
        <div className="ring-ink/6 rounded-xl bg-white/80 px-3 py-2.5 ring-1">
          <div className="flex items-center gap-3">
            <TicketPercent
              aria-hidden="true"
              className={cn(
                "size-5 shrink-0",
                applied ? "text-leaf-700" : "text-wheat-800",
              )}
            />
            <p className="min-w-0 flex-1 text-[0.8125rem] leading-snug">
              <span className="block text-sm font-bold">
                {t(title, { code: discount.code })}
              </span>
              {(!applied || effect) && (
                <span
                  className={cn(
                    "block",
                    applied ? "text-leaf-700" : "text-wheat-800 font-semibold",
                  )}
                >
                  {applied ? (
                    effect
                  ) : (
                    <DiscountRefusal
                      reason={reason}
                      message={discount.message}
                    />
                  )}
                </span>
              )}
              {validFor && (
                <span className="text-ink-muted block">{validFor}</span>
              )}
            </p>
            <button
              type="button"
              onClick={() => void remove()}
              disabled={busy}
              aria-label={t("removeNamed", { code: discount.code })}
              className="text-leaf-700 disabled:text-ink-subtle min-h-10 shrink-0 rounded-sm px-1 text-sm font-semibold underline underline-offset-4"
            >
              {t("remove")}
            </button>
          </div>
          {!applied && reason === "email_required" && askEmail && (
            <AskEmail
              onEmail={askEmail.onEmail}
              pending={askEmail.pending ?? false}
            />
          )}
          {toConfirm && (
            // A new address starts the step again: the code that was sent
            // belongs to the address it was sent to.
            <ConfirmEmail
              key={toConfirm.email}
              code={discount.code}
              email={toConfirm.email}
              onConfirmed={toConfirm.onConfirmed}
              pending={toConfirm.pending ?? false}
              onOther={askEmail ? () => askEmail.onEmail("") : undefined}
            />
          )}
        </div>
        {error !== null && <ErrorAlert error={error} />}
      </div>
    );
  }

  if (!open && !held) {
    return (
      <div className={className}>
        <button
          type="button"
          aria-expanded={false}
          onClick={() => {
            asked.current = true;
            setOpen(true);
          }}
          className="text-leaf-700 hover:text-leaf-800 flex min-h-10 items-center gap-2 rounded-xs text-[0.9375rem] font-semibold"
        >
          <TicketPercent aria-hidden="true" className="size-[1.125rem]" />
          <span className="underline underline-offset-4">{t("add")}</span>
        </button>
      </div>
    );
  }

  // Why the code in the field is not applied: the bill's sentence for a
  // visitor's held code, else what the API answered to the last try.
  const said =
    held && !left
      ? { reason: "below_minimum" as const, message: held.message ?? null }
      : refusal;
  const errorId = "checkout-discount-error";
  return (
    <form
      method="post"
      onSubmit={(event) => void apply(event)}
      noValidate
      className={cn(
        "flex flex-col gap-1.5",
        collapsed && "animate-rise",
        className,
      )}
    >
      <label
        htmlFor="checkout-discount"
        className="text-ink-subtle text-xs font-bold tracking-[0.1em] uppercase"
      >
        {t("label")}
      </label>
      <div className="flex gap-2">
        <input
          id="checkout-discount"
          ref={field}
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setRefusal(null);
            // Typed over or emptied: the code no longer waits.
            stopWaiting();
            if (held && !left) {
              setLeft(true);
              heldByCart?.forget();
            }
          }}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={said ? true : undefined}
          aria-describedby={said ? errorId : undefined}
          // Shown in capitals like the code is stored; sent as typed.
          className={cn(compactInput, "uppercase")}
        />
        <Button
          type="submit"
          variant="secondary"
          size="sm"
          loading={busy}
          disabled={code.trim() === ""}
          className="min-h-10 shrink-0 px-4 text-sm"
        >
          {t("apply")}
        </Button>
      </div>
      {said && (
        // The same alert while a code waits: the amount that changes with
        // the cart is read out like the refusal was.
        <p
          id={errorId}
          role="alert"
          className="text-sm font-semibold text-red-800"
        >
          <DiscountRefusal reason={said.reason} message={said.message} />
        </p>
      )}
      {error !== null && <ErrorAlert error={error} />}
    </form>
  );
}

/**
 * The address a guest gives for a code that is for some email addresses
 * (discount-codes.md 5.1): one field under the code. A whole address is
 * handed up; the bill is
 * priced with it, and the API then asks for its confirmation or says that
 * the code is not for it. Nothing is sent to anyone here.
 */
function AskEmail({
  onEmail,
  pending,
}: {
  onEmail: (email: string) => void;
  pending: boolean;
}) {
  const t = useTranslations("checkout.discount.email");
  const [email, setEmail] = useState("");
  const [invalid, setInvalid] = useState(false);
  const fieldId = "checkout-discount-email";
  const invalidId = `${fieldId}-error`;
  return (
    <form
      method="post"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (checkEmail(email)) {
          setInvalid(true);
          return;
        }
        onEmail(normalizeEmail(email));
      }}
      className="border-ink/8 animate-rise mt-2.5 flex flex-col gap-1.5 border-t pt-3"
    >
      <label
        htmlFor={fieldId}
        className="text-ink-subtle text-xs font-bold tracking-[0.1em] uppercase"
      >
        {t("label")}
      </label>
      <div className="flex gap-2">
        <input
          id={fieldId}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setInvalid(false);
          }}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? invalidId : undefined}
          className={compactInput}
        />
        <Button
          type="submit"
          variant="secondary"
          size="sm"
          loading={pending}
          disabled={email.trim() === ""}
          className="min-h-10 shrink-0 px-4 text-sm"
        >
          {t("submit")}
        </Button>
      </div>
      {invalid && (
        <p
          id={invalidId}
          role="alert"
          className="text-sm font-semibold text-red-800"
        >
          {t("invalid")}
        </p>
      )}
    </form>
  );
}

/** Six digits, as the email carries them. */
const DIGITS = /^\d{6}$/;

/**
 * The small step "Confirm your email address" of a guest, under a code that
 * is for some email addresses (discount-codes.md 5.1). "Send code" asks the
 * API to email six digits to the address the guest gave; the answer is the
 * same whether the code is for that address or not, and so is the sentence
 * of the page. The digits typed in are exchanged for the proof of the
 * address, which is handed up and kept with the cart until the order is
 * paid (`cart-extras`). A wrong or dead code says so, and a new one can be
 * asked for once the API's wait is over ("Send again"). "Use another
 * address" leads back to the field of the address.
 */
function ConfirmEmail({
  code,
  email,
  onConfirmed,
  pending,
  onOther,
}: {
  /** The discount code the address is confirmed for. */
  code: string;
  email: string;
  onConfirmed: (proof: EmailProof) => void;
  /** The bill is priced again with the proof. */
  pending: boolean;
  /** The guest wants to give another address. */
  onOther?: () => void;
}) {
  const t = useTranslations("checkout.discount.confirm");
  const locale = useLocale() as Locale;
  /** When a code may be asked for again; `null`: none was asked for yet. */
  const [resendAt, setResendAt] = useState<number | null>(null);
  /** The API's wait; the clock of the step is a second behind at first. */
  const [resendAfter, setResendAfter] = useState(0);
  const now = useNow(resendAt ?? 0);
  const wait =
    resendAt === null ? 0 : Math.min(secondsUntil(resendAt, now), resendAfter);
  const [sending, setSending] = useState(false);
  const [digits, setDigits] = useState("");
  const [confirming, setConfirming] = useState(false);
  /** The proof was handed up; the bill with it is on its way. */
  const [confirmed, setConfirmed] = useState(false);
  /** The digits were refused (`400 DISCOUNT_EMAIL_CODE_INVALID`), in the API's words. */
  const [invalid, setInvalid] = useState<string | null>(null);
  /** Anything else that went wrong: the network, the rate limit. */
  const [error, setError] = useState<unknown>(null);
  const field = useRef<HTMLInputElement>(null);
  // The field of the digits takes the focus when the first code is sent:
  // the button that was pressed is gone by then.
  const sentFirst = useRef(false);
  useEffect(() => {
    if (resendAt !== null && sentFirst.current) {
      sentFirst.current = false;
      field.current?.focus();
    }
  }, [resendAt]);

  async function send() {
    if (sending || wait > 0) return;
    setSending(true);
    setError(null);
    setInvalid(null);
    try {
      const answer = await api.requestDiscountEmailCode({
        discountCode: code,
        email,
      });
      sentFirst.current = resendAt === null;
      setResendAfter(answer.resendAfterSeconds);
      setResendAt(Date.now() + answer.resendAfterSeconds * 1000);
      setDigits("");
    } catch (caught) {
      setError(caught);
    } finally {
      setSending(false);
    }
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (confirming || !DIGITS.test(digits)) return;
    setConfirming(true);
    setError(null);
    setInvalid(null);
    try {
      const answer = await api.confirmDiscountEmail({
        email,
        verificationCode: digits,
      });
      setConfirmed(true);
      onConfirmed({ email, token: answer.discountEmailToken });
    } catch (caught) {
      if (hasErrorCode(caught, "DISCOUNT_EMAIL_CODE_INVALID")) {
        setInvalid(
          refusalText(caught.details?.messages, locale) ?? t("invalid"),
        );
        setDigits("");
        field.current?.focus();
      } else {
        setError(caught);
      }
    } finally {
      setConfirming(false);
    }
  }

  const fieldId = "checkout-discount-email-code";
  const invalidId = `${fieldId}-error`;
  return (
    <section
      aria-labelledby="checkout-discount-confirm"
      className="border-ink/8 animate-rise mt-2.5 flex flex-col gap-2 border-t pt-3"
    >
      <h3 id="checkout-discount-confirm" className="text-sm font-bold">
        {t("title")}
      </h3>
      {/* One place for what happens, there from the start, so that the
          sentence about the email is read out when it replaces the first. */}
      <p role="status" className="text-ink-muted text-[0.8125rem] leading-snug">
        {resendAt === null ? t("intro", { email }) : t("sent", { email })}
      </p>
      {resendAt === null ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={sending}
          onClick={() => void send()}
          className="min-h-10 self-start px-4 text-sm"
        >
          {t("send")}
        </Button>
      ) : (
        <form
          method="post"
          onSubmit={(event) => void confirm(event)}
          noValidate
          className="flex flex-col gap-1.5"
        >
          <label
            htmlFor={fieldId}
            className="text-ink-subtle text-xs font-bold tracking-[0.1em] uppercase"
          >
            {t("code")}
          </label>
          <div className="flex gap-2">
            <input
              id={fieldId}
              ref={field}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={6}
              value={digits}
              onChange={(event) => {
                setDigits(event.target.value.replace(/\D/g, "").slice(0, 6));
                setInvalid(null);
              }}
              aria-invalid={invalid ? true : undefined}
              aria-describedby={invalid ? invalidId : undefined}
              className={cn(compactInput, "tracking-[0.2em] tabular-nums")}
            />
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              loading={confirming || (confirmed && pending)}
              disabled={!DIGITS.test(digits)}
              className="min-h-10 shrink-0 px-4 text-sm"
            >
              {t("submit")}
            </Button>
          </div>
          {invalid && (
            <p
              id={invalidId}
              role="alert"
              className="text-sm font-semibold text-red-800"
            >
              {invalid}
            </p>
          )}
          <button
            type="button"
            onClick={() => void send()}
            disabled={sending || wait > 0}
            className="text-leaf-700 disabled:text-ink-subtle min-h-10 self-start rounded-sm text-sm font-semibold underline underline-offset-4 disabled:no-underline"
          >
            {wait > 0 ? t("sendAgainIn", { seconds: wait }) : t("sendAgain")}
          </button>
        </form>
      )}
      {onOther && (
        <button
          type="button"
          onClick={onOther}
          className="text-leaf-700 min-h-10 self-start rounded-sm text-sm font-semibold underline underline-offset-4"
        >
          {t("other")}
        </button>
      )}
      {error !== null && <ErrorAlert error={error} />}
    </section>
  );
}

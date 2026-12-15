"use client";

import { TicketPercent } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { hasErrorCode } from "@/lib/api/errors";
import type { Bill, BillDiscount, DiscountReason } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format/money";

/**
 * The compact field of the summary column (owner, 2026-10-28), a size
 * smaller than the controls of a form; the text stays 16 px on phones,
 * where a smaller one makes iOS zoom. Shared with the coins (REWARDS 8).
 */
export const compactInput =
  "border-line-strong text-ink placeholder:text-ink-subtle hover:border-ink-subtle focus-visible:border-leaf-600 disabled:bg-cloud disabled:text-ink-subtle min-h-10 min-w-0 flex-1 rounded-full border-[1.5px] bg-white/90 px-3.5 text-base transition-[border-color,box-shadow] duration-200 focus-visible:outline-offset-1 aria-invalid:border-red-600 aria-invalid:bg-red-50 sm:text-sm";

/**
 * The discount code of the checkout page (doc 9.6): a field with "Apply"
 * while no code is kept with the cart, both a size smaller than the
 * controls of a form (owner, 2026-10-28: compact, one line of the
 * summary); the code with what it saves and a "Remove" link once one is.
 * Every answer of the API is the full bill and is
 * handed up, so the page shows the discount row and the new total at once.
 * One code per order. A code that was applied and stopped applying (the
 * cart shrank below its minimum, the code ran out) is shown with its reason
 * until it is removed; the checkout refuses it anyway.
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
 */
export function DiscountCode({
  discount,
  deliverySaving = 0,
  onBill,
  apply: applyCode = (code) => api.applyDiscount(code),
  remove: removeCode = () => api.removeDiscount(),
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
  /** Why the typed code was refused (`400 DISCOUNT_NOT_APPLICABLE`). */
  const [reason, setReason] = useState<DiscountReason | null>(null);
  /** Anything else that went wrong: the network, the rate limit. */
  const [error, setError] = useState<unknown>(null);

  async function apply(event: FormEvent) {
    event.preventDefault();
    const typed = code.trim();
    if (!typed || busy) return;
    setBusy(true);
    setReason(null);
    setError(null);
    try {
      // Sent as typed; the API upper-cases it.
      onBill(await applyCode(typed));
      setCode("");
    } catch (caught) {
      if (hasErrorCode(caught, "DISCOUNT_NOT_APPLICABLE")) {
        setReason(caught.details.reason);
      } else {
        setError(caught);
      }
    } finally {
      setBusy(false);
    }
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

  if (discount) {
    const applied = discount.applied;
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
        <div className="ring-ink/6 flex items-center gap-3 rounded-xl bg-white/80 px-3 py-2.5 ring-1">
          <TicketPercent
            aria-hidden="true"
            className={cn(
              "size-5 shrink-0",
              applied ? "text-leaf-700" : "text-wheat-800",
            )}
          />
          <p className="min-w-0 flex-1 text-[0.8125rem] leading-snug">
            <span className="block text-sm font-bold">
              {t(applied ? "applied" : "notApplied", { code: discount.code })}
            </span>
            {(!applied || effect) && (
              <span
                className={cn(
                  "block",
                  applied ? "text-leaf-700" : "text-wheat-800 font-semibold",
                )}
              >
                {applied
                  ? effect
                  : t(`reason.${discount.reason ?? "not_found"}`)}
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
        {error !== null && <ErrorAlert error={error} />}
      </div>
    );
  }

  if (!open) {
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
            setReason(null);
          }}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={reason ? true : undefined}
          aria-describedby={reason ? errorId : undefined}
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
      {reason && (
        <p
          id={errorId}
          role="alert"
          className="text-sm font-semibold text-red-800"
        >
          {t(`reason.${reason}`)}
        </p>
      )}
      {error !== null && <ErrorAlert error={error} />}
    </form>
  );
}

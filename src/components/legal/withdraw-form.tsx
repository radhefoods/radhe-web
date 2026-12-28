"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Announced } from "@/components/ui/announced";
import { Button } from "@/components/ui/button";
import { TextField, controlStyles } from "@/components/ui/field";
import { checkEmail } from "@/features/auth/validation";
import {
  NO_HINTS,
  askWithdrawalHints,
  checkInput,
  hintsFor,
  type WithdrawalHints,
} from "@/features/withdrawals/check";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { useErrorText } from "@/lib/api/error-text";
import { fieldProblems, isApiError, isUnexpectedError } from "@/lib/api/errors";
import type { IsoDateTime } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format/dates";

/** The fields of the form, by the names the API knows them by. */
const FIELDS = ["name", "orderNumber", "email", "items"] as const;
type Field = (typeof FIELDS)[number];
type Problems = Partial<Record<Field, string>>;

/** The lengths the API takes (doc 31). */
const MAX = { name: 120, orderNumber: 40, email: 254, items: 2000 } as const;

/** A hint of the check: darker than a field's standing hint, and no error. */
const checkHint = "text-wheat-800 font-semibold";

/**
 * The declaration of a withdrawal from a contract (doc 31,
 * `docs/reference/backend/withdrawals.md`): name, order number, email
 * address and, if the customer likes, which goods. The button sends it to
 * the API, which keeps it with the time of its arrival and confirms the
 * receipt by email at once. There is no field for a reason, and none may
 * be asked for.
 *
 * A `201` says the same whether or not an order was found, so the page
 * says the same every time: received at this moment, and a confirmation
 * with a link to the status is on its way. Any failure says plainly that
 * the declaration was **not** received, and the form keeps every word
 * that was typed: the fields are the browser's own and are never reset.
 *
 * **The hints** (2026-12-28, `POST /v1/store/withdrawals/check`): when
 * the customer leaves the order number field, and again when they leave
 * the email field, the API is asked whether an order has this number and
 * whether the address belongs to it; never on a key. An answer that
 * finds a slip shows a line under its field, and every such line ends
 * with "You can still send your withdrawal." A hint never stops the
 * form: no button is disabled by it, the declaration is sent exactly as
 * it stands, and a check that fails (400, 429, the network) shows
 * nothing. The answer holds nothing else about an order, and the form
 * shows nothing else.
 *
 * Until 2026-12-26 the form opened the customer's email program instead;
 * the API had no route for it then.
 */
export function WithdrawForm() {
  const t = useTranslations("withdraw");
  const tErrors = useTranslations("errors");
  const errorText = useErrorText();
  const locale = useLocale() as Locale;
  const form = useRef<HTMLFormElement>(null);
  const [problems, setProblems] = useState<Problems>({});
  const [busy, setBusy] = useState(false);
  /** The moment the API received the declaration, once it has. */
  const [receivedAt, setReceivedAt] = useState<IsoDateTime | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  /** What the check said of the order number and the address, if anything. */
  const [hints, setHints] = useState<WithdrawalHints>(NO_HINTS);
  /** The fields the check was last asked about, so that nothing is asked twice. */
  const asked = useRef("");

  /** The fields of the check as they stand in the form. */
  function checkFields() {
    if (!form.current) return null;
    const data = new FormData(form.current);
    return checkInput(
      String(data.get("orderNumber") ?? ""),
      String(data.get("email") ?? ""),
    );
  }

  /**
   * The customer left the order number or the email field: ask the API
   * about what the two hold. The address goes along whenever it is one,
   * so that a corrected order number is looked at with it.
   */
  async function check() {
    const input = checkFields();
    if (input === null) return;
    const key = JSON.stringify(input);
    if (key === asked.current) return;
    asked.current = key;
    const found = await askWithdrawalHints(input, (body) =>
      api.checkWithdrawal(body),
    );
    if (found === null) {
      // Nothing is shown, and the same fields may be asked about again.
      if (asked.current === key) asked.current = "";
      return;
    }
    const shown = hintsFor(input, checkFields(), found);
    if (shown !== null) setHints(shown);
  }

  /** A field is typed in again: what was said of it does not hold any more. */
  function changed(field: "orderNumber" | "email") {
    asked.current = "";
    setHints((before) =>
      field === "orderNumber"
        ? before.orderNumber === null && before.email === null
          ? before
          : NO_HINTS
        : before.email === null
          ? before
          : { ...before, email: null },
    );
  }

  /** Shows the problems and puts the cursor into the first field with one. */
  function show(found: Problems): boolean {
    setProblems(found);
    const first = FIELDS.find((field) => found[field]);
    if (!first) return false;
    form.current
      ?.querySelector<HTMLElement>(
        `[name="${first === "items" ? "goods" : first}"]`,
      )
      ?.focus();
    return true;
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!form.current || busy) return;
    const data = new FormData(form.current);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const name = value("name");
    const orderNumber = value("orderNumber");
    const email = value("email");
    const items = value("goods");
    setFailure(null);
    if (
      show({
        ...(name === "" && { name: t("nameMissing") }),
        ...(orderNumber === "" && { orderNumber: t("orderNumberMissing") }),
        ...(checkEmail(email) !== null && { email: t("emailInvalid") }),
      })
    ) {
      return;
    }
    setBusy(true);
    try {
      const answer = await api.declareWithdrawal({
        name,
        orderNumber,
        email,
        ...(items !== "" && { items }),
        locale,
      });
      setReceivedAt(answer.receivedAt);
    } catch (caught) {
      setFailure(caught);
      // A field the API refused is marked where it stands, and takes the
      // cursor; the message above the button says what happened.
      const refused = fieldProblems(caught);
      show({
        ...(refused.name && { name: t("nameTooLong") }),
        ...(refused.orderNumber && { orderNumber: t("orderNumberTooLong") }),
        ...(refused.email && { email: t("emailInvalid") }),
        ...(refused.items && { items: t("goodsTooLong") }),
      });
    } finally {
      setBusy(false);
    }
  }

  if (receivedAt !== null) {
    return (
      // Takes the focus, so the receipt is read and the keyboard goes on
      // from it: the form it answers is gone.
      <Announced>
        <Alert tone="good">
          <p data-withdrawal-received>
            {t("received", { date: formatDateTime(receivedAt, locale) })}
          </p>
        </Alert>
      </Announced>
    );
  }

  const requestId = isApiError(failure) ? failure.requestId : null;
  const orderHint = hints.orderNumber && t(`hints.${hints.orderNumber}`);
  const emailHint = hints.email && t(`hints.${hints.email}`);

  return (
    <form
      ref={form}
      method="post"
      noValidate
      onSubmit={send}
      className="grid gap-5"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="withdraw-name"
          name="name"
          label={t("name")}
          autoComplete="name"
          maxLength={MAX.name}
          error={problems.name}
        />
        <TextField
          id="withdraw-order"
          name="orderNumber"
          label={t("orderNumber")}
          hint={
            orderHint ? (
              <span data-withdrawal-hint="orderNumber" className={checkHint}>
                {orderHint}
              </span>
            ) : (
              t("orderNumberHint")
            )
          }
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={MAX.orderNumber}
          error={problems.orderNumber}
          onChange={() => changed("orderNumber")}
          onBlur={() => void check()}
        />
      </div>
      <TextField
        id="withdraw-email"
        name="email"
        type="email"
        label={t("email")}
        autoComplete="email"
        inputMode="email"
        maxLength={MAX.email}
        error={problems.email}
        hint={
          emailHint && (
            <span data-withdrawal-hint="email" className={checkHint}>
              {emailHint}
            </span>
          )
        }
        onChange={() => changed("email")}
        onBlur={() => void check()}
      />
      {/* Always in the tree, so that a hint is read when it comes: the
          customer has left its field by then. */}
      <p role="status" className="sr-only">
        {[orderHint, emailHint].filter(Boolean).join(" ")}
      </p>
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor="withdraw-goods" className="text-sm font-semibold">
          {t("goods")}
        </label>
        <textarea
          id="withdraw-goods"
          name="goods"
          rows={3}
          maxLength={MAX.items}
          aria-invalid={problems.items ? true : undefined}
          aria-describedby={cn(
            "withdraw-goods-hint",
            problems.items && "withdraw-goods-error",
          )}
          className={`${controlStyles} py-3`}
        />
        <p id="withdraw-goods-hint" className="text-ink-muted text-sm">
          {t("goodsHint")}
        </p>
        {problems.items && (
          <p
            id="withdraw-goods-error"
            role="alert"
            className="text-sm font-semibold text-red-800"
          >
            {problems.items}
          </p>
        )}
      </div>

      {/* Always in the tree, so that its text is read when it comes. A
          failure is said at once, and in words: not received. */}
      <div role="alert" className="empty:hidden">
        {failure !== null && (
          // The look of a bad `Alert`, without a second live region.
          <div
            data-withdrawal-failed
            className="space-y-1 rounded-lg bg-red-50/90 px-4 py-3.5 text-[0.9375rem] text-red-800 shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] ring-1 ring-red-600/20"
          >
            <p className="font-bold">{t("notReceivedTitle")}</p>
            <p>{t("notReceivedText")}</p>
            <p>{errorText(failure)}</p>
            {requestId && isUnexpectedError(failure) && (
              <p className="text-sm break-all">
                {tErrors("reference", { requestId })}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-3">
        <Button
          type="submit"
          size="lg"
          loading={busy}
          className="w-full sm:w-auto sm:justify-self-start"
        >
          {t("submit")}
        </Button>
        <p className="text-ink-muted text-sm">{t("sendNote")}</p>
      </div>
    </form>
  );
}

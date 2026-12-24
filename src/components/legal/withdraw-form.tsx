"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { TextField, controlStyles } from "@/components/ui/field";
import { checkEmail } from "@/features/auth/validation";

interface Problems {
  name?: string;
  orderNumber?: string;
  email?: string;
}

/**
 * The declaration of a withdrawal, written out from four fields and handed
 * to the customer's own email program, addressed to the shop
 * (owner, 2026-12-24). The shop's API has no route that takes a
 * withdrawal, so nothing is sent from this page: the email the customer
 * sends is the declaration, and the page says so before the button is
 * pressed. Where no email program opens, the text stands on the page for
 * the customer to send from their mailbox (the button that copied it left
 * with the owner's brief of 2026-12-24, evening).
 *
 * @param to the shop's address, from the settings of the admin panel
 */
export function WithdrawForm({ to }: { to: string }) {
  const t = useTranslations("withdraw");
  const locale = useLocale();
  const form = useRef<HTMLFormElement>(null);
  const [problems, setProblems] = useState<Problems>({});
  /** The text that was handed to the email program, once it was. */
  const [sent, setSent] = useState<string | null>(null);

  /** The fields as they stand, or `null` and the problems are shown. */
  function read() {
    if (!form.current) return null;
    const data = new FormData(form.current);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const name = value("name");
    const orderNumber = value("orderNumber");
    const email = value("email");
    const found: Problems = {
      ...(name === "" && { name: t("nameMissing") }),
      ...(orderNumber === "" && { orderNumber: t("orderNumberMissing") }),
      ...(checkEmail(email) !== null && { email: t("emailInvalid") }),
    };
    setProblems(found);
    const first = (["name", "orderNumber", "email"] as const).find(
      (field) => found[field],
    );
    if (first) {
      form.current
        .querySelector<HTMLInputElement>(`[name="${first}"]`)
        ?.focus();
      return null;
    }
    const today = new Intl.DateTimeFormat(locale, {
      dateStyle: "long",
    }).format(new Date());
    const text = [
      t("statement"),
      "",
      t("lineOrder", { value: orderNumber }),
      t("lineGoods", { value: value("goods") || t("wholeOrder") }),
      t("lineName", { value: name }),
      t("lineEmail", { value: email }),
      t("lineDate", { value: today }),
    ].join("\n");
    return { subject: t("subject", { orderNumber }), text };
  }

  function send(event: FormEvent) {
    event.preventDefault();
    const withdrawal = read();
    if (!withdrawal) return;
    setSent(withdrawal.text);
    // In this tab: the email program takes the address, the page stays.
    window.open(
      `mailto:${to}?subject=${encodeURIComponent(
        withdrawal.subject,
      )}&body=${encodeURIComponent(withdrawal.text)}`,
      "_self",
    );
  }

  return (
    <form ref={form} noValidate onSubmit={send} className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="withdraw-name"
          name="name"
          label={t("name")}
          autoComplete="name"
          maxLength={120}
          error={problems.name}
        />
        <TextField
          id="withdraw-order"
          name="orderNumber"
          label={t("orderNumber")}
          hint={t("orderNumberHint")}
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={40}
          error={problems.orderNumber}
        />
      </div>
      <TextField
        id="withdraw-email"
        name="email"
        type="email"
        label={t("email")}
        autoComplete="email"
        inputMode="email"
        maxLength={254}
        error={problems.email}
      />
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor="withdraw-goods" className="text-sm font-semibold">
          {t("goods")}
        </label>
        <textarea
          id="withdraw-goods"
          name="goods"
          rows={3}
          maxLength={1000}
          aria-describedby="withdraw-goods-hint"
          className={`${controlStyles} py-3`}
        />
        <p id="withdraw-goods-hint" className="text-ink-muted text-sm">
          {t("goodsHint")}
        </p>
      </div>

      <div className="grid gap-3">
        <Button
          type="submit"
          size="lg"
          className="w-full sm:w-auto sm:justify-self-start"
        >
          {t("submit")}
        </Button>
        <p className="text-ink-muted text-sm">{t("mailNote", { email: to })}</p>
      </div>

      {/* Always in the tree, so that its text is announced when it comes. */}
      <div role="status" aria-live="polite" className="grid gap-3 empty:hidden">
        {sent !== null && (
          <>
            {/* The look of a good `Alert`, without a second live region. */}
            <p className="bg-leaf-50/85 text-leaf-700 ring-leaf-600/15 rounded-lg px-4 py-3.5 text-[0.9375rem] shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] ring-1">
              {t("opened", { email: to })}
            </p>
            <div className="grid gap-1.5">
              <p className="text-sm font-semibold">{t("textTitle")}</p>
              <p
                id="withdraw-text"
                // One tap marks the whole text, for a copy by hand.
                className="text-ink ring-ink/8 rounded-lg bg-white/70 px-4 py-3.5 text-[0.9375rem] whitespace-pre-line ring-1 select-all"
              >
                {sent}
              </p>
            </div>
          </>
        )}
      </div>
    </form>
  );
}

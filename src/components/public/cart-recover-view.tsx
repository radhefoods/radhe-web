"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Announced } from "@/components/ui/announced";
import { buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { Spinner } from "@/components/ui/spinner";
import { useCart } from "@/features/cart/cart";
import { useSession } from "@/features/session/session";
import { Link, useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api/browser";
import { hasErrorCode, isApiError } from "@/lib/api/errors";
import type { CartRecovery } from "@/lib/api/types";
import { recoveryMove, recoveryTokenOf } from "@/lib/cart/recovery";

type Step =
  | { kind: "working" }
  /** The API answered; where it leads is `recoveryMove`. */
  | { kind: "answered"; recovery: CartRecovery }
  | { kind: "invalid" }
  | { kind: "failed"; error: unknown };

/** The way on from an end of the page: the shop. */
function ToShop() {
  const t = useTranslations("cartRecover");
  return (
    <Link href="/" className={buttonStyles({ className: "self-start" })}>
      {t("toShop")}
    </Link>
  );
}

/**
 * The token leaves the address: it is not kept in the history of the
 * browser and cannot travel on in a copied link. The page stays as it is.
 */
function dropTokenFromAddress(): void {
  try {
    window.history.replaceState(null, "", window.location.pathname);
  } catch {
    // The address stays; the token is still sent nowhere else.
  }
}

/**
 * `/cart/recover?token=…`, the page behind the button "Back to my cart"
 * of a reminder email (store-api.md 35). It asks the API once what the
 * link leads to and goes on from the answer:
 *
 * - the cart of an account: to the cart when signed in, else to the
 *   sign-in and from there to the cart (the cart is in the account);
 * - the cart of a guest: its pack sizes go into the cart of the browser,
 *   only those it does not hold, and no quantity is lowered; then the cart
 *   opens, where prices and availability come from the API as always;
 * - nothing left in it: the cart;
 * - paid for meanwhile, or a link that is not valid: said in place, with
 *   a button to the shop.
 *
 * Reading changes nothing, so the page asks as it opens. The token is
 * read from the address, passed on as it came, held only in memory while
 * the call runs, and taken out of the address when the API answered. It
 * is stored nowhere and sent to nobody but the API.
 */
export function CartRecoverView() {
  const t = useTranslations("cartRecover");
  const router = useRouter();
  const session = useSession();
  const cart = useCart();
  const [step, setStep] = useState<Step>({ kind: "working" });
  const token = useRef<string | null>(null);
  const asked = useRef(false);
  const opened = useRef(false);

  const ask = useCallback(async () => {
    const held = token.current;
    if (held === null) {
      setStep({ kind: "invalid" });
      return;
    }
    setStep({ kind: "working" });
    try {
      const { recovery } = await api.getCartRecovery(held);
      token.current = null;
      dropTokenFromAddress();
      setStep({ kind: "answered", recovery });
    } catch (caught) {
      // Not genuine, too old, cut short on its way: the API says 404 (or
      // refuses the shape). Nothing else is to be learned from the token.
      if (
        hasErrorCode(caught, "CART_RECOVERY_LINK_INVALID") ||
        hasErrorCode(caught, "VALIDATION_FAILED") ||
        (isApiError(caught) && caught.status === 404)
      ) {
        token.current = null;
        dropTokenFromAddress();
        setStep({ kind: "invalid" });
      } else {
        // No answer (network, too many calls): the link may be fine. The
        // address stays, so that loading the page again asks again.
        setStep({ kind: "failed", error: caught });
      }
    }
  }, []);

  // Once per opening of the page, also where React runs effects twice.
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    token.current = recoveryTokenOf(window.location.search);
    void ask();
  }, [ask]);

  // The answer says where to go; who is here and what the cart holds say
  // how. Done once, when both are known.
  const who = session.status;
  const move = useMemo(
    () =>
      step.kind === "answered" ? recoveryMove(step.recovery, who, cart) : null,
    [step, who, cart],
  );
  useEffect(() => {
    if (move === null || opened.current) return;
    if (move.kind === "wait" || move.kind === "ordered") return;
    opened.current = true;
    if (move.kind === "signIn") {
      router.replace({ pathname: "/sign-in", query: { returnTo: "/cart" } });
      return;
    }
    // The pack sizes the cart does not hold; what it holds stays as it is.
    for (const item of move.add) cart.setQuantity(item.variantId, item.quantity);
    router.replace("/cart");
  }, [move, cart, router]);

  if (move?.kind === "ordered") {
    return (
      <Announced className="flex flex-col gap-4">
        <Alert tone="good" title={t("orderedTitle")}>
          {t("orderedText")}
        </Alert>
        <ToShop />
      </Announced>
    );
  }

  if (step.kind === "invalid") {
    return (
      <Announced className="flex flex-col gap-4">
        <Alert tone="warn" title={t("invalidTitle")}>
          {t("invalidText")}
        </Alert>
        <ToShop />
      </Announced>
    );
  }

  if (step.kind === "failed") {
    return (
      <div className="flex flex-col gap-4">
        <ErrorAlert error={step.error} onRetry={() => void ask()} />
        <ToShop />
      </div>
    );
  }

  return (
    <p role="status" className="text-ink-muted flex items-center gap-3 text-lg">
      <Spinner className="text-leaf-600 size-5 shrink-0" />
      {t("working")}
    </p>
  );
}

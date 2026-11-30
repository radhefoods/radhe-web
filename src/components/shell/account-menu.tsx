"use client";

import { User } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { useSession } from "@/features/session/session";
import type { Customer } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { initialsOf } from "@/lib/format/initials";
import { iconControl } from "./icon-control";
import { PageDim } from "./page-dim";
import { usePopover } from "./use-popover";

type Panel = typeof import("./account-menu-panel").AccountMenuPanel;

let loading: Promise<Panel> | null = null;
/** Fetches the panel once; every later call answers the same promise. */
function loadPanel(): Promise<Panel> {
  loading ??= import("./account-menu-panel").then(
    (module) => module.AccountMenuPanel,
  );
  // A failed download (connection lost) may be tried again with the next press.
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

/** A small green dot on the account icon while a customer is signed in. */
export function AccountDot({ className }: { className?: string }) {
  const session = useSession();
  if (session.status !== "customer") return null;
  return (
    <span
      aria-hidden="true"
      data-account-dot=""
      className={cn(
        "bg-leaf-600 absolute -top-0.5 -right-1 size-2.5 rounded-full ring-2 ring-white",
        className,
      )}
    />
  );
}

/** The round badge that stands for a customer: the initials on leaf. */
export function Avatar({
  customer,
  size = "sm",
}: {
  customer: Pick<Customer, "firstName" | "lastName" | "email">;
  /** 32 px in the header, 46 px in a panel, 64 px beside a greeting. */
  size?: "sm" | "lg" | "xl";
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "from-leaf-400 to-leaf-700 grid shrink-0 place-items-center rounded-full bg-linear-140 font-bold tracking-[0.02em] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.4)]",
        size === "xl"
          ? "size-16 text-[1.4375rem]"
          : size === "lg"
            ? "size-[2.875rem] text-[0.9375rem]"
            : "size-8 text-xs",
      )}
    >
      {initialsOf(customer)}
    </span>
  );
}

/**
 * The account in the header (owner, 2026-11-30: header "Frosted Bar"): the
 * initials of the customer on a leaf badge, or the plain icon for a
 * visitor. A press opens a panel under it: for a customer the name, the
 * ways into the account and "Sign out"; for a visitor "Sign in" and
 * "Create an account". The panel's code is fetched with the first touch,
 * not with every page.
 */
export function AccountMenu({ className }: { className?: string }) {
  const t = useTranslations("nav");
  const session = useSession();
  const { open, close, toggle, root, button } = usePopover();
  const [Panel, setPanel] = useState<Panel | null>(null);
  const panelId = useId();
  const customer = session.status === "customer" ? session.customer : null;

  const warmUp = () => void loadPanel().catch(() => {});
  const press = () => {
    toggle();
    loadPanel()
      .then((panel) => setPanel(() => panel))
      .catch(close);
  };

  return (
    <div ref={root} className={cn("relative", className)}>
      <button
        ref={button}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open && Panel ? panelId : undefined}
        // A visitor's label is the one word: "Sign in" stays the name of
        // the one button that signs in.
        aria-label={
          customer?.firstName?.trim()
            ? t("accountOf", { name: customer.firstName.trim() })
            : t("account")
        }
        onPointerEnter={warmUp}
        onFocus={warmUp}
        onClick={press}
        className={iconControl}
      >
        {customer ? (
          <Avatar customer={customer} />
        ) : (
          <User aria-hidden="true" className="size-[1.375rem]" />
        )}
      </button>
      {open && Panel && (
        <>
          <div
            id={panelId}
            role="group"
            aria-label={t("account")}
            className="glass-pop animate-pop-in absolute top-[calc(100%+0.75rem)] right-0 z-50 w-80 max-w-[calc(100vw-2rem)] origin-top-right rounded-[1.625rem] p-[1.125rem] text-left text-[0.90625rem]"
          >
            <Panel customer={customer} onNavigate={close} />
          </div>
          <PageDim />
        </>
      )}
    </div>
  );
}

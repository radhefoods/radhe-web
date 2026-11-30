"use client";

import {
  ChevronRight,
  Coins,
  Gift,
  Heart,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Package,
  User,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { Spinner } from "@/components/ui/spinner";
import { useOverview } from "@/features/account/overview";
import { useSignOut } from "@/features/session/sign-out";
import { useWishlist } from "@/features/wishlist/wishlist";
import { Link } from "@/i18n/navigation";
import type { Customer } from "@/lib/api/types";
import { Avatar } from "./account-menu";

type Href = ComponentProps<typeof Link>["href"];

const row =
  "hover:bg-ink/6 flex min-h-[2.625rem] w-full items-center gap-3 rounded-sm px-2.5 font-medium transition-colors duration-150";

/** A way into the account: an icon, a name and, quietly, a figure. */
function Entry({
  href,
  icon: Icon,
  label,
  meta,
  onNavigate,
}: {
  href: Href;
  icon: LucideIcon;
  label: string;
  meta?: ReactNode;
  onNavigate: () => void;
}) {
  return (
    <li>
      <Link href={href} onClick={onNavigate} className={row}>
        <Icon
          aria-hidden="true"
          className="text-leaf-600 size-[1.1875rem] shrink-0"
        />
        <span className="min-w-0 flex-1">{label}</span>
        {meta && (
          <span className="text-ink-muted text-[0.78125rem] font-semibold tabular-nums">
            {meta}
          </span>
        )}
      </Link>
    </li>
  );
}

/** The panel of a signed-in customer. */
function Signed({
  customer,
  onNavigate,
}: {
  customer: Customer;
  onNavigate: () => void;
}) {
  const t = useTranslations("nav");
  // The same answer the account pages show: asked when the panel opens.
  const overview = useOverview().data;
  const wishlist = useWishlist();
  const { signOut, busy, error } = useSignOut();
  const name = [customer.firstName, customer.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
  const openOrders = overview?.counts.openOrders ?? 0;
  const rewards = overview?.rewards;

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        <Avatar customer={customer} size="lg" />
        <p className="grid min-w-0 leading-snug">
          {name && (
            <span className="truncate text-base font-bold tracking-[-0.01em]">
              {name}
            </span>
          )}
          <span className="text-ink-muted truncate text-[0.8125rem]">
            {customer.email}
          </span>
        </p>
      </div>

      {/* The coins while the program is on (REWARDS 8). */}
      {rewards?.enabled && (
        <Link
          href="/account/coins"
          onClick={onNavigate}
          className="from-wheat-400/55 to-leaf-300/30 flex items-center gap-[0.6875rem] rounded-md bg-linear-120 px-3 py-[0.6875rem] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.7)]"
        >
          <Coins aria-hidden="true" className="size-[1.375rem] shrink-0" />
          <span className="grid flex-1 leading-tight">
            <span className="font-bold">
              {t("menu.coins", { count: rewards.available })}
            </span>
            <span className="text-ink-muted text-[0.78125rem]">
              {t("menu.coinsHint")}
            </span>
          </span>
          <ChevronRight aria-hidden="true" className="size-[1.0625rem]" />
        </Link>
      )}

      <ul className="grid gap-px">
        <Entry
          href="/account"
          icon={LayoutDashboard}
          label={t("menu.overview")}
          onNavigate={onNavigate}
        />
        <Entry
          href="/account/orders"
          icon={Package}
          label={t("menu.orders")}
          meta={
            openOrders > 0 ? t("menu.ordersOpen", { count: openOrders }) : null
          }
          onNavigate={onNavigate}
        />
        <Entry
          href="/account/addresses"
          icon={MapPin}
          label={t("menu.addresses")}
          onNavigate={onNavigate}
        />
        <Entry
          href="/wishlist"
          icon={Heart}
          label={t("wishlist")}
          meta={wishlist.ready && wishlist.count > 0 ? wishlist.count : null}
          onNavigate={onNavigate}
        />
        <Entry
          href="/account/referrals"
          icon={Gift}
          label={t("menu.referrals")}
          onNavigate={onNavigate}
        />
        <Entry
          href="/account/profile"
          icon={User}
          label={t("menu.profile")}
          onNavigate={onNavigate}
        />
      </ul>

      <div className="border-ink/9 border-t pt-1">
        <button
          type="button"
          disabled={busy}
          aria-busy={busy || undefined}
          onClick={() => void signOut()}
          className={`${row} min-h-11 font-semibold text-red-800`}
        >
          {busy ? (
            <Spinner className="size-[1.1875rem]" />
          ) : (
            <LogOut aria-hidden="true" className="size-[1.1875rem] shrink-0" />
          )}
          {t("menu.signOut")}
        </button>
        {error !== null && <ErrorAlert error={error} />}
      </div>
    </div>
  );
}

/** The panel of a visitor: the two ways in, and what an account is for. */
function Guest({ onNavigate }: { onNavigate: () => void }) {
  const t = useTranslations("nav");
  const benefit = "flex items-center gap-2.5";
  const icon = "text-leaf-600 size-[1.0625rem] shrink-0";
  return (
    <div className="grid gap-2.5">
      <p className="text-[1.0625rem] font-bold tracking-[-0.01em]">
        {t("menu.welcome")}
      </p>
      <p className="text-ink-muted -mt-1.5">{t("menu.welcomeText")}</p>
      <Link
        href="/sign-in"
        onClick={onNavigate}
        className={buttonStyles({ size: "sm" })}
      >
        <LogIn aria-hidden="true" className="size-[1.125rem]" />
        {t("signIn")}
      </Link>
      <Link
        href="/sign-up"
        onClick={onNavigate}
        className={buttonStyles({ variant: "secondary", size: "sm" })}
      >
        {t("menu.createAccount")}
      </Link>
      <ul className="border-ink/9 text-ink-muted mt-1 grid gap-2 border-t pt-3 text-[0.84375rem]">
        <li className={benefit}>
          <Package aria-hidden="true" className={icon} />
          {t("menu.benefitOrders")}
        </li>
        <li className={benefit}>
          <Heart aria-hidden="true" className={icon} />
          {t("menu.benefitWishlist")}
        </li>
        <li className={benefit}>
          <MapPin aria-hidden="true" className={icon} />
          {t("menu.benefitAddresses")}
        </li>
      </ul>
    </div>
  );
}

/**
 * What hangs under the account of the header: for a customer the name,
 * the coins while the program is on, the ways into the account with the
 * open orders and the saved products beside them, and "Sign out"; for a
 * visitor "Sign in", "Create an account" and what an account is for.
 * Navigation only: every figure is one the account pages show too.
 */
export function AccountMenuPanel({
  customer,
  onNavigate,
}: {
  customer: Customer | null;
  onNavigate: () => void;
}) {
  return customer ? (
    <Signed customer={customer} onNavigate={onNavigate} />
  ) : (
    <Guest onNavigate={onNavigate} />
  );
}

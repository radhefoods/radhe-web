import { PackageCheck, ShieldCheck, Truck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { Category } from "@/lib/api/types";
import { formatMoney } from "@/lib/format/money";
import { formatWeight } from "@/lib/format/weight";
import { AccountMenu } from "./account-menu";
import { AnnouncementBar } from "./announcement-bar";
import { CartMenu } from "./cart-menu";
import { CategoryNav } from "./category-nav";
import { HeaderBar } from "./header-bar";
import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";
import { MobileMenu } from "./mobile-menu";
import { SearchForm } from "./search-form";
import { WishlistLink } from "./wishlist-link";

/**
 * The top of every page of the shop and of the checkout (owner,
 * 2026-11-30: "Frosted Bar", design 01 of the Glass System Lab, and one
 * header for the checkout too). Above it a band with the promises of the
 * shop, which a customer can fold away (wide screens only). Then one bar
 * of frosted glass in two rows that stays at the top of the window: the
 * logo, the search in the middle, the language as two words, and the
 * tools (the wishlist heart with its count, the account, the cart; owner,
 * 2026-10-19: in this order); under a hairline the category bar, the
 * groups from the left with "All categories" as their last, each opening a
 * menu that drops flush out of the bar (owner, 2026-11-11), and at the
 * right the free-delivery promise where there is room for it. Once the
 * page is scrolled the glass turns milkier and the first row draws
 * together.
 *
 * On phones the search moves under the logo, the same groups sit behind
 * the menu button, and the tab bar at the bottom does the everyday
 * navigation; the header then scrolls away with the page.
 *
 * Where the shop prices delivery by the box (2026-11-20), the promise of
 * free delivery says so: "from … per box (up to … kg)".
 */
export async function Header({
  locale,
  categories,
  freeFrom,
  boxCapacity = null,
}: {
  locale: Locale;
  categories: Category[];
  /** The order value from which delivery is free, or null when unknown. */
  freeFrom: number | null;
  /** Under the box rules: the grams of goods one box holds; else null. */
  boxCapacity?: number | null;
}) {
  const [t, tHome] = await Promise.all([
    getTranslations("nav"),
    getTranslations("home"),
  ]);
  const promiseIcon = "size-[0.9375rem] shrink-0";
  const freeDelivery =
    freeFrom === null
      ? null
      : boxCapacity !== null
        ? tHome("trustFreeBox", {
            amount: formatMoney(freeFrom, locale),
            weight: formatWeight(boxCapacity, locale),
          })
        : tHome("trustFree", { amount: formatMoney(freeFrom, locale) });

  return (
    <>
      {/* A named region: every part of the page belongs to a landmark. */}
      <AnnouncementBar
        label={t("announcements")}
        hideLabel={t("hideAnnouncements")}
      >
        {freeDelivery && (
          <li>
            <Truck aria-hidden="true" className={promiseIcon} />
            {freeDelivery}
          </li>
        )}
        <li>
          <PackageCheck aria-hidden="true" className={promiseIcon} />
          {tHome("trustDelivery")}
        </li>
        <li>
          <ShieldCheck aria-hidden="true" className={promiseIcon} />
          {tHome("trustPay")}
        </li>
      </AnnouncementBar>

      <HeaderBar>
        <div className="ease-glass container-page flex flex-wrap items-center gap-x-2 gap-y-3 py-3 transition-[height] duration-300 lg:h-19 lg:flex-nowrap lg:gap-x-[1.375rem] lg:py-0 lg:group-data-scrolled/header:h-16">
          <Link
            href="/"
            aria-label={t("logoHome")}
            className="mr-auto shrink-0 rounded-sm lg:mr-0"
          >
            <Logo className="h-11" />
          </Link>

          <SearchForm
            id="header-search"
            categories={categories}
            className="order-last w-full lg:order-none lg:mx-auto lg:w-auto lg:max-w-[42.5rem] lg:flex-1"
          />

          {/* The right end: language, wishlist, account, cart; the menu
              button on screens without the category bar. */}
          <div className="flex items-center gap-0.5">
            <LocaleSwitcher look="toggle" className="mr-1" />
            <WishlistLink />
            <AccountMenu className="hidden md:block" />
            <CartMenu className="hidden md:block" />
            <MobileMenu categories={categories} />
          </div>
        </div>

        {categories.length > 0 && (
          <CategoryNav
            categories={categories}
            className="border-ink/7 hidden border-t lg:block"
            end={
              freeDelivery && (
                <p className="text-ink-muted hidden items-center gap-[0.4375rem] text-[0.8125rem] font-semibold whitespace-nowrap min-[90rem]:flex">
                  <Truck
                    aria-hidden="true"
                    className="text-leaf-600 size-4 shrink-0"
                  />
                  {freeDelivery}
                </p>
              )
            }
          />
        )}
      </HeaderBar>
    </>
  );
}

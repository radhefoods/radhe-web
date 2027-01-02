"use client";

import { Heart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AccountHeading } from "@/components/account/account-heading";
import { AccountFrame } from "@/components/account/account-shell";
import { EmptyNote } from "@/components/account/account-ui";
import { ProductCard } from "@/components/catalogue/product-card";
import { ProductGrid } from "@/components/catalogue/product-grid";
import { Button, buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { useWishlist, useWishlistProducts } from "@/features/wishlist/wishlist";
import {
  useNamedWishlist,
  useStoreWishlist,
  useWishlists,
  useWishlistsRefresh,
} from "@/features/wishlist/wishlists";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/browser";
import type { Id, Wishlist, WishlistSummary } from "@/lib/api/types";
import { productTitle } from "@/lib/format/product-name";
import { WishlistItemActions } from "./wishlist-item-actions";
import { WishlistLists } from "./wishlist-lists";

/* The cards of a visitor's page count their columns by the window, as the
   catalogue does. A customer's lists stand in the frame of the account,
   beside its sidebar: there the columns follow the room of the page's
   column. */
const windowGrid =
  "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";
const columnGrid =
  "grid grid-cols-2 gap-3 sm:gap-4 @[40rem]:grid-cols-3 @[52rem]:grid-cols-4 @[62rem]:grid-cols-5";

function WishlistSkeleton({ className = windowGrid }: { className?: string }) {
  return (
    <div className={className} aria-hidden="true">
      {[0, 1, 2, 3].map((card) => (
        <Skeleton key={card} className="aspect-[4/5] rounded-xl" />
      ))}
    </div>
  );
}

/**
 * A list without a product. A visitor reads it on a pane of glass; in the
 * account it is a line between hairlines, as every empty list there
 * (`inAccount`).
 */
function Empty({ inAccount = false }: { inAccount?: boolean }) {
  const t = useTranslations("wishlist");
  if (inAccount) {
    return (
      <EmptyNote
        title={t("emptyTitle")}
        action={
          <Link href="/products" className={buttonStyles({ size: "sm" })}>
            {t("emptyCta")}
          </Link>
        }
      >
        {t("emptyText")}
      </EmptyNote>
    );
  }
  return (
    <div className="glass flex flex-col items-center gap-4 rounded-3xl px-6 py-16 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-red-50 text-red-600">
        <Heart aria-hidden="true" className="size-7" />
      </span>
      <h2 className="font-display text-ink text-xl">{t("emptyTitle")}</h2>
      <p className="text-ink-muted max-w-md">{t("emptyText")}</p>
      <Link href="/products" className={buttonStyles()}>
        {t("emptyCta")}
      </Link>
    </div>
  );
}

/** "Remove all" with a second tap to confirm. */
function ClearAll({
  count,
  onClear,
  inAccount = false,
}: {
  count: number;
  onClear: () => void;
  /** In the account the confirming button is an outline, not a pane of glass. */
  inAccount?: boolean;
}) {
  const t = useTranslations("wishlist");
  const [confirming, setConfirming] = useState(false);
  if (confirming) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">
          {t("clearConfirm", { count })}
        </span>
        <Button
          variant={inAccount ? "outline-danger" : "danger"}
          size="sm"
          onClick={() => {
            onClear();
            setConfirming(false);
          }}
        >
          {t("clearYes")}
        </Button>
        <Button variant="quiet" size="sm" onClick={() => setConfirming(false)}>
          {t("clearNo")}
        </Button>
      </div>
    );
  }
  return (
    <Button variant="quiet" size="sm" onClick={() => setConfirming(true)}>
      {t("clear")}
    </Button>
  );
}

/**
 * The wishlist page of a visitor (doc 16): the list the API rendered from
 * the browser's copy, and a line that says signing in keeps it on every
 * device.
 */
function GuestWishlist() {
  const t = useTranslations("wishlist");
  const { has, clear } = useWishlist();
  const { wishlist, loading, error, refetch } = useWishlistProducts();

  if (error && !wishlist) {
    return (
      <ErrorAlert error={error} title={t("loadError")} onRetry={refetch} />
    );
  }
  if (loading || !wishlist) return <WishlistSkeleton />;
  // What was just taken off the list disappears at once.
  const items = wishlist.items.filter((item) => has(item.productId));
  if (items.length === 0) return <Empty />;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-ink-muted font-semibold">
          {t("count", { count: items.length })}
        </p>
        <ClearAll count={items.length} onClear={clear} />
      </div>
      <p className="glass rounded-xl px-4 py-3 text-[0.9375rem]">
        {t("guestHint")}{" "}
        <Link
          href={{ pathname: "/sign-in", query: { returnTo: "/wishlist" } }}
          className="text-leaf-700 tap-pad rounded-xs font-semibold underline underline-offset-4"
        >
          {t("guestSignIn")}
        </Link>
      </p>
      <ProductGrid
        products={items.map((item) => item.product)}
        headingLevel="h2"
        wide
      />
    </div>
  );
}

/**
 * The products of one list as the cards of the catalogue, each shown as
 * the pack size it was saved from, with "Move to …", "Copy to …" and, on
 * a named list, "Remove" under it (doc 16.2). An API without named lists
 * has no list to name (`list` is `null`): then the cards stand alone.
 */
function ListProducts({
  list,
  lists,
  wishlist,
}: {
  list: WishlistSummary | null;
  lists: WishlistSummary[];
  wishlist: Wishlist;
}) {
  const { has } = useWishlist();
  // On the default list, what the heart just took off disappears at once.
  const items = list?.isDefault
    ? wishlist.items.filter((item) => has(item.productId))
    : wishlist.items;
  if (items.length === 0) return <Empty inAccount />;
  return (
    <ul className={columnGrid}>
      {items.map((item, index) => (
        <li key={item.productId} className="flex flex-col">
          <ProductCard
            product={item.product}
            headingLevel="h2"
            priority={index < 4}
          />
          {list && (
            <WishlistItemActions
              list={list}
              lists={lists}
              productId={item.productId}
              name={productTitle(item.product.name, item.product.packSize)}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * The wishlist page of a customer (doc 16.2), a page of the account
 * (owner, 2026-12-25: design A01): the chosen list named as the title, the
 * lists to choose from as pills, one line with the count of the list and
 * what can be done with it ("Remove all" with a second tap), and its
 * products. The default list is the one the heart and the header count
 * stand for; an API without named lists shows that one list alone.
 */
function CustomerWishlist() {
  const t = useTranslations("wishlist");
  const tAccount = useTranslations("account");
  const { clear } = useWishlist();
  const listsQuery = useWishlists();
  const [chosen, setChosen] = useState<Id | null>(null);
  const stored = useWishlistProducts();
  const named = useNamedWishlist(chosen);
  const store = useStoreWishlist();
  const refresh = useWishlistsRefresh();
  const [clearError, setClearError] = useState<unknown>(null);

  const lists = listsQuery.data ?? [];
  const current =
    (chosen ? lists.find((list) => list.id === chosen) : null) ??
    lists.find((list) => list.isDefault) ??
    null;
  const onDefault = current === null || current.isDefault;
  const wishlist = onDefault ? stored.wishlist : (named.data ?? null);
  const loading = onDefault ? stored.loading : named.isPending;
  const error = onDefault ? stored.error : named.error;
  const count = wishlist?.items.length ?? 0;

  const shown = !(error && !wishlist) && !loading && wishlist !== null;
  // The count of the list and "Remove all", once the list is there.
  const counted = shown && count > 0 && (
    <p className="text-ink-muted">{t("count", { count })}</p>
  );
  const clearAll = shown && count > 0 && (
    <ClearAll
      inAccount
      count={count}
      onClear={() => {
        if (onDefault) {
          clear();
          refresh();
          return;
        }
        setClearError(null);
        void api
          .clearWishlistById(current.id)
          .then((emptied) => {
            store(emptied);
            refresh();
          })
          .catch((caught: unknown) => {
            setClearError(caught);
            void named.refetch();
          });
      }}
    />
  );

  return (
    <div className="grid gap-5">
      <AccountHeading
        title={current?.name ?? t("title")}
        section={tAccount("nav.wishlist")}
      />
      {lists.length > 0 && current ? (
        <WishlistLists
          lists={lists}
          current={current}
          onChoose={setChosen}
          count={counted}
          more={clearAll}
        />
      ) : (
        counted && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            {counted}
            {clearAll}
          </div>
        )
      )}
      {listsQuery.error && lists.length === 0 && (
        <ErrorAlert error={listsQuery.error} title={t("loadError")} />
      )}

      {clearError !== null && <ErrorAlert error={clearError} />}
      {error && !wishlist ? (
        <ErrorAlert
          error={error}
          title={t("loadError")}
          onRetry={() => (onDefault ? stored.refetch() : void named.refetch())}
        />
      ) : loading || !wishlist ? (
        <WishlistSkeleton className={columnGrid} />
      ) : (
        <ListProducts list={current} lists={lists} wishlist={wishlist} />
      )}
    </div>
  );
}

/**
 * The wishlist page: a visitor's list on a page of the shop, or a
 * customer's lists in the frame of the account, with its sidebar (owner,
 * 2026-12-25: design A01).
 */
export function WishlistView() {
  const t = useTranslations("wishlist");
  const { mode, ready } = useWishlist();
  if (mode === "guest") {
    return (
      <div className="container-page flex flex-col gap-5 py-6 sm:py-8">
        <h1 className="font-display text-ink text-3xl sm:text-4xl">
          {t("title")}
        </h1>
        {ready ? <GuestWishlist /> : <WishlistSkeleton />}
      </div>
    );
  }
  return (
    <AccountFrame>
      <CustomerWishlist />
    </AccountFrame>
  );
}

"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ErrorAlert } from "@/components/ui/error-alert";
import { RewardsRules } from "@/components/rewards/rewards-rules";
import { useMyRewards } from "@/features/account/rewards";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import type { RewardTransaction } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format/dates";
import { AccountHeading } from "./account-heading";
import { row, rows, RowsSkeleton, Section, textLink } from "./account-ui";

export const REWARD_HISTORY_QUERY_KEY = [
  "account",
  "rewards",
  "history",
] as const;

const PAGE = 20;

/** The history, by pages of twenty, newest first (REWARDS 5). */
function useRewardHistory() {
  return useInfiniteQuery({
    queryKey: REWARD_HISTORY_QUERY_KEY,
    queryFn: ({ pageParam }) =>
      api.listRewardTransactions({ page: pageParam, limit: PAGE }),
    initialPageParam: 1,
    getNextPageParam: (page) =>
      page.page < page.totalPages ? page.page + 1 : undefined,
    staleTime: 0,
  });
}

const INTL_LOCALE: Record<Locale, string> = { en: "en-GB", de: "de-DE" };

/** "+100" / "−56", in the language's digits. */
function signed(coins: number, locale: Locale): string {
  const number = new Intl.NumberFormat(INTL_LOCALE[locale]).format(
    Math.abs(coins),
  );
  return coins < 0 ? `−${number}` : `+${number}`;
}

/** One movement: what it was, when, and the coins with their sign. */
function HistoryRow({ row: movement }: { row: RewardTransaction }) {
  const t = useTranslations("rewards");
  const locale = useLocale() as Locale;
  const label = t(`type.${movement.type}`, {
    orderNumber: movement.orderNumber ?? "",
  });
  return (
    <li className={cn(row, "justify-between")}>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p className="font-bold">
          {movement.orderNumber ? (
            <Link
              href={{
                pathname: "/account/orders/[orderNumber]",
                params: { orderNumber: movement.orderNumber },
              }}
              className={cn(textLink, "font-bold")}
            >
              {label}
            </Link>
          ) : (
            label
          )}
        </p>
        <p className="text-ink-muted flex flex-wrap items-center gap-2 text-sm">
          {formatDate(movement.at, locale)}
          {movement.state === "reserved" && (
            <Chip tone="wheat">{t("held")}</Chip>
          )}
        </p>
      </div>
      <p
        className={cn(
          "shrink-0 whitespace-nowrap tabular-nums",
          movement.coins > 0
            ? "text-leaf-700 font-bold"
            : "text-ink font-semibold",
        )}
      >
        {signed(movement.coins, locale)}
      </p>
    </li>
  );
}

/**
 * The coins page of the account (REWARDS 8): the balance large with what
 * was earned and redeemed in all, the expiry date when set, the rules in
 * words from the program, and the history with a label per movement.
 * Everything comes from `GET /v1/store/me/rewards` and the history route;
 * nothing is computed here.
 *
 * Nothing stands in a box (owner, 2026-12-25: design A01): the balance is
 * a large figure with its two sums beside their names, the rules are two
 * lists, the history is rows between hairlines. With room (56.25 rem of
 * the page's column) the balance stands left of the rules and the history
 * runs under both.
 */
export function RewardsView() {
  const t = useTranslations("rewards");
  const tAccount = useTranslations("account");
  const locale = useLocale() as Locale;
  const query = useMyRewards();
  const history = useRewardHistory();
  const mine = query.data;
  const movements = history.data?.pages.flatMap((page) => page.items) ?? [];
  const sum = "flex items-baseline justify-between gap-4";
  const sumLabel = "text-ink-muted";
  const sumValue = "text-ink text-right font-semibold tabular-nums";

  return (
    <div className="grid gap-5">
      <AccountHeading
        title={t("title")}
        section={tAccount("nav.coins")}
        intro={t("intro")}
      />

      {query.error && !mine ? (
        <ErrorAlert
          error={query.error}
          title={t("loadError")}
          onRetry={() => void query.refetch()}
        />
      ) : !mine ? (
        <RowsSkeleton className="h-24" />
      ) : (
        <div className="grid gap-7 @[56.25rem]:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.6fr)] @[56.25rem]:gap-x-12">
          <section
            aria-labelledby="rewards-balance"
            className="grid max-w-[30rem] min-w-0 content-start gap-3"
          >
            <div>
              <h2 id="rewards-balance" className="text-ink-muted">
                {t("balance")}
              </h2>
              {/* The figure and its word stand side by side without a
                  blank between them; the gap is drawn, not typed. */}
              <p className="flex flex-wrap items-baseline gap-x-2">
                <b className="text-ink text-[3rem] leading-[1.05] font-bold tracking-[-0.035em] tabular-nums">
                  {new Intl.NumberFormat(INTL_LOCALE[locale]).format(
                    mine.account.available,
                  )}
                </b>
                <span>{t("balanceUnit")}</span>
              </p>
            </div>
            <dl className="grid gap-1.5">
              <div className={sum}>
                <dt className={sumLabel}>{t("earnedTotal")}</dt>
                <dd className={sumValue}>{mine.account.earnedTotal}</dd>
              </div>
              <div className={sum}>
                <dt className={sumLabel}>{t("redeemedTotal")}</dt>
                <dd className={sumValue}>{mine.account.redeemedTotal}</dd>
              </div>
              {mine.account.reserved > 0 && (
                <div className={sum}>
                  <dt className={sumLabel}>{t("reserved")}</dt>
                  <dd className={sumValue}>{mine.account.reserved}</dd>
                </div>
              )}
            </dl>

            <div className="text-ink-muted grid gap-1.5 empty:hidden">
              {!mine.program.enabled && (
                <p className="text-wheat-800 font-semibold">{t("paused")}</p>
              )}
              {mine.account.expiresAt && (
                <p className="text-wheat-800 font-semibold">
                  {t("expires", {
                    date: formatDate(mine.account.expiresAt, locale),
                  })}
                </p>
              )}
              {mine.account.balance < 0 && (
                <p>{t("negative", { coins: -mine.account.balance })}</p>
              )}
              {mine.program.enabled &&
                mine.reason === "below_min_coins" &&
                mine.program.redemption?.minCoins && (
                  <p>
                    {t("minCoinsHint", {
                      coins: mine.program.redemption.minCoins,
                    })}
                  </p>
                )}
              {mine.canRedeem && <p>{t("redeemHint")}</p>}
            </div>
          </section>

          {mine.program.enabled && (
            <Section title={t("rulesTitle")} titleId="rewards-rules">
              {/* The public "How it works" page shows the same rules as
                  two panes of glass; here they stand on the page. */}
              <RewardsRules program={mine.program} look="plain" />
            </Section>
          )}

          <Section
            title={t("historyTitle")}
            titleId="rewards-history"
            className="@[56.25rem]:col-span-2"
          >
            {history.error && movements.length === 0 ? (
              <ErrorAlert
                error={history.error}
                title={t("loadError")}
                onRetry={() => void history.refetch()}
              />
            ) : history.isPending ? (
              <RowsSkeleton count={2} />
            ) : movements.length === 0 ? (
              <p className="text-ink-muted">{t("historyEmpty")}</p>
            ) : (
              <>
                <ul className={rows}>
                  {movements.map((movement) => (
                    <HistoryRow key={movement.id} row={movement} />
                  ))}
                </ul>
                {history.isFetchNextPageError && (
                  <ErrorAlert error={history.error} />
                )}
                {history.hasNextPage && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="justify-self-center"
                    loading={history.isFetchingNextPage}
                    onClick={() => void history.fetchNextPage()}
                  >
                    {t("loadMore")}
                  </Button>
                )}
              </>
            )}
          </Section>
        </div>
      )}
    </div>
  );
}

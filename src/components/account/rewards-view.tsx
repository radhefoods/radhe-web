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
import type {
  RewardsCredit,
  RewardTransaction,
  RewardTransactionType,
} from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format/dates";
import { formatMoney } from "@/lib/format/money";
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

/**
 * What gave or took coins, in words: "Order RF-1084", "Welcome coins";
 * a link to the order when one is named. Coins without a `type` are the
 * ones from before 2026-12-30, which the API answers as one entry.
 */
function CoinsLabel({
  type,
  orderNumber,
}: {
  type: RewardTransactionType | null | undefined;
  orderNumber: string | null | undefined;
}) {
  const t = useTranslations("rewards");
  const label = type
    ? t(`type.${type}`, { orderNumber: orderNumber ?? "" })
    : t("creditEarlier");
  return (
    <p className="font-bold">
      {orderNumber ? (
        <Link
          href={{
            pathname: "/account/orders/[orderNumber]",
            params: { orderNumber },
          }}
          className={cn(textLink, "font-bold")}
        >
          {label}
        </Link>
      ) : (
        label
      )}
    </p>
  );
}

/**
 * The dates of coins that were credited, as the API names them: "Pending"
 * with the day they can be redeemed while they cannot be yet, and the day
 * they expire; nothing for coins that could be redeemed at once and never
 * expire.
 */
function CoinsDates({
  pending,
  availableAt,
  expiresAt,
}: {
  pending: boolean;
  availableAt: string | null | undefined;
  expiresAt: string | null | undefined;
}) {
  const t = useTranslations("rewards");
  const locale = useLocale() as Locale;
  return (
    <>
      {pending && <Chip tone="wheat">{t("pendingChip")}</Chip>}
      {pending && availableAt && (
        <span>
          {t("redeemableFrom", { date: formatDate(availableAt, locale) })}
        </span>
      )}
      {expiresAt && (
        <span>{t("validUntil", { date: formatDate(expiresAt, locale) })}</span>
      )}
    </>
  );
}

/**
 * The coins of one credit that are still the customer's: where they came
 * from, from when they can be redeemed, until when they are valid, and
 * how many they are with their value.
 */
function CreditRow({ credit }: { credit: RewardsCredit }) {
  const t = useTranslations("rewards");
  const locale = useLocale() as Locale;
  return (
    <li className={cn(row, "justify-between")}>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <CoinsLabel type={credit.type} orderNumber={credit.orderNumber} />
        <p className="text-ink-muted flex flex-wrap items-center gap-2 text-sm empty:hidden">
          <CoinsDates
            pending={credit.state === "pending"}
            availableAt={credit.availableAt}
            expiresAt={credit.expiresAt}
          />
        </p>
      </div>
      <p className="text-ink shrink-0 font-semibold whitespace-nowrap tabular-nums">
        {t("creditCoins", {
          coins: credit.coins,
          amount: formatMoney(credit.amount, locale),
        })}
      </p>
    </li>
  );
}

/**
 * One movement: what it was, when, and the coins with their sign; on a
 * row that gave coins, whether they are pending still and until when they
 * are valid.
 */
function HistoryRow({ row: movement }: { row: RewardTransaction }) {
  const t = useTranslations("rewards");
  const locale = useLocale() as Locale;
  return (
    <li className={cn(row, "justify-between")}>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <CoinsLabel type={movement.type} orderNumber={movement.orderNumber} />
        <p className="text-ink-muted flex flex-wrap items-center gap-2 text-sm">
          {formatDate(movement.at, locale)}
          {movement.state === "reserved" && (
            <Chip tone="wheat">{t("held")}</Chip>
          )}
          <CoinsDates
            pending={movement.pending === true}
            availableAt={movement.availableAt}
            expiresAt={movement.expiresAt}
          />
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
 * The coins page of the account (REWARDS 8): the coins that can be
 * redeemed now, large, with their value; the pending ones with their value
 * and the day the next of them can be redeemed; what was earned and
 * redeemed in all; the coins that expire next; the rules in words from the
 * program; the coins by credit with their dates; and the history with a
 * label per movement. Everything comes from `GET /v1/store/me/rewards` and
 * the history route; nothing is computed here.
 *
 * Nothing stands in a box (owner, 2026-12-25: design A01): the balance is
 * a large figure with its sums beside their names, the rules are two
 * lists, the credits and the history are rows between hairlines. With room
 * (56.25 rem of the page's column) the balance stands left of the rules
 * and the credits and the history run under both.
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
              <p className="text-ink-muted">
                {t("balanceValue", {
                  amount: formatMoney(mine.account.availableAmount, locale),
                })}
              </p>
            </div>
            <dl className="grid gap-1.5">
              {mine.account.pending > 0 && (
                <div className={sum}>
                  <dt className={sumLabel}>{t("pending")}</dt>
                  <dd className={sumValue}>
                    {t("valued", {
                      coins: mine.account.pending,
                      amount: formatMoney(mine.account.pendingAmount, locale),
                    })}
                  </dd>
                </div>
              )}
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
              {mine.account.pending > 0 && mine.account.nextAvailableAt && (
                <p>
                  {t("nextAvailable", {
                    date: formatDate(mine.account.nextAvailableAt, locale),
                  })}
                </p>
              )}
              {mine.account.expiresAt && mine.account.expiringCoins > 0 && (
                <p className="text-wheat-800 font-semibold">
                  {t("expires", {
                    coins: mine.account.expiringCoins,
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

          {mine.account.coins.length > 0 && (
            <Section
              title={t("creditsTitle")}
              titleId="rewards-credits"
              className="@[56.25rem]:col-span-2"
            >
              <ul className={rows}>
                {mine.account.coins.map((credit, index) => (
                  <CreditRow
                    key={credit.id ?? `credit-${index}`}
                    credit={credit}
                  />
                ))}
              </ul>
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

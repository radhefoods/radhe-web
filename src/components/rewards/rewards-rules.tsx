import { Coins, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import type { RewardsProgram } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format/dates";
import { formatMoney } from "@/lib/format/money";

/** The payment the reward of an order is said for: 100 euros. */
const REWARD_PER = 10_000;

/**
 * The rules of the coins in words, from `GET /v1/store/rewards/program`
 * (REWARDS 8): what earns coins and what they are worth, with the caps
 * and minimums the admin set. A rule that is switched off is left out.
 * Used on the account's coins page and on the public "How it works"
 * page; renders on the server as well as in the browser.
 *
 * The rules of 2026-12-30: the reward of an order is `earning.order
 * .percent` of what is paid, which is that many coins for a payment of
 * 100 euros, and it is said so; the coins come with the payment and can
 * be redeemed `pendingDays` later; a coin is worth `redemption
 * .centsPerCoin`; coins are valid `expiry.validityDays` from the day they
 * are credited.
 *
 * `look`: two panes of glass with an icon before each headline (`panes`,
 * the public page), or two plain lists that stand on the page, their
 * points in leaf (`plain`, the account, which has no boxes; owner,
 * 2026-12-25: design A01). The plain lists stand side by side once their
 * container is 38.75 rem wide.
 */
export function RewardsRules({
  program,
  look = "panes",
  className,
}: {
  program: RewardsProgram;
  look?: "panes" | "plain";
  className?: string;
}) {
  const t = useTranslations("rewards");
  const locale = useLocale() as Locale;
  const { earning, redemption, expiry } = program;
  const campaign = earning.campaign;

  const earn: string[] = [];
  if (earning.order) {
    earn.push(
      t("rules.order", {
        coins: earning.order.percent,
        amount: formatMoney(REWARD_PER, locale),
      }),
    );
    earn.push(t("rules.orderPending", { days: earning.order.pendingDays }));
  }
  if (campaign?.active) {
    earn.push(
      [
        t("rules.campaign", { multiplier: campaign.multiplier }),
        campaign.name ? `(${campaign.name})` : null,
        campaign.endsAt
          ? t("rules.campaignUntil", {
              date: formatDate(campaign.endsAt, locale),
            })
          : null,
      ]
        .filter(Boolean)
        .join(" ") + ".",
    );
  }
  if (earning.welcome)
    earn.push(t("rules.welcome", { coins: earning.welcome }));
  if (earning.referral.inviter) {
    earn.push(t("rules.inviter", { coins: earning.referral.inviter }));
  }
  if (earning.referral.invitee) {
    earn.push(t("rules.invitee", { coins: earning.referral.invitee }));
  }
  if (earning.review) earn.push(t("rules.review", { coins: earning.review }));

  const redeem: string[] = [];
  if (redemption) {
    redeem.push(
      t("rules.worth", {
        amount: formatMoney(100 * redemption.centsPerCoin, locale),
      }),
    );
    if (redemption.maxDiscount) {
      redeem.push(
        t("rules.maxDiscount", {
          amount: formatMoney(redemption.maxDiscount, locale),
        }),
      );
    }
    if (redemption.maxCoinsPerOrder) {
      redeem.push(t("rules.maxCoins", { coins: redemption.maxCoinsPerOrder }));
    }
    if (redemption.minCoins) {
      redeem.push(t("rules.minCoins", { coins: redemption.minCoins }));
    }
    if (redemption.minRedeemValue) {
      redeem.push(
        t("rules.minValue", {
          amount: formatMoney(redemption.minRedeemValue, locale),
        }),
      );
    }
    if (redemption.minOrderValue) {
      redeem.push(
        t("rules.minOrder", {
          amount: formatMoney(redemption.minOrderValue, locale),
        }),
      );
    }
    redeem.push(
      t(
        redemption.combinableWithDiscountCodes
          ? "rules.combinable"
          : "rules.notCombinable",
      ),
    );
  } else {
    redeem.push(t("rules.noRedeem"));
  }
  if (expiry) {
    redeem.push(t("rules.expiry", { days: expiry.validityDays }));
  }

  const plain = look === "plain";
  const column = plain
    ? "flex flex-col gap-1"
    : "glass flex flex-col gap-3 rounded-2xl p-5";
  const heading = plain
    ? "text-ink text-[0.9375rem] font-bold"
    : "flex items-center gap-2 text-lg font-bold";
  const icon = "text-leaf-700 size-5 shrink-0";
  const list = cn(
    "text-ink-muted flex list-disc flex-col pl-5 text-[0.9375rem]",
    plain ? "marker:text-leaf-600 gap-1" : "gap-1.5",
  );
  return (
    <div
      className={cn(
        "grid",
        plain
          ? "gap-x-10 gap-y-4 @[38.75rem]:grid-cols-2"
          : "gap-3 sm:grid-cols-2 sm:gap-4",
        className,
      )}
    >
      {earn.length > 0 && (
        <section className={column}>
          <h3 className={heading}>
            {!plain && <Sparkles aria-hidden="true" className={icon} />}
            {t("rules.earnTitle")}
          </h3>
          <ul className={list}>
            {earn.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      )}
      <section className={column}>
        <h3 className={heading}>
          {!plain && <Coins aria-hidden="true" className={icon} />}
          {t("rules.redeemTitle")}
        </h3>
        <ul className={list}>
          {redeem.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

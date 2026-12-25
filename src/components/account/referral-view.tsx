"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Chip, type ChipTone } from "@/components/ui/chip";
import { ErrorAlert } from "@/components/ui/error-alert";
import { useMyRewards } from "@/features/account/rewards";
import { api } from "@/lib/api/browser";
import type { Locale } from "@/i18n/routing";
import type { ReferralStatus } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format/dates";
import { AccountHeading } from "./account-heading";
import { row, rows, RowsSkeleton, Section, smallCaps } from "./account-ui";
import { CopyLink } from "./copy-link";

export const REFERRAL_QUERY_KEY = ["account", "referral"] as const;

const STATUS_TONE: Record<ReferralStatus, ChipTone> = {
  registered: "leaf",
  qualified: "green",
  void: "mute",
};

/**
 * The referral page (doc 21): the code and the link to pass on, how many
 * signed up with it and how many ordered, and the people themselves with
 * what became of each invitation. The coins an invitation brings come
 * from the program (REWARDS 8), while it is on.
 *
 * Two sections on the page, without boxes (owner, 2026-12-25: design A01):
 * the code set large with the link to copy, and the invited as rows
 * between hairlines. With room (56.25 rem of the page's column) the two
 * stand side by side.
 */
export function ReferralView() {
  const t = useTranslations("referral");
  const tAccount = useTranslations("account");
  const locale = useLocale() as Locale;
  const query = useQuery({
    queryKey: REFERRAL_QUERY_KEY,
    queryFn: async () => (await api.getReferral()).referral,
    staleTime: 30_000,
  });
  const referral = query.data;
  const program = useMyRewards().data?.program;
  const inviterCoins = program?.enabled
    ? program.earning.referral.inviter
    : null;

  return (
    <div className="grid gap-5">
      <AccountHeading
        title={t("title")}
        section={tAccount("nav.referrals")}
        intro={t("intro")}
      />

      {query.error && !referral ? (
        <ErrorAlert
          error={query.error}
          title={tAccount("loadError")}
          onRetry={() => void query.refetch()}
        />
      ) : !referral ? (
        <RowsSkeleton className="h-20" />
      ) : (
        <div className="grid gap-7 @[56.25rem]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] @[56.25rem]:gap-x-12">
          <Section title={t("linkLabel")} titleId="referral-link">
            <div>
              <p className={smallCaps}>{t("code")}</p>
              <p className="text-ink text-2xl font-bold tracking-[0.22em] [overflow-wrap:anywhere] tabular-nums">
                {referral.code}
              </p>
            </div>
            <CopyLink
              id="referral-link-field"
              link={referral.link}
              label={t("linkLabel")}
              copy={t("copy")}
              copied={t("copied")}
            />
            <p className="text-ink-muted">{t("counts", referral.counts)}</p>
            {inviterCoins && (
              <p className="text-ink-muted text-sm">
                {t("note", { coins: inviterCoins })}
              </p>
            )}
          </Section>

          <Section title={t("invitees")} titleId="referral-invitees">
            {referral.invitees.length === 0 ? (
              <p className="text-ink-muted max-w-[44rem]">{t("empty")}</p>
            ) : (
              <ul className={rows}>
                {referral.invitees.map((invitee, index) => (
                  <li
                    key={`${invitee.registeredAt}-${index}`}
                    className={cn(row, "flex-wrap justify-between gap-y-1.5")}
                  >
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <p className="font-bold">
                        {invitee.name ?? t("deletedAccount")}
                      </p>
                      <p className="text-ink-muted text-sm">
                        {invitee.email && <>{invitee.email} · </>}
                        {t("registeredOn", {
                          date: formatDate(invitee.registeredAt, locale),
                        })}
                        {invitee.qualifiedAt && (
                          <>
                            {" · "}
                            {t("qualifiedOn", {
                              date: formatDate(invitee.qualifiedAt, locale),
                            })}
                          </>
                        )}
                      </p>
                    </div>
                    <Chip tone={STATUS_TONE[invitee.status]}>
                      {t(`status.${invitee.status}`)}
                    </Chip>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      )}
    </div>
  );
}

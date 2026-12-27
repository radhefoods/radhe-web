"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/alert";
import { buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/browser";
import { hasErrorCode, isRetryable } from "@/lib/api/errors";
import { WithdrawalDetails } from "./withdrawal-details";

/** The way on from every end of the page. */
function ToHome() {
  const t = useTranslations("withdrawalStatus");
  return (
    <Link
      href="/"
      className={buttonStyles({ variant: "secondary", className: "self-start" })}
    >
      {t("toHome")}
    </Link>
  );
}

/**
 * `/withdrawal/status?token=…`, the page behind the link of the
 * confirmation of receipt and of the email about the decision (doc 31).
 * It shows what was declared, when it arrived, and where it stands; no
 * sign-in, the signed token is the key.
 *
 * Reading changes nothing, so the page asks the API as it opens. A link
 * that is not genuine is answered `404 WITHDRAWAL_TOKEN_INVALID`, one cut
 * short on its way `400`: both read "This link is not valid."
 */
export function WithdrawalStatusView({ token }: { token: string | null }) {
  const t = useTranslations("withdrawalStatus");
  const query = useQuery({
    queryKey: ["withdrawal-status", token],
    queryFn: () => api.getWithdrawalStatus(token!),
    enabled: token !== null,
    staleTime: 0,
    // Network, 429, 502 to 504: asking again can help. A refused token
    // stays what it is.
    retry: (failures, error) => failures < 2 && isRetryable(error),
  });
  const invalid =
    token === null ||
    hasErrorCode(query.error, "WITHDRAWAL_TOKEN_INVALID") ||
    hasErrorCode(query.error, "VALIDATION_FAILED");

  if (invalid) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="warn" title={t("invalidTitle")}>
          {t("invalidText")}
        </Alert>
        <ToHome />
      </div>
    );
  }

  if (query.error) {
    return (
      <div className="flex flex-col gap-4">
        <ErrorAlert error={query.error} onRetry={() => void query.refetch()} />
        <ToHome />
      </div>
    );
  }

  if (!query.data) {
    return (
      <div role="status" className="grid gap-3">
        <span className="sr-only">{t("loading")}</span>
        <Skeleton className="h-7 w-56 rounded-full" />
        <Skeleton className="h-5 w-72 max-w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="withdrawal-declared" className="grid gap-4">
        <h2 id="withdrawal-declared" className="font-display text-ink text-2xl">
          {t("declaredTitle")}
        </h2>
        <WithdrawalDetails withdrawal={query.data.withdrawal} />
      </section>
      <ToHome />
    </div>
  );
}

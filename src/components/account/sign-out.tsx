"use client";

import { useTranslations } from "next-intl";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { useSignOut } from "@/features/session/sign-out";

/**
 * Signs out: on this device, or (`everywhere`) on all devices. Afterwards
 * the home page is loaded afresh (`useSignOut`). A hairline pill with its
 * words alone, as the actions of the account's sections are (owner,
 * 2026-12-25: design A01).
 */
export function SignOutButton({
  everywhere = false,
  variant = "outline",
}: {
  everywhere?: boolean;
  variant?: ButtonVariant;
}) {
  const t = useTranslations("profile");
  const { signOut, busy, error } = useSignOut({ everywhere });

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant={variant}
        size="sm"
        loading={busy}
        onClick={() => void signOut()}
      >
        {everywhere ? t("signOutAll") : t("signOut")}
      </Button>
      {error !== null && <ErrorAlert error={error} />}
    </div>
  );
}

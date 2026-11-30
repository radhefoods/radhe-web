"use client";

import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { useSignOut } from "@/features/session/sign-out";

/**
 * Signs out: on this device, or (`everywhere`) on all devices. Afterwards
 * the home page is loaded afresh (`useSignOut`).
 */
export function SignOutButton({
  everywhere = false,
  variant = "secondary",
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
        {!busy && <LogOut aria-hidden="true" className="size-4" />}
        {everywhere ? t("signOutAll") : t("signOut")}
      </Button>
      {error !== null && <ErrorAlert error={error} />}
    </div>
  );
}

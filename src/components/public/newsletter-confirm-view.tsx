"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Announced } from "@/components/ui/announced";
import { Button, buttonStyles } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/error-alert";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/browser";
import { hasErrorCode } from "@/lib/api/errors";

/** The way on from every end of the page. */
function ToHome() {
  const t = useTranslations("newsletterConfirm");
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
 * `/newsletter/confirm?token=…`, the page behind the link of the email
 * that asks to confirm a newsletter sign-up (doc 29). One press of the
 * button subscribes the address; no sign-in.
 *
 * Nothing is called when the page opens: mail programs and security
 * scanners open the links of an email on their own, and nobody is
 * subscribed that way. A link that is not genuine, older than 7 days or
 * whose address unsubscribed meanwhile is answered `404`: the visitor is
 * asked to sign up again.
 *
 * @param words `marketingConsent.text` of the settings in the language of
 *              the page, shown above the button as what the press agrees
 *              to; `null` when the settings give none
 */
export function NewsletterConfirmView({
  token,
  words = null,
}: {
  token: string | null;
  words?: string | null;
}) {
  const t = useTranslations("newsletterConfirm");
  const [busy, setBusy] = useState(false);
  /** The address the API confirmed, most of it hidden. */
  const [email, setEmail] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(token === null);
  const [error, setError] = useState<unknown>(null);

  if (email !== null) {
    return (
      <Announced className="flex flex-col gap-4">
        <Alert tone="good" title={t("doneTitle")}>
          {t("doneText", { email })}
        </Alert>
        <ToHome />
      </Announced>
    );
  }

  if (invalid || token === null) {
    return (
      <Announced className="flex flex-col gap-4">
        <Alert tone="warn" title={t("invalidTitle")}>
          {t("invalidText")}
        </Alert>
        <ToHome />
      </Announced>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-lg">{t("text")}</p>
      {words !== null && (
        <figure className="border-leaf-600 grid gap-1 border-l-2 pl-4">
          <figcaption className="text-ink-subtle text-xs font-bold tracking-[0.08em] uppercase">
            {t("wordsLabel")}
          </figcaption>
          <blockquote data-marketing-words="" className="text-ink">
            {words}
          </blockquote>
        </figure>
      )}
      {error !== null && <ErrorAlert error={error} />}
      <Button
        size="lg"
        className="self-start"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            // The token is passed through exactly as it came.
            const result = await api.confirmNewsletter(token);
            setEmail(result.email);
          } catch (caught) {
            // A token cut short on its way is refused as invalid data.
            if (
              hasErrorCode(caught, "NEWSLETTER_TOKEN_INVALID") ||
              hasErrorCode(caught, "VALIDATION_FAILED")
            ) {
              setInvalid(true);
            } else {
              setError(caught);
            }
          } finally {
            setBusy(false);
          }
        }}
      >
        {t("confirm")}
      </Button>
    </div>
  );
}

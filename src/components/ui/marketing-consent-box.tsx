import type { Ref } from "react";
import { cn } from "@/lib/cn";

/**
 * The box for marketing emails (doc 29), the same at the sign-up, in the
 * cart and in the account: a small heading that says what the box is
 * about, and under it a real checkbox with its words, never ticked for
 * the customer and never required. It stands apart from the acceptance
 * of the terms, from the privacy notice and from the cookie banner, and
 * is sent in a field of its own (`marketingOptIn`).
 *
 * @param label the heading of `marketingConsent.label` of the settings
 *              ("Marketing emails"), in the language of the page;
 *              `null` when the API sends none: the box then stands alone
 * @param text  the words of `marketingConsent.text` of the settings, in
 *              the language of the page, exactly as they come; the shop
 *              writes none itself
 */
export function MarketingConsentBox({
  id,
  label = null,
  text,
  checked,
  onChange,
  disabled,
  inputRef,
  className,
}: {
  id: string;
  label?: string | null;
  text: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
}) {
  return (
    <div
      // The heading names the group; the words stay the name of the box.
      role={label ? "group" : undefined}
      aria-labelledby={label ? `${id}-heading` : undefined}
      className={cn("grid gap-2", className)}
    >
      {label && (
        <p id={`${id}-heading`} className="text-sm font-semibold">
          {label}
        </p>
      )}
      <label
        htmlFor={id}
        data-marketing-consent=""
        className={cn(
          "flex cursor-pointer items-start gap-3",
          disabled && "cursor-progress",
        )}
      >
        <input
          id={id}
          ref={inputRef}
          type="checkbox"
          name="marketingOptIn"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          // 24 px: a target of its own size also without the label.
          className="accent-leaf-600 mt-0.5 size-6 shrink-0"
        />
        <span className="text-sm leading-relaxed">{text}</span>
      </label>
    </div>
  );
}

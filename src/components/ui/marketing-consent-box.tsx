import type { Ref } from "react";
import { cn } from "@/lib/cn";

/**
 * The box "news and offers by email" (doc 29), the same at the sign-up,
 * at the checkout and in the account: a real checkbox with its label,
 * never ticked for the customer and never required. It stands apart from
 * the acceptance of the terms, from the privacy notice and from the
 * cookie banner, and is sent in a field of its own (`marketingOptIn`).
 *
 * @param text the words of `marketingConsent.text` of the settings, in the
 *             language of the page; the shop writes none itself
 */
export function MarketingConsentBox({
  id,
  text,
  checked,
  onChange,
  disabled,
  inputRef,
  describedBy,
  className,
}: {
  id: string;
  text: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  /** The id of a line that says more about the box, if any. */
  describedBy?: string;
  className?: string;
}) {
  return (
    <label
      htmlFor={id}
      data-marketing-consent=""
      className={cn(
        "flex cursor-pointer items-start gap-3",
        disabled && "cursor-progress",
        className,
      )}
    >
      <input
        id={id}
        ref={inputRef}
        type="checkbox"
        name="marketingOptIn"
        checked={checked}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.checked)}
        // 24 px: a target of its own size also without the label.
        className="accent-leaf-600 mt-0.5 size-6 shrink-0"
      />
      <span className="text-sm leading-relaxed">{text}</span>
    </label>
  );
}

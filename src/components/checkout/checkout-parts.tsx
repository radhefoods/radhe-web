"use client";

import {
  Check,
  ChevronDown,
  CircleCheck,
  Plus,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { ProductImage } from "@/components/catalogue/product-image";
import { TextField } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { textAction, textActionLabel } from "@/components/ui/text-action";
import type { AddressFormValues } from "@/features/checkout/address-schema";
import type { Locale } from "@/i18n/routing";
import type { Address, Bill, Id } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDiscount, formatMoney } from "@/lib/format/money";
import { productTitle } from "@/lib/format/product-name";

/**
 * One step of the checkout page: contact, delivery, delivery method,
 * payment. The steps stand on the page itself, without a card around
 * them (owner, 2026-12-24, for the checkout page of then), and are held
 * together by a thin line down their left side with one mark per step.
 * The mark says how far the customer is: the step's icon while something
 * is still to do, a tick on leaf once the step is complete, and the line
 * below a complete step turns leaf with it. On a phone the line is left
 * out and the mark stands before the title. A quiet note may stand at the
 * end of the title's line ("Germany" beside "Delivery address").
 */
export function Step({
  icon: Icon,
  titleId,
  title,
  note,
  done,
  last = false,
  stepRef,
  children,
}: {
  icon: LucideIcon;
  titleId: string;
  title: string;
  /** A quiet word at the end of the title's line. */
  note?: string;
  /** Nothing is left to do in this step. */
  done: boolean;
  /** The last step has no line below it. */
  last?: boolean;
  stepRef?: Ref<HTMLElement>;
  children: ReactNode;
}) {
  const t = useTranslations("checkout.page");
  return (
    <section
      ref={stepRef}
      aria-labelledby={titleId}
      className={cn(
        "relative scroll-mt-28 sm:pl-[3.75rem]",
        last ? "pb-1" : "pb-9 sm:pb-10",
      )}
    >
      {!last && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-[3.25rem] bottom-2 left-5 hidden w-px transition-colors duration-500 sm:block",
            done ? "bg-leaf-400" : "bg-line-strong",
          )}
        />
      )}
      <div className="mb-4 flex items-center gap-3 sm:mb-5">
        <span
          aria-hidden="true"
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full transition-[background-color,color,box-shadow] duration-300 sm:absolute sm:top-0 sm:left-0",
            done
              ? "bg-leaf-600 text-white shadow-[0_6px_14px_-6px_rgb(21_122_75/0.7)]"
              : "text-leaf-700 bg-white shadow-[0_0_0_1px_rgb(23_33_27/0.08),0_6px_12px_-8px_rgb(21_122_75/0.45)]",
          )}
        >
          {done ? (
            <Check className="animate-pop-in size-5" strokeWidth={2.75} />
          ) : (
            <Icon className="size-5" />
          )}
        </span>
        <h2
          id={titleId}
          className="font-display text-ink text-xl sm:leading-10"
        >
          {title}
          {done && <span className="sr-only"> ({t("done")})</span>}
        </h2>
        {note && (
          <p className="text-ink-muted ml-auto text-[0.84375rem] font-semibold">
            {note}
          </p>
        )}
      </div>
      {children}
    </section>
  );
}

/**
 * Who orders, for a signed-in customer (owner, 2027-01-02, after the
 * checkout page of before 2026-12-28): one compact card with the initials
 * on a round of leaf, the name in bold with the email address of the
 * account under it, and "Signed in" with a tick at its end. The card of
 * an address that is not chosen looks the same way. An account without a
 * name shows the address alone, and its first letter.
 *
 * The address cannot be changed here: the order goes to the account's.
 */
export function AccountCard({
  name,
  email,
}: {
  /** First and last name of the account, or `""`. */
  name: string;
  email: string;
}) {
  const t = useTranslations("checkout.page");
  const initials = (name || email)
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("");
  return (
    <div className="flex items-center gap-3 rounded-md bg-white/70 px-3.5 py-3 shadow-[0_0_0_1px_rgb(23_33_27/0.08)]">
      <span
        aria-hidden="true"
        className="bg-leaf-50 text-leaf-700 grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold uppercase"
      >
        {initials}
      </span>
      <p className="flex min-w-0 flex-1 flex-col leading-snug">
        {name && <span className="truncate font-bold">{name}</span>}
        <span
          className={cn(
            "truncate",
            name ? "text-ink-muted text-[0.84375rem]" : "font-bold",
          )}
        >
          {email}
        </span>
      </p>
      <span className="text-leaf-700 flex shrink-0 items-center gap-1.5 text-[0.8125rem] font-semibold">
        <CircleCheck aria-hidden="true" className="size-4" strokeWidth={2.25} />
        {t("contact.signedIn")}
      </span>
    </div>
  );
}

/**
 * The columns of the address cards, and of their placeholders: two where
 * the delivery step is at least 30 rem wide. The step around them is the
 * container (`@container`).
 */
export const addressCardColumns = "grid gap-3 @[30rem]:grid-cols-2";

/**
 * The saved addresses of the account, as cards to choose one from (owner,
 * 2027-01-01, after the checkout page of before 2026-12-28): a radio
 * button, the name in bold, the address in its lines, "Standard" under
 * the standard one, and "Edit" in the upper corner. Two side by side
 * where the step has the room (30 rem of it, which is the container),
 * one under the other where it has not: on a phone, and beside the
 * summary on a narrow screen. The chosen card has a leaf line
 * of 2 px around it on the lightest leaf; the line is there on every
 * card, clear on the others, so nothing moves with the choice.
 *
 * "Edit" stands outside the label, which would else be pressed with it.
 * Its room is kept by the same word, unseen, that the first lines of the
 * address flow around: as wide as the word is in the page's language.
 */
export function AddressCards({
  addresses,
  selectedId,
  labelledBy,
  disabled = false,
  onChoose,
  onEdit,
}: {
  addresses: readonly Address[];
  /** The address the order goes to. */
  selectedId: Id | null;
  /** The id of the heading that names the group. */
  labelledBy: string;
  disabled?: boolean;
  onChoose: (address: Address) => void;
  onEdit: (address: Address) => void;
}) {
  const t = useTranslations("address");
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className={addressCardColumns}
    >
      {addresses.map((address) => {
        const checked = address.id === selectedId;
        const name = `${address.firstName} ${address.lastName}`;
        return (
          <div key={address.id} className="relative min-w-0">
            <label
              className={cn(
                "ease-glass flex h-full gap-3 rounded-md border-2 p-4 transition-[background-color,border-color,box-shadow] duration-200",
                disabled ? "cursor-default" : "cursor-pointer",
                checked
                  ? "border-leaf-600 bg-leaf-50/90"
                  : "border-transparent bg-white/70 shadow-[0_0_0_1px_rgb(23_33_27/0.08)]",
                !checked &&
                  !disabled &&
                  "hover:bg-white hover:shadow-[0_0_0_1px_rgb(23_33_27/0.16)]",
              )}
            >
              <input
                type="radio"
                name="checkout-saved-address"
                // Round, so that the outline of the keyboard follows the button.
                className="accent-leaf-600 mt-0.5 size-5 shrink-0 rounded-full"
                checked={checked}
                disabled={disabled}
                onChange={() => onChoose(address)}
              />
              <span className="block min-w-0 flex-1 text-[0.9375rem] break-words">
                <span
                  aria-hidden="true"
                  className="invisible float-right ml-3 font-semibold"
                >
                  {t("edit")}
                </span>
                {/* The customer's own word for the address. */}
                {address.label && (
                  <span className="text-ink-subtle mb-0.5 block text-xs font-bold tracking-[0.08em] uppercase">
                    {address.label}
                  </span>
                )}
                <span className="block font-bold">{name}</span>
                {address.company && (
                  <span className="block">{address.company}</span>
                )}
                <span className="block">
                  {address.street} {address.houseNumber}
                </span>
                {address.additionalLine && (
                  <span className="block">{address.additionalLine}</span>
                )}
                <span className="block">
                  {address.postalCode} {address.city}
                </span>
                {address.isDefault && (
                  <span className="text-ink-muted mt-1 block text-sm">
                    {t("default")}
                  </span>
                )}
              </span>
            </label>
            <button
              type="button"
              disabled={disabled}
              aria-label={t("editNamed", { name })}
              onClick={() => onEdit(address)}
              className="text-leaf-700 hover:text-leaf-800 absolute top-1.5 right-4 inline-flex min-h-11 items-center rounded-xs text-[0.9375rem] font-semibold underline underline-offset-4 disabled:opacity-50"
            >
              {t("edit")}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** The fields of an address the checkout page asks for, by their names in the form. */
type AddressFieldName = Exclude<keyof AddressFormValues, "label" | "isDefault">;

/**
 * The fields of an address on the checkout page (store-api.md 38), in the
 * rows of the brief: first name and last name; street and house number;
 * postcode and city; the country and, for the delivery address, the
 * phone number. The company and the second address line are optional and
 * stay folded until the customer asks for them or one holds a value. The
 * country is Germany and cannot be changed (`shippingRules.countries`).
 *
 * The component keeps nothing: every value is the page's, which keeps the
 * form for the tab.
 */
export function AddressFields({
  idPrefix,
  section,
  values,
  onChange,
  onBlur,
  errorOf,
  withPhone,
  disabled = false,
}: {
  /** The ids of the fields: `<idPrefix>-<field>`. */
  idPrefix: string;
  /** For the browser's own filling in: `shipping` or `billing`. */
  section: "shipping" | "billing";
  values: AddressFormValues;
  onChange: (change: Partial<AddressFormValues>) => void;
  onBlur: (field: AddressFieldName) => void;
  /** What is wrong with a field, in words, or nothing. */
  errorOf: (field: AddressFieldName | "countryCode") => ReactNode | undefined;
  /** The delivery address has a phone number, the billing address none. */
  withPhone: boolean;
  disabled?: boolean;
}) {
  const t = useTranslations("address");
  const tPage = useTranslations("checkout.page");
  const [companyOpen, setCompanyOpen] = useState(false);
  const [lineOpen, setLineOpen] = useState(false);
  const showCompany = companyOpen || values.company !== "";
  const showLine = lineOpen || values.additionalLine !== "";

  const field = (
    name: AddressFieldName,
    label: string,
    /** What the browser may fill in; `null` for a field it has no word for. */
    autoComplete: string | null,
    className: string,
    more: {
      maxLength: number;
      inputMode?: "numeric" | "tel";
      type?: string;
      /** A field the customer just asked for takes the focus. */
      autoFocus?: boolean;
      hint?: ReactNode;
    },
  ) => (
    <TextField
      id={`${idPrefix}-${name}`}
      name={`${section}-${name}`}
      look="float"
      label={label}
      value={values[name]}
      autoComplete={autoComplete ? `${section} ${autoComplete}` : undefined}
      disabled={disabled}
      error={errorOf(name)}
      className={className}
      onChange={(event) => onChange({ [name]: event.target.value })}
      onBlur={() => onBlur(name)}
      {...more}
    />
  );

  const add = (label: string, open: () => void) => (
    <button
      type="button"
      onClick={open}
      className={cn(textAction, "min-h-9 text-[0.9375rem]")}
    >
      <Plus
        aria-hidden="true"
        className="size-[1.125rem] shrink-0"
        strokeWidth={2.25}
      />
      <span className={textActionLabel}>{label}</span>
    </button>
  );

  return (
    <div
      id={`${idPrefix}-fields`}
      className="grid grid-cols-6 gap-x-3 gap-y-3.5"
    >
      {field("firstName", t("firstName"), "given-name", "col-span-3", {
        maxLength: 80,
      })}
      {field("lastName", t("lastName"), "family-name", "col-span-3", {
        maxLength: 80,
      })}
      {showCompany &&
        field("company", t("company"), "organization", "col-span-6", {
          maxLength: 120,
          autoFocus: companyOpen,
        })}
      {field(
        "street",
        t("street"),
        "address-line1",
        "col-span-3 sm:col-span-4",
        {
          maxLength: 120,
        },
      )}
      {field(
        "houseNumber",
        t("houseNumber"),
        null,
        "col-span-3 sm:col-span-2",
        {
          maxLength: 20,
        },
      )}
      {showLine &&
        field(
          "additionalLine",
          t("additionalLine"),
          "address-line2",
          "col-span-6",
          {
            maxLength: 120,
            autoFocus: lineOpen,
            hint: t("additionalLineHint"),
          },
        )}
      {field(
        "postalCode",
        t("postalCode"),
        "postal-code",
        "col-span-3 sm:col-span-2",
        {
          maxLength: 5,
          inputMode: "numeric",
        },
      )}
      {field("city", t("city"), "address-level2", "col-span-3 sm:col-span-4", {
        maxLength: 80,
      })}
      {/* The one country the shop delivers to: shown, not asked. */}
      <TextField
        id={`${idPrefix}-country`}
        look="float"
        label={t("country")}
        value={t("germany")}
        readOnly
        autoComplete={`${section} country-name`}
        error={errorOf("countryCode")}
        className={cn(
          "[&_input]:bg-mist/70 [&_input]:text-ink-muted",
          withPhone ? "col-span-6 sm:col-span-3" : "col-span-6",
        )}
      />
      {withPhone &&
        field(
          "phone",
          tPage("delivery.phone"),
          "tel",
          "col-span-6 sm:col-span-3",
          {
            maxLength: 40,
            inputMode: "tel",
            type: "tel",
            hint: tPage("delivery.phoneHint"),
          },
        )}
      {(!showCompany || !showLine) && (
        <div className="col-span-6 flex flex-wrap gap-x-6">
          {!showCompany && add(t("addCompany"), () => setCompanyOpen(true))}
          {!showLine && add(tPage("delivery.addLine"), () => setLineOpen(true))}
        </div>
      )}
    </div>
  );
}

/**
 * The lines of the order in the summary of the checkout page: each as a
 * small picture with the quantity on its corner, the name, the price per
 * pack (the regular price struck through and the saving when reduced) and
 * what the line comes to. About five lines show at once and the rest
 * scroll inside the list; while the list holds more than it shows, its
 * lower edge fades out and a quiet line says to scroll. Every amount is
 * the bill's. The lines are changed in the cart, not here.
 */
export function OrderLines({
  bill,
  labelledBy,
}: {
  bill: Bill;
  labelledBy: string;
}) {
  const t = useTranslations("checkout.page.summary");
  const tProduct = useTranslations("product");
  const locale = useLocale() as Locale;
  const list = useRef<HTMLUListElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Whether the list holds more than it shows; asked again when the lines
  // or the width change.
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setOverflows(element.scrollHeight > element.clientHeight + 1),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [bill.lines.length]);

  const hint = overflows && !scrolled;
  return (
    <div>
      <div className="relative">
        <ul
          ref={list}
          // A box that scrolls must be reachable without a mouse.
          tabIndex={overflows ? 0 : undefined}
          aria-labelledby={labelledBy}
          onScroll={(event) => {
            if (event.currentTarget.scrollTop > 4) setScrolled(true);
          }}
          className="divide-ink/8 -mr-3 max-h-[21rem] scrollbar-thin divide-y overflow-y-auto scroll-smooth pr-3"
        >
          {bill.lines.map((line) => {
            const reduced =
              line.product !== null &&
              line.unitPrice < line.product.pricing.regularPrice;
            const percent = line.product?.pricing.discountPercent ?? 0;
            return (
              <li
                key={line.variantId}
                className="flex items-center gap-3.5 py-3 first:pt-2 last:pb-1"
              >
                <span className="relative shrink-0">
                  <span className="ring-ink/6 block size-14 overflow-hidden rounded-sm bg-white p-1 ring-1">
                    <ProductImage
                      image={line.product?.image ?? null}
                      alt=""
                      sizes="56px"
                      fallbackLabel=""
                    />
                  </span>
                  <span
                    aria-hidden="true"
                    className="bg-wheat-400 text-ink absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[0.75rem] leading-none font-bold tabular-nums ring-2 ring-white"
                  >
                    {line.quantity}
                  </span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[0.9375rem] leading-snug font-semibold">
                    <span className="sr-only">
                      {t("quantityTimes", { quantity: line.quantity })}{" "}
                    </span>
                    {line.product
                      ? productTitle(line.product.name, line.product.packSize)
                      : tProduct("reason.product_unavailable")}
                  </span>
                  <span className="text-ink-muted flex flex-wrap items-center gap-x-1.5 text-sm tabular-nums">
                    {reduced && (
                      <span className="sr-only">
                        {tProduct("currentPrice")}:{" "}
                      </span>
                    )}
                    <span>{formatMoney(line.unitPrice, locale)}</span>
                    {reduced && (
                      <>
                        <span className="sr-only">
                          {tProduct("regularPrice")}:
                        </span>
                        <s className="text-ink-subtle">
                          {formatMoney(
                            line.product!.pricing.regularPrice,
                            locale,
                          )}
                        </s>
                        {percent > 0 && (
                          <span className="text-xs font-bold text-red-600">
                            {formatDiscount(percent, locale)}
                          </span>
                        )}
                      </>
                    )}
                  </span>
                </span>
                <span className="shrink-0 self-start pt-0.5 font-semibold tabular-nums">
                  {formatMoney(line.lineTotal, locale)}
                </span>
              </li>
            );
          })}
        </ul>
        {/* The lower edge fades into the panel while there is more below. */}
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-t from-white/90 to-transparent transition-opacity duration-200",
            hint ? "opacity-100" : "opacity-0",
          )}
        />
      </div>
      {hint && (
        <p className="text-ink-muted mt-2 flex items-center justify-center gap-1 text-xs font-semibold">
          <ChevronDown aria-hidden="true" className="size-3.5" />
          {t("scrollHint")}
        </p>
      )}
    </div>
  );
}

/**
 * The two columns of the checkout page: the steps and, from `lg`, the
 * summary beside them. The summary is 37.5 % of the window wide, between
 * 25.5 rem (its width until 2027-01-02, and still on a small laptop,
 * where the steps need the room) and 30 rem, which it has from a window
 * of 1280 px (owner, 2027-01-02: a wider summary).
 */
export const checkoutColumns =
  "grid items-start gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1fr)_clamp(25.5rem,37.5vw,30rem)] xl:gap-x-14";

/** The page while the cart, the bill or the session is on its way. */
export function CheckoutSkeleton({ boxes }: { boxes: boolean }) {
  return (
    <div className={checkoutColumns} aria-hidden="true">
      <div className="space-y-9 sm:pl-[3.75rem]">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-52 rounded-xl" />
      </div>
      {/* With the boxes of the order the summary is taller. */}
      <Skeleton
        className={cn("rounded-2xl", boxes ? "h-[34rem]" : "h-[28rem]")}
      />
    </div>
  );
}

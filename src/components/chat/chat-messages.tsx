"use client";

import { Clock, Mail, Phone, ThumbsDown, ThumbsUp } from "lucide-react";
import NextLink from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ProductImage } from "@/components/catalogue/product-image";
import { namesLanguage, replyParts } from "@/features/chat/reply-text";
import { dialNumber } from "@/features/footer/contact";
import { Link } from "@/i18n/navigation";
import { locales, type Locale } from "@/i18n/routing";
import type { ChatProduct, ChatReply, ChatSupport } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDiscount, formatMoney } from "@/lib/format/money";
import {
  formatProductName,
  productImageAlt,
  productTitle,
} from "@/lib/format/product-name";
import { isPlainLink, shopLink } from "@/lib/navigation/shop-link";

// What stands in the chat window of the AI assistant (doc 36): the
// bubbles, the text of a reply with its links, the product cards, the
// contact details of customer support and the thumbs. Every text of the
// assistant is the API's and is printed as text, never as HTML.

const LINK =
  "text-leaf-700 hover:text-leaf-800 rounded-xs font-semibold underline underline-offset-[3px] [overflow-wrap:anywhere]";

/**
 * The text of a reply: as it is, with its line breaks, and the
 * `https://` addresses in it as links. A link to the shop itself opens in
 * the same tab through the router (a path without a language as the page
 * the router knows by that name, any other path as it is); a link to
 * another site opens in a new tab.
 *
 * @param shopHosts the hosts the shop answers at
 * @param onShopLink a link to the shop was followed
 */
export function ReplyText({
  text,
  shopHosts,
  onShopLink,
}: {
  text: string;
  shopHosts: readonly (string | null | undefined)[];
  onShopLink?: () => void;
}) {
  const t = useTranslations("chat");
  return (
    <p className="[overflow-wrap:anywhere] whitespace-pre-wrap">
      {replyParts(text, shopHosts).map((part, index) => {
        if (part.kind === "text") return part.text;
        if (part.path === null) {
          return (
            <a
              key={index}
              href={part.url}
              target="_blank"
              rel="noopener noreferrer"
              className={LINK}
            >
              {part.text}
              <span className="sr-only"> {t("newTab")}</span>
            </a>
          );
        }
        const known = namesLanguage(part.path, locales)
          ? null
          : shopLink(part.path);
        return known && !isPlainLink(known) ? (
          <Link key={index} href={known} onClick={onShopLink} className={LINK}>
            {part.text}
          </Link>
        ) : (
          <NextLink
            key={index}
            href={part.path}
            onClick={onShopLink}
            className={LINK}
          >
            {part.text}
          </NextLink>
        );
      })}
    </p>
  );
}

/**
 * A product a reply speaks of: the picture (the mark of the shop where
 * there is none), the name, the price with the regular price struck
 * through and the percent while reduced, and "Sold out". The whole card
 * leads to the product page, as the cards of a product list do. The
 * prices are the API's, cents with VAT, printed with the shop's helper.
 */
export function ChatProductCard({
  product,
  onOpen,
}: {
  product: ChatProduct;
  onOpen?: () => void;
}) {
  const t = useTranslations("chat");
  const tProduct = useTranslations("product");
  const locale = useLocale() as Locale;
  const { pricing } = product;
  return (
    <li className="w-36 shrink-0 snap-start">
      <Link
        href={{ pathname: "/products/[slug]", params: { slug: product.slug } }}
        onClick={onOpen}
        className="group/card ease-glass flex h-full flex-col gap-2 rounded-2xl bg-white p-2 shadow-[0_0_0_1px_rgb(23_33_27/0.07)] transition-shadow duration-200 hover:shadow-[0_0_0_1px_rgb(23_33_27/0.14),0_6px_14px_-8px_rgb(23_33_27/0.3)]"
      >
        <span className="relative block aspect-square overflow-hidden rounded-xl bg-white">
          {/* Not read aloud: the name of the product stands under it. */}
          <span aria-hidden="true" className="block size-full">
            <ProductImage
              image={product.image}
              alt={productImageAlt(product)}
              sizes="144px"
              fallbackLabel=""
              className={cn(!product.canOrder && "opacity-60")}
            />
          </span>
          {!product.canOrder && (
            <span className="bg-ink/80 absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold text-white">
              {t("soldOut")}
            </span>
          )}
        </span>
        <span className="text-ink line-clamp-2 text-[0.8125rem] leading-snug font-semibold">
          {/* Named as everywhere in the shop: "Guava / Jamfal (500g)". */}
          {product.packSize?.label
            ? productTitle(product.name, product.packSize)
            : formatProductName(product.name)}
        </span>
        <span className="mt-auto flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
          {pricing.onSale && (
            <span className="sr-only">{tProduct("currentPrice")}:</span>
          )}
          <span
            className={cn(
              "text-ink text-[0.9375rem] font-bold",
              pricing.onSale && "text-red-600",
            )}
          >
            {formatMoney(pricing.price, locale)}
          </span>
          {pricing.onSale && (
            <>
              <span className="sr-only">{tProduct("regularPrice")}:</span>
              <s className="text-ink-subtle text-xs font-medium">
                {formatMoney(pricing.regularPrice, locale)}
              </s>
              {pricing.discountPercent > 0 && (
                <span className="text-xs font-semibold text-red-600">
                  {formatDiscount(pricing.discountPercent, locale)}
                </span>
              )}
            </>
          )}
        </span>
      </Link>
    </li>
  );
}

/** The products of a reply: a row of cards that scrolls sideways. */
export function ChatProducts({
  products,
  onOpen,
}: {
  products: readonly ChatProduct[];
  onOpen?: () => void;
}) {
  const t = useTranslations("chat");
  if (products.length === 0) return null;
  return (
    <ul
      aria-label={t("products")}
      className="-mx-4 flex snap-x scroll-px-4 scrollbar-thin gap-2 overflow-x-auto px-4 py-1"
    >
      {/* The API answers at most four. */}
      {products.slice(0, 4).map((product) => (
        <ChatProductCard
          key={product.variantId}
          product={product}
          onOpen={onOpen}
        />
      ))}
    </ul>
  );
}

function SupportRow({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Mail;
  label: string;
  children: ReactNode;
}) {
  return (
    <li className="flex items-start gap-2">
      <Icon
        aria-hidden="true"
        className="text-leaf-700 mt-0.5 size-4 shrink-0"
      />
      <span className="sr-only">{label}:</span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </li>
  );
}

/** Whether the shop states a way to reach a person. */
export function hasSupportDetails(support: ChatSupport | null): boolean {
  return Boolean(
    support &&
    (support.email ||
      support.phone ||
      support.openingDays ||
      support.openingHours),
  );
}

/**
 * How to reach customer support, under a reply that points to it and
 * when the assistant cannot be reached: the email address as a `mailto:`
 * link, the phone number as a `tel:` link, the opening days and hours.
 * What the shop does not state is left out.
 */
export function ChatSupportDetails({
  support,
  className,
}: {
  support: ChatSupport | null;
  className?: string;
}) {
  const t = useTranslations("chat");
  if (!support || !hasSupportDetails(support)) return null;
  const dial = support.phone ? dialNumber(support.phone) : null;
  const hours = [support.openingDays, support.openingHours]
    .filter((part): part is string => Boolean(part))
    .join(", ");
  return (
    <div
      data-chat-support=""
      className={cn(
        "bg-leaf-50/70 text-ink rounded-2xl px-3.5 py-3 text-[0.875rem]",
        className,
      )}
    >
      <p className="font-semibold">{t("supportTitle")}</p>
      <ul className="mt-1.5 space-y-1.5">
        {support.email && (
          <SupportRow icon={Mail} label={t("email")}>
            <a href={`mailto:${support.email}`} className={LINK}>
              {support.email}
            </a>
          </SupportRow>
        )}
        {support.phone && (
          <SupportRow icon={Phone} label={t("phone")}>
            {dial ? (
              <a href={`tel:${dial}`} className={LINK}>
                {support.phone}
              </a>
            ) : (
              support.phone
            )}
          </SupportRow>
        )}
        {hours && (
          <SupportRow icon={Clock} label={t("hours")}>
            {hours}
          </SupportRow>
        )}
      </ul>
    </div>
  );
}

function Thumb({
  pressed,
  label,
  onPress,
  children,
}: {
  pressed: boolean;
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onPress}
      className={cn(
        "ease-glass grid size-9 place-items-center rounded-full transition-[background-color,color,transform,translate,scale] duration-200 active:scale-90",
        pressed
          ? "bg-leaf-600 text-white"
          : "text-ink-subtle hover:bg-ink/6 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

/** Thumb up and thumb down under a reply that can be rated. */
export function ChatThumbs({
  helpful,
  onRate,
}: {
  helpful: boolean | null;
  onRate: (helpful: boolean) => void;
}) {
  const t = useTranslations("chat");
  return (
    <div role="group" aria-label={t("rate")} className="-ml-1.5 flex gap-0.5">
      <Thumb
        pressed={helpful === true}
        label={t("helpful")}
        onPress={() => onRate(true)}
      >
        <ThumbsUp aria-hidden="true" className="size-4" />
      </Thumb>
      <Thumb
        pressed={helpful === false}
        label={t("notHelpful")}
        onPress={() => onRate(false)}
      >
        <ThumbsDown aria-hidden="true" className="size-4" />
      </Thumb>
    </div>
  );
}

/** A bubble of the assistant, on the left. */
export function AssistantBubble({
  name,
  children,
}: {
  /** Who speaks, for a customer who does not see the sides. */
  name: string;
  children: ReactNode;
}) {
  return (
    <div className="text-ink max-w-[88%] self-start rounded-3xl rounded-bl-lg bg-white px-4 py-2.5 text-[0.9375rem] leading-relaxed shadow-[0_0_0_1px_rgb(23_33_27/0.07)]">
      <span className="sr-only">{name}: </span>
      {children}
    </div>
  );
}

/** A bubble of the customer, on the right. */
export function CustomerBubble({
  text,
  pending = false,
}: {
  text: string;
  /** On its way: a shade lighter until the reply is there. */
  pending?: boolean;
}) {
  const t = useTranslations("chat");
  return (
    <div
      data-chat-customer=""
      className={cn(
        "leaf-gradient max-w-[88%] self-end rounded-3xl rounded-br-lg px-4 py-2.5 text-[0.9375rem] leading-relaxed text-white transition-opacity duration-200",
        pending && "opacity-80",
      )}
    >
      <span className="sr-only">{t("you")}: </span>
      <p className="[overflow-wrap:anywhere] whitespace-pre-wrap">{text}</p>
    </div>
  );
}

/**
 * A reply of the assistant with all that belongs to it: the text, the
 * products it speaks of, the contact details when it points to customer
 * support, and the thumbs when it can be rated.
 */
export function ChatReplyBlock({
  reply,
  name,
  shopHosts,
  onRate,
  onShopLink,
}: {
  reply: ChatReply;
  name: string;
  shopHosts: readonly (string | null | undefined)[];
  /** Left out: the reply cannot be rated now. */
  onRate?: (helpful: boolean) => void;
  onShopLink?: () => void;
}) {
  return (
    <div className="flex flex-col gap-2" data-chat-reply={reply.kind}>
      <AssistantBubble name={name}>
        <ReplyText
          text={reply.text}
          shopHosts={shopHosts}
          onShopLink={onShopLink}
        />
      </AssistantBubble>
      <ChatProducts products={reply.products ?? []} onOpen={onShopLink} />
      <ChatSupportDetails support={reply.support} className="max-w-[88%]" />
      {reply.id !== null && onRate && (
        <ChatThumbs helpful={reply.helpful} onRate={onRate} />
      )}
    </div>
  );
}

/** Three dots while the reply is on its way. */
export function TypingDots({ label }: { label: string }) {
  return (
    <div
      data-chat-typing=""
      className="flex items-center gap-1 self-start rounded-3xl rounded-bl-lg bg-white px-4 py-3.5 shadow-[0_0_0_1px_rgb(23_33_27/0.07)]"
    >
      <span className="sr-only">{label}</span>
      {[0, 1, 2].map((dot) => (
        <span
          key={dot}
          aria-hidden="true"
          style={{ animationDelay: `${dot * 160}ms` }}
          className="bg-ink-subtle size-1.5 animate-bounce rounded-full motion-reduce:animate-none"
        />
      ))}
    </div>
  );
}

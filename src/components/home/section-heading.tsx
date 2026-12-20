import { ArrowRight } from "lucide-react";
import NextLink from "next/link";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { isPlainLink, type ShopLink } from "@/lib/navigation/shop-link";

/**
 * The head of a section of cards: the heading with its tagline and, at
 * the right end, the link to the full list and whatever the section adds
 * there (the arrows of a row). One head for the row that scrolls
 * (`ProductRow`) and for the grid (`SectionGrid`), so a section reads the
 * same in either layout.
 *
 * The link can be missing (no `href`: the heading stands alone), lead to
 * a page the router knows by name, to a path it does not know (the proxy
 * adds the language) or to another site, which opens in a new tab.
 */
export function SectionHeading({
  id,
  title,
  tagline,
  href,
  link,
  linkLabel,
  linkLook = "text",
  children,
}: {
  id: string;
  title: string;
  tagline?: string | null;
  /** Where the link to the full list leads; without it there is no link. */
  href?: ShopLink | null;
  /** The visible text of the link to the full list. */
  link: string;
  /** Its spoken name, naming the list: "See all Rice". */
  linkLabel: string;
  /** The link to the full list: text, or a glass pill with an arrow. */
  linkLook?: "text" | "pill";
  /** What stands after the link: the arrows of a row. */
  children?: ReactNode;
}) {
  const linkStyles = cn(
    "flex items-center rounded-full font-semibold whitespace-nowrap transition-[background-color,color,box-shadow] duration-200",
    linkLook === "pill"
      ? "glass-soft text-ink hover:shadow-lift min-h-11 gap-2 px-4 text-[0.9375rem] hover:bg-white/90"
      : "text-leaf-700 hover:bg-leaf-50/80 min-h-9 px-3 text-[0.9375rem]",
  );
  const linkText = (
    <>
      {link}
      {linkLook === "pill" && (
        <ArrowRight aria-hidden="true" className="size-4" />
      )}
    </>
  );

  return (
    <div className="flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2
          id={id}
          className="font-display text-ink text-[1.625rem] sm:text-3xl"
        >
          {title}
        </h2>
        {tagline && (
          <p className="text-ink-muted mt-1 text-[0.9375rem]">{tagline}</p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        {href == null ? null : !isPlainLink(href) ? (
          <Link href={href} aria-label={linkLabel} className={linkStyles}>
            {linkText}
          </Link>
        ) : href.external ? (
          <a
            href={href.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={linkLabel}
            className={linkStyles}
          >
            {linkText}
          </a>
        ) : (
          // A path the shop does not know by name: the proxy adds the language.
          <NextLink
            href={href.url}
            aria-label={linkLabel}
            className={linkStyles}
          >
            {linkText}
          </NextLink>
        )}
        {children}
      </div>
    </div>
  );
}

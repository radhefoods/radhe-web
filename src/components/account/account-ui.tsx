import { Package } from "lucide-react";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";

/*
 * The pieces every page of the account is drawn with (owner, 2026-12-25:
 * design A01 "Hairline Sidebar" of the Account area lab). The account
 * stands on the page without boxes: a list is rows between hairlines, a
 * section is a headline and what belongs to it, and glass is kept for the
 * few things that float (the summary beside a form). Every colour is a
 * token of the theme, so the account follows the theme as a whole.
 *
 * A piece widens by the room of the nearest container (`@container`), not
 * by the window: the page's column is one, and so is a list of orders, so
 * that a list in a narrow column keeps its narrow shape on a wide screen.
 */

/** The headline of a section of a page: "Your latest orders". */
export const sectionTitle =
  "text-ink text-lg leading-[1.3] font-bold tracking-[-0.015em]";

/** The headline of a block inside a page: "Payment", "Items". */
export const blockTitle = "text-ink text-base font-bold tracking-[-0.01em]";

/** A list as rows between hairlines. */
export const rows = "border-line divide-line divide-y border-y";

/** One row of such a list: what it is, and what it offers at its end. */
export const row = "flex min-w-0 items-center gap-3.5 py-3";

/** A link in a line of text. */
export const textLink =
  "text-leaf-700 tap-pad rounded-xs font-semibold underline decoration-1 underline-offset-[3px] hover:decoration-2";

/** A small label in tracked capitals: "HOME", "YOUR CODE". */
export const smallCaps =
  "text-ink-subtle text-[0.75rem] font-bold tracking-[0.08em] uppercase";

/** A row that is one link: it lights up as a whole, a little past its text. */
export const rowLink =
  "ease-glass -mx-2 rounded-sm px-2 transition-[background-color] duration-200 hover:bg-ink/5";

/** The quiet word that deletes or takes something back. */
export const quietDanger = "text-red-800 hover:bg-red-50/80";

/**
 * A section of a page: its headline, something at the end of that line
 * ("All orders"), and what belongs to it.
 */
export function Section({
  title,
  titleId,
  action,
  heading: Heading = "h2",
  className,
  children,
}: {
  title: ReactNode;
  /** Names the section for a screen reader. */
  titleId?: string;
  /** Stands at the end of the headline's line. */
  action?: ReactNode;
  heading?: "h2" | "h3";
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={titleId}
      className={cn("grid min-w-0 content-start gap-2.5", className)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <Heading id={titleId} className={sectionTitle}>
          {title}
        </Heading>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A block of a page with a smaller headline: one part of an order. */
export function Block({
  title,
  titleId,
  id,
  heading: Heading = "h2",
  className,
  children,
}: {
  title: ReactNode;
  titleId?: string;
  /** A place in the page a link can jump to. */
  id?: string;
  heading?: "h2" | "h3";
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className={cn("grid min-w-0 content-start gap-2.5", className)}
    >
      <Heading id={titleId} className={blockTitle}>
        {title}
      </Heading>
      {children}
    </section>
  );
}

const tile =
  "text-ink-subtle grid size-11 shrink-0 place-items-center overflow-hidden rounded-xs bg-white shadow-[0_0_0_1px_rgb(23_33_27/0.07)]";

/**
 * The picture of a product, small: it stands on white, as every product
 * picture of the shop does. Without a picture, a parcel. It always stands
 * beside the name of its product, so it is not read aloud; `alt` says
 * what it shows all the same (`productImageAlt`).
 */
export function Thumb({
  src,
  alt = "",
  className,
}: {
  src: string | null | undefined;
  alt?: string;
  className?: string;
}) {
  return (
    <span aria-hidden="true" className={cn(tile, className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          width={88}
          height={88}
          loading="lazy"
          className="size-full object-contain p-[3px]"
        />
      ) : (
        <Package aria-hidden="true" className="size-5" />
      )}
    </span>
  );
}

/** A few pictures of an order, each a little over the one before. */
export function Thumbs({
  pictures,
  className,
}: {
  pictures: readonly (string | null | undefined)[];
  className?: string;
}) {
  if (pictures.length === 0) return null;
  return (
    <span aria-hidden="true" className={cn("flex", className)}>
      {pictures.map((src, index) => (
        <Thumb
          key={index}
          src={src}
          className={
            index > 0
              ? "-ml-2.5 shadow-[0_0_0_2px_var(--color-canvas)]"
              : undefined
          }
        />
      ))}
    </span>
  );
}

/**
 * What a page says when it has nothing to list: a line or two between the
 * hairlines a list would have, and one way on.
 */
export function EmptyNote({
  title,
  action,
  className,
  children,
}: {
  title?: ReactNode;
  /** A button or link that leads on. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "border-line grid justify-items-start gap-2 border-y py-7",
        className,
      )}
    >
      {title && <h2 className={sectionTitle}>{title}</h2>}
      <p className="text-ink-muted max-w-[44rem]">{children}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Rows that shimmer while a list is on its way. */
export function RowsSkeleton({
  count = 3,
  className,
}: {
  count?: number;
  /** The height of one row. */
  className?: string;
}) {
  return (
    <div className="grid gap-2.5" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <Skeleton key={index} className={cn("h-16 rounded-sm", className)} />
      ))}
    </div>
  );
}

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { pageWindow } from "@/features/catalogue/listing-state";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

type Href = ComponentProps<typeof Link>["href"];

// One size for every control of the row: 44 px wide and high, to tap, its
// content in the middle. Only the current page has a ground (owner,
// 2026-12-25), and that ground is a circle (owner, the same day, late
// evening: "a perfect circular button"; the squircle of the shop's glass
// before, which a browser that draws it shows as a rounded square). The
// others keep that squircle for the breath of grey under the pointer.
const pageLink =
  "grid size-11 place-items-center rounded-full transition-[background-color,color,transform,translate,scale] duration-200 ease-[var(--ease-glass)]";
const quiet =
  "text-ink hover:bg-ink/7 active:bg-ink/10 [corner-shape:squircle] active:scale-95";
/** The current page: a full radius on a square of 44 px, so a circle. */
const current = "leaf-gradient text-white";

/**
 * The pages of a list as plain numbers with an arrow at either end (owner,
 * 2026-12-25; every number and arrow was a tile of glass before): the
 * first, the last and those around the current one, the gaps as dots.
 * Only the current page has a ground, a circle of leaf with its number in
 * the middle; the other numbers and the arrows stand on the page without
 * a box, an edge or a shadow, and take a breath of grey under the pointer. Every control is 44
 * px wide and high, and the keyboard's focus shows as the shop's outline.
 * Every number is a link, so the pages work without scripts and can be
 * shared. Rendered only when there is more than one page. The product
 * lists, the reviews and the blog share it.
 */
export function Pagination({
  page,
  totalPages,
  hrefOf,
  labels,
  className,
}: {
  page: number;
  totalPages: number;
  /** The address of a page of the list. */
  hrefOf: (page: number) => Href;
  labels: {
    /** The spoken name of the navigation: "Pages". */
    pagination: string;
    previous: string;
    next: string;
    /** The spoken name of a number: "Page 2 of 5". */
    pageOf: (page: number, total: number) => string;
  };
  className?: string;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav
      aria-label={labels.pagination}
      className={cn("flex items-center justify-center gap-1", className)}
    >
      <PageLink
        href={page > 1 ? hrefOf(page - 1) : null}
        label={labels.previous}
        rel="prev"
      >
        <ChevronLeft aria-hidden="true" className="size-5" />
      </PageLink>
      {pageWindow(page, totalPages).map((number, index) =>
        number === null ? (
          <span
            key={`gap-${index}`}
            aria-hidden="true"
            className="text-ink-subtle px-1"
          >
            …
          </span>
        ) : (
          <Link
            key={number}
            href={hrefOf(number)}
            aria-current={number === page ? "page" : undefined}
            aria-label={labels.pageOf(number, totalPages)}
            className={cn(
              pageLink,
              "text-[0.9375rem] font-semibold tabular-nums",
              number === page ? current : quiet,
            )}
          >
            {number}
          </Link>
        ),
      )}
      <PageLink
        href={page < totalPages ? hrefOf(page + 1) : null}
        label={labels.next}
        rel="next"
      >
        <ChevronRight aria-hidden="true" className="size-5" />
      </PageLink>
    </nav>
  );
}

function PageLink({
  href,
  label,
  rel,
  children,
}: {
  href: Href | null;
  label: string;
  rel: "prev" | "next";
  children: ReactNode;
}) {
  if (!href) {
    return (
      <span aria-hidden="true" className={cn(pageLink, "text-ink-subtle/45")}>
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      rel={rel}
      aria-label={label}
      className={cn(pageLink, quiet)}
    >
      {children}
    </Link>
  );
}

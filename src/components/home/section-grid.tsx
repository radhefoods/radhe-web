import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { SectionHeading } from "./section-heading";

/**
 * A section whose cards all show at once (the layout `full_grid` of a
 * section of the admin's homepage, homepage.md 1.4): under the head of a
 * row, the cards in as many rows as they need. Nothing scrolls sideways
 * and there are no arrows.
 *
 * The columns are the cards a row shows at rest: two on phones, three
 * from `sm`, four from `lg`, five from `xl`, with the row's gaps. So a
 * card is as wide here as in a row above or below it (on phones a little
 * wider, since no sliver of a third card is shown), and every card of a
 * line of the grid is as tall as the tallest.
 */
/** The grid itself: also the list of the page of one section. */
export const sectionGridStyles =
  "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5";

export function SectionGrid({
  children,
  ...heading
}: Omit<ComponentProps<typeof SectionHeading>, "children"> & {
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={heading.id}>
      <SectionHeading {...heading} />
      <ul data-layout="grid" className={cn("mt-5", sectionGridStyles)}>
        {children}
      </ul>
    </section>
  );
}

/** One card of the grid; the grid gives it its width. */
export function SectionGridItem({ children }: { children: ReactNode }) {
  return <li className="min-w-0">{children}</li>;
}

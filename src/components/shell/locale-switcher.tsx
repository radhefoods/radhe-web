"use client";

import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { locales, type Locale } from "@/i18n/routing";
import { cn } from "@/lib/cn";

type Href = ComponentProps<typeof Link>["href"];
type Alternates = Partial<Record<Locale, Href>>;

// The language switch keeps the customer on the same page. Most pages have
// the same address pattern in both languages; products and categories have
// a translated slug, which only the page knows. Such a page tells the
// switch through `<LocaleAlternates>`.

const AlternatesContext = createContext<{
  alternates: Alternates;
  setAlternates: (alternates: Alternates) => void;
}>({ alternates: {}, setAlternates: () => {} });

export function LocaleAlternatesProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [alternates, setAlternates] = useState<Alternates>({});
  const value = useMemo(() => ({ alternates, setAlternates }), [alternates]);
  return (
    <AlternatesContext.Provider value={value}>
      {children}
    </AlternatesContext.Provider>
  );
}

/** Rendered by a page whose address differs per language. Shows nothing. */
export function LocaleAlternates({ hrefs }: { hrefs: Alternates }) {
  const { setAlternates } = useContext(AlternatesContext);
  // The hrefs are small plain objects: compare them by content.
  const key = JSON.stringify(hrefs);
  useEffect(() => {
    setAlternates(JSON.parse(key) as Alternates);
    return () => setAlternates({});
  }, [key, setAlternates]);
  return null;
}

/**
 * EN | DE. In the header the two stand side by side as plain words, the
 * current one on a breath of grey (`toggle`; owner, 2026-11-30: header
 * "Frosted Bar"). The header is the one place that shows it: the footer
 * had it as a segmented control (`pill`: a frosted track, the current
 * language on a white thumb with a soft shadow; 2026-10-31) until the
 * owner had it removed there on 2027-01-02, and no page uses that look
 * now. A page that shows the switch twice makes the second one a plain
 * group (`landmark={false}`): two navigations of one name would leave a
 * screen reader's list of landmarks with two entries it cannot tell apart.
 */
export function LocaleSwitcher({
  look = "pill",
  landmark = true,
  className,
}: {
  look?: "pill" | "toggle";
  landmark?: boolean;
  className?: string;
}) {
  const t = useTranslations("language");
  const tNav = useTranslations("nav");
  const locale = useLocale();
  const pathname = usePathname();
  const params = useParams();
  const { alternates } = useContext(AlternatesContext);
  const toggle = look === "toggle";
  const Frame = landmark ? "nav" : "div";

  return (
    <Frame
      role={landmark ? undefined : "group"}
      aria-label={tNav("switchTo")}
      className={className}
    >
      <ul
        className={cn(
          "flex items-center font-bold",
          toggle
            ? "text-[0.84375rem]"
            : "bg-ink/6 gap-0.5 rounded-full p-0.5 text-[0.8125rem]",
        )}
      >
        {locales.map((other) => {
          const active = other === locale;
          const href =
            alternates[other] ??
            // The same page; its address pattern is filled with the current
            // parameters (a product page then redirects to its own slug).
            ({ pathname, params } as unknown as Href);
          return (
            <li key={other}>
              <Link
                href={href}
                locale={other}
                lang={other}
                hrefLang={other}
                aria-current={active ? "true" : undefined}
                aria-label={t(other)}
                className={cn(
                  "ease-glass grid place-items-center rounded-full uppercase transition-[background-color,color,box-shadow] duration-200",
                  toggle ? "h-9 min-w-9 px-2" : "h-8 min-w-9 px-2.5",
                  active
                    ? toggle
                      ? "text-ink bg-ink/8"
                      : "text-ink bg-white shadow-[0_1px_2px_rgb(23_33_27/0.08),0_2px_8px_-2px_rgb(23_33_27/0.12)]"
                    : toggle
                      ? "text-ink-muted hover:text-ink"
                      : "text-ink-muted hover:text-ink hover:bg-white/50",
                )}
              >
                {other}
              </Link>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}

import {
  ArrowRight,
  CircleHelp,
  Compass,
  Grid2x2,
  Heart,
  Truck,
} from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { CategoryIcon } from "@/components/catalogue/category-icon";
import { buttonStyles } from "@/components/ui/button";
import { shopCategories } from "@/features/catalogue/categories";
import { categoryIconKey } from "@/features/catalogue/category-icon";
import { getCategories } from "@/features/catalogue/data";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";

/** The ways on from a page that does not exist, in the order shown. */
const WAYS = [
  { key: "categories", href: "/categories", icon: Grid2x2 },
  { key: "wishlist", href: "/wishlist", icon: Heart },
  { key: "delivery", href: "/delivery-and-payment", icon: Truck },
  { key: "help", href: "/faq", icon: CircleHelp },
] as const;

/** How many categories the page offers as pills. */
const CATEGORIES = 8;

const numeral =
  "from-leaf-500 to-leaf-700 bg-linear-to-b bg-clip-text text-transparent";

/**
 * The page of an address the shop does not know, in the language of the
 * address and with the status 404 (owner, 2026-12-20: "beautiful, premium",
 * with ways back to shopping; a pill "404", a title and one button until
 * then). Inside the frame of the shop, so the header's search and menus
 * are there too.
 *
 * A panel of glass says what happened: "404" in leaf with a compass in a
 * medallion of glass as its nought (it swings once as the page arrives),
 * the title, one sentence, and the two ways most visitors want: back to
 * the home page and to all products. Under it four tiles lead on (all
 * categories, the wishlist, delivery and payment, questions and answers),
 * and a last panel offers the first categories of the shop as pills.
 *
 * The categories are the ones the header already asked for (one request
 * per page); while the API does not answer, the pills are left out and
 * the page stands without them. The shop has one look, light: there is no
 * dark variant of any page, so this one has none either.
 */
export default async function NotFound() {
  const [t, locale] = await Promise.all([
    getTranslations("notFound"),
    getLocale(),
  ]);
  const categories = shopCategories(await getCategories(locale as Locale));

  return (
    <div className="container-page space-y-3 py-6 sm:space-y-4 sm:py-10">
      <section
        aria-labelledby="not-found-title"
        className="glass-strong glass-sheen motion-safe:animate-rise overflow-hidden rounded-3xl px-5 py-10 text-center sm:px-10 sm:py-14"
      >
        {/* A glow of leaf behind the number. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -z-1 h-80 w-[min(44rem,120%)] -translate-x-1/2 -translate-y-1/3 rounded-full bg-[radial-gradient(closest-side,rgb(33_138_89/0.2),transparent)]"
        />
        <p className="glass-soft text-leaf-700 mx-auto inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold tracking-[0.1em] uppercase">
          <span
            aria-hidden="true"
            className="bg-leaf-600 size-2 rounded-full shadow-[0_0_0_3px_rgb(21_122_75/0.18)]"
          />
          {t("eyebrow")}
        </p>
        <p
          aria-hidden="true"
          className="font-display mt-6 flex items-center justify-center gap-[0.06em] text-[6rem] leading-none tabular-nums sm:mt-7 sm:text-[9.5rem]"
        >
          <span className={numeral}>4</span>
          <span className="text-leaf-600 mx-[0.03em] grid size-[0.8em] place-items-center rounded-full bg-white/75 shadow-[inset_0_2px_0_#fff,0_0_0_1px_rgb(255_255_255/0.8),0_0_0_0.07em_rgb(33_138_89/0.12),0_0.2em_0.36em_-0.2em_rgb(21_122_75/0.6)]">
            <Compass
              className="motion-safe:animate-wiggle size-[0.46em]"
              strokeWidth={1.7}
            />
          </span>
          <span className={numeral}>4</span>
        </p>
        <h1
          id="not-found-title"
          className="font-display text-ink mt-6 text-3xl sm:text-4xl"
        >
          {t("title")}
        </h1>
        <p className="text-ink-muted mx-auto mt-3 max-w-xl text-pretty sm:text-lg">
          {t("text")}
        </p>
        <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <Link href="/" className={buttonStyles({ size: "lg" })}>
            {t("home")}
            <ArrowRight aria-hidden="true" className="size-[1.125rem]" />
          </Link>
          <Link
            href="/products"
            className={buttonStyles({ variant: "secondary", size: "lg" })}
          >
            {t("products")}
          </Link>
        </div>
      </section>

      <nav aria-label={t("waysTitle")}>
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {WAYS.map(({ key, href, icon: Icon }) => (
            <li key={key} className="grid">
              <Link
                href={href}
                className="group glass hover:shadow-lift ease-glass hold-pointer relative flex h-full flex-col gap-3 rounded-2xl p-4 transition-[box-shadow,translate,background-color] duration-300 hover:-translate-y-1 hover:bg-white/85 sm:p-5"
              >
                <span className="flex items-center justify-between">
                  <span
                    aria-hidden="true"
                    className="bg-leaf-50 text-leaf-700 group-hover:leaf-gradient group-hover:shadow-leaf grid size-11 place-items-center rounded-full shadow-[inset_0_1px_0_rgb(255_255_255/0.8),inset_0_0_0_1px_rgb(15_92_56/0.07)] transition-[background-color,color,box-shadow] duration-200 group-hover:text-white"
                  >
                    <Icon className="size-5" />
                  </span>
                  <ArrowRight
                    aria-hidden="true"
                    className="text-leaf-700 ease-glass size-[1.125rem] -translate-x-1 opacity-0 transition-[opacity,translate] duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
                    strokeWidth={2.4}
                  />
                </span>
                <span className="grid gap-0.5">
                  <span className="font-display text-ink text-[1.0625rem] leading-tight">
                    {t(`ways.${key}.title`)}
                  </span>
                  <span className="text-ink-muted text-[0.8125rem] leading-snug sm:text-sm">
                    {t(`ways.${key}.text`)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {categories.length > 0 && (
        <section
          aria-labelledby="not-found-categories"
          className="glass rounded-3xl p-5 sm:p-6"
        >
          <h2
            id="not-found-categories"
            className="font-display text-ink text-lg sm:text-xl"
          >
            {t("popular")}
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {categories.slice(0, CATEGORIES).map((category) => (
              <li key={category.id}>
                <Link
                  href={{
                    pathname: "/category/[slug]",
                    params: { slug: category.slug },
                  }}
                  className="glass-soft text-ink hover:text-leaf-700 ease-glass inline-flex min-h-10 items-center gap-2 rounded-full py-1.5 pr-4 pl-3 text-sm font-semibold transition-[background-color,color,scale] duration-200 hover:bg-white/90 active:scale-[0.97]"
                >
                  <CategoryIcon
                    name={categoryIconKey(category)}
                    className="text-leaf-600 size-[1.0625rem] shrink-0"
                  />
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

import { ArrowRight, Heart, MapPin, Package } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ComponentProps, ReactNode } from "react";
import { Logo } from "@/components/shell/logo";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { AuthCover, type AuthSide } from "./auth-cover";

type Href = ComponentProps<typeof Link>["href"];

/**
 * The frame of the sign-in, sign-up and password pages (owner, 2026-11-30:
 * "Sliding Panels", design 03 of the Glass System Lab): one wide slab of
 * frosted glass in two halves. One half holds the page, its title and its
 * form; a green cover lies on the other and says what the other page is
 * for, with the way there. Signing in, "Forgot password?" and the new
 * password stand on the left half (`side="in"`), creating an account with
 * its emailed code on the right (`side="up"`); between the two the cover
 * slides across (`AuthCover`). The link on the cover is the one way from
 * one page to the other, so the forms carry none of their own.
 *
 * Below `lg` the halves stand under each other: the form, then the cover
 * as a short card with its sentence and its link.
 */
export async function AuthPage({
  title,
  intro,
  side = "in",
  switchHref,
  children,
}: {
  title: string;
  intro?: ReactNode;
  side?: AuthSide;
  /** The other page: sign-up from the left half, sign-in from the right. */
  switchHref: Href;
  children: ReactNode;
}) {
  const [t, tNav] = await Promise.all([
    getTranslations("auth"),
    getTranslations("nav"),
  ]);
  const up = side === "up";
  // What an account is for, from the header's panel of a visitor.
  const benefits = up
    ? ([
        [Package, tNav("menu.benefitOrders")],
        [Heart, tNav("menu.benefitWishlist")],
      ] as const)
    : ([
        [Package, tNav("menu.benefitOrders")],
        [MapPin, tNav("menu.benefitAddresses")],
      ] as const);

  return (
    <div className="container-page py-6 sm:py-10">
      <div className="glass shadow-float mx-auto grid w-full max-w-[65.625rem] overflow-hidden rounded-[2rem] lg:min-h-[38.75rem] lg:grid-cols-2 lg:rounded-[2.375rem]">
        <section
          aria-labelledby="auth-title"
          className={cn(
            "grid content-center px-5 py-8 sm:px-9 lg:row-start-1 lg:px-[3.125rem]",
            up ? "lg:col-start-2" : "lg:col-start-1",
          )}
        >
          <div className="animate-rise grid gap-[1.125rem] [animation-delay:120ms]">
            <header className="grid gap-2">
              <h1
                id="auth-title"
                className="font-display text-ink text-[1.8125rem] leading-[1.12]"
              >
                {title}
              </h1>
              {intro && (
                <p className="text-ink-muted max-w-[46ch] text-[0.9375rem]">
                  {intro}
                </p>
              )}
            </header>
            {children}
          </div>
        </section>

        <AuthCover
          side={side}
          className={cn(
            "leaf-cover grid content-center px-5 py-7 sm:px-9 lg:row-start-1 lg:px-[3.25rem] lg:py-12",
            up ? "lg:col-start-1" : "lg:col-start-2",
          )}
        >
          {/* Two rings of light, as on a pane of glass. */}
          <i
            aria-hidden="true"
            className="pointer-events-none absolute -top-[6.25rem] -right-[6.875rem] size-[18.75rem] rounded-full bg-[radial-gradient(circle_at_30%_26%,rgb(255_255_255/0.3),rgb(255_255_255/0.05)_60%)] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.24)] max-lg:hidden"
          />
          <i
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[4.375rem] -left-[4.375rem] size-[11.875rem] rounded-full bg-[radial-gradient(circle_at_30%_26%,rgb(255_255_255/0.3),rgb(255_255_255/0.05)_60%)] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.24)] max-lg:hidden"
          />
          <div className="relative grid justify-items-start gap-3 lg:gap-4">
            <span className="mb-2.5 rounded-md bg-white/92 px-3.5 py-2 shadow-[0_14px_26px_-16px_rgb(0_0_0/0.5)] max-lg:hidden">
              <Logo className="h-[2.125rem]" />
            </span>
            <p className="font-display text-2xl leading-[1.1] lg:text-[2.0625rem]">
              {t(up ? "cover.upTitle" : "cover.inTitle")}
            </p>
            <p className="max-w-[34ch] text-[0.9375rem] text-white/90 lg:text-base">
              {t(up ? "cover.upText" : "cover.inText")}
            </p>
            <ul className="my-1 grid gap-2.5 max-lg:hidden">
              {benefits.map(([Icon, text]) => (
                <li
                  key={text}
                  className="flex items-center gap-3 font-semibold text-white/95"
                >
                  <Icon
                    aria-hidden="true"
                    className="size-[1.125rem] shrink-0"
                  />
                  {text}
                </li>
              ))}
            </ul>
            <Link
              href={switchHref}
              className="group/ghost ease-glass mt-1 inline-flex min-h-12 items-center gap-[0.5625rem] rounded-full bg-white/14 px-[1.625rem] font-semibold shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.72)] transition-[background-color,transform,translate,scale] duration-200 hover:-translate-y-px hover:bg-white/26 focus-visible:outline-white lg:mt-2 lg:min-h-13"
            >
              {up ? t("signIn") : t("createAccount")}
              <ArrowRight
                aria-hidden="true"
                strokeWidth={2.25}
                className="ease-glass size-[1.125rem] transition-transform duration-200 group-hover/ghost:translate-x-0.5"
              />
            </Link>
          </div>
        </AuthCover>
      </div>
    </div>
  );
}

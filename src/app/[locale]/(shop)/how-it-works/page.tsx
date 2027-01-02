import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RewardsRules } from "@/components/rewards/rewards-rules";
import { buttonStyles } from "@/components/ui/button";
import { getPaymentWays } from "@/features/payments/data";
import { paymentList } from "@/features/payments/payment-methods";
import { Link } from "@/i18n/navigation";
import { localeOf } from "@/i18n/locale";
import { REVALIDATE, serverApi } from "@/lib/api/server";
import type { RewardsProgram } from "@/lib/api/types";
import { alternates, sameHref } from "@/lib/seo/alternates";
import { JsonLd } from "@/lib/seo/json-ld";

type Props = PageProps<"/[locale]/how-it-works">;

const QUESTIONS = [1, 2, 3, 4, 5, 6] as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations("help.howItWorks");
  return {
    title: t("title"),
    description: t("metaDescription"),
    alternates: alternates(locale, sameHref("/how-it-works")),
  };
}

/**
 * The rules of the coins (REWARDS 8), or `null` while the program is off,
 * on an API without it (404), or when the API cannot be reached: the page
 * then simply has no coins section.
 */
async function programOf(): Promise<RewardsProgram | null> {
  try {
    const { program } = await serverApi.getRewardsProgram({
      next: { revalidate: REVALIDATE.settings },
    });
    return program.enabled ? program : null;
  } catch {
    return null;
  }
}

/**
 * The shop explained: three steps, the coins while the program is on,
 * then the questions customers ask.
 */
export default async function HowItWorksPage({ params }: Props) {
  const locale = await localeOf(params);
  const [t, tHome, tRewards, tCommon, program, paymentWays] = await Promise.all(
    [
      getTranslations("help.howItWorks"),
      getTranslations("home"),
      getTranslations("rewards"),
      getTranslations("common"),
      programOf(),
      getPaymentWays(),
    ],
  );
  // The ways of paying the API names now (doc 10.6); without them the
  // two sentences about paying name none.
  const methods = paymentList(paymentWays, locale, tCommon("listOr"));
  const steps = [
    { title: tHome("step1Title"), text: tHome("step1Text") },
    {
      title: tHome("step2Title"),
      text: methods ? tHome("step2Text", { methods }) : tHome("step2TextPlain"),
    },
    { title: tHome("step3Title"), text: tHome("step3Text") },
  ];
  const faq = QUESTIONS.map((n) => ({
    question: t(`q${n}`),
    answer:
      n === 2 ? (methods ? t("a2", { methods }) : t("a2Plain")) : t(`a${n}`),
  }));

  return (
    <article className="container-page max-w-4xl space-y-8 py-6 sm:py-10">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faq.map(({ question, answer }) => ({
            "@type": "Question",
            name: question,
            acceptedAnswer: { "@type": "Answer", text: answer },
          })),
        }}
      />
      <header className="space-y-3">
        <h1 className="font-display text-ink text-3xl sm:text-4xl">
          {t("title")}
        </h1>
        <p className="max-w-2xl text-lg">{t("intro")}</p>
      </header>

      <ol className="grid gap-3 sm:gap-4 md:grid-cols-3">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="glass flex flex-col gap-3 rounded-2xl p-6"
          >
            <span
              aria-hidden="true"
              className="font-display text-ink bg-wheat-400 grid size-10 place-items-center rounded-full text-lg shadow-[inset_0_1px_0_rgb(255_255_255/0.5)]"
            >
              {index + 1}
            </span>
            <h2 className="font-display text-xl">{step.title}</h2>
            <p className="text-ink-muted text-[0.9375rem]">{step.text}</p>
          </li>
        ))}
      </ol>

      {program && (
        <section
          id="coins"
          aria-labelledby="how-coins"
          className="scroll-mt-28 space-y-4"
        >
          <h2
            id="how-coins"
            className="font-display text-ink text-2xl sm:text-3xl"
          >
            {tRewards("publicTitle")}
          </h2>
          <p className="text-ink-muted max-w-2xl">{tRewards("publicIntro")}</p>
          <RewardsRules program={program} />
          <Link
            href="/account/coins"
            className="text-leaf-700 tap-pad inline-block rounded-xs font-bold underline underline-offset-4"
          >
            {tRewards("publicLink")}
          </Link>
        </section>
      )}

      <section aria-labelledby="how-faq" className="space-y-4">
        <h2 id="how-faq" className="font-display text-ink text-2xl sm:text-3xl">
          {t("faqTitle")}
        </h2>
        <dl className="glass-strong divide-ink/8 divide-y rounded-3xl px-5 sm:px-6">
          {faq.map(({ question, answer }) => (
            <div key={question} className="py-5">
              <dt className="font-display text-lg">{question}</dt>
              <dd className="text-ink-muted mt-1.5 max-w-prose">{answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Link href="/products" className={buttonStyles({ size: "lg" })}>
        {t("cta")}
      </Link>
    </article>
  );
}

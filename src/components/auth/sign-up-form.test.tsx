import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import { SignUpForm } from "./sign-up-form";

// "Create your account" as the server sends it: the notice of account
// creation above the button (owner, 2026-12-28), word for word and with
// its two links, and the box for marketing emails with the heading and
// the words of the API, optional and never ticked. No call is made.

vi.mock("@/lib/api/browser", () => ({ api: {} }));
vi.mock("@/features/session/session", () => ({
  useSession: () => ({ status: "guest", customer: null }),
  useSessionActions: () => ({ signedIn: () => {} }),
}));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  Link: ({
    href,
    children,
    className,
  }: {
    href: string | { pathname: string };
    children: ReactNode;
    className?: string;
  }) => (
    <a
      href={typeof href === "string" ? href : href.pathname}
      className={className}
    >
      {children}
    </a>
  ),
}));

const LABEL = { en: "Marketing emails", de: "Marketing-E-Mails" };
const TEXT = {
  en: "I agree to receive exclusive deals and special promotions. I can unsubscribe at any time.",
  de: "Ich stimme zu, exklusive Angebote und Sonderaktionen zu erhalten. Ich kann mich jederzeit abmelden.",
};

function page(
  locale: "en" | "de" = "en",
  props: Partial<React.ComponentProps<typeof SignUpForm>> = {},
): string {
  const messages = locale === "en" ? en : de;
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{
        auth: messages.auth,
        errors: messages.errors,
        common: messages.common,
      }}
    >
      <SignUpForm
        returnTo="/account"
        newsLabel={LABEL[locale]}
        newsText={TEXT[locale]}
        {...props}
      />
    </NextIntlClientProvider>,
  );
}

/** The words of a piece of HTML, as they are read. */
const words = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+([.,])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

/** The notice, from its opening tag to its closing one. */
function notice(html: string): string {
  const start = html.indexOf("<p data-account-notice");
  expect(start).toBeGreaterThan(-1);
  return html.slice(start, html.indexOf("</p>", start) + 4);
}

/** The links of a piece of HTML as `[address, text]`. */
const links = (html: string) =>
  [...html.matchAll(/<a href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map(
    ([, href, text]) => [href, text],
  );

describe("the notice of account creation (owner, 2026-12-28)", () => {
  it("is the owner's sentence, word for word", () => {
    expect(words(notice(page()))).toBe(
      "By creating an account, you agree to our Terms of Service and acknowledge our Privacy Policy.",
    );
    expect(words(notice(page("de")))).toBe(
      "Mit der Erstellung eines Kontos stimmen Sie unseren Allgemeinen Geschäftsbedingungen zu und nehmen unsere Datenschutzerklärung zur Kenntnis.",
    );
  });

  it("links to the terms and to the privacy policy of the shop", () => {
    expect(links(notice(page()))).toEqual([
      ["/legal/terms", "Terms of Service"],
      ["/legal/privacy", "Privacy Policy"],
    ]);
    expect(links(notice(page("de")))).toEqual([
      ["/legal/terms", "Allgemeinen Geschäftsbedingungen"],
      ["/legal/privacy", "Datenschutzerklärung"],
    ]);
  });

  it("stands above the button that creates the account", () => {
    for (const [locale, label] of [
      ["en", "Create account"],
      ["de", "Konto anlegen"],
    ] as const) {
      const html = page(locale);
      const button = html.indexOf('<button type="submit"');
      expect(html.indexOf("<p data-account-notice")).toBeGreaterThan(-1);
      expect(html.indexOf("<p data-account-notice")).toBeLessThan(button);
      expect(html.slice(button)).toContain(label);
    }
  });

  it("is a notice, not a box: nothing is ticked or sent for it", () => {
    const html = page();
    expect(notice(html)).not.toContain("<input");
    // The one checkbox of the form is the box for marketing emails.
    expect(html.match(/type="checkbox"/g)).toHaveLength(1);
    expect(html).not.toMatch(/name="(terms|privacy|accept[^"]*)"/);
  });

  it("replaces the line about the privacy policy alone", () => {
    for (const messages of [en, de]) {
      expect(messages.auth).not.toHaveProperty("legalNote");
    }
    expect(words(page())).not.toContain("How we handle your data");
  });
});

describe("the box for marketing emails at the sign-up", () => {
  /** The box with its words, and the opening tag of its checkbox. */
  function box(html: string): { label: string; input: string } {
    const start = html.indexOf('<label for="sign-up-news"');
    expect(start).toBeGreaterThan(-1);
    const label = html.slice(start, html.indexOf("</label>", start));
    const at = label.indexOf("<input");
    return { label, input: label.slice(at, label.indexOf(">", at) + 1) };
  }

  it("has the heading of the API above it and the words of the API beside it", () => {
    for (const locale of ["en", "de"] as const) {
      const html = page(locale);
      expect(html).toContain(
        `<p id="sign-up-news-heading" class="text-sm font-semibold">${LABEL[locale]}</p>`,
      );
      expect(html.indexOf('id="sign-up-news-heading"')).toBeLessThan(
        html.indexOf('<label for="sign-up-news"'),
      );
      expect(words(box(html).label)).toBe(TEXT[locale]);
    }
  });

  it("is never ticked for the customer and never required", () => {
    const { input } = box(page());
    expect(input).toContain('name="marketingOptIn"');
    expect(input).not.toContain("checked");
    expect(input).not.toContain("required");
  });

  it("stands apart from the notice", () => {
    const html = page();
    expect(html.indexOf('<label for="sign-up-news"')).toBeLessThan(
      html.indexOf("<p data-account-notice"),
    );
    expect(notice(html)).not.toContain(TEXT.en);
  });

  it("has no heading when the API sends none, and is not there without words", () => {
    const bare = page("en", { newsLabel: null });
    expect(bare).not.toContain("sign-up-news-heading");
    expect(words(box(bare).label)).toBe(TEXT.en);
    const none = page("en", { newsText: null });
    expect(none).not.toContain('type="checkbox"');
    expect(none).not.toContain("Marketing emails");
    // The notice does not depend on the box.
    expect(words(notice(none))).toContain("By creating an account");
  });
});

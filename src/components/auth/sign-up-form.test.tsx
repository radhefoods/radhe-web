import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import { SignUpForm } from "./sign-up-form";

// "Create your account" as the server sends it: the notice of account
// creation above the button (owner, 2026-12-28), word for word and with
// its two links, and the box for marketing emails with the words of the
// API, optional and never ticked, and without a heading (owner,
// 2026-12-28). No call is made.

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

/** The heading the API sends for the box; the sign-up does not show it. */
const HEADING = { en: "Marketing emails", de: "Marketing-E-Mails" };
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
      <SignUpForm returnTo="/account" newsText={TEXT[locale]} {...props} />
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
      // "Terms and Conditions" since 2027-01-01: the name the page and the
      // emails use ("Terms of Service" until then).
      "By creating an account, you agree to our Terms and Conditions and acknowledge our Privacy Policy.",
    );
    expect(words(notice(page("de")))).toBe(
      "Mit der Erstellung eines Kontos stimmen Sie unseren Allgemeinen Geschäftsbedingungen zu und nehmen unsere Datenschutzerklärung zur Kenntnis.",
    );
  });

  it("links to the terms and to the privacy policy of the shop", () => {
    expect(links(notice(page()))).toEqual([
      ["/legal/terms", "Terms and Conditions"],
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

  it("has the words of the API beside it, exactly as they come", () => {
    for (const locale of ["en", "de"] as const) {
      expect(words(box(page(locale)).label)).toBe(TEXT[locale]);
    }
  });

  it("has no heading above it, in neither language (owner, 2026-12-28)", () => {
    for (const locale of ["en", "de"] as const) {
      const html = page(locale);
      expect(html).not.toContain("sign-up-news-heading");
      expect(html).not.toContain(HEADING[locale]);
      expect(html).not.toContain('role="group"');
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

  it("is not there without words of the API", () => {
    const none = page("en", { newsText: null });
    expect(none).not.toContain('type="checkbox"');
    // The notice does not depend on the box.
    expect(words(notice(none))).toContain("By creating an account");
  });
});

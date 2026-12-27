import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import { NewsletterBand } from "./newsletter-band";

// The band of the footer as the server sends it: what stands under the
// field (the words of the API's box for news; the owner's line while the
// settings give none), and what the field is described by. No call is
// made.

vi.mock("@/lib/api/browser", () => ({ api: {} }));
// The shop's link puts the language before a path; here the path stands
// as the band names it.
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

function band(
  locale: "en" | "de" = "en",
  privacy = true,
  words: string | null = null,
): string {
  const messages = locale === "en" ? en : de;
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider
        locale={locale}
        messages={{ newsletter: messages.newsletter, errors: messages.errors }}
      >
        <NewsletterBand privacy={privacy} words={words} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

/** The words of a piece of HTML, as they are read. */
function words(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** The element with this id, from its opening tag to its closing one. */
function element(html: string, tag: string, id: string): string {
  const start = html.indexOf(`<${tag} id="${id}"`);
  expect(start, `<${tag} id="${id}">`).toBeGreaterThan(-1);
  const end = html.indexOf(`</${tag}>`, start);
  return html.slice(start, end + tag.length + 3);
}

const ANYTIME =
  "You can unsubscribe anytime, but we think you'll love staying with us!";
const JEDERZEIT =
  "Sie können sich jederzeit abmelden, aber wir sind sicher, dass Sie gerne bei uns bleiben!";

const WORDS =
  "Send me news, offers and reminders of products left in my cart from Radhe Foods by email. I can unsubscribe at any time.";
const WORTE =
  "Ich möchte Neuigkeiten, Angebote und Erinnerungen an Produkte in meinem Warenkorb von Radhe Foods per E-Mail erhalten. Die Abmeldung ist jederzeit möglich.";

describe("what the press of the button agrees to (doc 29 and 35)", () => {
  it("is said in the words of the API, with the privacy policy at their end", () => {
    const print = element(band("en", true, WORDS), "p", "newsletter-consent");
    expect(words(print)).toBe(`${WORDS} Privacy Policy`);
    expect(print).toContain('data-marketing-words=""');
    expect(print.match(/<a /g)).toHaveLength(1);
  });

  it("is said in German on a German page", () => {
    const print = element(band("de", true, WORTE), "p", "newsletter-consent");
    expect(words(print)).toBe(`${WORTE} Datenschutzerklärung`);
  });

  it("takes the place of the shop's own line: one line of small print", () => {
    const html = band("en", true, WORDS);
    expect(words(html)).not.toContain(ANYTIME);
    expect(html.match(/<p /g)).toHaveLength(2);
    expect(band("de", true, WORTE)).not.toContain(JEDERZEIT);
  });

  it("describes the field, so that it is read before the address is sent", () => {
    const html = band("en", true, WORDS);
    const field = html.slice(html.indexOf('<input id="newsletter-email"'));
    expect(field.slice(0, field.indexOf(">"))).toContain(
      'aria-describedby="newsletter-about newsletter-consent"',
    );
  });
});

describe("the small print while the settings give no words", () => {
  it("is the owner's line, with the privacy policy at its end", () => {
    const print = element(band(), "p", "newsletter-consent");
    expect(words(print)).toBe(`${ANYTIME} Privacy Policy`);
    expect(print).not.toContain("data-marketing-words");
    expect(print.match(/<a /g)).toHaveLength(1);
    expect(print).toContain('<a href="/legal/privacy"');
  });

  it("is the same in German", () => {
    const print = element(band("de"), "p", "newsletter-consent");
    expect(words(print)).toBe(`${JEDERZEIT} Datenschutzerklärung`);
    expect(print).toContain('<a href="/legal/privacy"');
  });

  it("has no link while the privacy policy is not published", () => {
    const print = element(band("en", false), "p", "newsletter-consent");
    expect(words(print)).toBe(ANYTIME);
    expect(print).not.toContain("<a ");
  });

  it("has no paragraph of the shop's own about what is agreed to", () => {
    expect(words(band())).not.toContain("By subscribing");
    expect(words(band("de"))).not.toContain("Mit dem Abonnieren");
    expect(en.newsletter).not.toHaveProperty("consent");
    expect(de.newsletter).not.toHaveProperty("consent");
  });
});

describe("what a visitor is told before the address is sent", () => {
  it("the title names the emails and the line under it what they bring", () => {
    const html = band();
    expect(words(html)).toContain("Subscribe to Radhe emails");
    expect(words(element(html, "p", "newsletter-about"))).toBe(
      "Explore South Asian flavours with exclusive offers and inspiring recipes.",
    );
  });

  it("the field is described by that line and by the small print", () => {
    for (const locale of ["en", "de"] as const) {
      const html = band(locale);
      const field = html.slice(html.indexOf('<input id="newsletter-email"'));
      expect(field.slice(0, field.indexOf(">"))).toContain(
        'aria-describedby="newsletter-about newsletter-consent"',
      );
    }
  });

  it("nothing is ticked for the visitor: the press of the button is the yes", () => {
    const html = band();
    expect(html).not.toContain('type="checkbox"');
    expect(html).toContain('aria-label="Subscribe"');
  });
});

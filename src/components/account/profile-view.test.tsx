import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import type { Customer } from "@/lib/api/types";
import { CommunicationForm } from "./profile-view";

// The part of the profile about the emails of the shop, as the server
// sends it: the owner's three texts of 2026-12-25, and what the checkbox
// is named and described by. No call is made.

vi.mock("@/lib/api/browser", () => ({ api: {} }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({}),
  usePathname: () => "/",
}));

function news(locale: "en" | "de" = "en", marketingOptIn = false): string {
  const messages = locale === "en" ? en : de;
  const customer = {
    id: "c1",
    email: "gita@example.com",
    locale,
    communication: {
      marketingOptIn,
      whatsappOptIn: false,
      whatsappNumber: null,
    },
  } as unknown as Customer;
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider
        locale={locale}
        messages={{
          profile: messages.profile,
          newsletter: messages.newsletter,
          address: messages.address,
          common: messages.common,
          errors: messages.errors,
        }}
      >
        <CommunicationForm customer={customer} />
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

/** The opening tag of the checkbox. */
function checkbox(html: string): string {
  const start = html.indexOf('<input type="checkbox"');
  expect(start).toBeGreaterThan(-1);
  return html.slice(start, html.indexOf(">", start) + 1);
}

describe("the emails of the shop in the profile", () => {
  it("says the owner's three texts", () => {
    const html = news();
    expect(words(element(html, "h2", "profile-news"))).toBe(
      "Subscribe to Radhe emails",
    );
    expect(words(element(html, "span", "profile-news-label"))).toBe(
      "I would like to explore South Asian flavours, enjoy exclusive offers, and discover inspiring recipes.",
    );
    expect(words(element(html, "p", "profile-news-hint"))).toBe(
      "You can unsubscribe anytime, but we think you'll love staying with us!",
    );
  });

  it("says them in German", () => {
    const html = news("de");
    expect(words(element(html, "h2", "profile-news"))).toBe(
      "Radhe E-Mails abonnieren",
    );
    expect(words(element(html, "span", "profile-news-label"))).toBe(
      "Ich möchte die Geschmacksvielfalt Südasiens entdecken, exklusive Angebote genießen und inspirierende Rezepte kennenlernen.",
    );
    expect(words(element(html, "p", "profile-news-hint"))).toBe(
      "Sie können sich jederzeit abmelden, aber wir sind sicher, dass Sie gerne bei uns bleiben!",
    );
  });

  it("says the same title and the same line as the band of the footer", () => {
    for (const messages of [en, de]) {
      expect(messages.profile).not.toHaveProperty("newsTitle");
      expect(messages.profile).not.toHaveProperty("newsHint");
    }
    expect(words(news())).not.toContain("News from Radhe Foods");
    expect(words(news("de"))).not.toContain("Neuigkeiten von Radhe Foods");
  });

  it("names the checkbox by the headline and its sentence: a yes to emails", () => {
    const box = checkbox(news());
    expect(box).toContain('aria-labelledby="profile-news profile-news-label"');
    expect(box).toContain('aria-describedby="profile-news-hint"');
  });

  it("is ticked only when the account says yes", () => {
    expect(checkbox(news("en", false))).not.toContain("checked");
    expect(checkbox(news("en", true))).toContain('checked=""');
  });

  it("is one checkbox while WhatsApp is switched off", () => {
    expect(news().match(/type="checkbox"/g)).toHaveLength(1);
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import type { MarketingWords } from "@/features/newsletter/marketing-consent";
import type { Customer } from "@/lib/api/types";
import { CommunicationForm } from "./profile-view";

// The part of the profile about the emails of the shop, as the server
// sends it: the headline of the footer's band, the box with the heading
// and the words of the API and nothing of the shop's own beside it, and
// that the box "agree to the words of today" of 2026-12-27 is gone
// (doc 35, since 2026-12-28). No call is made.

vi.mock("@/lib/api/browser", () => ({ api: {} }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({}),
  usePathname: () => "/",
}));

const WORDS: Record<"en" | "de", MarketingWords> = {
  en: {
    label: "Marketing emails",
    text: "I agree to receive exclusive deals and special promotions. I can unsubscribe at any time.",
  },
  de: {
    label: "Marketing-E-Mails",
    text: "Ich stimme zu, exklusive Angebote und Sonderaktionen zu erhalten. Ich kann mich jederzeit abmelden.",
  },
};

function news({
  locale = "en",
  marketingOptIn = false,
  covers,
  words = WORDS[locale],
}: {
  locale?: "en" | "de";
  marketingOptIn?: boolean;
  /** `marketingCoversCartReminders`, which the shop reads no more; left out as an older API leaves it out. */
  covers?: boolean;
  words?: MarketingWords | null;
} = {}): string {
  const messages = locale === "en" ? en : de;
  const customer = {
    id: "c1",
    email: "gita@example.com",
    locale,
    communication: {
      marketingOptIn,
      whatsappOptIn: false,
      whatsappNumber: null,
      ...(covers !== undefined && { marketingCoversCartReminders: covers }),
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
        <CommunicationForm customer={customer} news={words} />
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

/** The box for news with its label, and the opening tag of its checkbox. */
function box(html: string): { label: string; input: string } {
  const start = html.indexOf('<label for="profile-news-box"');
  expect(start).toBeGreaterThan(-1);
  const label = html.slice(start, html.indexOf("</label>", start));
  const at = label.indexOf("<input");
  return { label, input: label.slice(at, label.indexOf(">", at) + 1) };
}

describe("the emails of the shop in the profile", () => {
  it("has the title of the footer's band as its headline", () => {
    expect(words(element(news(), "h2", "profile-news"))).toBe(
      "Subscribe to Radhe emails",
    );
    expect(words(element(news({ locale: "de" }), "h2", "profile-news"))).toBe(
      "Radhe E-Mails abonnieren",
    );
  });

  it("says the words of the API beside the box, and no others", () => {
    for (const locale of ["en", "de"] as const) {
      expect(words(box(news({ locale })).label)).toBe(WORDS[locale].text);
    }
  });

  it("has the heading of the API above the box, which names the group", () => {
    for (const locale of ["en", "de"] as const) {
      const html = news({ locale });
      expect(words(element(html, "p", "profile-news-box-heading"))).toBe(
        WORDS[locale].label,
      );
      expect(html).toContain(
        'role="group" aria-labelledby="profile-news-box-heading"',
      );
      // Above the box, not inside its words.
      expect(html.indexOf('id="profile-news-box-heading"')).toBeLessThan(
        html.indexOf('<label for="profile-news-box"'),
      );
    }
  });

  it("stands without a heading when the API sends none", () => {
    const html = news({ words: { ...WORDS.en, label: null } });
    expect(html).not.toContain("profile-news-box-heading");
    expect(html).not.toContain('role="group"');
    expect(words(box(html).label)).toBe(WORDS.en.text);
  });

  it("has no sentence of the shop's own for the box", () => {
    for (const messages of [en, de]) {
      expect(messages.profile).not.toHaveProperty("newsLabel");
      expect(messages.profile).not.toHaveProperty("newsTitle");
      expect(messages.profile).not.toHaveProperty("newsHint");
    }
    const html = words(news());
    expect(html).not.toContain("I would like to explore");
    expect(html).not.toContain("You can unsubscribe anytime, but");
  });

  it("shows no box while the settings give no words", () => {
    for (const marketingOptIn of [false, true]) {
      const html = news({ marketingOptIn, covers: false, words: null });
      expect(html).not.toContain('type="checkbox"');
      expect(words(html)).toContain(
        "This setting cannot be shown at the moment.",
      );
    }
  });

  it("is ticked only when the account says yes", () => {
    expect(box(news({ marketingOptIn: false })).input).not.toContain("checked");
    expect(box(news({ marketingOptIn: true, covers: true })).input).toContain(
      'checked=""',
    );
  });

  it("is one checkbox while WhatsApp is switched off", () => {
    expect(news().match(/type="checkbox"/g)).toHaveLength(1);
  });
});

describe('the box "agree to the words of today" (doc 35)', () => {
  it("is gone: every yes in force allows every marketing email", () => {
    // What an API of 2026-12-27 said of a yes to older words, and what
    // the API says since 2026-12-28: the same one box, ticked.
    for (const covers of [false, true, undefined]) {
      for (const locale of ["en", "de"] as const) {
        const html = news({ locale, marketingOptIn: true, covers });
        expect(html.match(/type="checkbox"/g)).toHaveLength(1);
        const { label, input } = box(html);
        expect(words(label)).toBe(WORDS[locale].text);
        expect(input).toContain('checked=""');
        expect(input).not.toContain("aria-describedby");
        expect(html).not.toContain("profile-news-renew");
        expect(html).not.toContain("<button");
      }
    }
  });

  it("has no texts left", () => {
    for (const messages of [en, de]) {
      expect(messages.profile).not.toHaveProperty("newsRenewText");
      expect(messages.profile).not.toHaveProperty("newsRenewOutdated");
      expect(messages.profile).not.toHaveProperty("newsStop");
    }
  });
});

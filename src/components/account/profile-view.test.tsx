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
// sends it: the headline of the footer's band, the box with the words of
// the API and nothing of the shop's own beside it, and what a customer
// sees whose yes is one of before 2026-12-27 (doc 35). No call is made.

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
    version: 2,
    text: "Send me news, offers and reminders of products left in my cart from Radhe Foods by email. I can unsubscribe at any time.",
  },
  de: {
    version: 2,
    text: "Ich möchte Neuigkeiten, Angebote und Erinnerungen an Produkte in meinem Warenkorb von Radhe Foods per E-Mail erhalten. Die Abmeldung ist jederzeit möglich.",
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
  /** `marketingCoversCartReminders`; left out as an older API leaves it out. */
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

describe("a yes to the words of before (doc 35)", () => {
  const before = (locale: "en" | "de" = "en") =>
    news({ locale, marketingOptIn: true, covers: false });

  it("shows the words of today with a box that is not ticked", () => {
    for (const locale of ["en", "de"] as const) {
      const { label, input } = box(before(locale));
      expect(words(label)).toBe(WORDS[locale].text);
      expect(input).not.toContain("checked");
    }
  });

  it("says why the box is there, and describes the box by it", () => {
    const html = before();
    expect(words(element(html, "p", "profile-news-renew"))).toBe(
      "You already get our emails. Our emails can now also remind you of products left in your cart. Tick the box if you want these reminders. Without the tick you keep getting our news as before.",
    );
    expect(box(html).input).toContain('aria-describedby="profile-news-renew"');
    expect(words(element(before("de"), "p", "profile-news-renew"))).toBe(
      "Sie erhalten unsere E-Mails bereits. Unsere E-Mails können Sie jetzt auch an Produkte erinnern, die Sie im Warenkorb gelassen haben. Setzen Sie das Häkchen, wenn Sie diese Erinnerungen möchten. Ohne das Häkchen erhalten Sie unsere Neuigkeiten wie bisher.",
    );
  });

  it("keeps a way to stop the emails beside it", () => {
    expect(before()).toMatch(
      /<button type="button"[^>]*>Unsubscribe from our emails<\/button>/,
    );
    expect(before("de")).toMatch(
      /<button type="button"[^>]*>E-Mails abbestellen<\/button>/,
    );
  });

  it("is not offered while the news are off", () => {
    const html = news({ marketingOptIn: false, covers: false });
    expect(html).not.toContain("profile-news-renew");
    expect(html).not.toContain("Unsubscribe from our emails");
    expect(box(html).input).not.toContain("checked");
  });

  it("is not offered once the yes covers reminders", () => {
    const html = news({ marketingOptIn: true, covers: true });
    expect(html).not.toContain("profile-news-renew");
    expect(box(html).input).toContain('checked=""');
  });

  it("is not offered by an API that does not say", () => {
    // Older than 2026-12-27: the field is absent, and the shop does not
    // guess that the yes is one of before.
    const html = news({ marketingOptIn: true });
    expect(html).not.toContain("profile-news-renew");
    expect(box(html).input).toContain('checked=""');
  });
});

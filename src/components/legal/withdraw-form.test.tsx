import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import { WithdrawForm } from "./withdraw-form";

// The withdrawal form as the server sends it, before anything is typed:
// no hint of the check stands under a field, the place a hint is read
// from is there, and the button can be pressed. What a hint says and when
// is `src/features/withdrawals/check.test.ts`; no call is made here.

vi.mock("@/lib/api/browser", () => ({ api: {} }));

function form(locale: "en" | "de" = "en"): string {
  const messages = locale === "en" ? en : de;
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{ withdraw: messages.withdraw, errors: messages.errors }}
    >
      <WithdrawForm />
    </NextIntlClientProvider>,
  );
}

/** The opening tag of the element with this id. */
function tag(html: string, id: string): string {
  const at = html.indexOf(`id="${id}"`);
  expect(at, id).toBeGreaterThan(-1);
  const start = html.lastIndexOf("<", at);
  return html.slice(start, html.indexOf(">", at) + 1);
}

describe("the withdrawal form before anything is typed", () => {
  it("shows no hint of the check", () => {
    for (const locale of ["en", "de"] as const) {
      const html = form(locale);
      expect(html).not.toContain("data-withdrawal-hint");
      expect(html).not.toContain("You can still send your withdrawal.");
      expect(html).not.toContain("trotzdem absenden");
    }
  });

  it("keeps the standing hint of the order number, and none under the address", () => {
    const html = form();
    expect(html).toContain(
      '<p id="withdraw-order-hint" class="text-ink-muted text-sm">It is in your order confirmation, for example RF-1085.</p>',
    );
    expect(tag(html, "withdraw-order")).toContain(
      'aria-describedby="withdraw-order-hint"',
    );
    expect(html).not.toContain("withdraw-email-hint");
    expect(tag(html, "withdraw-email")).not.toContain("aria-describedby");
  });

  it("has the place a hint is read from, empty", () => {
    expect(form()).toContain('<p role="status" class="sr-only"></p>');
  });

  it("marks no field as refused: a hint is no error", () => {
    const html = form();
    expect(html).not.toContain('aria-invalid="');
    expect(html).not.toContain("withdraw-order-error");
    expect(html).not.toContain("withdraw-email-error");
  });

  it("has a button that can be pressed", () => {
    for (const [locale, label] of [
      ["en", "Confirm withdrawal"],
      ["de", "Widerruf bestätigen"],
    ] as const) {
      const html = form(locale);
      const start = html.indexOf('<button type="submit"');
      expect(start).toBeGreaterThan(-1);
      const button = html.slice(start, html.indexOf("</button>", start));
      expect(button).toContain(label);
      // Its attributes, without the class names that style a busy button.
      const attributes = button
        .slice(0, button.indexOf(">"))
        .replace(/class="[^"]*"/, "");
      expect(attributes).not.toMatch(/disabled/);
    }
  });
});

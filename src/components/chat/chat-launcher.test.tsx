import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import { ChatLauncher } from "./chat-launcher";

// The chat button as the server sends it: the button alone, with its
// name and its state. The window, its texts and its calls are not on the
// page before the button is pressed.

// Would the window be rendered with the button, its mark would show.
vi.mock("next/dynamic", () => ({
  default: () => () => <div data-chat-window="" />,
}));

function launcher(locale: "en" | "de" = "en"): string {
  const messages = locale === "en" ? en : de;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={{ chat: messages.chat }}>
      <ChatLauncher support={null} />
    </NextIntlClientProvider>,
  );
}

describe("the chat button", () => {
  it("has its name in both languages", () => {
    expect(launcher("en")).toContain(
      'aria-label="Ask Radhe: open chat with the AI assistant"',
    );
    expect(launcher("de")).toContain(
      'aria-label="Radhe fragen: Chat mit dem KI-Assistenten öffnen"',
    );
  });

  it('says "Ask Radhe" beside its mark, and its name begins with the words it shows', () => {
    for (const [locale, words] of [
      ["en", "Ask Radhe"],
      ["de", "Radhe fragen"],
    ] as const) {
      const html = launcher(locale);
      // The words on the button, and nothing else to read on it.
      expect(html.replace(/<[^>]+>/g, "")).toBe(words);
      // What is said aloud holds what is seen (WCAG 2.5.3).
      expect(html).toContain(`aria-label="${words}: `);
      // The mark is a picture without a name of its own.
      expect(html).toMatch(/<span aria-hidden="true"[^>]*><svg/);
    }
  });

  it("shows the spark in its four colours on the green itself, not on a white disc", () => {
    const html = launcher();
    expect(html.match(/data-ai-spark/g)).toHaveLength(1);
    // One sweep from emerald over turquoise and blue to purple.
    expect(
      [...html.matchAll(/stop-color:var\(--color-spark-([a-z]+)\)/g)].map(
        (stop) => stop[1],
      ),
    ).toEqual(["emerald", "turquoise", "blue", "purple"]);
    // The glow around it.
    expect(html).toContain("drop-shadow");
    // No disc under it, and no colour of its own on the slot.
    expect(html).not.toContain("bg-white");
    expect(html).not.toContain("text-leaf-700");
    // The fills name the gradients of this very picture.
    const ids = [...html.matchAll(/<(?:linear|radial)Gradient id="([^"]+)"/g)];
    expect(ids).toHaveLength(2);
    for (const [, id] of ids) expect(html).toContain(`url(#${id})`);
  });

  it("says that the window is closed, and that it opens a dialog", () => {
    const html = launcher();
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('type="button"');
  });

  it("is alone on the page: no window before it is pressed", () => {
    const html = launcher();
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).not.toContain("data-chat-window");
    expect(html).not.toContain('role="log"');
  });

  it("stands in the bottom right corner, above the tab bar of a phone", () => {
    const html = launcher();
    expect(html).toContain("fixed");
    expect(html).toContain("right-4");
    expect(html).toContain(
      "bottom-[calc(5.25rem+env(safe-area-inset-bottom))]",
    );
    expect(html).toContain("md:bottom-5");
  });

  it("asks for the window by a dynamic import, without rendering it on the server", () => {
    const source = readFileSync(join(__dirname, "chat-launcher.tsx"), "utf8");
    expect(source).toMatch(/dynamic\(\s*\(\) => import\("\.\/chat-window"\)/);
    expect(source).toContain("ssr: false");
    // Nothing of the window is imported the ordinary way.
    expect(source).not.toMatch(/from "\.\/chat-(window|messages)"/);
    expect(source).not.toContain("use-chat");
    expect(source).not.toContain("@/lib/api/browser");
  });
});

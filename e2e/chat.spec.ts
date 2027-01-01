import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { MOCK, createAccount, settled } from "./helpers";

// The chat of the AI assistant (doc 36): the button in the corner of
// every shop page while the settings say the assistant is on, the window
// that is loaded with the first press, a conversation with its product
// cards, links, contact details and thumbs, the conversation of before
// after a page load, "Delete chat", every refusal the window knows, and
// that nothing of it shows while the assistant is off. The assistant of
// the mock is a script (`mocks/chat.ts`), not a model.
//
// The shop reads the switch with the settings on its server and keeps
// them for five minutes. `next dev` reads them afresh for a page that is
// asked for the way a hard reload asks (`Cache-Control: no-cache`), so
// every page of this spec is opened that way. Run this spec against
// `next dev`. The reset before each test switches the assistant off
// again, and the last test leaves the settings read afresh that way.

// The first visit of a page compiles it in `next dev`.
test.describe.configure({ timeout: 180_000 });

const OPEN = "Ask Radhe: open chat with the AI assistant";
const KEY = "rf.chat.v1";

test.beforeEach(async ({ page, request }) => {
  await request.post(`${MOCK}/__mock/reset`);
  await page.route("http://localhost:3001/**", async (route) => {
    const sent = route.request();
    await route.continue(
      sent.isNavigationRequest()
        ? { headers: { ...sent.headers(), "cache-control": "no-cache" } }
        : {},
    );
  });
});

const control = (request: APIRequestContext, rules: Record<string, unknown>) =>
  request.post(`${MOCK}/__mock/chatbot`, { data: rules });
const switchOn = (
  request: APIRequestContext,
  rules: Record<string, unknown> = {},
) => control(request, { enabled: true, ...rules });

const button = (page: Page) => page.locator("[data-chat-button]");
const chat = (page: Page) => page.locator("[data-chat-window]");
const field = (page: Page) => chat(page).getByLabel("Your message");
const replies = (page: Page) => chat(page).locator("[data-chat-reply]");
const keyNow = (page: Page) =>
  page.evaluate((name) => window.sessionStorage.getItem(name), KEY);

async function openChat(page: Page, path = "/en") {
  await page.goto(path);
  await button(page).click();
  await expect(chat(page).locator("[data-chat-welcome]")).toBeVisible();
}

async function say(page: Page, text: string) {
  const before = await replies(page).count();
  await field(page).fill(text);
  await field(page).press("Enter");
  await expect(replies(page)).toHaveCount(before + 1);
}

test.describe("the chat button", () => {
  test("is not on the page while the assistant is off", async ({ page }) => {
    await page.goto("/en");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(button(page)).toHaveCount(0);
    await expect(chat(page)).toHaveCount(0);
  });

  test("stands in the corner, and loads the window with the first press", async ({
    page,
    request,
  }) => {
    await switchOn(request);
    const calls: string[] = [];
    page.on("request", (sent) => {
      if (sent.url().includes("/v1/store/chat")) calls.push(sent.url());
    });
    await page.goto("/en");
    await expect(button(page)).toHaveAccessibleName(OPEN);
    // A button with its words, not a bare mark (owner, 2026-12-31).
    await expect(button(page)).toHaveText("Ask Radhe");
    await expect(button(page)).toHaveCSS("cursor", "pointer");
    await expect(button(page)).toHaveAttribute("aria-expanded", "false");
    await expect(chat(page)).toHaveCount(0);
    expect(calls).toEqual([]);

    await button(page).click();
    await expect(chat(page)).toBeVisible();
    await expect(button(page)).toHaveAttribute("aria-expanded", "true");
    // The name alone: no mark before it, no badge beside it. The two
    // pictures of the head are the menu's dots and the cross.
    await expect(chat(page).getByRole("heading")).toHaveText("Radhe AI");
    await expect(chat(page).locator("header > *").first()).toHaveText(
      "Radhe AI",
    );
    await expect(chat(page).locator("header svg")).toHaveCount(2);
    // The notice is not part of the conversation: the menu shows it.
    await expect(chat(page).locator("[data-chat-welcome]")).toContainText(
      "I am the AI assistant",
    );
    await expect(chat(page).locator("[data-chat-notice]")).toHaveCount(0);
    await expect(chat(page).getByRole("log")).not.toContainText(
      "You are chatting with an AI assistant",
    );
    await expect(chat(page).getByRole("log")).toHaveAttribute(
      "aria-live",
      "polite",
    );
    await expect(
      chat(page).getByRole("link", { name: "Contact customer support" }),
    ).toHaveAttribute("href", "/en/about-us#about-contact");
    expect(calls).toEqual([`${MOCK}/v1/store/chat?locale=en`]);

    // Escape closes the window and the focus returns to the button.
    await field(page).focus();
    await page.keyboard.press("Escape");
    await expect(chat(page)).toBeHidden();
    await expect(button(page)).toBeFocused();
    await expect(button(page)).toHaveAttribute("aria-expanded", "false");
  });

  test("speaks German on a German page", async ({ page, request }) => {
    await switchOn(request);
    await page.goto("/de");
    await expect(button(page)).toHaveAccessibleName(
      "Radhe fragen: Chat mit dem KI-Assistenten öffnen",
    );
    await expect(button(page)).toHaveText("Radhe fragen");
    await button(page).click();
    await expect(chat(page).getByRole("heading")).toHaveText("Radhe AI");
    await chat(page).getByRole("button", { name: "Chat-Optionen" }).click();
    await page.getByRole("menuitem", { name: "KI und Datenschutz" }).click();
    await expect(chat(page).locator("[data-chat-notice]")).toContainText(
      "Sie chatten mit einem KI-Assistenten",
    );
  });

  test('"AI and privacy" of the menu shows the notice, and its cross takes it away', async ({
    page,
    request,
  }) => {
    await switchOn(request);
    await openChat(page);
    const notice = chat(page).locator("[data-chat-notice]");
    await expect(notice).toHaveCount(0);
    const menu = chat(page).getByRole("button", { name: "Chat options" });
    await menu.click();
    await expect(page.getByRole("menuitem")).toHaveText([
      "AI and privacy",
      "Delete chat",
    ]);
    await page.getByRole("menuitem", { name: "AI and privacy" }).click();
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("You are chatting with an AI assistant");
    await expect(notice).toContainText("Amazon Web Services");
    // It stands above the conversation, which goes on under it.
    const close = notice.getByRole("button", { name: "Close the notice" });
    await expect(close).toBeFocused();
    await say(page, "How do I pay?");
    await expect(notice).toBeVisible();
    await close.click();
    await expect(notice).toHaveCount(0);
    await expect(menu).toBeFocused();
    await expect(replies(page)).toHaveCount(1);
  });

  // The checkout page, which had no button either, is gone since
  // 2026-12-28 (store-api.md 37); its old address leads to the cart.
  test("is not on a page behind an email link", async ({ page, request }) => {
    await switchOn(request);
    await page.goto("/en/unsubscribe/not-a-token");
    await expect(page.locator("main")).toBeVisible();
    await expect(button(page)).toHaveCount(0);
  });

  test("stands above the tab bar of a phone", async ({ page, request }) => {
    await switchOn(request);
    await page.setViewportSize({ width: 390, height: 780 });
    await page.goto("/en");
    await expect(button(page)).toBeVisible();
    const bar = await page.locator("[data-tab-bar]").boundingBox();
    await expect
      .poll(async () => {
        const box = await button(page).boundingBox();
        return box ? box.y + box.height : Infinity;
      })
      .toBeLessThanOrEqual(bar!.y - 8);
    // The window of a phone is the whole screen.
    await button(page).click();
    await settled(page);
    const box = await chat(page).boundingBox();
    expect(box).toMatchObject({ x: 0, y: 0, width: 390, height: 780 });
  });
});

test.describe("a conversation", () => {
  test("a suggestion sends its text; the key is kept in session storage only", async ({
    page,
    request,
  }) => {
    await switchOn(request);
    await openChat(page);
    const suggestion = chat(page).getByRole("button", {
      name: "How much does delivery cost?",
    });
    await suggestion.click();
    await expect(chat(page).locator("[data-chat-customer]")).toContainText(
      "How much does delivery cost?",
    );
    await expect(replies(page)).toHaveCount(1);
    // The suggestions go once the customer has written.
    await expect(suggestion).toHaveCount(0);
    // A link to the shop itself opens in the same tab.
    const link = replies(page).first().getByRole("link");
    await expect(link).toHaveAttribute("href", "/en/delivery-and-payment");
    await expect(link).not.toHaveAttribute("target", "_blank");

    expect(await keyNow(page)).toMatch(/^[A-Za-z0-9_-]{32,128}$/);
    expect(
      await page.evaluate(
        (name) => window.localStorage.getItem(name) ?? document.cookie,
        KEY,
      ),
    ).not.toContain("rf.chat");
    expect(page.url()).not.toContain((await keyNow(page))!);
  });

  test("shows the products, the carrier link, the contact details and the thumbs", async ({
    page,
    request,
  }) => {
    await switchOn(request);
    await openChat(page);

    await say(page, "basmati");
    const card = replies(page).nth(0).getByRole("listitem").first();
    await expect(card.getByRole("link")).toHaveAttribute(
      "href",
      /\/en\/products\/basmati/,
    );
    await expect(card).toContainText("€");

    await say(page, "track my parcel");
    const carrier = replies(page).nth(1).getByRole("link");
    await expect(carrier).toHaveAttribute("target", "_blank");
    await expect(carrier).toHaveAttribute("rel", "noopener noreferrer");

    await say(page, "I want to talk to a human");
    const support = replies(page).nth(2).locator("[data-chat-support]");
    await expect(support.getByRole("link").first()).toHaveAttribute(
      "href",
      "mailto:info@radhefoods.de",
    );
    await expect(support.getByRole("link").nth(1)).toHaveAttribute(
      "href",
      "tel:+4915512345678",
    );

    const up = replies(page)
      .nth(2)
      .getByRole("button", { name: "This answer helped" });
    const down = replies(page)
      .nth(2)
      .getByRole("button", { name: "This answer did not help" });
    await up.click();
    await expect(up).toHaveAttribute("aria-pressed", "true");
    await down.click();
    await expect(down).toHaveAttribute("aria-pressed", "true");
    await expect(up).toHaveAttribute("aria-pressed", "false");
    await expect
      .poll(async () => {
        const kept = (await (
          await request.get(`${MOCK}/__mock/chatbot`)
        ).json()) as { items: { messages: { helpful?: boolean | null }[] }[] };
        return kept.items[0]?.messages.at(-1)?.helpful;
      })
      .toBe(false);
  });

  test("Enter sends, Shift and Enter break the line, the counter shows near the limit", async ({
    page,
    request,
  }) => {
    await switchOn(request, { messageLength: 60 });
    await openChat(page);
    await field(page).fill("one");
    await field(page).press("Shift+Enter");
    await page.keyboard.type("two");
    await expect(field(page)).toHaveValue("one\ntwo");
    await expect(replies(page)).toHaveCount(0);
    await expect(chat(page).locator("[data-chat-counter]")).toHaveCount(0);
    await field(page).fill("x".repeat(80));
    // The field takes no more than the limit.
    await expect(field(page)).toHaveValue("x".repeat(60));
    await expect(chat(page).locator("[data-chat-counter]")).toContainText(
      "60/60",
    );
  });

  test("knows the orders of a signed-in customer only", async ({
    page,
    request,
  }) => {
    await switchOn(request);
    await openChat(page);
    await say(page, "Where is my order?");
    await expect(replies(page).last()).toContainText("sign in");

    await createAccount(page.request, { email: "chat-orders@example.com" });
    await page.evaluate(() =>
      window.localStorage.setItem("rf.session.v1", "1"),
    );
    await openChat(page);
    // The conversation of the visitor is still there, and goes on.
    await expect(replies(page)).toHaveCount(1);
    await say(page, "Where is my order?");
    await expect(replies(page).last()).not.toContainText("sign in");
  });
});

test.describe("reloading, deleting, signing out", () => {
  test("a page loaded anew starts closed and shows the conversation when opened", async ({
    page,
    request,
  }) => {
    await switchOn(request);
    await openChat(page);
    await say(page, "How do I pay?");
    await replies(page)
      .first()
      .getByRole("button", { name: "This answer helped" })
      .click();
    const key = await keyNow(page);

    // The window stays open across a page change within the shop.
    await page.getByRole("link", { name: /cart/i }).first().click();
    await expect(page).toHaveURL(/\/en\/cart/);
    await expect(chat(page)).toBeVisible();
    await expect(replies(page)).toHaveCount(1);

    await page.reload();
    await expect(chat(page)).toHaveCount(0);
    expect(await keyNow(page)).toBe(key);
    await button(page).click();
    await expect(replies(page)).toHaveCount(1);
    await expect(
      replies(page).first().getByRole("button", { name: "This answer helped" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("a conversation the API does not know any more leaves the empty chat", async ({
    page,
    request,
  }) => {
    await switchOn(request);
    await openChat(page);
    await say(page, "How do I pay?");
    await request.post(`${MOCK}/__mock/reset`);
    await switchOn(request);
    await page.reload();
    await button(page).click();
    await expect(chat(page).locator("[data-chat-welcome]")).toBeVisible();
    await expect(replies(page)).toHaveCount(0);
    await expect.poll(() => keyNow(page)).toBeNull();
  });

  test('"Delete chat" asks once and leaves the empty chat', async ({
    page,
    request,
  }) => {
    await switchOn(request);
    await openChat(page);
    await say(page, "How do I pay?");
    await chat(page).getByRole("button", { name: "Chat options" }).click();
    await page.getByRole("menuitem", { name: "Delete chat" }).click();
    const question = chat(page).locator("[data-chat-delete]");
    await expect(question).toContainText("Delete this chat?");
    await expect(replies(page)).toHaveCount(1);
    await question.getByRole("button", { name: "Delete" }).click();
    await expect(replies(page)).toHaveCount(0);
    await expect(
      chat(page).getByRole("button", { name: "How much does delivery cost?" }),
    ).toBeVisible();
    expect(await keyNow(page)).toBeNull();
    const kept = (await (
      await request.get(`${MOCK}/__mock/chatbot`)
    ).json()) as { items: unknown[] };
    expect(kept.items).toEqual([]);
  });

  test("signing out forgets the conversation", async ({ page, request }) => {
    await switchOn(request);
    await createAccount(page.request, { email: "chat-out@example.com" });
    await page.goto("/en");
    await page.evaluate(() =>
      window.localStorage.setItem("rf.session.v1", "1"),
    );
    await openChat(page, "/en/account");
    await say(page, "How do I pay?");
    expect(await keyNow(page)).not.toBeNull();
    await page
      .getByRole("button", { name: /sign out/i })
      .first()
      .click();
    await expect.poll(() => keyNow(page)).toBeNull();
  });
});

test.describe("what goes wrong", () => {
  test("429: one moment, the message back in the field, sending again after a few seconds", async ({
    page,
    request,
  }) => {
    await switchOn(request, { throttled: 1 });
    await openChat(page);
    await field(page).fill("How do I pay?");
    await field(page).press("Enter");
    await expect(chat(page).locator("[data-chat-problem]")).toContainText(
      "One moment, please.",
    );
    await expect(field(page)).toHaveValue("How do I pay?");
    const send = chat(page).getByRole("button", { name: "Send message" });
    await expect(send).toBeDisabled();
    await expect(send).toBeEnabled({ timeout: 8000 });
    await send.click();
    await expect(replies(page)).toHaveCount(1);
  });

  test("the assistant cannot be reached: the contact details, and the message back in the field", async ({
    page,
    request,
  }) => {
    await switchOn(request, { failing: true });
    await openChat(page);
    await field(page).fill("How do I pay?");
    await field(page).press("Enter");
    const problem = chat(page).locator("[data-chat-problem]");
    await expect(problem).toContainText(
      "The assistant cannot be reached at the moment.",
    );
    await expect(
      problem.getByRole("link", { name: "info@radhefoods.de" }),
    ).toHaveAttribute("href", "mailto:info@radhefoods.de");
    await expect(field(page)).toHaveValue("How do I pay?");
    await expect(chat(page).locator("[data-chat-customer]")).toHaveCount(0);
  });

  test("a message the API finds too long", async ({ page, request }) => {
    await switchOn(request);
    await openChat(page);
    // The limit drops after the window read it.
    await control(request, { messageLength: 5 });
    await field(page).fill("How do I pay?");
    await field(page).press("Enter");
    await expect(chat(page).locator("[data-chat-problem]")).toContainText(
      "Please shorten your message to 5 characters or fewer.",
    );
  });

  test("a full chat says so, and the next message starts a new one", async ({
    page,
    request,
  }) => {
    await switchOn(request, { messagesPerConversation: 1 });
    await openChat(page);
    await say(page, "How do I pay?");
    await expect(chat(page).locator("[data-chat-ended]")).toHaveText(
      "This chat is full. Your next message starts a new one.",
    );
    expect(await keyNow(page)).toBeNull();
    await field(page).fill("And delivery?");
    await field(page).press("Enter");
    await expect(chat(page).locator("[data-chat-customer]")).toHaveText(
      /And delivery\?/,
    );
    await expect(replies(page)).toHaveCount(1);
    await expect.poll(() => keyNow(page)).not.toBeNull();
  });

  test("409: the window closes and the button goes", async ({
    page,
    request,
  }) => {
    await switchOn(request);
    await openChat(page);
    await control(request, { enabled: false });
    await field(page).fill("How do I pay?");
    await field(page).press("Enter");
    await expect(chat(page)).toBeHidden();
    await expect(button(page)).toHaveCount(0);
  });
});

test.describe("accessibility", () => {
  test("the open window has no violations", async ({ page, request }) => {
    await switchOn(request);
    await openChat(page);
    await say(page, "basmati");
    await say(page, "I want to talk to a human");
    await chat(page).getByRole("button", { name: "Chat options" }).click();
    await page.getByRole("menuitem", { name: "AI and privacy" }).click();
    await expect(chat(page).locator("[data-chat-notice]")).toBeVisible();
    await settled(page);
    const results = await new AxeBuilder({ page })
      .include("[data-chat-window]")
      .analyze();
    expect(results.violations).toEqual([]);
  });

  // The settings the shop's server keeps say "on" until they are read
  // afresh: leave them as the reset made them, for the specs after this.
  test("leaves the assistant off", async ({ page, request }) => {
    await request.post(`${MOCK}/__mock/reset`);
    await page.goto("/en");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(button(page)).toHaveCount(0);
  });
});

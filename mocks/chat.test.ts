import { describe, expect, it } from "vitest";
import { hasErrorCode, isApiError } from "../src/lib/api/errors.ts";
import { startMockApi } from "./testing.ts";

// The chat of the AI assistant (store-api.md 36) through the shop's API
// client: the switch in the settings, the texts of the window, a message
// and its reply, the conversation of before, the thumbs, "Delete chat",
// whose a conversation is, and every refusal the window knows. The
// mock's assistant is a script, not a model.

const mock = startMockApi();
const EMAIL = "chat@example.com";
const KEY = /^[A-Za-z0-9_-]{32,128}$/;

const on = (rules: Record<string, unknown> = {}) =>
  mock.control("chatbot", { enabled: true, ...rules });

// A list of calls that are all to be refused is a list of functions, each
// called when its turn has come: a call that was already on its way would
// be refused before anything waits for it, which Node reports as an
// unhandled rejection (seen once in CI, 2026-12-28).
async function refusal(call: Promise<unknown>): Promise<unknown> {
  return call.then(
    () => {
      throw new Error("The call was not refused.");
    },
    (error: unknown) => error,
  );
}

describe("the switch", () => {
  it("is off until the assistant is switched on", async () => {
    const api = mock.guestApi();
    expect((await api.getSettings()).chatbot).toEqual({ enabled: false });
    expect(await api.getChat({ locale: "en" })).toEqual({
      chat: { enabled: false },
    });
    const refused = await refusal(api.sendChatMessage({ message: "Hello" }));
    expect(hasErrorCode(refused, "CHATBOT_DISABLED")).toBe(true);
    expect(isApiError(refused) && refused.status).toBe(409);
  });

  it("shows in the settings once it is on", async () => {
    await on();
    expect((await mock.guestApi().getSettings()).chatbot).toEqual({
      enabled: true,
    });
  });
});

describe("the texts of the window", () => {
  it("come in the language asked for", async () => {
    await on();
    const api = mock.guestApi();
    const { chat: en } = await api.getChat({ locale: "en" });
    const { chat: de } = await api.getChat({ locale: "de" });
    if (!en.enabled || !de.enabled) throw new Error("The chat is off.");
    expect(en.name).toBe("Radhe Assistant");
    expect(de.name).toBe("Radhe Assistent");
    expect(en.welcome).toContain("AI assistant");
    expect(de.welcome).toContain("KI-Assistent");
    expect(en.notice).toContain("You are chatting with an AI assistant");
    expect(de.notice).toContain("Sie chatten mit einem KI-Assistenten");
    expect(en.suggestions).toHaveLength(4);
    expect(de.suggestions[0]).toBe("Wie viel kostet die Lieferung?");
    expect(en.limits).toEqual({
      messageLength: 500,
      messagesPerConversation: 30,
    });
    expect(en.support).toEqual({
      name: "Radhe Foods",
      email: "info@radhefoods.de",
      phone: "+49 155 12345678",
      openingDays: "Monday to Friday",
      openingHours: "9:00 to 17:00",
    });
    expect(de.support.openingHours).toBe("9:00 bis 17:00 Uhr");
  });
});

describe("a message", () => {
  it("begins a conversation and is answered with a key to keep", async () => {
    await on();
    const answer = await mock
      .guestApi()
      .sendChatMessage({ message: "  How do I pay?  ", locale: "en" });
    expect(answer.conversation.key).toMatch(KEY);
    expect(answer.conversation).toMatchObject({
      messagesLeft: 29,
      ended: false,
      locale: "en",
    });
    // As it was kept: trimmed.
    expect(answer.message).toMatchObject({
      role: "customer",
      text: "How do I pay?",
    });
    expect(answer.reply).toMatchObject({
      role: "assistant",
      kind: "answer",
      products: [],
      support: null,
      helpful: null,
    });
    expect(answer.reply.id).toEqual(expect.any(String));
    expect(answer.reply.text).not.toMatch(/<[a-z]/i);
  });

  it("goes on in the conversation of its key", async () => {
    await on();
    const api = mock.guestApi();
    const first = await api.sendChatMessage({ message: "How do I pay?" });
    const second = await api.sendChatMessage({
      message: "And delivery?",
      conversation: first.conversation.key,
    });
    expect(second.conversation.key).toBe(first.conversation.key);
    expect(second.conversation.messagesLeft).toBe(28);
  });

  it("is answered in the language it is written in", async () => {
    await on();
    const answer = await mock
      .guestApi()
      .sendChatMessage({ message: "Wie kann ich bezahlen?", locale: "en" });
    expect(answer.conversation.locale).toBe("de");
    expect(answer.reply.text).toContain("Zahlungsarten");
  });

  it("takes the language of the page while it shows none", async () => {
    await on();
    const answer = await mock
      .guestApi()
      .sendChatMessage({ message: "12345", locale: "de" });
    expect(answer.conversation.locale).toBe("de");
  });

  it("is answered with the products it speaks of, as cards", async () => {
    await on();
    const { reply } = await mock
      .guestApi()
      .sendChatMessage({ message: "basmati", locale: "en" });
    expect(reply.products.length).toBeGreaterThan(0);
    expect(reply.products.length).toBeLessThanOrEqual(4);
    const [card] = reply.products;
    expect(Object.keys(card).sort()).toEqual([
      "brand",
      "canOrder",
      "displayName",
      "image",
      "name",
      "packSize",
      "pricing",
      "productId",
      "slug",
      "variantId",
    ]);
    expect(Object.keys(card.pricing).sort()).toEqual([
      "currency",
      "discountPercent",
      "onSale",
      "price",
      "regularPrice",
    ]);
    expect(Number.isInteger(card.pricing.price)).toBe(true);
    // The card leads to a product page the shop has.
    const { product } = await mock
      .guestApi()
      .getProduct(card.slug, { locale: "en" });
    expect(product.variantId).toBe(card.variantId);
  });

  it("can point to customer support, with the contact details", async () => {
    await on();
    const { reply } = await mock
      .guestApi()
      .sendChatMessage({ message: "I want to talk to a human" });
    expect(reply.kind).toBe("answer");
    expect(reply.support).toMatchObject({ email: "info@radhefoods.de" });
  });

  it("can carry a link to the shop and a link to a carrier", async () => {
    await on({ shopHost: "www.radhefoods.de" });
    const api = mock.guestApi();
    const delivery = await api.sendChatMessage({ message: "delivery" });
    expect(delivery.reply.text).toContain(
      "https://www.radhefoods.de/delivery-and-payment",
    );
    const parcel = await api.sendChatMessage({ message: "track my parcel" });
    expect(parcel.reply.text).toContain("https://www.dhl.de/");
  });

  it("is answered by the fallback when the model does not answer", async () => {
    await on({ answering: false });
    const { reply } = await mock
      .guestApi()
      .sendChatMessage({ message: "How do I pay?" });
    expect(reply.kind).toBe("fallback");
    expect(reply.support).not.toBeNull();
    expect(reply.id).toEqual(expect.any(String));
  });
});

describe("the orders of a customer", () => {
  it("are spoken of only with the session", async () => {
    await on();
    const visitor = await mock
      .guestApi()
      .sendChatMessage({ message: "Where is my order?" });
    expect(visitor.reply.text).toContain("sign in");
    const { api } = await mock.signIn(EMAIL);
    const customer = await api.sendChatMessage({
      message: "Where is my order?",
    });
    expect(customer.reply.text).not.toContain("sign in");
  });
});

describe("whose a conversation is", () => {
  it("of an account does not open without its session", async () => {
    await on();
    const { api } = await mock.signIn(EMAIL);
    const { conversation } = await api.sendChatMessage({ message: "Hello" });
    const visitor = mock.guestApi();
    for (const call of [
      () => visitor.getChatHistory(conversation.key),
      () =>
        visitor.sendChatMessage({
          message: "Hello again",
          conversation: conversation.key,
        }),
      () => visitor.endChat(conversation.key),
    ]) {
      const refused = await refusal(call());
      expect(hasErrorCode(refused, "CHAT_CONVERSATION_NOT_FOUND")).toBe(true);
      expect(isApiError(refused) && refused.status).toBe(404);
    }
    // With the session it is there as before.
    expect(
      (await api.getChatHistory(conversation.key)).conversation.messages,
    ).toHaveLength(2);
  });

  it("of a visitor stays theirs after signing in, and becomes the account's", async () => {
    await on();
    const visitor = mock.guestApi();
    const { conversation } = await visitor.sendChatMessage({
      message: "Hello",
    });
    const { api } = await mock.signIn(EMAIL);
    expect(
      (await api.getChatHistory(conversation.key)).conversation.messages,
    ).toHaveLength(2);
    await api.sendChatMessage({
      message: "Hello again",
      conversation: conversation.key,
    });
    const refused = await refusal(visitor.getChatHistory(conversation.key));
    expect(hasErrorCode(refused, "CHAT_CONVERSATION_NOT_FOUND")).toBe(true);
  });
});

describe("the conversation of before", () => {
  it("is answered in order, each reply with its rating", async () => {
    await on();
    const api = mock.guestApi();
    const first = await api.sendChatMessage({ message: "How do I pay?" });
    const key = first.conversation.key;
    await api.sendChatMessage({ message: "basmati", conversation: key });
    await api.rateChatReply({
      conversation: key,
      messageId: first.reply.id!,
      helpful: true,
    });
    const { conversation } = await api.getChatHistory(key);
    expect(conversation).toMatchObject({ messagesLeft: 28, ended: false });
    expect(conversation.messages.map((message) => message.role)).toEqual([
      "customer",
      "assistant",
      "customer",
      "assistant",
    ]);
    expect(conversation.messages[1]).toMatchObject({
      id: first.reply.id,
      helpful: true,
    });
    expect(conversation.messages[3]).toMatchObject({ helpful: null });
    expect(
      "products" in conversation.messages[3] &&
        conversation.messages[3].products.length,
    ).toBeGreaterThan(0);
  });

  it("answers 404 for a key nobody has", async () => {
    await on();
    const refused = await refusal(
      mock.guestApi().getChatHistory("a".repeat(43)),
    );
    expect(hasErrorCode(refused, "CHAT_CONVERSATION_NOT_FOUND")).toBe(true);
  });
});

describe("the thumbs", () => {
  it("count the last word", async () => {
    await on();
    const api = mock.guestApi();
    const { conversation, reply } = await api.sendChatMessage({
      message: "How do I pay?",
    });
    const rate = (helpful: boolean) =>
      api.rateChatReply({
        conversation: conversation.key,
        messageId: reply.id!,
        helpful,
      });
    expect(await rate(true)).toBeUndefined();
    await rate(false);
    const history = await api.getChatHistory(conversation.key);
    expect(history.conversation.messages[1]).toMatchObject({ helpful: false });
  });

  it("refuse an id that is not a reply of the conversation", async () => {
    await on();
    const api = mock.guestApi();
    const { conversation, message } = await api.sendChatMessage({
      message: "How do I pay?",
    });
    for (const messageId of [message.id!, "nothing-here"]) {
      const refused = await refusal(
        api.rateChatReply({
          conversation: conversation.key,
          messageId,
          helpful: true,
        }),
      );
      expect(hasErrorCode(refused, "CHAT_MESSAGE_NOT_FOUND")).toBe(true);
    }
  });
});

describe("delete chat", () => {
  it("deletes the conversation at once; a second time it is gone", async () => {
    await on();
    const api = mock.guestApi();
    const { conversation } = await api.sendChatMessage({ message: "Hello" });
    expect(await api.endChat(conversation.key)).toBeUndefined();
    const records = (await (
      await fetch(`${mock.base()}/__mock/chatbot`)
    ).json()) as { items: unknown[] };
    expect(records.items).toEqual([]);
    for (const call of [
      () => api.endChat(conversation.key),
      () => api.getChatHistory(conversation.key),
      () =>
        api.sendChatMessage({
          message: "Hello",
          conversation: conversation.key,
        }),
    ]) {
      const refused = await refusal(call());
      expect(hasErrorCode(refused, "CHAT_CONVERSATION_NOT_FOUND")).toBe(true);
    }
  });
});

describe("a full conversation", () => {
  it("ends with its last message, and keeps nothing after it", async () => {
    await on({ messagesPerConversation: 2 });
    const api = mock.guestApi();
    const first = await api.sendChatMessage({ message: "one" });
    const key = first.conversation.key;
    expect(first.conversation).toMatchObject({ messagesLeft: 1, ended: false });
    const last = await api.sendChatMessage({
      message: "two",
      conversation: key,
    });
    expect(last.conversation).toMatchObject({ messagesLeft: 0, ended: true });
    expect(last.reply.id).toEqual(expect.any(String));
    // Sent with the key all the same: the fallback, and nothing is kept.
    const over = await api.sendChatMessage({
      message: "three",
      conversation: key,
    });
    expect(over.conversation.ended).toBe(true);
    expect(over.message.id).toBeNull();
    expect(over.reply).toMatchObject({ id: null, kind: "fallback" });
    expect((await api.getChatHistory(key)).conversation).toMatchObject({
      ended: true,
      messagesLeft: 0,
    });
    expect((await api.getChatHistory(key)).conversation.messages).toHaveLength(
      4,
    );
    // Without the key the next message begins a new conversation.
    const next = await api.sendChatMessage({ message: "four" });
    expect(next.conversation.key).not.toBe(key);
    expect(next.conversation.ended).toBe(false);
  });
});

describe("what is refused", () => {
  it("a message longer than the limit, with the limit", async () => {
    await on({ messageLength: 50 });
    const refused = await refusal(
      mock.guestApi().sendChatMessage({ message: "x".repeat(51) }),
    );
    expect(hasErrorCode(refused, "CHAT_MESSAGE_TOO_LONG")).toBe(true);
    expect(isApiError(refused) && refused.details).toEqual({ max: 50 });
  });

  it("an empty message and a key that is none", async () => {
    await on();
    const api = mock.guestApi();
    for (const call of [
      () => api.sendChatMessage({ message: "   " }),
      () => api.sendChatMessage({ message: "Hello", conversation: "short" }),
      () => api.getChatHistory("not a key!"),
    ]) {
      expect(hasErrorCode(await refusal(call()), "VALIDATION_FAILED")).toBe(
        true,
      );
    }
  });

  it("a field the API does not list", async () => {
    await on();
    const response = await fetch(`${mock.base()}/v1/store/chat/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Hello", page: "/cart" }),
    });
    expect(response.status).toBe(400);
  });

  it("too many messages at once: 429", async () => {
    await on({ throttled: 1 });
    const api = mock.guestApi();
    const refused = await refusal(api.sendChatMessage({ message: "Hello" }));
    expect(isApiError(refused) && refused.status).toBe(429);
    // The next one is answered.
    expect((await api.sendChatMessage({ message: "Hello" })).reply.id).toEqual(
      expect.any(String),
    );
  });

  it("everything once the assistant is switched off again", async () => {
    await on();
    const api = mock.guestApi();
    const { conversation, reply } = await api.sendChatMessage({
      message: "Hello",
    });
    await mock.control("chatbot", { enabled: false });
    for (const call of [
      () =>
        api.sendChatMessage({
          message: "Hello",
          conversation: conversation.key,
        }),
      () => api.getChatHistory(conversation.key),
      () => api.endChat(conversation.key),
      () =>
        api.rateChatReply({
          conversation: conversation.key,
          messageId: reply.id!,
          helpful: true,
        }),
    ]) {
      expect(hasErrorCode(await refusal(call()), "CHATBOT_DISABLED")).toBe(
        true,
      );
    }
  });
});

describe("how the shop's client calls", () => {
  it("never puts the key or the language into an address", async () => {
    await on();
    const seen: string[] = [];
    const { createStoreApi } = await import("../src/lib/api/store-api.ts");
    const { createRequester } = await import("../src/lib/api/http.ts");
    const api = createStoreApi(
      createRequester({
        baseUrl: mock.base(),
        fetch: (input, init) => {
          seen.push(`${init?.method ?? "GET"} ${String(input)}`);
          return fetch(input, init);
        },
      }),
    );
    await api.getChat({ locale: "de" });
    const { conversation, reply } = await api.sendChatMessage(
      { message: "Hello", locale: "de" },
      { locale: "de" },
    );
    await api.getChatHistory(conversation.key, { locale: "de" });
    await api.rateChatReply(
      { conversation: conversation.key, messageId: reply.id!, helpful: true },
      { locale: "de" },
    );
    await api.endChat(conversation.key, { locale: "de" });
    const paths = seen.map((line) => line.replace(mock.base(), ""));
    expect(paths).toEqual([
      "GET /v1/store/chat?locale=de",
      "POST /v1/store/chat/messages",
      "POST /v1/store/chat/history",
      "POST /v1/store/chat/feedback",
      "POST /v1/store/chat/end",
    ]);
    expect(seen.join(" ")).not.toContain(conversation.key);
  });
});

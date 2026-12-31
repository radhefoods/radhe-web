import { randomBytes } from "node:crypto";
import type { Locale } from "../src/i18n/routing.ts";
import type {
  ChatAnswer,
  ChatCustomerMessage,
  ChatHistory,
  ChatProduct,
  ChatReply,
  ChatSupport,
  ChatTexts,
} from "../src/lib/api/types.ts";
import { HttpError, objectBody, validationFailed } from "./errors.ts";
import { db, settings, type CustomerRecord } from "./state.ts";
import { listProducts } from "./views.ts";

// The chat of the AI assistant (store-api.md 36, chatbot.md) for the mock.
// The real API asks a language model; the mock has none. Its assistant is
// a script: it reads a few words of the message and answers with a fixed
// sentence, so that every part of the chat window can be seen and tested
// (a plain answer, product cards, a link to the shop, a link to a
// carrier, the handover to customer support, the answer about orders for
// a customer and for a visitor, the fallback, a full conversation). What
// it says is not what the real assistant would say.
//
// Like the API, the assistant is off until it is switched on
// (`POST /__mock/chatbot`).

const KEY_SHAPE = /^[A-Za-z0-9_-]{32,128}$/;

interface Conversation {
  /** The account it belongs to; `null`: a visitor's. */
  customerId: string | null;
  locale: Locale;
  /** Messages of the customer so far. */
  sent: number;
  messages: (ChatCustomerMessage | ChatReply)[];
}

interface State {
  enabled: boolean;
  /** `false`: the model does not answer, every reply is the fallback. */
  answering: boolean;
  /** `true`: `POST /v1/store/chat/messages` answers `503`. */
  failing: boolean;
  /** How many of the next messages answer `429`. */
  throttled: number;
  limits: { messageLength: number; messagesPerConversation: number };
  /** The host the mock writes into links to the shop. */
  shopHost: string;
  conversations: Map<string, Conversation>;
  sequence: number;
}

const fresh = (): State => ({
  enabled: false,
  answering: true,
  failing: false,
  throttled: 0,
  limits: { messageLength: 500, messagesPerConversation: 30 },
  shopHost: "localhost:3001",
  conversations: new Map(),
  sequence: 0,
});

let state = fresh();

export function resetChat(): void {
  state = fresh();
}

/** `chatbot` of the settings: whether the shop shows the chat button. */
export function chatbotSetting(): { enabled: boolean } {
  return { enabled: state.enabled };
}

const TEXTS = {
  // The name the owner asked for on 2026-12-31; the admin sets it.
  name: { en: "Radhe AI", de: "Radhe AI" },
  welcome: {
    en: "Hello! I am the AI assistant of Radhe Foods. Ask me about products, delivery, payment or your order.",
    de: "Hallo! Ich bin der KI-Assistent von Radhe Foods. Fragen Sie mich zu Produkten, Lieferung, Zahlung oder Ihrer Bestellung.",
  },
  notice: {
    en: "You are chatting with an AI assistant. Its answers can be wrong: the product page and your order confirmation are what counts. Please do not type passwords, payment details or health data. Messages are processed for us by Amazon Web Services in the EU and kept for up to 30 days.",
    de: "Sie chatten mit einem KI-Assistenten. Seine Antworten können fehlerhaft sein: Maßgeblich sind die Produktseite und Ihre Bestellbestätigung. Bitte geben Sie keine Passwörter, Zahlungsdaten oder Gesundheitsdaten ein. Die Nachrichten werden in unserem Auftrag von Amazon Web Services in der EU verarbeitet und bis zu 30 Tage gespeichert.",
  },
  suggestions: {
    en: [
      "How much does delivery cost?",
      "Which payment methods do you accept?",
      "Where is my order?",
      "How can I return a product?",
    ],
    de: [
      "Wie viel kostet die Lieferung?",
      "Welche Zahlungsarten gibt es?",
      "Wo ist meine Bestellung?",
      "Wie kann ich ein Produkt zurückgeben?",
    ],
  },
} as const;

function off(): never {
  throw new HttpError(409, "CHATBOT_DISABLED", "The assistant is off.");
}

function gone(): never {
  throw new HttpError(
    404,
    "CHAT_CONVERSATION_NOT_FOUND",
    "This conversation does not exist.",
  );
}

/** How to reach a person, from the company details of the footer. */
function supportView(locale: Locale): ChatSupport {
  const { company, openingDays, openingHours } = settings.footer;
  const text = (value: { en: string; de?: string | null } | null) =>
    value ? value[locale] || value.en : null;
  return {
    name: company.name ?? "Radhe Foods",
    email: company.email ?? null,
    phone: company.phone ?? null,
    openingDays: text(openingDays),
    openingHours: text(openingHours),
  };
}

/** `GET /v1/store/chat`: what the window shows before the first message. */
export function chatView(locale: Locale): { chat: ChatTexts } {
  if (!state.enabled) return { chat: { enabled: false } };
  return {
    chat: {
      enabled: true,
      name: TEXTS.name[locale],
      welcome: TEXTS.welcome[locale],
      notice: TEXTS.notice[locale],
      suggestions: [...TEXTS.suggestions[locale]],
      limits: { ...state.limits },
      support: supportView(locale),
    },
  };
}

function newId(): string {
  return randomBytes(9).toString("base64url");
}

function keyOf(value: unknown): string {
  if (typeof value !== "string" || !KEY_SHAPE.test(value)) {
    throw validationFailed(
      "conversation",
      "conversation must be 32 to 128 characters of A-Z a-z 0-9 _ -",
    );
  }
  return value;
}

/**
 * The conversation of a key, for the one who asks: the conversation of
 * an account answers "not found" without that account's session.
 */
function conversationOf(
  key: string,
  customer: CustomerRecord | null,
): Conversation {
  const found = state.conversations.get(key);
  if (!found) gone();
  if (found.customerId !== null && found.customerId !== customer?.id) gone();
  return found;
}

const GERMAN =
  /\b(wie|wo|was|ist|sind|ich|meine?|bestellung|lieferung|zahlung|kostet|haben|gibt|sie|und|ein|eine|mit|bitte|danke|hallo|zurück|sendung)\b/i;
const ENGLISH =
  /\b(how|where|what|is|are|my|order|delivery|payment|cost|costs|have|you|and|the|please|thanks|hello|return|parcel)\b/i;

/** The language of a message; the one before when it shows neither. */
function languageOf(message: string, before: Locale): Locale {
  if (GERMAN.test(message) && !ENGLISH.test(message)) return "de";
  if (ENGLISH.test(message) && !GERMAN.test(message)) return "en";
  return before;
}

function cardsFor(message: string, locale: Locale): ChatProduct[] {
  const words = message
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 3);
  for (const word of words) {
    const found = listProducts({ q: word, limit: 4 }, locale);
    if ("error" in found || found.items.length === 0) continue;
    return found.items.slice(0, 4).map((item) => ({
      productId: item.id,
      variantId: item.variantId,
      slug: item.slug,
      name: item.name,
      displayName: item.displayName,
      brand: item.brand,
      packSize: item.packSize,
      pricing: {
        currency: item.pricing.currency,
        price: item.pricing.price,
        regularPrice: item.pricing.regularPrice,
        onSale: item.pricing.onSale,
        discountPercent: item.pricing.discountPercent,
      },
      canOrder: item.ordering?.canOrder ?? false,
      image: item.image,
    }));
  }
  return [];
}

type Script = Pick<ChatReply, "kind" | "text" | "products" | "support">;

/** The fixed sentence of the API when the assistant could not answer. */
function fallback(locale: Locale, full = false): Script {
  return {
    kind: "fallback",
    text: full
      ? locale === "de"
        ? "Dieser Chat ist voll. Bitte beginnen Sie einen neuen Chat oder wenden Sie sich an unseren Kundenservice."
        : "This chat is full. Please start a new chat or contact our customer support."
      : locale === "de"
        ? "Das kann ich im Moment leider nicht beantworten. Unser Kundenservice hilft Ihnen gern weiter."
        : "I am sorry, I cannot answer that at the moment. Our customer support will be glad to help.",
    products: [],
    support: supportView(locale),
  };
}

/** What the scripted assistant says to a message. */
function scripted(
  message: string,
  locale: Locale,
  customer: CustomerRecord | null,
): Script {
  const de = locale === "de";
  const plain = (text: string): Script => ({
    kind: "answer",
    text,
    products: [],
    support: null,
  });
  const shop = `https://${state.shopHost}`;
  if (
    /\b(human|person|support|agent|mensch|kundenservice|mitarbeiter)\b/i.test(
      message,
    )
  ) {
    return {
      kind: "answer",
      text: de
        ? "Unser Kundenservice hilft Ihnen gern persönlich weiter."
        : "Our customer support will be glad to help you in person.",
      products: [],
      support: supportView(locale),
    };
  }
  if (/\b(track|tracking|parcel|sendung|paket)\b/i.test(message)) {
    return plain(
      de
        ? "Ihre Sendung verfolgen Sie hier:\nhttps://www.dhl.de/de/privatkunden/pakete-empfangen/verfolgen.html?piececode=00340434161094042557"
        : "You can track your parcel here:\nhttps://www.dhl.de/de/privatkunden/pakete-empfangen/verfolgen.html?piececode=00340434161094042557",
    );
  }
  if (/\b(orders?|bestellung(en)?)\b/i.test(message)) {
    if (!customer) {
      return plain(
        de
          ? "Bitte melden Sie sich an, damit ich Ihre Bestellungen sehen kann."
          : "Please sign in so that I can see your orders.",
      );
    }
    const own = [...db.orders.values()].filter(
      (order) => order.customerId === customer.id,
    );
    const latest = own.at(-1);
    if (!latest) {
      return plain(
        de
          ? "Sie haben noch keine Bestellung bei uns."
          : "You have no order with us yet.",
      );
    }
    return plain(
      de
        ? `Ihre letzte Bestellung ist ${latest.orderNumber}. Sie finden sie hier: ${shop}/account/orders/${latest.orderNumber}`
        : `Your latest order is ${latest.orderNumber}. You find it here: ${shop}/account/orders/${latest.orderNumber}`,
    );
  }
  if (/\b(delivery|shipping|lieferung|versand)\b/i.test(message)) {
    return plain(
      de
        ? `Wir liefern in ${settings.delivery.estimate.de}. Alles zur Lieferung steht hier: ${shop}/delivery-and-payment.`
        : `We deliver in ${settings.delivery.estimate.en}. Everything about delivery is here: ${shop}/delivery-and-payment.`,
    );
  }
  if (/\b(pay|payment|zahlung|zahlungsarten|bezahlen)\b/i.test(message)) {
    return plain(
      de
        ? "Die Zahlungsarten sehen Sie an der Kasse, bevor Sie bestellen."
        : "You see the ways of paying at checkout, before you order.",
    );
  }
  if (/\b(return|zurückgeben|rückgabe)\b/i.test(message)) {
    return plain(
      de
        ? `Sie können ein Produkt innerhalb von ${settings.returns.windowDays} Tagen nach der Lieferung zurückgeben.`
        : `You can return a product within ${settings.returns.windowDays} days after delivery.`,
    );
  }
  const products = cardsFor(message, locale);
  if (products.length > 0) {
    return {
      kind: "answer",
      text: de
        ? `Das habe ich gefunden: ${products.map((p) => p.displayName).join(", ")}.`
        : `This is what I found: ${products.map((p) => p.displayName).join(", ")}.`,
      products,
      support: null,
    };
  }
  return plain(
    de
      ? "Ich helfe Ihnen bei Fragen zu Produkten, Lieferung, Zahlung und Ihrer Bestellung."
      : "I can help with questions about products, delivery, payment and your order.",
  );
}

/** `POST /v1/store/chat/messages`. */
export function sendChatMessage(
  raw: unknown,
  pageLocale: Locale,
  customer: CustomerRecord | null,
): ChatAnswer {
  const body = objectBody(raw, ["message", "conversation", "locale"]);
  if (!state.enabled) off();
  if (
    body.locale !== undefined &&
    body.locale !== "en" &&
    body.locale !== "de"
  ) {
    throw validationFailed("locale", "locale must be en or de");
  }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (message === "") {
    throw validationFailed("message", "message should not be empty");
  }
  if (message.length > state.limits.messageLength) {
    throw new HttpError(
      400,
      "CHAT_MESSAGE_TOO_LONG",
      "The message is too long.",
      { max: state.limits.messageLength },
    );
  }
  const given =
    body.conversation === undefined ? null : keyOf(body.conversation);
  if (state.throttled > 0) {
    state.throttled -= 1;
    throw new HttpError(429, "RATE_LIMITED", "Too many messages.");
  }
  if (state.failing) {
    throw new HttpError(
      503,
      "SERVICE_UNAVAILABLE",
      "The mock was told not to answer the chat.",
    );
  }

  const start = (body.locale as Locale | undefined) ?? pageLocale;
  let key = given;
  let conversation: Conversation;
  if (key) {
    conversation = conversationOf(key, customer);
    // A visitor's conversation becomes the account's with the next message.
    if (customer && conversation.customerId === null) {
      conversation.customerId = customer.id;
    }
  } else {
    key = randomBytes(32).toString("base64url");
    conversation = {
      customerId: customer?.id ?? null,
      locale: start,
      sent: 0,
      messages: [],
    };
    state.conversations.set(key, conversation);
  }
  const locale = languageOf(message, conversation.locale);
  conversation.locale = locale;
  const at = new Date().toISOString();
  const max = state.limits.messagesPerConversation;

  // Full: the fallback, and nothing more is kept.
  if (conversation.sent >= max) {
    return {
      conversation: { key, messagesLeft: 0, ended: true, locale },
      message: { id: null, role: "customer", text: message, at },
      reply: {
        id: null,
        role: "assistant",
        ...fallback(locale, true),
        helpful: null,
        at,
      },
    };
  }

  conversation.sent += 1;
  const kept: ChatCustomerMessage = {
    id: newId(),
    role: "customer",
    text: message,
    at,
  };
  const reply: ChatReply = {
    id: newId(),
    role: "assistant",
    ...(state.answering
      ? scripted(message, locale, customer)
      : fallback(locale)),
    helpful: null,
    at: new Date().toISOString(),
  };
  conversation.messages.push(kept, reply);
  const left = max - conversation.sent;
  return {
    conversation: { key, messagesLeft: left, ended: left <= 0, locale },
    message: kept,
    reply,
  };
}

function bodyWithKey(raw: unknown, allowed: string[]): Record<string, unknown> {
  const body = objectBody(raw, allowed);
  if (!state.enabled) off();
  return body;
}

/** `POST /v1/store/chat/history`. */
export function chatHistory(
  raw: unknown,
  customer: CustomerRecord | null,
): { conversation: ChatHistory } {
  const body = bodyWithKey(raw, ["conversation"]);
  const conversation = conversationOf(keyOf(body.conversation), customer);
  const left = state.limits.messagesPerConversation - conversation.sent;
  return {
    conversation: {
      messagesLeft: Math.max(0, left),
      ended: left <= 0,
      locale: conversation.locale,
      messages: conversation.messages.map((message) => ({ ...message })),
    },
  };
}

/** `POST /v1/store/chat/end`: the conversation is deleted at once. */
export function endChat(raw: unknown, customer: CustomerRecord | null): void {
  const body = bodyWithKey(raw, ["conversation"]);
  const key = keyOf(body.conversation);
  conversationOf(key, customer);
  state.conversations.delete(key);
}

/** `POST /v1/store/chat/feedback`: the last word counts. */
export function rateChatReply(
  raw: unknown,
  customer: CustomerRecord | null,
): void {
  const body = bodyWithKey(raw, ["conversation", "messageId", "helpful"]);
  const conversation = conversationOf(keyOf(body.conversation), customer);
  if (
    typeof body.messageId !== "string" ||
    body.messageId.length < 4 ||
    body.messageId.length > 40
  ) {
    throw validationFailed("messageId", "messageId must be 4 to 40 characters");
  }
  if (typeof body.helpful !== "boolean") {
    throw validationFailed("helpful", "helpful must be a boolean value");
  }
  const reply = conversation.messages.find(
    (message): message is ChatReply =>
      message.role === "assistant" && message.id === body.messageId,
  );
  if (!reply) {
    throw new HttpError(
      404,
      "CHAT_MESSAGE_NOT_FOUND",
      "This is not an answer of the conversation.",
    );
  }
  reply.helpful = body.helpful;
}

/**
 * Not part of the real API (`POST /__mock/chatbot`): switches the
 * assistant on or off (`enabled`), lets the model fail so that every
 * reply is the fallback (`answering: false`), lets the route itself fail
 * (`failing`), answers the next messages with `429` (`throttled`), sets
 * the two limits, and names the host of the shop for the links.
 */
export function controlChat(raw: unknown): Record<string, unknown> {
  const body = objectBody(raw, [
    "enabled",
    "answering",
    "failing",
    "throttled",
    "messageLength",
    "messagesPerConversation",
    "shopHost",
  ]);
  for (const key of ["enabled", "answering", "failing"] as const) {
    const value = body[key];
    if (value === undefined) continue;
    if (typeof value !== "boolean") {
      throw validationFailed(key, `${key} must be a boolean value`);
    }
    state[key] = value;
  }
  const whole = (key: string, min: number, max: number): number | undefined => {
    const value = body[key];
    if (value === undefined) return undefined;
    if (
      typeof value !== "number" ||
      !Number.isInteger(value) ||
      value < min ||
      value > max
    ) {
      throw validationFailed(key, `${key} must be from ${min} to ${max}`);
    }
    return value;
  };
  state.throttled = whole("throttled", 0, 100) ?? state.throttled;
  state.limits.messageLength =
    whole("messageLength", 1, 2000) ?? state.limits.messageLength;
  state.limits.messagesPerConversation =
    whole("messagesPerConversation", 1, 100) ??
    state.limits.messagesPerConversation;
  if (body.shopHost !== undefined) {
    if (typeof body.shopHost !== "string" || body.shopHost === "") {
      throw validationFailed("shopHost", "shopHost must be a host name");
    }
    state.shopHost = body.shopHost;
  }
  return {
    enabled: state.enabled,
    answering: state.answering,
    failing: state.failing,
    throttled: state.throttled,
    limits: { ...state.limits },
    shopHost: state.shopHost,
  };
}

/** Not part of the real API: what the mock keeps of the conversations, for tests. */
export function chatRecords(): {
  key: string;
  customerId: string | null;
  locale: Locale;
  messages: (ChatCustomerMessage | ChatReply)[];
}[] {
  return [...state.conversations].map(([key, conversation]) => ({
    key,
    customerId: conversation.customerId,
    locale: conversation.locale,
    messages: conversation.messages.map((message) => ({ ...message })),
  }));
}

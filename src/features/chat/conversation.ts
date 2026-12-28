import type {
  ChatAnswer,
  ChatCustomerMessage,
  ChatHistory,
  ChatReply,
} from "@/lib/api/types";

// What the chat window shows of a conversation with the AI assistant
// (doc 36), and how it changes: a message is sent, answered or refused,
// the conversation is restored after a page load, rated, deleted. Pure:
// the calls and the session storage are the hook's (`use-chat.ts`).

/** What the customer wrote. */
export interface CustomerEntry {
  kind: "customer";
  /** The window's own name for the bubble. */
  local: string;
  text: string;
  /** On its way: the reply is not there yet. */
  pending: boolean;
}

/** An answer of the assistant. */
export interface ReplyEntry {
  kind: "reply";
  local: string;
  reply: ChatReply;
}

export type ChatEntry = CustomerEntry | ReplyEntry;

export interface ChatState {
  entries: ChatEntry[];
  /** The key of the conversation on the screen; `null`: none has begun. */
  key: string | null;
  /** The conversation on the screen is full: the next message begins a new one. */
  ended: boolean;
  /** A message is on its way. */
  pending: boolean;
}

export const EMPTY_CHAT: ChatState = {
  entries: [],
  key: null,
  ended: false,
  pending: false,
};

export type ChatAction =
  /** The customer sent a message: its bubble shows at once. */
  | { type: "sent"; local: string; text: string }
  | { type: "answered"; local: string; answer: ChatAnswer }
  /** The message did not arrive: its bubble goes, the text returns to the field. */
  | { type: "failed"; local: string }
  /** The API does not know the conversation any more: only the message on its way stays. */
  | { type: "lost" }
  | { type: "restored"; key: string; history: ChatHistory }
  | { type: "rated"; messageId: string; helpful: boolean | null }
  /** "Delete chat", or the session ended: the empty chat. */
  | { type: "cleared" };

function isReply(
  message: ChatCustomerMessage | ChatReply,
): message is ChatReply {
  return message.role === "assistant";
}

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "sent": {
      // After a full conversation the screen begins anew with the message.
      const before = state.ended ? EMPTY_CHAT : state;
      return {
        ...before,
        pending: true,
        entries: [
          ...before.entries,
          {
            kind: "customer",
            local: action.local,
            text: action.text,
            pending: true,
          },
        ],
      };
    }
    case "answered": {
      const { conversation, message, reply } = action.answer;
      return {
        key: conversation.key,
        ended: conversation.ended,
        pending: false,
        entries: [
          ...state.entries.map((entry) =>
            entry.kind === "customer" && entry.local === action.local
              ? { ...entry, text: message.text, pending: false }
              : entry,
          ),
          { kind: "reply", local: `${action.local}-reply`, reply },
        ],
      };
    }
    case "failed":
      return {
        ...state,
        pending: false,
        entries: state.entries.filter(
          (entry) => entry.kind !== "customer" || entry.local !== action.local,
        ),
      };
    case "lost":
      return {
        ...state,
        key: null,
        ended: false,
        entries: state.entries.filter(
          (entry) => entry.kind === "customer" && entry.pending,
        ),
      };
    case "restored":
      // What the customer did meanwhile counts, not the copy of before.
      if (state.entries.length > 0 || state.pending) return state;
      return {
        key: action.key,
        ended: action.history.ended,
        pending: false,
        entries: action.history.messages.map((message, index) =>
          isReply(message)
            ? { kind: "reply", local: `restored-${index}`, reply: message }
            : {
                kind: "customer",
                local: `restored-${index}`,
                text: message.text,
                pending: false,
              },
        ),
      };
    case "rated":
      return {
        ...state,
        entries: state.entries.map((entry) =>
          entry.kind === "reply" && entry.reply.id === action.messageId
            ? { ...entry, reply: { ...entry.reply, helpful: action.helpful } }
            : entry,
        ),
      };
    case "cleared":
      return EMPTY_CHAT;
  }
}

/**
 * The key the next message is sent with: none before the first message
 * and none after a full conversation, which begins a new one.
 */
export function keyForNextMessage(state: ChatState): string | undefined {
  return state.ended || state.key === null ? undefined : state.key;
}

/** Whether the customer has written: the suggested questions then go. */
export function hasWritten(state: ChatState): boolean {
  return state.entries.some((entry) => entry.kind === "customer");
}

/**
 * How many characters are left, shown once the message nears the limit
 * (the last fifth of it, at least the last 20 characters). `null`: far
 * from it, no counter.
 */
export function charactersLeft(length: number, limit: number): number | null {
  const left = limit - length;
  return left <= Math.max(20, Math.floor(limit / 5)) ? left : null;
}

import { describe, expect, it } from "vitest";
import type { ChatAnswer, ChatHistory, ChatReply } from "@/lib/api/types";
import {
  charactersLeft,
  chatReducer,
  EMPTY_CHAT,
  hasWritten,
  keyForNextMessage,
  type ChatState,
} from "./conversation";

// What the chat window shows of a conversation, step by step.

const KEY = "q1Zr8mQ0c3VnT5yKx2aLw9bD4eF6gH7iJ0kLmN1oPqR";
const AT = "2026-12-28T10:15:00.000Z";

function reply(id: string | null, text = "Yes."): ChatReply {
  return {
    id,
    role: "assistant",
    kind: "answer",
    text,
    products: [],
    support: null,
    helpful: null,
    at: AT,
  };
}

function answer(
  text: string,
  { ended = false, key = KEY, id = "r1" as string | null } = {},
): ChatAnswer {
  return {
    conversation: { key, messagesLeft: ended ? 0 : 29, ended, locale: "en" },
    message: { id: id && "m1", role: "customer", text, at: AT },
    reply: reply(id),
  };
}

const sent = (state: ChatState, local: string, text: string) =>
  chatReducer(state, { type: "sent", local, text });

describe("a message", () => {
  it("shows at once, on its way", () => {
    const state = sent(EMPTY_CHAT, "a", "Do you have rice?");
    expect(state.pending).toBe(true);
    expect(state.entries).toEqual([
      {
        kind: "customer",
        local: "a",
        text: "Do you have rice?",
        pending: true,
      },
    ]);
    expect(hasWritten(state)).toBe(true);
    expect(hasWritten(EMPTY_CHAT)).toBe(false);
  });

  it("is answered: the text as the API kept it, the reply, the key", () => {
    const state = chatReducer(sent(EMPTY_CHAT, "a", "  rice?  "), {
      type: "answered",
      local: "a",
      answer: answer("rice?"),
    });
    expect(state.pending).toBe(false);
    expect(state.key).toBe(KEY);
    expect(state.ended).toBe(false);
    expect(state.entries).toEqual([
      { kind: "customer", local: "a", text: "rice?", pending: false },
      { kind: "reply", local: "a-reply", reply: reply("r1") },
    ]);
    expect(keyForNextMessage(state)).toBe(KEY);
  });

  it("that failed leaves the screen, and what stood there stays", () => {
    const before = chatReducer(sent(EMPTY_CHAT, "a", "one"), {
      type: "answered",
      local: "a",
      answer: answer("one"),
    });
    const state = chatReducer(sent(before, "b", "two"), {
      type: "failed",
      local: "b",
    });
    expect(state.pending).toBe(false);
    expect(state.entries).toEqual(before.entries);
    expect(state.key).toBe(KEY);
  });
});

describe("a conversation the API does not know any more", () => {
  it("leaves only the message on its way, and no key", () => {
    const before = chatReducer(sent(EMPTY_CHAT, "a", "one"), {
      type: "answered",
      local: "a",
      answer: answer("one"),
    });
    const state = chatReducer(sent(before, "b", "two"), { type: "lost" });
    expect(state.key).toBeNull();
    expect(state.pending).toBe(true);
    expect(state.entries).toEqual([
      { kind: "customer", local: "b", text: "two", pending: true },
    ]);
    expect(keyForNextMessage(state)).toBeUndefined();
  });
});

describe("a full conversation", () => {
  const full = chatReducer(sent(EMPTY_CHAT, "a", "last"), {
    type: "answered",
    local: "a",
    answer: answer("last", { ended: true }),
  });

  it("stays on the screen with its key, for the thumbs and for deleting", () => {
    expect(full.ended).toBe(true);
    expect(full.key).toBe(KEY);
    expect(full.entries).toHaveLength(2);
  });

  it("sends the next message without a key", () => {
    expect(keyForNextMessage(full)).toBeUndefined();
  });

  it("begins anew with the next message", () => {
    const next = sent(full, "b", "new chat");
    expect(next.ended).toBe(false);
    expect(next.key).toBeNull();
    expect(next.entries).toEqual([
      { kind: "customer", local: "b", text: "new chat", pending: true },
    ]);
  });
});

describe("the conversation of before", () => {
  const history: ChatHistory = {
    messagesLeft: 28,
    ended: false,
    locale: "en",
    messages: [
      { id: "m1", role: "customer", text: "Do you have rice?", at: AT },
      { ...reply("r1", "Yes: 1 kg."), helpful: true },
    ],
  };

  it("is drawn with the ratings given", () => {
    const state = chatReducer(EMPTY_CHAT, {
      type: "restored",
      key: KEY,
      history,
    });
    expect(state.key).toBe(KEY);
    expect(state.entries.map((entry) => entry.kind)).toEqual([
      "customer",
      "reply",
    ]);
    expect(state.entries[1]).toMatchObject({ reply: { helpful: true } });
    expect(hasWritten(state)).toBe(true);
  });

  it("does not replace what the customer wrote meanwhile", () => {
    const writing = sent(EMPTY_CHAT, "a", "hello");
    expect(chatReducer(writing, { type: "restored", key: KEY, history })).toBe(
      writing,
    );
  });

  it("can be full already", () => {
    const state = chatReducer(EMPTY_CHAT, {
      type: "restored",
      key: KEY,
      history: { ...history, ended: true, messagesLeft: 0 },
    });
    expect(state.ended).toBe(true);
    expect(keyForNextMessage(state)).toBeUndefined();
  });
});

describe("a thumb", () => {
  it("marks the reply it stands under, and no other", () => {
    let state = chatReducer(sent(EMPTY_CHAT, "a", "one"), {
      type: "answered",
      local: "a",
      answer: answer("one", { id: "r1" }),
    });
    state = chatReducer(sent(state, "b", "two"), {
      type: "answered",
      local: "b",
      answer: answer("two", { id: "r2" }),
    });
    state = chatReducer(state, {
      type: "rated",
      messageId: "r2",
      helpful: false,
    });
    const ratings = state.entries.flatMap((entry) =>
      entry.kind === "reply" ? [entry.reply.helpful] : [],
    );
    expect(ratings).toEqual([null, false]);
    state = chatReducer(state, {
      type: "rated",
      messageId: "r2",
      helpful: true,
    });
    expect(state.entries.at(-1)).toMatchObject({ reply: { helpful: true } });
  });
});

describe("delete chat", () => {
  it("leaves the empty chat", () => {
    const state = chatReducer(sent(EMPTY_CHAT, "a", "one"), {
      type: "answered",
      local: "a",
      answer: answer("one"),
    });
    expect(chatReducer(state, { type: "cleared" })).toEqual(EMPTY_CHAT);
  });
});

describe("the counter of the field", () => {
  it("shows near the limit only", () => {
    expect(charactersLeft(0, 500)).toBeNull();
    expect(charactersLeft(399, 500)).toBeNull();
    expect(charactersLeft(400, 500)).toBe(100);
    expect(charactersLeft(500, 500)).toBe(0);
  });

  it("shows for the last 20 characters of a short limit", () => {
    expect(charactersLeft(29, 50)).toBeNull();
    expect(charactersLeft(30, 50)).toBe(20);
  });
});

describe("the session ends", () => {
  it("empties the screen and forgets the key", () => {
    const state = chatReducer(sent(EMPTY_CHAT, "a", "one"), {
      type: "answered",
      local: "a",
      answer: answer("one"),
    });
    expect(chatReducer(state, { type: "lost" })).toEqual(EMPTY_CHAT);
  });
});

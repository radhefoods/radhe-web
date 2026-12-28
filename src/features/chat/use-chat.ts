"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { customerFresh } from "@/features/session/session";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api/browser";
import { hasErrorCode } from "@/lib/api/errors";
import type { ChatAnswer, ChatTexts } from "@/lib/api/types";
import { chatReducer, EMPTY_CHAT, type ChatState } from "./conversation";
import {
  isChatDisabled,
  isChatGone,
  sendProblemOf,
  WAIT_AFTER_429,
  type ChatProblem,
} from "./problem";
import {
  chatKeyNow,
  forgetChatKey,
  keepChatKey,
  onChatForgotten,
} from "./storage";

// The chat with the AI assistant as the window uses it (doc 36): the five
// calls of the API and what the window keeps between them. The API asks
// the language model; the shop sends what the customer wrote and draws
// what comes back. Nothing is sent before the customer sends a message,
// apart from the texts of the window and, after a page load, the
// conversation of before.
//
// The chat routes are open to everybody and treat an expired session as
// a visitor instead of refusing it. The access cookie lives fifteen
// minutes, so before every call that carries the key the shop asks who
// is here (`customerFresh`), which renews the cookie when it has run
// out: otherwise a customer would be told to sign in when asking about
// an order, and the conversation of an account would answer "not found".

/** The answer comes after 30 seconds at the latest; a little room for the way. */
const ANSWER_TIMEOUT = 45_000;

function answerSignal(): AbortSignal | undefined {
  return typeof AbortSignal.timeout === "function"
    ? AbortSignal.timeout(ANSWER_TIMEOUT)
    : undefined;
}

export interface Chat {
  /** The texts of the window; `undefined` until the API answered. */
  texts: Extract<ChatTexts, { enabled: true }> | undefined;
  /** The texts are being read. */
  loading: boolean;
  /** The texts could not be read: the assistant cannot be reached. */
  unreachable: boolean;
  /** Reads the texts again. */
  retryTexts: () => void;
  state: ChatState;
  /** The conversation of before is being read. */
  restoring: boolean;
  /** What the customer is writing; a message that failed comes back here. */
  draft: string;
  setDraft: (text: string) => void;
  problem: ChatProblem | null;
  /** Sending rests for a few seconds after a `429`. */
  cooling: boolean;
  deleting: boolean;
  send: (text: string) => void;
  /** Reads the conversation of before again, after it failed. */
  restore: () => void;
  rate: (messageId: string, helpful: boolean) => void;
  /** "Delete chat"; answers whether the chat is empty now. */
  end: () => Promise<boolean>;
}

/**
 * @param onDisabled the API says the assistant is switched off: the
 *                   window closes and the button goes
 */
export function useChat({ onDisabled }: { onDisabled: () => void }): Chat {
  const locale = useLocale() as Locale;
  const client = useQueryClient();
  const [state, dispatch] = useReducer(chatReducer, EMPTY_CHAT);
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<ChatProblem | null>(null);
  const [cooling, setCooling] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [deleting, setDeleting] = useState(false);
  /** A message is on its way: a second press of Enter sends nothing. */
  const busy = useRef(false);
  const counter = useRef(0);
  const cooler = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Read once per page load and language, when the window is first opened.
  const texts = useQuery({
    queryKey: ["chat", locale],
    queryFn: async () => (await api.getChat({ locale })).chat,
    staleTime: Infinity,
    gcTime: Infinity,
    // The customer waits in front of an open window: one more try, soon.
    retry: 1,
    retryDelay: 600,
  });
  const off = texts.data?.enabled === false;
  useEffect(() => {
    if (off) onDisabled();
  }, [off, onDisabled]);

  const failed = useCallback(
    (error: unknown, otherwise: ChatProblem) => {
      if (isChatDisabled(error)) onDisabled();
      else setProblem(otherwise);
    },
    [onDisabled],
  );

  const restore = useCallback(async () => {
    const key = chatKeyNow();
    if (!key) return;
    setRestoring(true);
    setProblem((shown) => (shown?.kind === "history" ? null : shown));
    try {
      await customerFresh(client);
      const { conversation } = await api.getChatHistory(key, { locale });
      // A full conversation is shown, and the next message begins a new one.
      if (conversation.ended) forgetChatKey();
      dispatch({ type: "restored", key, history: conversation });
    } catch (error) {
      // Deleted, its time is up, or a key the API does not take: an empty chat.
      if (isChatGone(error) || hasErrorCode(error, "VALIDATION_FAILED")) {
        forgetChatKey();
      } else {
        failed(error, { kind: "history" });
      }
    } finally {
      setRestoring(false);
    }
  }, [client, locale, failed]);

  // The window was opened for the first time since the page was loaded.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void restore();
  }, [restore]);

  // The session ended: the conversation of the account leaves the screen.
  // A message that is on its way just then stays (the session can end
  // with the very question that asks who is here): it is answered as a
  // visitor's, in a new conversation.
  useEffect(
    () =>
      onChatForgotten(() => {
        dispatch({ type: "lost" });
        setProblem(null);
      }),
    [],
  );

  useEffect(
    () => () => {
      if (cooler.current) clearTimeout(cooler.current);
    },
    [],
  );

  const send = useCallback(
    async (typed: string) => {
      const text = typed.trim();
      if (text === "" || busy.current || cooling) return;
      busy.current = true;
      counter.current += 1;
      const local = `message-${counter.current}`;
      // None after a full conversation; else the one on the screen, or
      // the one kept for the session (its messages could not be read).
      const key = state.ended
        ? undefined
        : (state.key ?? chatKeyNow() ?? undefined);
      dispatch({ type: "sent", local, text });
      setDraft("");
      setProblem(null);
      try {
        await customerFresh(client);
        let answer: ChatAnswer;
        try {
          answer = await api.sendChatMessage(
            { message: text, ...(key && { conversation: key }), locale },
            { locale, signal: answerSignal() },
          );
        } catch (error) {
          if (!key || !isChatGone(error)) throw error;
          // Deleted, its time is up, or it belongs to an account that is
          // not signed in: the same message once more, without the key.
          forgetChatKey();
          dispatch({ type: "lost" });
          answer = await api.sendChatMessage(
            { message: text, locale },
            { locale, signal: answerSignal() },
          );
        }
        if (answer.conversation.ended) forgetChatKey();
        else keepChatKey(answer.conversation.key);
        dispatch({ type: "answered", local, answer });
      } catch (error) {
        dispatch({ type: "failed", local });
        // Back in the field, before what was typed meanwhile.
        setDraft((now) => (now.trim() === "" ? text : `${text}\n${now}`));
        if (isChatDisabled(error)) {
          onDisabled();
        } else {
          const said = sendProblemOf(error);
          setProblem(said);
          if (said.kind === "wait") {
            setCooling(true);
            if (cooler.current) clearTimeout(cooler.current);
            cooler.current = setTimeout(() => {
              setCooling(false);
              setProblem((shown) => (shown?.kind === "wait" ? null : shown));
            }, WAIT_AFTER_429);
          }
        }
      } finally {
        busy.current = false;
      }
    },
    [client, locale, state.ended, state.key, cooling, onDisabled],
  );

  const rate = useCallback(
    async (messageId: string, helpful: boolean) => {
      const key = state.key;
      const entry = state.entries.find(
        (shown) => shown.kind === "reply" && shown.reply.id === messageId,
      );
      if (!key || entry?.kind !== "reply") return;
      const before = entry.reply.helpful;
      if (before === helpful) return;
      dispatch({ type: "rated", messageId, helpful });
      setProblem((shown) => (shown?.kind === "rating" ? null : shown));
      try {
        await customerFresh(client);
        await api.rateChatReply(
          { conversation: key, messageId, helpful },
          { locale },
        );
      } catch (error) {
        dispatch({ type: "rated", messageId, helpful: before });
        failed(error, { kind: "rating" });
      }
    },
    [client, locale, state.key, state.entries, failed],
  );

  const end = useCallback(async (): Promise<boolean> => {
    if (busy.current) return false;
    const key = state.key ?? chatKeyNow();
    setDeleting(true);
    try {
      if (key) {
        await customerFresh(client);
        await api.endChat(key, { locale });
      }
    } catch (error) {
      // Gone already: done.
      if (!isChatGone(error)) {
        failed(error, { kind: "delete" });
        return false;
      }
    } finally {
      setDeleting(false);
    }
    forgetChatKey();
    dispatch({ type: "cleared" });
    setProblem(null);
    return true;
  }, [client, locale, state.key, failed]);

  const { refetch } = texts;
  return {
    texts: texts.data?.enabled ? texts.data : undefined,
    loading: texts.isPending,
    unreachable: texts.isError,
    retryTexts: useCallback(() => void refetch(), [refetch]),
    state,
    restoring,
    draft,
    setDraft,
    problem,
    cooling,
    deleting,
    send: useCallback((text: string) => void send(text), [send]),
    restore: useCallback(() => void restore(), [restore]),
    rate: useCallback(
      (messageId: string, helpful: boolean) => void rate(messageId, helpful),
      [rate],
    ),
    end,
  };
}

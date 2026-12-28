// The key of the conversation with the AI assistant (doc 36), kept for
// the browser session: in session storage, never in local storage, in a
// cookie or in an address. The API answers it with the first reply, and
// every later call sends it in its body. It is what the chat cannot work
// without, like the cart, and is set only once the customer has sent a
// message. Nothing else of the chat is kept in the browser: not the
// messages, and not whether the window is open.

export const CHAT_KEY = "rf.chat.v1";
const FORGOTTEN_EVENT = "rf:chat-forgotten";

/** What the API takes as a key: 32 to 128 characters of `A-Z a-z 0-9 _ -`. */
const KEY_SHAPE = /^[A-Za-z0-9_-]{32,128}$/;

export function isChatKey(value: unknown): value is string {
  return typeof value === "string" && KEY_SHAPE.test(value);
}

/** The key kept for this session; `null`: none, or storage is blocked. */
export function chatKeyNow(): string | null {
  try {
    const kept = window.sessionStorage.getItem(CHAT_KEY);
    return isChatKey(kept) ? kept : null;
  } catch {
    return null;
  }
}

/** Keeps the key of the conversation for the session. */
export function keepChatKey(key: string): void {
  if (!isChatKey(key)) return;
  try {
    window.sessionStorage.setItem(CHAT_KEY, key);
  } catch {
    // Storage blocked: the conversation lives as long as the page.
  }
}

/** Forgets the key: the next message begins a new conversation. */
export function forgetChatKey(): void {
  try {
    window.sessionStorage.removeItem(CHAT_KEY);
  } catch {
    // Nothing was kept.
  }
}

/**
 * The session of the customer ended (signed out, account closed, the
 * refresh refused): the conversation of an account does not open without
 * its session, so its key goes, and a chat window that is on the page
 * empties itself.
 */
export function forgetChatOfSession(): void {
  if (typeof window === "undefined") return;
  forgetChatKey();
  window.dispatchEvent(new Event(FORGOTTEN_EVENT));
}

/** Tells a chat window that the session ended; answers the way to stop. */
export function onChatForgotten(listener: () => void): () => void {
  window.addEventListener(FORGOTTEN_EVENT, listener);
  return () => window.removeEventListener(FORGOTTEN_EVENT, listener);
}

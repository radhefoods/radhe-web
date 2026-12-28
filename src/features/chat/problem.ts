import { hasErrorCode, isApiError } from "@/lib/api/errors";

// What the chat window says when a call to the AI assistant did not
// work (doc 36, "Errors"). Three refusals are not a sentence: the
// assistant is switched off (the chat goes), the conversation is gone
// (the message is sent once more without its key), and both are handled
// where the call is made.

export type ChatProblem =
  /** `400 CHAT_MESSAGE_TOO_LONG`: "Please shorten your message", with the limit. */
  | { kind: "tooLong"; max: number | null }
  /** `429`: "One moment, please"; sending is possible again after a few seconds. */
  | { kind: "wait" }
  /** Any other error, or the network: the contact details of customer support. */
  | { kind: "unreachable" }
  /** The earlier messages could not be read after a page load. */
  | { kind: "history" }
  /** "Delete chat" did not reach the API. */
  | { kind: "delete" }
  /** A thumb did not reach the API. */
  | { kind: "rating" };

/** Whether the API said the assistant is switched off: close and hide the chat. */
export function isChatDisabled(error: unknown): boolean {
  return hasErrorCode(error, "CHATBOT_DISABLED");
}

/** Whether the API does not know the conversation (any more). */
export function isChatGone(error: unknown): boolean {
  return hasErrorCode(error, "CHAT_CONVERSATION_NOT_FOUND");
}

/** What the window says about a message that was not answered. */
export function sendProblemOf(error: unknown): ChatProblem {
  if (hasErrorCode(error, "CHAT_MESSAGE_TOO_LONG")) {
    const max = (error.details as { max?: unknown } | null | undefined)?.max;
    return {
      kind: "tooLong",
      max: typeof max === "number" && Number.isFinite(max) ? max : null,
    };
  }
  if (isApiError(error) && error.status === 429) return { kind: "wait" };
  return { kind: "unreachable" };
}

/** How long sending rests after a `429`, in milliseconds. */
export const WAIT_AFTER_429 = 5000;

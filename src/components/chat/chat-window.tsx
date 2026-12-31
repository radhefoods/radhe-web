"use client";

import {
  EllipsisVertical,
  Info,
  MessageCircle,
  SendHorizontal,
  Trash2,
  X,
} from "lucide-react";
import NextLink from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Dialog, DropdownMenu } from "radix-ui";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { textAction, textActionLabel } from "@/components/ui/text-action";
import { env } from "@/config/env";
import { charactersLeft, hasWritten } from "@/features/chat/conversation";
import { useVisibleScreen } from "@/features/chat/use-foot-clearance";
import { useChat } from "@/features/chat/use-chat";
import { getPathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import type { ChatSupport } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import {
  AssistantBubble,
  ChatReplyBlock,
  ChatSupportDetails,
  CustomerBubble,
  TypingDots,
} from "./chat-messages";

const ROUND_TOOL =
  "bg-ink/6 hover:bg-ink/10 grid size-10 shrink-0 place-items-center rounded-full transition-[background-color,transform,translate,scale] duration-150 active:scale-95";

/**
 * The chat window of the AI assistant (doc 36): a pane of glass that
 * hangs from the chat button on a wide screen (about 380 by 600 px), and
 * the whole screen on a phone, sized to the part of it the keyboard
 * leaves. This file and all it needs are loaded when the button is first
 * pressed; the window then stays on the page, open or closed, and keeps
 * the conversation while the customer moves through the shop.
 *
 * The head names the assistant, and holds the menu with "AI and
 * privacy" and "Delete chat" and the button that closes the window. The
 * body is a log: the welcome of the assistant, the suggested questions
 * until the customer has written, then the conversation. The notice that
 * an AI answers and what happens to the messages is not part of the
 * conversation (owner, 2026-12-31): "AI and privacy" of the menu shows
 * it in a band under the head, until it is closed. The foot holds the
 * field (Enter sends, Shift and Enter break the line), a counter near
 * the limit, and the link to customer support, which stays whatever
 * happens. Every text of the assistant, its name, the welcome, the
 * notice and the suggestions are the API's; the shop's own words are the
 * labels and the sentences for what went wrong.
 *
 * @param phone  the screen is as narrow as a phone's
 * @param bottom how far above the foot of the page the window of a wide
 *               screen ends, in pixels
 * @param fallbackSupport how to reach a person, from the settings of the
 *               shop: shown when not even the texts of the window could
 *               be read
 */
export function ChatWindow({
  phone,
  bottom,
  fallbackSupport,
  onClose,
  onDisabled,
  onReady,
}: {
  phone: boolean;
  bottom: number;
  fallbackSupport: ChatSupport | null;
  onClose: () => void;
  onDisabled: () => void;
  /** The window is on the page: the button stops showing that it loads. */
  onReady: () => void;
}) {
  const t = useTranslations("chat");
  const tCommon = useTranslations("common");
  const locale = useLocale() as Locale;
  const chat = useChat({ onDisabled });
  const { texts, state, draft, problem } = chat;
  const screen = useVisibleScreen(phone);
  const [confirming, setConfirming] = useState(false);
  /** The notice about the AI and the messages shows, asked for in the menu. */
  const [about, setAbout] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const question = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const aboutClose = useRef<HTMLButtonElement>(null);
  /**
   * The menu closes because one of its entries was chosen: what the entry
   * opened gets the focus, the question of "Delete chat" or the notice.
   */
  const chosen = useRef<"delete" | "about" | null>(null);
  const fieldId = useId();
  const counterId = useId();
  const problemId = useId();
  const noticeId = useId();

  useEffect(onReady, [onReady]);

  // The hosts the shop answers at: a link to one of them is a link to
  // the shop itself.
  const shopHosts = useMemo(() => [window.location.host, env.siteUrl], []);
  // The shop has no contact page of its own: the contact details stand
  // on "About us" (and in the footer of every shop page).
  const contactHref = `${getPathname({ href: "/about-us", locale })}#about-contact`;

  const limit = texts?.limits.messageLength ?? 0;
  const left = texts ? charactersLeft(draft.length, limit) : null;
  const written = hasWritten(state);
  const ready = Boolean(texts);
  const canSend =
    ready && !state.pending && !chat.cooling && draft.trim() !== "";
  /** What went wrong with a message or with "Delete chat": said above the field. */
  const footProblem =
    problem &&
    (problem.kind === "tooLong" ||
      problem.kind === "wait" ||
      problem.kind === "unreachable" ||
      problem.kind === "delete")
      ? problem
      : null;

  // The window opened before its texts were there, so there was no field
  // to focus: on a wide screen the field gets the focus once it is. (On
  // a phone it would raise the keyboard over the welcome.)
  useEffect(() => {
    if (ready && !phone && document.activeElement === content.current) {
      field.current?.focus({ preventScroll: true });
    }
  }, [ready, phone]);

  // The newest message is scrolled into view.
  const last = state.entries.at(-1)?.local;
  useEffect(() => {
    const box = log.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [last, state.pending, state.ended, problem, ready, confirming]);

  // The field grows with what is written, up to a few lines.
  useLayoutEffect(() => {
    const box = field.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 128)}px`;
  }, [draft, ready, confirming]);

  const followShopLink = useCallback(() => {
    // On a phone the window covers the page the link leads to.
    if (phone) onClose();
  }, [phone, onClose]);

  const submit = () => {
    if (!canSend) return;
    chat.send(draft);
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends; Shift and Enter break the line. Not while a word is
    // being composed (an input method confirms with Enter).
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    ) {
      return;
    }
    event.preventDefault();
    submit();
  };

  const deleteChat = async () => {
    const done = await chat.end();
    if (!done) return;
    setConfirming(false);
    // The question is gone: back to the field.
    requestAnimationFrame(() => field.current?.focus());
  };

  const name = texts?.name ?? t("title");

  return (
    <Dialog.Portal>
      <Dialog.Content
        ref={content}
        tabIndex={-1}
        aria-describedby={undefined}
        data-chat-window=""
        // A wide screen keeps the page usable beside the window: a press
        // on the page does not close it.
        onInteractOutside={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          // On a phone the field would raise the keyboard over the
          // welcome: the window itself takes the focus.
          (phone ? content.current : (field.current ?? content.current))?.focus(
            { preventScroll: true },
          );
        }}
        onEscapeKeyDown={(event) => {
          // Escape closes the window from inside it and from its button;
          // elsewhere on the page it belongs to what is used there.
          const active = document.activeElement;
          const here =
            content.current?.contains(active) ||
            (active instanceof HTMLElement &&
              active.hasAttribute("data-chat-button"));
          if (!here) event.preventDefault();
        }}
        style={
          phone
            ? screen
              ? { top: screen.top, height: screen.height }
              : undefined
            : {
                bottom,
                height: `min(37.5rem, calc(100dvh - ${bottom}px - 1.25rem))`,
              }
        }
        className={cn(
          "glass-pop text-ink fixed flex flex-col outline-none",
          phone
            ? "animate-sheet-up inset-x-0 top-0 z-50 h-dvh"
            : "animate-pop-in right-5 z-40 w-[23.75rem] max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-3xl",
        )}
      >
        <header
          className={cn(
            "border-ink/6 flex items-center gap-3 border-b px-4 pb-3",
            phone ? "pt-[max(0.75rem,env(safe-area-inset-top))]" : "pt-3.5",
          )}
        >
          <span
            aria-hidden="true"
            className="leaf-gradient grid size-10 shrink-0 place-items-center rounded-full text-white"
          >
            <MessageCircle className="size-5" />
          </span>
          <Dialog.Title className="font-display text-ink min-w-0 flex-1 truncate text-lg leading-tight">
            {name}
          </Dialog.Title>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                ref={menu}
                type="button"
                aria-label={t("menu")}
                className={ROUND_TOOL}
              >
                <EllipsisVertical aria-hidden="true" className="size-5" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                onCloseAutoFocus={(event) => {
                  const opened = chosen.current;
                  if (!opened) return;
                  chosen.current = null;
                  event.preventDefault();
                  if (opened === "about") aboutClose.current?.focus();
                  else question.current?.querySelector("button")?.focus();
                }}
                className="glass-pop animate-dropdown-in z-[60] min-w-44 rounded-2xl p-1.5"
              >
                {/* That an AI answers and what happens to the messages:
                    one press away at any time. */}
                <DropdownMenu.Item
                  disabled={!texts}
                  onSelect={() => {
                    chosen.current = "about";
                    setAbout(true);
                  }}
                  className="data-[highlighted]:bg-ink/6 text-ink flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-[0.9375rem] font-semibold outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50"
                >
                  <Info aria-hidden="true" className="size-4" />
                  {t("about")}
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  disabled={state.pending || chat.deleting}
                  onSelect={() => {
                    chosen.current = "delete";
                    setConfirming(true);
                  }}
                  className="data-[highlighted]:bg-ink/6 flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-[0.9375rem] font-semibold text-red-800 outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50"
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                  {t("delete")}
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
          <Dialog.Close aria-label={t("close")} className={ROUND_TOOL}>
            <X aria-hidden="true" className="size-5" />
          </Dialog.Close>
        </header>

        {about && texts && (
          <section
            aria-label={t("about")}
            data-chat-notice=""
            className="border-ink/6 bg-leaf-50/70 flex max-h-[45%] shrink-0 items-start gap-2 border-b py-2.5 pr-2 pl-4"
          >
            <p
              id={noticeId}
              className="text-ink-muted min-w-0 flex-1 scrollbar-thin self-stretch overflow-y-auto py-1 text-[0.8125rem] leading-relaxed"
            >
              <span className="text-ink font-semibold">{t("about")}: </span>
              {texts.notice}
            </p>
            <button
              ref={aboutClose}
              type="button"
              aria-label={t("aboutClose")}
              // The focus comes here from the menu: the notice is read with it.
              aria-describedby={noticeId}
              onClick={() => {
                setAbout(false);
                menu.current?.focus();
              }}
              className="hover:bg-ink/8 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full transition-[background-color] duration-150"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </section>
        )}

        <div
          ref={log}
          role="log"
          aria-live="polite"
          aria-label={t("messages")}
          tabIndex={0}
          className="flex min-h-0 flex-1 scrollbar-thin flex-col gap-3 overflow-x-hidden overflow-y-auto overscroll-contain px-4 py-4"
        >
          {chat.loading && (
            <p className="text-ink-muted m-auto flex items-center gap-2.5 text-[0.9375rem]">
              <Spinner className="text-leaf-600" />
              {t("loading")}
            </p>
          )}

          {chat.unreachable && (
            <div className="m-auto flex w-full flex-col items-start gap-3">
              <p
                role="alert"
                className="text-ink text-[0.9375rem] font-semibold"
              >
                {t("unreachable")}
              </p>
              <ChatSupportDetails
                support={fallbackSupport}
                className="w-full"
              />
              <Button size="sm" variant="outline" onClick={chat.retryTexts}>
                {tCommon("retry")}
              </Button>
            </div>
          )}

          {texts && (
            <>
              <AssistantBubble name={name}>
                {/* A size under the answers (owner, 2026-12-31). */}
                <p
                  data-chat-welcome=""
                  className="text-[0.875rem] [overflow-wrap:anywhere] whitespace-pre-wrap"
                >
                  {texts.welcome}
                </p>
              </AssistantBubble>

              {chat.restoring && (
                <p className="text-ink-muted flex items-center gap-2 text-sm">
                  <Spinner className="text-leaf-600 size-4" />
                  {t("restoring")}
                </p>
              )}
              {problem?.kind === "history" && (
                <p className="text-ink-muted text-sm">
                  {t("historyFailed")}{" "}
                  <button
                    type="button"
                    onClick={chat.restore}
                    className="text-leaf-700 hover:text-leaf-800 rounded-xs font-semibold underline underline-offset-4"
                  >
                    {tCommon("retry")}
                  </button>
                </p>
              )}

              {!written && !chat.restoring && texts.suggestions.length > 0 && (
                <ul
                  aria-label={t("suggestions")}
                  className="flex flex-wrap gap-2 pt-1"
                >
                  {texts.suggestions.slice(0, 6).map((question) => (
                    <li key={question}>
                      <button
                        type="button"
                        disabled={chat.cooling}
                        onClick={() => {
                          chat.send(question);
                          field.current?.focus({ preventScroll: true });
                        }}
                        className="ease-glass text-leaf-700 hover:text-leaf-800 hover:bg-leaf-50/80 min-h-10 rounded-3xl px-3.5 py-2 text-left text-[0.875rem] leading-snug font-semibold shadow-[inset_0_0_0_1px_var(--color-line-strong)] transition-[background-color,color,transform,translate,scale] duration-200 active:scale-[0.98] disabled:opacity-60"
                      >
                        {question}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {state.entries.map((entry) =>
                entry.kind === "customer" ? (
                  <CustomerBubble
                    key={entry.local}
                    text={entry.text}
                    pending={entry.pending}
                  />
                ) : (
                  <ChatReplyBlock
                    key={entry.local}
                    reply={entry.reply}
                    name={name}
                    shopHosts={shopHosts}
                    onShopLink={followShopLink}
                    onRate={
                      state.key && entry.reply.id !== null
                        ? (helpful) =>
                            chat.rate(entry.reply.id as string, helpful)
                        : undefined
                    }
                  />
                ),
              )}
              {state.pending && <TypingDots label={t("typing")} />}
              {problem?.kind === "rating" && (
                <p className="text-sm font-semibold text-red-800">
                  {t("ratingFailed")}
                </p>
              )}
              {state.ended && !state.pending && (
                <p
                  data-chat-ended=""
                  className="text-ink-muted bg-ink/5 rounded-2xl px-3.5 py-2.5 text-center text-sm"
                >
                  {t("ended")}
                </p>
              )}
            </>
          )}
        </div>

        <footer
          className={cn(
            "border-ink/6 flex flex-col gap-2 border-t px-4 pt-3",
            phone ? "pb-[max(0.75rem,env(safe-area-inset-bottom))]" : "pb-3",
          )}
        >
          {footProblem && (
            <div
              id={problemId}
              role="alert"
              data-chat-problem={footProblem.kind}
              className="flex max-h-48 scrollbar-thin flex-col gap-2 overflow-y-auto text-sm"
            >
              <p
                className={cn(
                  "font-semibold",
                  footProblem.kind === "wait"
                    ? "text-ink-muted"
                    : "text-red-800",
                )}
              >
                {footProblem.kind === "tooLong"
                  ? t("tooLong", { max: footProblem.max ?? limit })
                  : footProblem.kind === "wait"
                    ? t("wait")
                    : footProblem.kind === "delete"
                      ? t("deleteFailed")
                      : t("unreachable")}
              </p>
              {footProblem.kind === "unreachable" && (
                <ChatSupportDetails
                  support={texts?.support ?? fallbackSupport}
                />
              )}
            </div>
          )}

          {confirming ? (
            <div
              ref={question}
              role="group"
              aria-label={t("delete")}
              data-chat-delete=""
              className="flex flex-col gap-2.5"
            >
              <p className="text-ink text-[0.9375rem]">{t("deleteQuestion")}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={chat.deleting}
                  onClick={() => {
                    setConfirming(false);
                    requestAnimationFrame(() => field.current?.focus());
                  }}
                >
                  {t("cancel")}
                </Button>
                <Button
                  size="sm"
                  variant="outline-danger"
                  loading={chat.deleting}
                  onClick={() => void deleteChat()}
                >
                  {t("deleteConfirm")}
                </Button>
              </div>
            </div>
          ) : (
            texts && (
              <form onSubmit={onSubmit} className="flex items-end gap-2">
                <label htmlFor={fieldId} className="sr-only">
                  {t("field")}
                </label>
                <textarea
                  ref={field}
                  id={fieldId}
                  rows={1}
                  value={draft}
                  maxLength={limit}
                  placeholder={t("placeholder")}
                  enterKeyHint="send"
                  autoComplete="off"
                  aria-describedby={
                    cn(left !== null && counterId, footProblem && problemId) ||
                    undefined
                  }
                  aria-invalid={problem?.kind === "tooLong" || undefined}
                  onChange={(event) => chat.setDraft(event.target.value)}
                  onKeyDown={onKeyDown}
                  // 16 px on a phone: a smaller field makes iOS zoom in.
                  className="text-ink placeholder:text-ink-subtle max-h-32 min-h-11 min-w-0 flex-1 resize-none scrollbar-thin rounded-3xl bg-white px-4 py-2.5 text-base leading-snug shadow-[inset_0_0_0_1px_var(--color-field-line)] sm:text-[0.9375rem]"
                />
                <button
                  type="submit"
                  aria-label={t("send")}
                  disabled={!canSend}
                  className="leaf-gradient shadow-leaf ease-glass disabled:bg-cloud disabled:text-ink-subtle grid size-11 shrink-0 place-items-center rounded-full text-white transition-[filter,box-shadow,transform,translate,scale] duration-200 hover:brightness-[1.04] active:scale-95 disabled:cursor-not-allowed disabled:bg-none disabled:shadow-none disabled:active:scale-100"
                >
                  <SendHorizontal aria-hidden="true" className="size-5" />
                </button>
              </form>
            )
          )}

          <div className="flex min-h-6 items-center justify-between gap-3">
            <NextLink
              href={contactHref}
              onClick={followShopLink}
              data-chat-contact=""
              className={cn(textAction, "min-h-9 text-[0.8125rem]")}
            >
              <span className={textActionLabel}>{t("contact")}</span>
            </NextLink>
            {left !== null && !confirming && (
              <span
                id={counterId}
                data-chat-counter=""
                className={cn(
                  "text-xs font-semibold tabular-nums",
                  left <= 0 ? "text-red-800" : "text-ink-subtle",
                )}
              >
                <span aria-hidden="true">
                  {draft.length}/{limit}
                </span>
                <span className="sr-only">
                  {t("charactersLeft", { count: Math.max(0, left) })}
                </span>
              </span>
            )}
          </div>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  );
}

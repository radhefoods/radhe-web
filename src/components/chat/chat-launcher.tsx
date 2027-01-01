"use client";

import { X } from "lucide-react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { useCallback, useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import { useFootRoom, usePhone } from "@/features/chat/use-foot-clearance";
import type { ChatSupport } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { AiSpark } from "./ai-spark";

// The window, its calls and everything else of the chat: asked for when
// the button is first pressed, not before.
const ChatWindow = dynamic(
  () => import("./chat-window").then((module) => module.ChatWindow),
  { ssr: false },
);

/** The button is 52 px high; as wide as its words, and round while the window is open. */
const BUTTON = 52;
/** The room between the button and what stands under it, and the window above it. */
const GAP = 12;
/** The room to the foot of a page with nothing at its foot. */
const EDGE = 20;

/**
 * The chat button of the AI assistant (doc 36): a pill in the leaf
 * gradient that says "Ask Radhe" beside a spark (owner, 2026-12-31: a
 * button with its words in the place of the round one with a speech
 * bubble; 2027-01-01: the spark in four colours with a glow, on the
 * green itself and no longer on a white disc), in the bottom right corner of every shop page, above
 * the page and clear of whatever stands at its foot (the tab bar and the
 * bars above it on a phone, the cookie banner while it asks). While the
 * window is open it is a round button with a cross. The shop layout draws
 * it only while the settings say the assistant is on; the pages behind
 * email links have another frame and no button.
 *
 * A press opens the chat window and loads it: until then nothing of the
 * chat is on the page but this button, and no call is made. The window
 * stays open or closed while the customer moves through the shop; a page
 * that is loaded anew starts with it closed. Escape closes the window
 * and the focus returns here. When the API says the assistant is off
 * (the texts of the window, or `409 CHATBOT_DISABLED`), the window
 * closes and the button goes.
 *
 * @param support how to reach a person, from the settings of the shop:
 *                for the window when the API cannot be reached at all
 */
export function ChatLauncher({ support }: { support: ChatSupport | null }) {
  const t = useTranslations("chat");
  const [open, setOpen] = useState(false);
  /** The button was pressed once: the window is asked for. */
  const [asked, setAsked] = useState(false);
  /** The window is on the page. */
  const [ready, setReady] = useState(false);
  /** The API says the assistant is switched off. */
  const [off, setOff] = useState(false);
  const phone = usePhone();
  const room = useFootRoom(!off);

  const close = useCallback(() => setOpen(false), []);
  const switchOff = useCallback(() => {
    setOpen(false);
    setOff(true);
  }, []);
  const arrived = useCallback(() => setReady(true), []);

  if (off) return null;

  const buttonBottom = room ? Math.max(EDGE, room.button + GAP) : undefined;
  const windowBottom = Math.max(
    (buttonBottom ?? EDGE) + BUTTON + GAP,
    (room?.window ?? 0) + GAP,
  );
  const loading = open && !ready;

  return (
    <Dialog.Root
      open={open}
      // The whole screen on a phone: the page behind it rests meanwhile.
      modal={phone}
      onOpenChange={(next) => {
        if (next) setAsked(true);
        setOpen(next);
      }}
    >
      <Dialog.Trigger asChild>
        <button
          type="button"
          aria-label={t("open")}
          aria-busy={loading || undefined}
          data-chat-button=""
          style={
            buttonBottom === undefined ? undefined : { bottom: buttonBottom }
          }
          className={cn(
            "leaf-gradient shadow-leaf hover:shadow-leaf-lg ease-glass fixed right-4 z-40 flex h-13 cursor-pointer items-center rounded-full text-white ring-1 ring-white/25 transition-[bottom,box-shadow,filter,transform,translate,scale] duration-200 ring-inset hover:brightness-[1.04] active:scale-[0.97] sm:right-5 print:hidden",
            // The words begin 56 px from the left edge, as they did
            // beside the disc: the button is as wide as it was.
            ready && open ? "w-13 justify-center" : "gap-3 pr-5 pl-3.5",
            // Until the page is measured: above the tab bar of a phone.
            "bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-5",
          )}
        >
          {ready && open ? (
            <X aria-hidden="true" className="size-6" />
          ) : (
            <>
              <span
                aria-hidden="true"
                className="grid size-7.5 shrink-0 place-items-center"
              >
                {loading ? <Spinner /> : <AiSpark className="size-7.5" />}
              </span>
              <span className="text-[0.9375rem] leading-none font-bold tracking-[-0.01em] whitespace-nowrap">
                {t("ask")}
              </span>
            </>
          )}
        </button>
      </Dialog.Trigger>
      {asked && (
        <ChatWindow
          phone={phone}
          bottom={windowBottom}
          fallbackSupport={support}
          onClose={close}
          onDisabled={switchOff}
          onReady={arrived}
        />
      )}
    </Dialog.Root>
  );
}

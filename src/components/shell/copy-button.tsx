"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** How long the tick stays. */
const COPIED_FOR_MS = 2000;

/**
 * A round button that copies one of the contact details of the footer. It
 * stands behind the detail and is the icon alone, on the footer's ground;
 * a white disc shows under the pointer. A tick answers for two seconds
 * and "Copied" is said to a screen reader. Where the browser gives no
 * clipboard, the text it stands beside is selected instead, ready for a
 * copy by hand.
 *
 * @param textId the element that shows the text, selected when the
 *               clipboard is not available
 */
export function CopyButton({
  text,
  textId,
  label,
  copied,
}: {
  text: string;
  textId: string;
  /** The spoken name, for example "Copy the email address". */
  label: string;
  copied: string;
}) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setDone(false), COPIED_FOR_MS);
    } catch {
      const shown = document.getElementById(textId);
      if (shown) window.getSelection()?.selectAllChildren(shown);
    }
  }

  const Icon = done ? Check : Copy;
  return (
    <>
      <button
        type="button"
        aria-label={label}
        onClick={() => void copy()}
        className="ease-glass text-ink-subtle hover:text-ink -ml-1 grid size-9 shrink-0 place-items-center rounded-full transition-[background-color,color,transform,translate,scale] duration-200 hover:bg-white/80 active:scale-90"
      >
        <Icon
          aria-hidden="true"
          className={done ? "text-leaf-700 size-4" : "size-4"}
        />
      </button>
      <span role="status" className="sr-only">
        {done ? copied : ""}
      </span>
    </>
  );
}

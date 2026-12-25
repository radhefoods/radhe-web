"use client";

import { Camera, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { ISSUE_PHOTOS_MAX, ISSUE_PHOTO_TYPES } from "@/features/issues/issues";

/**
 * The photos of a problem report (doc 23): up to five JPEG, PNG or WebP
 * pictures, each shown as it is chosen with a button to take it off, and
 * a pill with a hairline that opens the picker, the kinds of file beside
 * it (owner, 2026-12-25: design A01). `already` counts the photos the
 * report has on the server, when more are added later.
 */
export function PhotoPicker({
  id,
  files,
  onChange,
  already = 0,
}: {
  id: string;
  files: File[];
  onChange: (files: File[]) => void;
  already?: number;
}) {
  const t = useTranslations("issues");
  const [problem, setProblem] = useState<string | null>(null);
  const room = ISSUE_PHOTOS_MAX - already - files.length;
  // One address per picture, released when it goes.
  const previews = useMemo(
    () => files.map((file) => URL.createObjectURL(file)),
    [files],
  );
  useEffect(
    () => () => {
      for (const url of previews) URL.revokeObjectURL(url);
    },
    [previews],
  );

  function add(chosen: FileList | null) {
    if (!chosen) return;
    const picked = [...chosen];
    const wrong = picked.some((file) => !ISSUE_PHOTO_TYPES.includes(file.type));
    const accepted = picked.filter((file) =>
      ISSUE_PHOTO_TYPES.includes(file.type),
    );
    const tooMany = accepted.length > room;
    setProblem(
      wrong ? t("photoWrongType") : tooMany ? t("photoTooMany") : null,
    );
    if (accepted.length > 0) {
      onChange([...files, ...accepted.slice(0, Math.max(0, room))]);
    }
  }

  return (
    <div className="grid gap-2">
      <ul className="flex flex-wrap items-center gap-3">
        {files.map((file, index) => (
          <li key={`${file.name}-${index}`} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previews[index]}
              alt={file.name}
              className="ring-ink/8 size-24 rounded-sm object-cover ring-1"
            />
            <button
              type="button"
              aria-label={t("photoRemove", { index: index + 1 })}
              onClick={() =>
                onChange(files.filter((_, other) => other !== index))
              }
              className="bg-ink/70 hover:bg-ink absolute -top-2 -right-2 grid size-7 place-items-center rounded-full text-white transition-transform duration-150 active:scale-90"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </li>
        ))}
        {room > 0 && (
          <li>
            <label className="relative flex cursor-pointer flex-wrap items-center gap-x-3.5 gap-y-1.5">
              {/* Over the pill and its hint, unseen: the tap and the focus
                  land on it, and the pill shows both. */}
              <input
                id={id}
                type="file"
                accept={ISSUE_PHOTO_TYPES.join(",")}
                multiple
                onChange={(event) => {
                  add(event.target.files);
                  event.target.value = "";
                }}
                className="peer absolute inset-0 size-full cursor-pointer opacity-0"
              />
              <span className="ease-glass text-leaf-700 peer-hover:bg-ink/5 peer-hover:text-leaf-800 peer-focus-visible:outline-leaf-600 inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-semibold shadow-[inset_0_0_0_1px_var(--color-line-strong)] transition-[background-color,color] duration-200 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
                <Camera aria-hidden="true" className="size-4" />
                {t("photos")}
              </span>
              <span className="text-ink-muted text-sm">{t("photosHint")}</span>
            </label>
          </li>
        )}
      </ul>
      {problem && (
        <p role="alert" className="text-sm font-semibold text-red-800">
          {problem}
        </p>
      )}
    </div>
  );
}

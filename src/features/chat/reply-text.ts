// The text of a reply of the AI assistant (doc 36): plain text with line
// breaks, never HTML. The window prints it as text and makes the
// `https://` addresses in it clickable. The API leaves only two kinds of
// links in a reply: to the shop itself, which open in the same tab
// through the router, and to the tracking page of a carrier, which open
// in a new tab.

export type ReplyPart =
  | { kind: "text"; text: string }
  | {
      kind: "link";
      /** The address as it stands in the text. */
      text: string;
      url: string;
      /**
       * For a link to the shop itself: its path with query and fragment.
       * `null`: another site.
       */
      path: string | null;
    };

const LINK = /https:\/\/[^\s<>"'`]+/g;
/** What ends a sentence, not an address. */
const TRAILING = /[.,;:!?…'"»”’]+$/;

/** `www.radhefoods.de` and `radhefoods.de` are the same shop. */
function bare(host: string): string {
  return host.toLowerCase().replace(/^www\./, "");
}

/** The host of an address or of a bare host name; `null`: neither. */
export function hostOf(address: string): string | null {
  try {
    return new URL(address.includes("://") ? address : `https://${address}`)
      .host;
  } catch {
    return null;
  }
}

/** An address without the brackets and marks that close the sentence around it. */
function trimmed(found: string): string {
  let url = found.replace(TRAILING, "");
  // "(see https://shop/faq)" ends the bracket, not the address.
  while (/[)\]}]$/.test(url)) {
    const close = url.at(-1) as ")" | "]" | "}";
    const open = { ")": "(", "]": "[", "}": "{" }[close];
    if (url.split(open).length > url.split(close).length - 1) break;
    url = url.slice(0, -1).replace(TRAILING, "");
  }
  return url;
}

/**
 * The text of a reply in parts: text as it is, and the `https://`
 * addresses in it.
 *
 * @param shopHosts the hosts the shop answers at (the address of this
 *                  page, the public address of the shop)
 */
export function replyParts(
  text: string,
  shopHosts: readonly (string | null | undefined)[],
): ReplyPart[] {
  const own = new Set(
    shopHosts.flatMap((host) => (host ? [bare(hostOf(host) ?? host)] : [])),
  );
  const parts: ReplyPart[] = [];
  let at = 0;
  for (const match of text.matchAll(LINK)) {
    const url = trimmed(match[0]);
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      continue;
    }
    // "https://" alone, or an address with a name and a password in it.
    if (!parsed.host || parsed.username || parsed.password) continue;
    if (match.index > at) {
      parts.push({ kind: "text", text: text.slice(at, match.index) });
    }
    parts.push({
      kind: "link",
      text: url,
      url,
      path: own.has(bare(parsed.host))
        ? `${parsed.pathname}${parsed.search}${parsed.hash}`
        : null,
    });
    at = match.index + url.length;
  }
  if (at < text.length) parts.push({ kind: "text", text: text.slice(at) });
  return parts;
}

/** Whether a path of the shop names its language (`/en/…`, `/de/…`). */
export function namesLanguage(
  path: string,
  locales: readonly string[],
): boolean {
  const first = path.split(/[/?#]/)[1] ?? "";
  return locales.includes(first);
}

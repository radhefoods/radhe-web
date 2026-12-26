// The topics of the FAQ as a row over the questions (owner, 2026-12-26):
// every topic and its questions stand on the one page, the row stays in
// view under the header, and the topic the customer is reading is the one
// that is marked. This module holds what can be decided without a page:
// the ids, the picture of a topic, and which topic is being read.

/** The id of the section of a topic, which is its anchor too. */
export function topicId(key: string): string {
  return `faq-group-${key}`;
}

/** The id of the heading of a topic. */
export function topicTitleId(key: string): string {
  return `faq-topic-${key}`;
}

/** The pictures a topic can have; `other` when its name tells nothing. */
export type TopicIcon =
  | "orders"
  | "payment"
  | "delivery"
  | "returns"
  | "products"
  | "account"
  | "contact"
  | "rewards"
  | "newsletter"
  | "privacy"
  | "other";

/**
 * The words that give a topic its picture, in English and in German,
 * written without accents ("ruckgabe"). The API sends a topic as a name
 * and nothing else, so the name is all there is to go by.
 */
const WORDS: readonly (readonly [TopicIcon, readonly string[]])[] = [
  [
    "returns",
    [
      "return",
      "refund",
      "complaint",
      "withdraw",
      "ruckgabe",
      "rucksend",
      "retoure",
      "reklamation",
      "erstattung",
      "widerruf",
      "umtausch",
    ],
  ],
  ["payment", ["pay", "invoice", "billing", "zahl", "rechnung"]],
  [
    "delivery",
    ["deliver", "shipping", "shipment", "liefer", "versand", "zustell"],
  ],
  [
    "account",
    ["account", "konto", "login", "password", "passwort", "anmeld", "profil"],
  ],
  [
    "rewards",
    [
      "reward",
      "coin",
      "voucher",
      "discount",
      "coupon",
      "gutschein",
      "rabatt",
      "pramie",
      "treue",
      "referral",
      "empfehl",
    ],
  ],
  ["newsletter", ["newsletter", "email", "e-mail"]],
  ["privacy", ["privacy", "data protection", "datenschutz", "sicherheit"]],
  [
    "products",
    [
      "product",
      "produkt",
      "availab",
      "verfugbar",
      "sortiment",
      "assortment",
      "quality",
      "qualitat",
    ],
  ],
  ["contact", ["contact", "kontakt", "support", "help", "hilfe", "service"]],
  ["orders", ["order", "bestell", "checkout", "kasse", "warenkorb"]],
];

/** A name in small letters and without accents: "Rückgabe" is "ruckgabe". */
function plain(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * The picture of a topic, from its name. The word that comes first in the
 * name decides ("Delivery and payment" is a van, "Payment and delivery" a
 * card); a name without any of the words, and the questions without a
 * topic, get the question mark.
 */
export function topicIcon(name: string | null): TopicIcon {
  if (!name) return "other";
  const text = plain(name);
  let found: TopicIcon = "other";
  let at = Number.POSITIVE_INFINITY;
  for (const [icon, words] of WORDS) {
    for (const word of words) {
      const index = text.indexOf(word);
      if (index !== -1 && index < at) {
        at = index;
        found = icon;
      }
    }
  }
  return found;
}

/** Where the section of a topic begins, in pixels from the top of the window. */
export interface TopicTop {
  key: string;
  top: number;
}

/**
 * The topic the customer is reading: the last one whose section has
 * reached `line` (a little under the row of topics), in the order of the
 * page. Above the first section it is the first topic; `null` without a
 * topic.
 *
 * At the foot of the page (`atEnd`) it is the last topic that is in the
 * window at all (`below` is the foot of the window): a short last topic
 * on a tall screen can never come up to the line, and would otherwise
 * never be marked.
 */
export function topicInView(
  tops: readonly TopicTop[],
  line: number,
  end?: { atEnd: boolean; below: number },
): string | null {
  let reading: string | null = tops[0]?.key ?? null;
  for (const { key, top } of tops) {
    if (top <= line || (end?.atEnd && top < end.below)) reading = key;
  }
  return reading;
}

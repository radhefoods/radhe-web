import type { Messages } from "next-intl";

type Namespace = keyof Messages;

/**
 * The parts of the translations that components running in the browser
 * need. Whatever is sent to the browser is part of the page, so server
 * components keep their texts on the server, and only these namespaces
 * travel: the basic ones with every page, the others with their area only.
 * Add a namespace here when a client component starts using it.
 */
const BASE = [
  "errors",
  "language",
  "common",
  "nav",
  "product",
  "cart",
  "cookieConsent",
  "invitation",
  // "Notify me" stands on every product card that cannot be ordered.
  "stockAlerts",
  // The newsletter field stands in the footer of every shop page.
  "newsletter",
] as const satisfies readonly Namespace[];

const AREAS = {
  catalogue: ["filters"],
  signIn: ["auth"],
  // `shipping`: the boxes of a bill (delivery by the box), where a bill is
  // shown: the cart page, an order. `checkout`: the code, the coins, the
  // note and the way from the cart to the payment page (store-api.md 37),
  // and the page the customer comes back to from it.
  cart: ["checkout", "shipping"],
  checkout: ["checkout"],
  // The checkout page of the shop (store-api.md 38): its own texts, the
  // boxes of the bill, and the labels and errors of an address.
  checkoutPage: ["checkout", "shipping", "address"],
  account: [
    "account",
    "address",
    "addressBook",
    "documents",
    "issues",
    "orders",
    "payment",
    "profile",
    "referral",
    "returns",
    "reviews",
    "rewards",
    "shipping",
    // The declarations of a withdrawal on the page of an order.
    "withdrawalStatus",
  ],
  emailLinks: [
    "unsubscribe",
    "stockAlertLinks",
    "newsletterConfirm",
    "withdrawalStatus",
    "cartRecover",
  ],
  // `account`: a customer's lists stand in the frame of the account.
  wishlist: ["wishlist", "account"],
  // The form of the page "Withdraw from a contract".
  withdraw: ["withdraw"],
  // The chat of the AI assistant: sent only while the shop offers it.
  chat: ["chat"],
} as const satisfies Record<string, readonly Namespace[]>;

export type ClientArea = keyof typeof AREAS;

/** Every namespace a client component may use, for the tests. */
export const CLIENT_NAMESPACES: readonly Namespace[] = [
  ...new Set<Namespace>([...BASE, ...Object.values(AREAS).flat()]),
];

/** The basic namespaces, plus those of one area of the shop. */
export function clientMessages(
  messages: Messages,
  area?: ClientArea,
): Partial<Messages> {
  const namespaces: readonly Namespace[] = area
    ? [...BASE, ...AREAS[area]]
    : BASE;
  return Object.fromEntries(
    namespaces.map((namespace) => [namespace, messages[namespace]]),
  ) as Partial<Messages>;
}

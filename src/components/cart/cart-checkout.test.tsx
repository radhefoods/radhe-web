import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import type { CartExtras } from "@/features/cart/cart-extras";
import type { Bill } from "@/lib/api/types";
import { CartCheckout } from "./cart-checkout";

// The cart's way to the payment page (store-api.md 37), as the server
// sends it: the bill, the code, the coins, the note, the box for news and
// the way on, for a customer and for a visitor. No call is made here; what
// the button sends is `start.test.ts`, what the API answers
// `mocks/hosted-checkout.test.ts`.

const state = vi.hoisted(() => ({
  mode: "customer" as "customer" | "guest",
  newsOn: false,
  /** How often the cart asked for the customer's coins. */
  askedForCoins: 0,
  extras: {
    discountCode: null,
    email: "",
    emailToken: null,
    note: "",
    news: false,
  } as CartExtras,
}));

vi.mock("@/lib/api/browser", () => ({ api: {} }));
vi.mock("@/features/cart/cart", () => ({
  useCart: () => ({ mode: state.mode, items: [], ready: true }),
}));
vi.mock("@/features/session/session", () => ({
  useSession: () => ({
    status: state.mode === "customer" ? "customer" : "guest",
    customer:
      state.mode === "customer"
        ? { communication: { marketingOptIn: state.newsOn } }
        : null,
  }),
}));
vi.mock("@/features/account/rewards", () => ({
  // Nothing in the cart asks for the customer's coins: the bill has them.
  useMyRewards: () => {
    state.askedForCoins += 1;
    return { data: undefined };
  },
}));
vi.mock("@/features/cart/cart-extras", async (original) => ({
  ...(await original<typeof import("@/features/cart/cart-extras")>()),
  useCartExtras: () => state.extras,
}));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  Link: ({
    href,
    children,
    className,
  }: {
    href: string | { pathname: string; query?: Record<string, string> };
    children: React.ReactNode;
    className?: string;
  }) => (
    <a
      href={
        typeof href === "string"
          ? href
          : `${href.pathname}?${new URLSearchParams(href.query ?? {})}`
      }
      className={className}
    >
      {children}
    </a>
  ),
}));

const NEWS = "Send me news and offers from Radhe Foods by email.";

const BILL = {
  lines: [],
  canOrder: true,
  discount: null,
  rewards: null,
  shipping: null,
  totals: {
    currency: "EUR",
    regularSubtotal: 2598,
    productDiscount: 0,
    subtotal: 2598,
    discount: 0,
    deliveryFee: 499,
    total: 3097,
    netTotal: 2894,
    vatTotal: 203,
    vat: [],
  },
} as unknown as Bill;

function summary(
  props: Partial<React.ComponentProps<typeof CartCheckout>> = {},
  locale: "en" | "de" = "en",
): string {
  const messages = locale === "en" ? en : de;
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{
        cart: messages.cart,
        checkout: messages.checkout,
        shipping: messages.shipping,
        errors: messages.errors,
        common: messages.common,
      }}
    >
      <CartCheckout
        bill={BILL}
        updating={false}
        hasIssues={false}
        refetch={() => {}}
        replace={() => {}}
        newsText={NEWS}
        newsOffered
        {...props}
      />
    </NextIntlClientProvider>,
  );
}

/** The buttons of the summary as "text" or "text (disabled)". */
const buttons = (markup: string) =>
  [...markup.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].map(
    ([, attributes, text]) =>
      `${text.replace(/<[^>]+>/g, "")}${/\sdisabled=""/.test(attributes) ? " (disabled)" : ""}`,
  );

beforeEach(() => {
  state.mode = "customer";
  state.newsOn = false;
  state.askedForCoins = 0;
  state.extras = {
    discountCode: null,
    email: "",
    emailToken: null,
    note: "",
    news: false,
  };
});

describe("the way on of a signed-in customer", () => {
  it("is one button that leads to the payment", () => {
    const markup = summary();
    expect(buttons(markup)).toContain("Secure Checkout");
    // No choice between signing in and a guest.
    expect(markup).not.toContain("Continue as guest");
    expect(markup).not.toContain("/sign-in");
  });

  it("is in German", () => {
    const markup = summary({}, "de");
    expect(buttons(markup)).toContain("Sicher zur Kasse");
  });

  it("has no sentence under the buttons, in either language, for a customer and a visitor (owner, 2026-12-30)", () => {
    for (const locale of ["en", "de"] as const) {
      for (const mode of ["customer", "guest"] as const) {
        state.mode = mode;
        const markup = summary({}, locale);
        // The way on ends with its last button.
        expect(markup).toMatch(
          /<div id="cart-way-on"[^>]*>(?:(?!<p[\s>]).)*<\/(?:a|button)><\/div>$/,
        );
        expect(markup).not.toContain("You enter your address");
        expect(markup).not.toContain("You enter your delivery address");
        expect(markup).not.toContain("Your order is placed there");
        expect(markup).not.toContain("nächsten Seite");
        expect(markup).not.toContain("Zahlungsdienstleisters");
        expect(markup).not.toContain("Dort schließen Sie");
        expect(markup).not.toContain("Stripe");
      }
    }
    // The two texts are gone, not only unused.
    for (const messages of [en, de]) {
      expect(messages.checkout.way).not.toHaveProperty("guestNote");
      expect(messages.checkout.way).not.toHaveProperty("stripe");
    }
  });

  it("never says that the button places the order", () => {
    for (const locale of ["en", "de"] as const) {
      for (const mode of ["customer", "guest"] as const) {
        state.mode = mode;
        const markup = summary({}, locale);
        expect(markup).not.toMatch(/Buy now|Order with obligation to pay/i);
        expect(markup).not.toMatch(/Jetzt kaufen|zahlungspflichtig/i);
      }
    }
  });

  it("is disabled while the cart cannot be ordered or its bill is on its way", () => {
    expect(buttons(summary({ bill: { ...BILL, canOrder: false } }))).toContain(
      "Secure Checkout (disabled)",
    );
    expect(buttons(summary({ updating: true }))).toContain(
      "Secure Checkout (disabled)",
    );
    // With the reason the cart already shows.
    expect(
      summary({ bill: { ...BILL, canOrder: false }, hasIssues: true }),
    ).toContain("Please sort out the marked products first.");
  });
});

describe("the way on of a visitor", () => {
  beforeEach(() => {
    state.mode = "guest";
  });

  it("is the sign-in, which comes back to the cart, or the same way as a guest", () => {
    const markup = summary();
    expect(markup).toMatch(
      /<a href="\/sign-in\?returnTo=%2Fcart"[^>]*>Sign in<\/a>/,
    );
    expect(buttons(markup)).toContain("Continue as guest");
    expect(buttons(markup)).not.toContain("Secure Checkout");
  });

  it("is in German", () => {
    const markup = summary({}, "de");
    expect(markup).toContain(">Anmelden</a>");
    expect(buttons(markup)).toContain("Als Gast fortfahren");
  });

  it("is disabled while the cart cannot be ordered", () => {
    expect(buttons(summary({ bill: { ...BILL, canOrder: false } }))).toContain(
      "Continue as guest (disabled)",
    );
  });

  it("has no coins", () => {
    expect(summary()).not.toContain("Redeem");
  });
});

describe("the discount code in the cart", () => {
  it("stands under the total and above the note (owner, 2026-12-28)", () => {
    const markup = summary();
    const places = [
      "Tax included.",
      "Add a discount code",
      "Add a note to your order",
      "Secure Checkout",
    ].map((text) => markup.indexOf(text));
    expect(places.every((place) => place >= 0)).toBe(true);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  it("starts as one line, without a sentence about the payment page (owner, 2026-12-28)", () => {
    for (const mode of ["customer", "guest"] as const) {
      state.mode = mode;
      const markup = summary();
      expect(buttons(markup)).toContain("Add a discount code");
      expect(markup).not.toContain("on the payment page");
      expect(summary({}, "de")).not.toContain("auf der Zahlungsseite");
    }
  });

  it("shows the code of the bill with what it saves", () => {
    const markup = summary({
      bill: {
        ...BILL,
        discount: {
          code: "DIWALI10",
          type: "percent",
          value: 10,
          amount: 260,
          applied: true,
          reason: null,
        },
        totals: { ...BILL.totals, discount: 260, total: 2837 },
      } as Bill,
    });
    expect(markup).toContain("Code DIWALI10 applied");
    expect(buttons(markup)).toContain("Remove");
    // The row of the bill reads "Discount" and the code (discount-codes.md 10).
    expect(markup).toContain(">Discount DIWALI10</dt>");
    expect(markup).not.toContain("Discount code DIWALI10");
  });

  it("asks a visitor for the address under a code that is for some addresses", () => {
    state.mode = "guest";
    state.extras = { ...state.extras, discountCode: "VIP" };
    const waiting = {
      ...BILL,
      discount: {
        code: "VIP",
        type: "percent",
        value: 10,
        amount: 0,
        applied: false,
        reason: "email_required",
      },
    } as Bill;
    const markup = summary({ bill: waiting });
    expect(markup).toContain("Code VIP is not applied yet");
    expect(markup).toContain("Email address for this code");
    expect(markup).toContain('id="checkout-discount-email"');
    // A customer has nothing to give: the address of the account counts.
    state.mode = "customer";
    expect(summary({ bill: waiting })).not.toContain(
      "Email address for this code",
    );
  });

  it("lets a visitor confirm the address the bill was priced with, or give another", () => {
    state.mode = "guest";
    state.extras = {
      ...state.extras,
      discountCode: "VIP",
      email: "priya@example.com",
    };
    const markup = summary({
      bill: {
        ...BILL,
        discount: {
          code: "VIP",
          type: "percent",
          value: 10,
          amount: 0,
          applied: false,
          reason: "email_verification_required",
        },
      } as Bill,
    });
    expect(markup).toContain("Confirm your email address");
    expect(markup).toContain("We send a six-digit code to priya@example.com.");
    expect(buttons(markup)).toContain("Send code");
    expect(buttons(markup)).toContain("Use another address");
  });
});

// A code whose minimum the cart does not reach (store-api.md 9.6, since
// 2026-12-29): the API says the amount to add. How the sentence follows
// the cart is `src/features/cart/waiting-code.test.ts` and
// `mocks/discounts.test.ts`; here, where it stands.
describe("a code under its minimum", () => {
  const ADD = "Add €10.50 more to your cart to use this discount code.";
  const ADD_DE =
    "Legen Sie noch Artikel im Wert von 10,50\u00a0€ in den Warenkorb, um diesen Rabattcode zu nutzen.";
  const under = (message: string | null) =>
    ({
      ...BILL,
      discount: {
        code: "SAVE5",
        type: "fixed",
        value: 500,
        amount: 0,
        applied: false,
        reason: "below_minimum",
        message,
        minOrderValue: 2000,
        missingAmount: 1050,
        scope: null,
      },
    }) as Bill;
  /** The sentence under the field, as it is read out. */
  const alert = (markup: string) =>
    markup.match(
      /<p id="checkout-discount-error" role="alert"[^>]*>(.*?)<\/p>/,
    )?.[1];

  it("a visitor's code waits in the field, with the API's sentence under it", () => {
    state.mode = "guest";
    state.extras = { ...state.extras, discountCode: "SAVE5" };
    const markup = summary({ bill: under(ADD) });
    // The field is open and holds the code, also after a reload.
    expect(markup).toMatch(
      /<input id="checkout-discount"[^>]*aria-invalid="true"[^>]*aria-describedby="checkout-discount-error"[^>]*value="SAVE5"/,
    );
    expect(alert(markup)).toBe(ADD);
    expect(buttons(markup)).toContain("Apply");
    // Not the tile of a code that stopped applying, and no row on the bill.
    expect(markup).not.toContain("no longer applies");
    expect(markup).not.toContain("is not applied yet");
    expect(buttons(markup)).not.toContain("Remove");
    expect(buttons(markup)).not.toContain("Add a discount code");
    expect(markup).not.toContain("Discount SAVE5");
  });

  it("shows the German sentence as the API sent it, with its non-breaking space", () => {
    state.mode = "guest";
    state.extras = { ...state.extras, discountCode: "SAVE5" };
    expect(alert(summary({ bill: under(ADD_DE) }, "de"))).toBe(ADD_DE);
  });

  it("falls back to the shop's own sentence for an answer without one", () => {
    state.mode = "guest";
    state.extras = { ...state.extras, discountCode: "SAVE5" };
    expect(alert(summary({ bill: under(null) }))).toBe(
      "Add more to your cart to use this code.",
    );
    expect(alert(summary({ bill: under(null) }, "de"))).toBe(
      "Legen Sie mehr in den Warenkorb, um diesen Code zu nutzen.",
    );
  });

  it("a customer's code that was applied and fell under its minimum keeps its tile, with the API's sentence", () => {
    const markup = summary({ bill: under(ADD) });
    expect(markup).toContain("Code SAVE5 no longer applies");
    expect(markup).toContain(ADD);
    expect(buttons(markup)).toContain("Remove");
    expect(markup).not.toContain('id="checkout-discount"');
  });

  it("is gone once the bill says that the code is applied", () => {
    state.mode = "guest";
    state.extras = { ...state.extras, discountCode: "SAVE5" };
    const markup = summary({
      bill: {
        ...BILL,
        discount: {
          code: "SAVE5",
          type: "fixed",
          value: 500,
          amount: 500,
          applied: true,
          reason: null,
          message: null,
          minOrderValue: null,
          missingAmount: null,
          scope: null,
        },
        totals: { ...BILL.totals, discount: 500, total: 2597 },
      } as Bill,
    });
    expect(markup).toContain("Code SAVE5 applied");
    expect(markup).toContain("You save €5.00.");
    expect(alert(markup)).toBeUndefined();
    expect(markup).not.toContain("more to your cart");
  });
});

describe("the coins in the cart", () => {
  /** A customer with 141 coins on a bill that takes 100 of them. */
  const REWARDS: NonNullable<Bill["rewards"]> = {
    requested: 0,
    coins: 0,
    amount: 0,
    applied: false,
    reason: null,
    maxCoins: 100,
    maxAmount: 100,
    available: 141,
    availableAmount: 141,
    earn: 22,
  };
  const withCoins = (rewards: Partial<NonNullable<Bill["rewards"]>> = {}) =>
    ({ ...BILL, rewards: { ...REWARDS, ...rewards } }) as Bill;

  it("are offered with the coins the customer can redeem and their value, from the bill", () => {
    const markup = summary({ bill: withCoins() });
    expect(buttons(markup)).toContain("Redeem");
    expect(markup).toContain("You have 141 coins (€1.41).");
    expect(markup).toContain("Redeem up to 100 coins for €1.00.");
    const german = summary({ bill: withCoins() }, "de");
    expect(german).toContain("Sie haben 141 Coins (1,41\u00a0€).");
    expect(german).toContain("Bis zu 100 Coins für 1,00\u00a0€ einlösen.");
    // One coin is one coin.
    expect(
      summary({ bill: withCoins({ available: 1, availableAmount: 1 }) }),
    ).toContain("You have 1 coin (€0.01).");
  });

  it("say under the total what the order will earn, and nothing of when it can be redeemed", () => {
    // The owner, 2026-12-30: only "You will earn 11 coins with this order."
    const markup = summary({ bill: withCoins({ earn: 11 }) });
    expect(markup).toContain("You will earn 11 coins with this order.</p>");
    expect(markup).not.toContain("They can be redeemed");
    expect(markup).not.toMatch(/days? after the payment/);
    const german = summary({ bill: withCoins({ earn: 11 }) }, "de");
    expect(german).toContain(
      "Mit dieser Bestellung erhalten Sie 11 Coins.</p>",
    );
    expect(german).not.toContain("nach der Zahlung");
    expect(german).not.toContain("einlösbar");
    expect(summary({ bill: withCoins({ earn: 1 }) })).toContain(
      "You will earn 1 coin with this order.</p>",
    );
    // The line and the box are the bill's: no call for the customer's coins.
    expect(state.askedForCoins).toBe(0);
    expect(en.checkout.rewards).not.toHaveProperty("earnPending");
    expect(de.checkout.rewards).not.toHaveProperty("earnPending");
  });

  it("promise nothing while the order earns nothing", () => {
    expect(summary({ bill: withCoins({ earn: 0 }) })).not.toContain(
      "You will earn",
    );
    // A bill without coins at all: a visitor, or an API without the program.
    expect(summary()).not.toContain("You will earn");
  });

  it("name the coins that are redeemed, and why none can be", () => {
    const applied = summary({
      bill: withCoins({ requested: 59, coins: 59, amount: 59, applied: true }),
    });
    expect(applied).toContain("59 coins redeemed");
    expect(applied).toContain("You save €0.59.");
    expect(applied).not.toContain("You have 141 coins");
    // Every coin is pending: the API says `no_coins`, the cart says nothing.
    const none = summary({
      bill: withCoins({
        maxCoins: 0,
        maxAmount: 0,
        available: 0,
        availableAmount: 0,
        reason: "no_coins",
      }),
    });
    expect(none).not.toContain("Redeem coins");
    expect(none).not.toContain("You have no coins to redeem.");
    const refused = summary({
      bill: withCoins({ maxCoins: 0, maxAmount: 0, reason: "code_applied" }),
    });
    expect(refused).toContain("Coins cannot be combined with a discount code.");
  });
});

describe("the note", () => {
  it("starts as one line and opens to a field of 500 characters", () => {
    const closed = summary();
    expect(buttons(closed)).toContain("Add a note to your order");
    expect(closed).not.toContain("<textarea");

    state.extras = { ...state.extras, note: "Ring twice" };
    const open = summary();
    expect(open).toMatch(
      /<textarea id="cart-note"[^>]*maxLength="500"[^>]*>Ring twice<\/textarea>/,
    );
    expect(open).toContain("Note for Radhe (optional)");
    expect(open).toContain("Up to 500 characters.");
  });
});

describe("the box for news", () => {
  const box = /<input id="cart-news"[^>]*type="checkbox"[^>]*>/;

  it("stands in the cart with the words of the settings, never ticked for the customer", () => {
    const markup = summary();
    expect(markup).toMatch(box);
    expect(markup).toContain(NEWS);
    expect(markup.match(box)![0]).not.toContain("checked");
    // A visitor is asked the same.
    state.mode = "guest";
    expect(summary()).toMatch(box);
  });

  it("is ticked only by the customer", () => {
    state.extras = { ...state.extras, news: true };
    expect(summary().match(box)![0]).toContain("checked");
  });

  it("has no heading above it, in either language, for a customer and a visitor", () => {
    // The owner, 2026-12-30: the heading "Marketing emails" ·
    // „Marketing-E-Mails“ of the settings is not shown in the cart; the
    // box and its words stay as they were.
    for (const mode of ["customer", "guest"] as const) {
      state.mode = mode;
      for (const locale of ["en", "de"] as const) {
        const markup = summary({}, locale);
        expect(markup).toMatch(box);
        expect(markup).not.toContain("Marketing emails");
        expect(markup).not.toContain("Marketing-E-Mails");
        expect(markup).not.toContain("cart-news-heading");
        expect(markup).not.toContain('role="group"');
        // The words beside the box stay the API's alone.
        const label = markup.slice(markup.indexOf('<label for="cart-news"'));
        expect(
          label.slice(0, label.indexOf("</label>")).replace(/<[^>]+>/g, ""),
        ).toBe(NEWS);
      }
    }
  });

  it("is not there without the words, while the newsletter is off, or for a customer whose news are on", () => {
    expect(summary({ newsText: null })).not.toMatch(box);
    expect(summary({ newsOffered: false })).not.toMatch(box);
    state.newsOn = true;
    expect(summary()).not.toMatch(box);
    // A visitor has said nothing yet.
    state.mode = "guest";
    expect(summary()).toMatch(box);
  });
});

describe("the summary", () => {
  it("shows the bill of the API", () => {
    const markup = summary();
    expect(markup).toContain("Subtotal");
    expect(markup).toContain("Delivery");
    expect(markup).toContain("€30.97");
    expect(markup).toContain("Tax included.");
  });
});

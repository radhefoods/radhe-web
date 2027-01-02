import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import type { CartExtras } from "@/features/cart/cart-extras";
import {
  EMPTY_CHECKOUT_FORM,
  type CheckoutFormValues,
} from "@/features/checkout/form-values";
import type { ShopCheckout } from "@/features/checkout/shop-checkout";
import type { Address, Bill, HostedCheckout } from "@/lib/api/types";
import { CheckoutView } from "./checkout-view";

// The checkout page of the shop (store-api.md 38) as the server sends it,
// for a customer and for a visitor: the steps, the summary, the legal
// notice and the button. No call is made and Stripe.js is not loaded here.
// What the form sends is `form.test.ts`, what goes to Stripe.js
// `stripe.test.ts`, the whole way `e2e/checkout.spec.ts`.

const state = vi.hoisted(() => ({
  mode: "customer" as "customer" | "guest",
  /** The name of the account; an account may have none. */
  name: { firstName: "Priya", lastName: "Sharma" } as {
    firstName: string | null;
    lastName: string | null;
  },
  newsOn: false,
  items: [{ variantId: "v1", quantity: 2 }],
  extras: {
    discountCode: null,
    email: "",
    emailToken: null,
    note: "",
    news: false,
  } as CartExtras,
  form: null as CheckoutFormValues | null,
  bill: null as Bill | null,
  updating: false,
  addresses: [] as Address[],
  shop: null as ShopCheckout | null,
  replaced: [] as string[],
  stripe: [] as { publishableKey: string; clientSecret: string }[],
}));

vi.mock("@/lib/api/browser", () => ({ api: {} }));
vi.mock("@/features/cart/cart", () => ({
  useCart: () => ({ mode: state.mode, items: state.items, ready: true }),
}));
vi.mock("@/features/session/session", () => ({
  useSession: () => ({
    status: state.mode === "customer" ? "customer" : "guest",
    customer:
      state.mode === "customer"
        ? {
            email: "priya@example.com",
            ...state.name,
            communication: { marketingOptIn: state.newsOn },
          }
        : null,
  }),
}));
vi.mock("@/features/account/rewards", () => ({
  useMyRewards: () => ({ data: undefined }),
}));
vi.mock("@/features/cart/cart-extras", async (original) => ({
  ...(await original<typeof import("@/features/cart/cart-extras")>()),
  useCartExtras: () => state.extras,
}));
vi.mock("@/features/checkout/form-store", async (original) => ({
  ...(await original<typeof import("@/features/checkout/form-store")>()),
  useCheckoutForm: () => state.form,
}));
vi.mock("@/features/cart/use-bill", () => ({
  useBill: () => ({
    bill: state.bill,
    loading: false,
    updating: state.updating,
    error: null,
    refetch: () => {},
    replace: () => {},
  }),
}));
vi.mock("@/features/checkout/shop-checkout", async (original) => ({
  ...(await original<typeof import("@/features/checkout/shop-checkout")>()),
  useShopCheckout: () => state.shop,
}));
vi.mock("@/features/payments/payment-ways", () => ({
  usePaymentWays: () => [],
}));
vi.mock("@tanstack/react-query", async (original) => ({
  ...(await original<typeof import("@tanstack/react-query")>()),
  useQuery: () => ({ data: { items: state.addresses }, isPending: false }),
  useQueryClient: () => ({ setQueryData() {}, invalidateQueries() {} }),
}));
vi.mock("./stripe-fields", () => ({
  // Stripe.js draws in the browser only; here it is noted what it would
  // be opened with.
  StripeFields: (props: { publishableKey: string; clientSecret: string }) => {
    state.stripe.push({
      publishableKey: props.publishableKey,
      clientSecret: props.clientSecret,
    });
    return null;
  },
}));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({
    push: () => {},
    replace: (path: string) => {
      state.replaced.push(path);
    },
  }),
  Link: ({
    href,
    children,
    className,
    target,
  }: {
    href: string | { pathname: string; query?: Record<string, string> };
    children: React.ReactNode;
    className?: string;
    target?: string;
  }) => (
    <a
      href={
        typeof href === "string"
          ? href
          : `${href.pathname}?${new URLSearchParams(href.query ?? {})}`
      }
      className={className}
      target={target}
    >
      {children}
    </a>
  ),
}));

const NEWS =
  "I agree to receive exclusive deals and special promotions. I can unsubscribe at any time.";

const BILL = {
  lines: [
    {
      variantId: "v1",
      productId: "p1",
      quantity: 2,
      unitPrice: 1299,
      lineTotal: 2598,
      discountAmount: 0,
      issue: null,
      ordering: null,
      product: {
        name: "Chakki Atta",
        packSize: { label: "5 kg", unit: "kg" },
        image: null,
        pricing: { regularPrice: 1299, discountPercent: 0 },
      },
    },
  ],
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

const OPEN: HostedCheckout = {
  checkoutId: "66f900000000000000000001",
  token: "token-of-the-checkout",
  status: "open",
  ui: "elements",
  url: null,
  clientSecret: "cs_test_a_secret_b",
  publishableKey: "pk_test_radhe",
} as unknown as HostedCheckout;

const shop = (change: Partial<ShopCheckout> = {}): ShopCheckout => ({
  checkout: null,
  starting: true,
  problem: null,
  notice: null,
  reopened: false,
  restart: () => {},
  ...change,
});

const ADDRESS: Address = {
  id: "a1",
  label: "Home",
  firstName: "Priya",
  lastName: "Shah",
  company: null,
  street: "Hauptstraße",
  houseNumber: "12",
  additionalLine: null,
  postalCode: "60311",
  city: "Frankfurt am Main",
  countryCode: "DE",
  phone: null,
  isDefault: true,
};

function view(
  props: Partial<React.ComponentProps<typeof CheckoutView>> = {},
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
        address: messages.address,
        product: messages.product,
        errors: messages.errors,
        common: messages.common,
      }}
    >
      <CheckoutView
        deliveryEstimate={
          locale === "en" ? "2 to 4 working days" : "2 bis 4 Werktage"
        }
        newsText={NEWS}
        newsOffered
        {...props}
      />
    </NextIntlClientProvider>,
  );
}

/** The text of the page without its tags. */
const text = (markup: string) =>
  markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

/** The same, with the words of a link read as part of their sentence. */
const sentences = (markup: string) => text(markup.replace(/<\/?a[^>]*>/g, ""));

/** The opening tag of the element with this id. */
const tag = (markup: string, id: string) =>
  markup.match(new RegExp(`<[a-z]+[^>]*\\sid="${id}"[^>]*>`))?.[0] ?? null;

beforeEach(() => {
  state.mode = "customer";
  state.name = { firstName: "Priya", lastName: "Sharma" };
  state.newsOn = false;
  state.items = [{ variantId: "v1", quantity: 2 }];
  state.extras = {
    discountCode: null,
    email: "",
    emailToken: null,
    note: "",
    news: false,
  };
  state.form = EMPTY_CHECKOUT_FORM;
  state.bill = BILL;
  state.updating = false;
  state.addresses = [];
  state.shop = shop();
  state.replaced = [];
  state.stripe = [];
});

describe("the order of the page", () => {
  it("is the contact, the address, the method, the payment, the summary and the button", () => {
    state.mode = "guest";
    const page = text(view());
    const places = [
      "Contact",
      "Delivery address",
      "Billing address is the same as shipping address",
      "Delivery method",
      "Payment",
      "Order summary",
      "By placing your order",
      "Buy now",
      "Total: €30.97",
      "All prices include VAT.",
    ].map((words) => page.lastIndexOf(words));
    expect(places.every((place) => place >= 0)).toBe(true);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  it("is in German", () => {
    state.mode = "guest";
    const page = text(view({}, "de"));
    for (const words of [
      "Kontakt",
      "Lieferadresse",
      "Rechnungsadresse entspricht der Lieferadresse",
      "Versandart",
      "Standardversand",
      "2 bis 4 Werktage",
      "Zahlung",
      "Bestellübersicht",
      "Jetzt kaufen",
      "Gesamtsumme: 30,97 €",
      "Alle Preise inkl. MwSt.",
    ]) {
      expect(page).toContain(words);
    }
  });
});

describe("the express buttons", () => {
  it("are gone: no heading, no place for a button and no line between them and the form (owner, 2027-01-02)", () => {
    for (const mode of ["guest", "customer"] as const) {
      state.mode = mode;
      for (const locale of ["en", "de"] as const) {
        const markup = view({}, locale);
        expect(text(markup)).not.toMatch(
          /Express.checkout|or enter your details|oder Ihre Daten eingeben/i,
        );
        expect(markup).not.toContain("checkout-express");
      }
    }
  });

  it("have no words left in the messages", () => {
    expect(en.checkout.page).not.toHaveProperty("express");
    expect(de.checkout.page).not.toHaveProperty("express");
  });
});

describe("the contact", () => {
  it("a visitor types the email address, with the way to sign in", () => {
    state.mode = "guest";
    const markup = view();
    expect(tag(markup, "checkout-email")).toMatch(/type="email"/);
    expect(tag(markup, "checkout-email")).toMatch(/autoComplete="email"/i);
    expect(markup).toContain('href="/sign-in?returnTo=%2Fcart"');
    expect(text(markup)).toContain("Already have an account?");
  });

  it("a signed-in customer sees the account as a card, and cannot change the address (owner, 2027-01-02)", () => {
    const markup = view();
    expect(tag(markup, "checkout-email")).toBeNull();
    expect(markup).not.toContain("/sign-in");
    // The initials, the name, the address of the account, "Signed in".
    const card = markup.match(
      /<section aria-labelledby="checkout-contact".*?<\/section>/,
    )?.[0];
    expect(card).toBeDefined();
    expect(card).toMatch(/<span aria-hidden="true"[^>]*>PS<\/span>/);
    expect(text(card!)).toMatch(/PS Priya Sharma priya@example\.com Signed in/);
    // The sentence that stood under the plain address is gone.
    expect(text(markup)).not.toContain("The address of your account.");
    expect(text(markup)).not.toContain("The emails about your order go here.");
    expect(text(view({}, "de"))).toMatch(
      /Priya Sharma priya@example\.com Angemeldet/,
    );
    expect(text(view({}, "de"))).not.toContain("Die Adresse Ihres Kontos.");
  });

  it("an account without a name shows its address alone, with its first letter", () => {
    state.name = { firstName: null, lastName: null };
    const markup = view();
    expect(markup).toMatch(/<span aria-hidden="true"[^>]*>p<\/span>/);
    expect(text(markup)).toMatch(/ p priya@example\.com Signed in/);
    // One given name is one initial.
    state.name = { firstName: "Priya", lastName: null };
    expect(view()).toMatch(/<span aria-hidden="true"[^>]*>P<\/span>/);
  });

  it("a visitor who confirmed an address for a code sees that one, and cannot change it", () => {
    state.mode = "guest";
    state.extras = {
      ...state.extras,
      discountCode: "WELCOME5",
      email: "gita@example.com",
      emailToken: "proof",
    };
    const markup = view();
    expect(tag(markup, "checkout-email")).toBeNull();
    expect(text(markup)).toContain("gita@example.com");
    // Plain, as before: the card is for a signed-in customer.
    expect(text(markup)).toContain(
      "Confirmed for your discount code. The emails about your order go here.",
    );
    expect(text(markup)).not.toContain("Signed in");
    // Without the proof the address is typed as ever.
    state.extras = { ...state.extras, emailToken: null };
    expect(tag(view(), "checkout-email")).not.toBeNull();
  });
});

describe("the delivery address", () => {
  it("has the rows of the form, Germany fixed, and a phone number that is optional", () => {
    const markup = view();
    const ids = [
      "firstName",
      "lastName",
      "street",
      "houseNumber",
      "postalCode",
      "city",
      "country",
      "phone",
    ].map((field) => markup.indexOf(`id="checkout-address-${field}"`));
    expect(ids.every((place) => place >= 0)).toBe(true);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    const country = tag(markup, "checkout-address-country")!;
    expect(country).toMatch(/readOnly=""|readonly=""/i);
    expect(country).toContain('value="Germany"');
    expect(tag(markup, "checkout-address-phone")).not.toMatch(/required/);
    expect(text(markup)).toContain("Phone number (optional)");
    // The company and the second line are asked for only on request.
    expect(tag(markup, "checkout-address-company")).toBeNull();
    expect(text(markup)).toContain("Add a company");
  });

  it("shows what the form holds, with the folded fields open when they are filled", () => {
    state.form = {
      ...EMPTY_CHECKOUT_FORM,
      address: {
        ...EMPTY_CHECKOUT_FORM.address,
        firstName: "Priya",
        company: "Shah GmbH",
      },
    };
    const markup = view();
    expect(tag(markup, "checkout-address-firstName")).toContain(
      'value="Priya"',
    );
    expect(tag(markup, "checkout-address-company")).toContain(
      'value="Shah GmbH"',
    );
  });
});

// The design of 2027-01-01 (owner): a customer with saved addresses
// chooses one of them, as cards, and sees no field of an address. The
// test of before ("offers the saved addresses of the account, and marks
// the one in the form": buttons above the fields) went with that design.
describe("the saved addresses of a customer", () => {
  const SECOND: Address = {
    ...ADDRESS,
    id: "a2",
    label: null,
    company: "Shah GmbH",
    street: "Zeil",
    houseNumber: "5",
    additionalLine: "2nd floor",
    isDefault: false,
  };

  /** The delivery step of the page. */
  const delivery = (markup: string) =>
    markup.slice(
      markup.indexOf('aria-labelledby="checkout-delivery"'),
      markup.indexOf('aria-labelledby="checkout-method"'),
    );

  /** The radio buttons of the cards, in the order of the page. */
  const radios = (markup: string) =>
    markup.match(/<input[^>]*type="radio"[^>]*>/g) ?? [];

  it("are cards with a radio button each, and the standard address is chosen at the start", () => {
    state.addresses = [SECOND, ADDRESS];
    const step = delivery(view());
    expect(step).toContain('role="radiogroup"');
    expect(radios(step)).toHaveLength(2);
    // The form holds nothing yet: the standard address, not the first one.
    expect(radios(step)[0]).not.toContain('checked=""');
    expect(radios(step)[1]).toContain('checked=""');
    const words = text(step);
    // The name and the whole address, and the customer's own word for it.
    expect(words).toContain("Priya Shah Shah GmbH Zeil 5 2nd floor 60311");
    expect(words).toContain("Home Priya Shah Hauptstraße 12 60311");
    // Only the standard address says so.
    expect(words.match(/Standard/g)).toHaveLength(1);
    expect(
      step.match(/aria-label="Edit the address of Priya Shah"/g),
    ).toHaveLength(2);
    expect(words).toContain("Add an address");
    // The one country the shop delivers to stands beside the heading.
    expect(words).toContain("Delivery address Germany");
  });

  it("no field of an address is on the page, and the box for the billing address stays", () => {
    state.addresses = [ADDRESS, SECOND];
    const markup = view();
    for (const field of ["firstName", "street", "postalCode", "country"]) {
      expect(tag(markup, `checkout-address-${field}`)).toBeNull();
    }
    expect(markup).not.toContain('id="checkout-address-fields"');
    expect(tag(markup, "checkout-billing-same")).toContain('checked=""');
  });

  it("the card the form of the tab holds is the chosen one", () => {
    state.addresses = [ADDRESS, SECOND];
    state.form = {
      ...EMPTY_CHECKOUT_FORM,
      address: {
        ...EMPTY_CHECKOUT_FORM.address,
        firstName: "Priya",
        lastName: "Shah",
        company: "Shah GmbH",
        street: "Zeil",
        houseNumber: "5",
        additionalLine: "2nd floor",
        postalCode: "60311",
        city: "Frankfurt am Main",
      },
    };
    const step = delivery(view());
    expect(radios(step)[0]).not.toContain('checked=""');
    expect(radios(step)[1]).toContain('checked=""');
  });

  it("at ten addresses no further one is offered", () => {
    state.addresses = Array.from({ length: 10 }, (_, index) => ({
      ...SECOND,
      id: `a${index}`,
      isDefault: index === 0,
    }));
    const step = delivery(view());
    expect(radios(step)).toHaveLength(10);
    expect(text(step)).not.toContain("Add an address");
  });

  it("in German", () => {
    state.addresses = [ADDRESS, SECOND];
    const step = delivery(view({}, "de"));
    const words = text(step);
    expect(words).toContain("Lieferadresse Deutschland");
    expect(words).toContain("Adresse hinzufügen");
    expect(step).toContain('aria-label="Adresse von Priya Shah bearbeiten"');
    expect(words).toContain("Rechnungsadresse entspricht der Lieferadresse");
  });

  it("a customer without a saved address, and a visitor, type the address", () => {
    const customer = view();
    expect(customer).toContain('id="checkout-address-fields"');
    expect(customer).not.toContain('role="radiogroup"');
    expect(text(delivery(customer))).not.toContain("Delivery address Germany");
    state.mode = "guest";
    state.addresses = [ADDRESS];
    const visitor = view();
    expect(visitor).toContain('id="checkout-address-fields"');
    expect(visitor).not.toContain('role="radiogroup"');
  });
});

describe("the billing address", () => {
  it("is the delivery address while the box is ticked, which it is at the start", () => {
    const markup = view();
    expect(tag(markup, "checkout-billing-same")).toContain('checked=""');
    expect(markup).not.toContain('id="checkout-billing-street"');
  });

  it("has its own fields without a phone number once the box is unticked", () => {
    state.form = { ...EMPTY_CHECKOUT_FORM, billingSame: false };
    const markup = view();
    expect(tag(markup, "checkout-billing-same")).not.toContain("checked");
    expect(markup).toContain('id="checkout-billing-street"');
    expect(markup).toContain('id="checkout-billing-country"');
    expect(markup).not.toContain('id="checkout-billing-phone"');
  });
});

describe("the delivery method", () => {
  it("is one, shown as chosen, with the time of the settings and the fee of the bill", () => {
    const markup = view();
    const page = text(markup);
    expect(page).toContain("Standard delivery");
    expect(page).toContain("2 to 4 working days");
    expect(page).toContain("€4.99");
    // Nothing to choose.
    expect(markup).not.toContain('type="radio"');
  });

  it("says Free when the bill charges nothing", () => {
    state.bill = {
      ...BILL,
      totals: { ...BILL.totals, deliveryFee: 0, total: 2598 },
    };
    const markup = view();
    const method = markup.slice(markup.indexOf("Standard delivery"));
    expect(text(method.slice(0, 600))).toContain("Free");
    expect(text(markup)).toContain("Total: €25.98");
  });

  it("has no line for the time when the settings give none", () => {
    expect(text(view({ deliveryEstimate: null }))).not.toContain(
      "working days",
    );
  });
});

describe("the payment", () => {
  it("has no field of the shop's own for a card", () => {
    const markup = view();
    expect(markup).not.toMatch(/card.?number|cc-number|cardnumber/i);
    expect(markup).not.toMatch(/autocomplete="cc-/i);
    // The owner, 2027-01-02: this sentence and no more.
    expect(text(markup)).toMatch(
      /Your payment is encrypted and processed by Stripe\. (?!Radhe)/,
    );
    expect(text(markup)).not.toContain("never sees your card details");
    expect(text(view({}, "de"))).toContain(
      "Ihre Zahlung wird verschlüsselt und von Stripe abgewickelt.",
    );
    expect(text(view({}, "de"))).not.toContain("Kartendaten");
  });

  it("opens Stripe.js with the key and the secret of the checkout, and keeps the secret out of the page", () => {
    state.shop = shop({ checkout: OPEN, starting: false });
    const markup = view();
    expect(state.stripe).toEqual([
      { publishableKey: "pk_test_radhe", clientSecret: "cs_test_a_secret_b" },
    ]);
    expect(markup).not.toContain("cs_test_a_secret_b");
    expect(markup).not.toContain("token-of-the-checkout");
  });

  it("opens nothing while the checkout is not there, and says when it cannot be started", () => {
    view();
    expect(state.stripe).toEqual([]);
    state.shop = shop({ starting: false, problem: { kind: "unavailable" } });
    const page = text(view());
    expect(page).toContain("The payment methods cannot be loaded right now.");
    expect(page).toContain("Try again");
    state.shop = shop({ starting: false, problem: { kind: "too_low" } });
    expect(text(view())).toContain("The total is too low to be paid online.");
  });

  it("says what a refused start changed in the cart", () => {
    state.shop = shop({
      checkout: OPEN,
      starting: false,
      notice: { kind: "total_changed", before: 3097, after: 3297 },
    });
    const page = text(view());
    expect(page).toContain("Prices have changed, please check your cart");
    expect(page).toContain("The total was €30.97 and is now €32.97.");
  });

  it("a visitor's code that waits for its address is said, and the payment waits for it", () => {
    state.mode = "guest";
    state.extras = { ...state.extras, discountCode: "VIP10" };
    state.bill = {
      ...BILL,
      discount: {
        code: "VIP10",
        type: "percent",
        value: 10,
        amount: 0,
        applied: false,
        reason: "email_verification_required",
        message: "Please confirm your email address to use it.",
      },
    } as Bill;
    // No checkout is started for this bill.
    state.shop = shop({ starting: false });
    const markup = view();
    const page = text(markup);
    expect(page).toContain("Your discount code VIP10 is not applied yet");
    expect(page).toContain("Please confirm your email address to use it.");
    expect(page).toContain(
      "You can do that at the discount code, or remove the code to order without it.",
    );
    expect(page).toContain(
      "The payment methods show here once your discount code is confirmed or removed.",
    );
    expect(page).not.toContain("Loading the payment methods");
    expect(page).not.toContain("Try again");
    expect(markup).toMatch(
      /<button[^>]*disabled[^>]*>[^<]*(<[^>]+>[^<]*)*Buy now/,
    );

    // A customer's code is the account's: nothing waits.
    state.mode = "customer";
    expect(text(view())).not.toContain(
      "Your discount code VIP10 is not applied yet",
    );
  });

  it("says that the payment details were reset when the checkout was started anew", () => {
    state.shop = shop({ checkout: OPEN, starting: false, reopened: true });
    expect(text(view())).toContain(
      "Your total changed. Please enter your payment details again.",
    );
    state.shop = shop({ checkout: OPEN, starting: false });
    expect(text(view())).not.toContain("Your total changed.");
  });
});

describe("the summary", () => {
  it("shows the lines and the bill of the API, with the code, the coins and the note", () => {
    const page = text(view());
    expect(page).toContain("2 × Chakki Atta (5kg)");
    expect(page).toContain("€25.98");
    expect(page).toContain("Subtotal");
    expect(page).toContain("€30.97");
    expect(page).toContain("Add a discount code");
    expect(page).toContain("Add a note to your order");
    expect(page).toContain("Edit cart");
  });

  it("has the discount code right under the lines and above the subtotal (owner, 2027-01-02)", () => {
    for (const mode of ["customer", "guest"] as const) {
      state.mode = mode;
      const page = text(view());
      const summary = page.slice(page.indexOf("Order summary"));
      const places = [
        "2 × Chakki Atta (5kg)",
        "Add a discount code",
        "Subtotal",
        "Including €2.03 in taxes",
        "Add a note to your order",
      ].map((words) => summary.indexOf(words));
      expect(places.every((place) => place >= 0)).toBe(true);
      expect(places).toEqual([...places].sort((a, b) => a - b));
    }
  });

  it("says under the total how much tax it holds: the bill's vatTotal, in both languages (owner, 2027-01-02)", () => {
    const summaryOf = (page: string, title: string) =>
      page.slice(page.indexOf(title)).replace(/\u00a0/g, " ");
    const english = summaryOf(text(view()), "Order summary");
    expect(english).toContain("Total Including €2.03 in taxes €30.97");
    expect(english).not.toContain("Tax included.");
    const german = summaryOf(text(view({}, "de")), "Bestellübersicht");
    expect(german).toContain("Gesamtsumme Inkl. 2,03 € MwSt. 30,97 €");
    expect(german).not.toContain("Inkl. MwSt.");
  });

  it("opens the note with what was typed, up to 500 characters", () => {
    state.extras = { ...state.extras, note: "Ring twice" };
    const markup = view();
    expect(markup).toMatch(
      /<textarea id="checkout-note"[^>]*maxLength="500"[^>]*>Ring twice<\/textarea>/,
    );
    expect(text(markup)).toContain("Up to 500 characters.");
  });
});

describe("the box for marketing emails", () => {
  const box = /<input id="checkout-news"[^>]*type="checkbox"[^>]*>/;

  it("stands above the legal notice with the words of the settings, never ticked for the customer", () => {
    for (const mode of ["customer", "guest"] as const) {
      state.mode = mode;
      const markup = view();
      expect(markup.match(box)![0]).not.toContain("checked");
      expect(markup.indexOf(NEWS)).toBeLessThan(
        markup.indexOf("By placing your order"),
      );
    }
  });

  it("is ticked only by the customer", () => {
    state.extras = { ...state.extras, news: true };
    expect(view().match(box)![0]).toContain("checked");
  });

  it("is not there without the words, while the newsletter is off, or for a customer whose news are on", () => {
    expect(view({ newsText: null })).not.toMatch(box);
    expect(view({ newsOffered: false })).not.toMatch(box);
    state.newsOn = true;
    expect(view()).not.toMatch(box);
    state.mode = "guest";
    expect(view()).toMatch(box);
  });
});

describe("the legal notice and the button", () => {
  it("links the three legal pages, with no box to accept them", () => {
    const markup = view();
    expect(sentences(markup)).toContain(
      // "Right of Withdrawal" since 2027-01-01: the name the page and the
      // emails use ("Cancellation Policy" until then).
      "By placing your order, you agree to our Terms and Conditions and acknowledge our Privacy Policy and Right of Withdrawal.",
    );
    expect(markup).toMatch(
      /<a href="\/legal\/terms"[^>]*>Terms and Conditions<\/a>/,
    );
    expect(markup).toMatch(
      /<a href="\/legal\/privacy"[^>]*>Privacy Policy<\/a>/,
    );
    expect(markup).toMatch(
      /<a href="\/legal\/withdrawal"[^>]*>Right of Withdrawal<\/a>/,
    );
    // The only boxes: the billing address and the marketing emails.
    expect(markup.match(/type="checkbox"/g)).toHaveLength(2);
  });

  it("is in German, in the words of § 312j BGB", () => {
    const markup = view({}, "de");
    expect(sentences(markup)).toContain(
      "Mit Ihrer Bestellung stimmen Sie unseren Allgemeinen Geschäftsbedingungen zu und nehmen unsere Datenschutzerklärung sowie unsere Widerrufsbelehrung zur Kenntnis.",
    );
    expect(markup).toMatch(
      /<button[^>]*>(?:(?!<\/button>).)*Jetzt kaufen<\/button>/,
    );
  });

  it("waits until Stripe's fields are there", () => {
    const button = (markup: string) =>
      markup.match(/<button[^>]*>(?:(?!<\/button>).)*Buy now<\/button>/)![0];
    expect(button(view())).toMatch(/\sdisabled=""/);
    // With a checkout the fields are still Stripe's to draw.
    state.shop = shop({ checkout: OPEN, starting: false });
    expect(button(view())).toMatch(/\sdisabled=""/);
  });
});

describe("a cart that cannot be ordered", () => {
  it("shows the placeholder, not the page: the cart says why", () => {
    state.bill = { ...BILL, canOrder: false };
    expect(view()).not.toContain("Buy now");
    state.bill = BILL;
    state.items = [];
    expect(view()).not.toContain("Buy now");
    state.shop = shop({ starting: false, problem: { kind: "cart_empty" } });
    state.items = [{ variantId: "v1", quantity: 2 }];
    expect(view()).not.toContain("Buy now");
  });
});

# Checkout

The checkout turns a cart into an order. The customer goes from the cart to the checkout page of the shop, gives the email address and the addresses there, pays in fields that Stripe.js draws inside the page, and places the order with one button. Nobody is sent to a page at Stripe. **The order is made after the payment**, by the API. A signed-in customer orders the cart stored by the API; a visitor may order as a guest.

> **Not live.** The page was built on 2026-12-30 and 2026-12-31 after the owner's task "Replace Stripe-Hosted Checkout with Custom Radhe Foods Checkout" and is not committed or released: the brief leaves the release to the owner. It was tested against the mock API with a stand-in for Stripe.js; [what was not tested](#not-tested) says what has to be done by hand against Stripe's test mode first.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | October 2026 (the day is not recorded) as a page of the shop. The guest checkout: 2026-11-01. On Stripe's page, started from the cart: 2026-12-28. On a page of the shop again, with Stripe's payment fields inside it: built 2026-12-30 |
| **Pages** | The cart `/en/cart` · `/de/warenkorb` (where it starts); the checkout page `/en/checkout` · `/de/kasse`; `/en/checkout/complete` · `/de/checkout/complete` (the page after the payment, the same path in both languages); the guest order page `/en/guest/orders/{orderNumber}` · `/de/guest/orders/{orderNumber}` (the same path in both languages) |
| **Code** | `src/app/[locale]/(checkout)`, `src/components/checkout`, `src/features/checkout`, `src/components/cart/cart-checkout.tsx`, `src/components/cart/cart-bill.tsx`, `src/features/cart/cart-extras.ts`, `src/lib/checkout`, `src/app/[locale]/(shop)/checkout`, `src/app/[locale]/(shop)/guest/orders/[orderNumber]/page.tsx`, `src/components/account/guest-order.tsx`, `src/components/account/address-form.tsx` (the form of a saved address) |
| **API** | [Orders and checkout](../api/endpoints.md#orders-and-checkout), [Cart](../api/endpoints.md#cart), [Settings and legal texts](../api/endpoints.md#settings-and-legal-texts), [Addresses](../api/endpoints.md#addresses) |
| **State** | The API; `sessionStorage` `rf.checkout-form.v1` (the form of the checkout page: the email address, the two addresses, the billing box), `rf.cart-extras.v1` (a visitor's code with the address confirmed for it, the note, the box for marketing emails), `rf.checkout.key.v1` and `rf.checkout.for.v1` (the idempotency key and the attempt it was made for), `rf.guest-order.v1:{ORDERNUMBER}` (a guest order's token); `localStorage` `rf.checkout.done.v1` (the last paid checkout, so its cart is emptied once); a guest's cart in `localStorage` `rf.cart.v2`. The `clientSecret` of a checkout is kept in memory only |
| **Texts** | `checkout` (`page`, `discount`, `rewards`, `note`, `way`, `start`, `complete`), `address`, `cart`, `shipping`, `errors`; the guest order page: `orders`, `payment` |
| **Tests** | `src/components/checkout/checkout-view.test.tsx`, `src/features/checkout/shop-checkout.test.ts`, `src/features/checkout/form.test.ts`, `src/features/checkout/form-store.test.ts`, `src/features/checkout/stripe.test.ts`, `src/features/checkout/start.test.ts`, `src/features/checkout/address-schema.test.ts`, `src/lib/format/phone.test.ts`, `src/features/checkout/complete.test.ts`, `src/features/checkout/cancelled.test.ts`, `src/features/cart/cart-extras.test.ts`, `src/components/cart/cart-checkout.test.tsx`, `src/components/checkout/checkout-complete.test.tsx`, `src/app/[locale]/(checkout)/checkout/page.test.ts`, `mocks/shop-checkout.test.ts`, `mocks/hosted-checkout.test.ts`; in the browser `e2e/checkout.spec.ts`, `e2e/guest.spec.ts`, and the orders of `e2e/discounts.spec.ts`, `e2e/rewards.spec.ts`, `e2e/shipping.spec.ts`, `e2e/accessibility.spec.ts` and `e2e/cookie-consent.spec.ts`, with the stand-in for Stripe.js `e2e/stripe-stub.ts` |
| **Backend reference** | [reference/backend/checkout-on-the-shop.md](../reference/backend/checkout-on-the-shop.md); [reference/backend/store-api.md](../reference/backend/store-api.md), section 38, and sections 37, 9.6, 24, 29, 32 and 34 for the start call, the code, the coins, the box for marketing emails, the billing address and the record of a cart; [reference/backend/stripe-checkout.md](../reference/backend/stripe-checkout.md) |

## The way of an order

```
the cart            the products, the bill, the code, the coins
  →  "Secure Checkout"  (a visitor: "Sign in" or "Continue as guest"): a link
the checkout page   /en/checkout · /de/kasse
  →  POST /v1/store/checkout/sessions          (a visitor: /v1/store/guest/checkout/sessions)
       { ui: "elements", expectedTotal, language, … }
  →  { checkout: { checkoutId, token, clientSecret, publishableKey, url: null, status } }
  →  Stripe.js is loaded from js.stripe.com and opened with publishableKey and clientSecret
  →  the form (email, delivery address, billing address, note, box for marketing emails)
       PUT /v1/store/checkout/sessions/{checkoutId}/form?token={token}
  →  { stripe: { email, shipping, billing }, … }   handed to Stripe.js unchanged
  →  "Buy now": Stripe.js confirms the payment (the form once more first, unless the API and Stripe.js hold it as it stands)
  →  /{language}/checkout/complete?checkout={checkoutId}&token={token}
```

The shop computes no amount: every figure on the page is the bill's ([cart and bill](../business-logic/cart-and-bill.md)). It holds no card data: the payment fields are frames of Stripe ([payments](payments.md)).

## What the customer sees

### In the cart

The summary of the cart page ([cart](cart.md#the-summary)) shows the bill with the coins, and the way on. A discount code that is kept with the cart has its row in the bill; the cart has no field for a code (owner, 2027-01-02: "Customers should only be able to enter, apply and remove discount codes on the checkout page"), so a code is typed, changed and removed on the checkout page alone. The way on (`CartCheckout` in `src/components/cart/cart-checkout.tsx`, `id="cart-way-on"`):

| Who | What shows |
| --- | --- |
| A signed-in customer | One link in the look of the filled button: "Secure Checkout" · "Sicher zur Kasse" (the owner's label, 2026-12-28), with an arrow. It leads to the checkout page |
| A visitor | "Sign in" · "Anmelden" (the filled button; the sign-in page, which comes back to the cart) and "Continue as guest" · "Als Gast fortfahren", a link to the checkout page |

Nothing stands under them (owner, 2026-12-30). The cart starts no checkout and asks for no note and no box: the checkout page does. While `bill.canOrder` is `false` or the bill on the page is not the latest, the way on is a disabled button of the same name instead of a link; with an issue on a line the summary says "Please sort out the marked products first.". The cart's way on does not place an order and does not say so.

A visitor who signs in comes back to the cart (`returnTo=/cart`); the cart of the browser is handed to the account as always ([cart and bill](../business-logic/cart-and-bill.md#signing-in-and-signing-out)). The sign-in page takes `returnTo=/checkout` as the cart too (`parseReturnTo` in `src/lib/navigation/return-to.ts`).

### The checkout page

`/en/checkout` · `/de/kasse` (`src/app/[locale]/(checkout)/checkout/page.tsx`). The page has a frame of its own (`src/app/[locale]/(checkout)/layout.tsx`): the header of the shop, and no footer, no tab bar, no bar of the cart and no chat, so that nothing below the header leads away from the order. It is not for search engines (`noindex`) and sends no referrer. The server reads only the settings (how long a delivery takes, the words of the box for marketing emails); everything of the customer is read in the browser by `CheckoutView` (`src/components/checkout/checkout-view.tsx`).

Above the columns: "Back to cart" · "Zurück zum Warenkorb", the title "Checkout" · "Kasse", and "Secure checkout" · "Sichere Kasse" with a lock.

From `lg` the page has two columns: the steps on the left, the summary on the right, which stays in view while the steps scroll. The page is as wide as the header (`container-page`, at most 84 rem) and the summary takes `clamp(25.5rem, 37.5vw, 30rem)` of it: 408 px at `lg`, 480 px from a window of 1280 px (`checkoutColumns` in `src/components/checkout/checkout-parts.tsx`). Until 2027-01-02 the page ended at 72.5 rem and the summary was 408 px at every width (owner: "Increase the width of the right-side order summary container", "Reduce unnecessary empty space on the right"). The end of the way (the box, the legal notice, the button) stands under the steps. Below `lg` there is one column in the order steps, summary, end of the way, so that the bill is read right above the button; a line at the top ("Order summary" with the total) leads down to the summary.

The four steps are joined by a thin line with a round mark each; the mark of a step that is complete turns into a tick (`Step` in `src/components/checkout/checkout-parts.tsx`). The line is shown from `sm`.

| Order | Part | Content |
| --- | --- | --- |
| 1 | Notices | What a refused start changed in the cart ([below](#what-the-start-call-can-answer)), and a visitor's discount code that waits for its email address ([below](#a-visitors-code-that-waits-for-its-address)) |
| 2 | Express checkout | **The express buttons**, above the contact (the owner's third brief of 2027-01-02; in the payment step from 2027-01-01 until then, above the form before that): Stripe's Express Checkout Element with Apple Pay, Google Pay, Klarna and Link, in this order and no others, under "Express checkout" · "Express-Checkout", followed by the line "or enter your details" · "oder Ihre Daten eingeben" (the words of the row when it stood above the form; "or choose a payment method" · "oder Zahlungsart wählen" while it stood in the payment step). From a width of 640 px every button stands in one row, each as wide as the others (owner, 2027-01-02: "Display all three express checkout buttons in a single horizontal row", [below](#the-express-buttons)); on a phone up to three stand side by side where there is room and the rest under them. None is folded away. **The row is shown only while Stripe reports a button for this customer**; without one it is closed, invisible and not reachable. An express button brings the email address and the addresses itself: the form is not needed. Which buttons show is Stripe's to say ([below](#the-express-buttons)) |
| 3 | Contact | A visitor types the email address ("Your order confirmation and invoice go here."), with "Already have an account? Sign in" (the sign-in comes back to the cart). A signed-in customer sees the account as a card (`AccountCard` in `src/components/checkout/checkout-parts.tsx`; the owner's reference picture of 2027-01-02, "restore the previous signed-in customer account design"): the initials of the name in a round mark, the name in bold, the email address under it, and "Signed in" · "Angemeldet" with a tick at the right. An account without a name shows its address alone, with its first letter in the mark. (From 2026-12-30 until then: the address in bold with the sentence "You are signed in with this address." under it.) A visitor who confirmed an address for a discount code reads that address as plain text with its sentence, as before. Neither can be changed here, and a visitor's field is as it was |
| 4 | Delivery address | **A customer with saved addresses** chooses one of them and types none (the owner's design of 2027-01-01, [below](#the-saved-addresses-of-a-customer)): the addresses as cards with a radio button each, "Add an address" under them, and "Germany" · "Deutschland" at the end of the heading's line. **A visitor, and a customer without a saved address,** types it: the fields, in the rows First name \| Last name, Street \| House number, Postcode \| City, Country \| Phone number. "Add a company" and "Add address line 2" open the two optional fields. The country is "Germany" · "Deutschland" and cannot be changed. The phone number is optional ("For the driver, for example 0151 12345678") |
| 5 | Billing address | The box "Billing address is the same as shipping address" · "Rechnungsadresse entspricht der Lieferadresse", ticked at the start. Unticked, the same fields again under "Billing address", without a phone number |
| 6 | Delivery method | One method, shown as chosen and not to be chosen: "Standard delivery" · "Standardversand", the time of `delivery.estimate` of the settings, and `totals.deliveryFee` of the bill ("Free" · "Kostenlos" at 0) |
| 7 | Payment | **The list of the ways of paying**: Stripe's Payment Element as a list with a radio button per way, every row in view, asked for the order card, Apple Pay, Klarna, Google Pay, PayPal (`PAYMENT_METHOD_ORDER` in `src/components/checkout/stripe-fields.tsx`); the first row, the card, is chosen and open. Which rows the list has is Stripe's to say ([below](#which-ways-of-paying-show)): a wallet that is an express button has no row ([below](#a-wallet-stands-in-one-place)). Until the checkout is started three placeholders stand there. The fields of the card (number, expiry date, security code) are 56 px high, with Stripe's floating label inside (64 px until 2027-01-02, owner: "Reduce the height and excessive internal spacing"; `INPUT_PADDING`). Under the list: "Your payment is encrypted and processed by Stripe." · "Ihre Zahlung wird verschlüsselt und von Stripe abgewickelt." (owner, 2027-01-02; followed by "Radhe Foods never sees your card details." until then). What stands inside an open row is Stripe's ([below](#the-words-inside-a-row-are-stripes)) |
| 8 | Order summary | "Order summary" · "Bestellübersicht" with "Edit cart": the lines of the bill (picture, quantity, name with pack size, unit price, line total; more than about four scroll inside the list), then `CartBill` (`src/components/cart/cart-bill.tsx`, with `withCode`): the discount code ("Add a discount code" · "Rabattcode hinzufügen") directly under the lines and above the subtotal (owner, 2027-01-02; under the total until then), the notes on free boxes, the totals, with the tax of the total as an amount under "Total" ("Including €0.49 in taxes" · "Inkl. 0,49 € MwSt."; [below](#the-tax-under-the-total)), the coins the order earns, the coins of a customer, and the note ("Add a note to your order" opens "Note for Radhe (optional)", at most 500 characters), then the boxes of a bill by boxes ([shipping](shipping.md)) |
| 9 | Marketing emails | The box `MarketingConsentBox` (`id="checkout-news"`) with the admin's sentence `marketingConsent.text` as the API sends it, without a heading. Never ticked by default. Shown only while the settings give the sentence and offer the newsletter, and not to a customer whose marketing emails are on ([where the yes to news is given](email-unsubscribe.md#where-the-yes-to-news-is-given)) |
| 10 | Alerts | What stops the click ([below](#the-click)) |
| 11 | Legal notice | "By placing your order, you agree to our Terms and Conditions and acknowledge our Privacy Policy and Right of Withdrawal." (the page's own name since 2027-01-01; "Cancellation Policy" until then; the German sentence did not change) · „Mit Ihrer Bestellung stimmen Sie unseren Allgemeinen Geschäftsbedingungen zu und nehmen unsere Datenschutzerklärung sowie unsere Widerrufsbelehrung zur Kenntnis.“ The three names link `/legal/terms`, `/legal/privacy` and `/legal/withdrawal` in a new tab. There is no box to accept them |
| 12 | The button | "Buy now" · "Jetzt kaufen" (the owner's words of 2027-01-01; "Order with obligation to pay" · "Zahlungspflichtig bestellen" until then), with a lock. It is the one button of the shop that places an order, and § 312j (3) BGB asks that its words say the order costs money: "kaufen" is among the wordings the reasons of that law name as clear enough; the decision log has what the owner still has to change in the terms. Under it the total once more ("Total: {amount}" · "Gesamtsumme: {amount}"), "All prices include VAT." · "Alle Preise inkl. MwSt.", and the marks of the ways of paying the API names |

**The states of the page:**

| State | What shows |
| --- | --- |
| The session or the bill is not known yet | Placeholders in the shape of the page (`CheckoutSkeleton`) |
| The bill cannot be read | The error's text with a retry |
| The cart is empty, or cannot be ordered (`bill.canOrder` is `false`, or the start answers `ORDER_ITEMS_NOT_ORDERABLE` or `CART_EMPTY`) | The browser goes to the cart, which says why |
| The checkout of the bill is being started | The form can be filled in; placeholders stand in the payment step; the button waits |
| Stripe.js could not be loaded or opened | "The payment methods cannot be loaded right now. Please try again in a moment." with "Try again" in the payment step; the button waits |
| The order is being placed | The button shows its spinner and every field is locked until the browser has left |

### The tax under the total

Under the word "Total" the summary of the checkout page says how much tax the total holds (owner, 2027-01-02): "Including €0.49 in taxes" · "Inkl. 0,49 € MwSt.". Until then the line read "Tax included." · "Inkl. MwSt.", as it still does in the cart and on an order.

| Question | Answer |
| --- | --- |
| Where the amount comes from | `totals.vatTotal` of the bill the API answers (`GET /v1/store/cart` for a customer, `POST /v1/store/cart/preview` for a visitor; store-api.md 8.1 and 9.2). The shop prints the field and works nothing out: not the sum of `totals.vat[]`, not `total − netTotal` |
| What it holds | The VAT of every rate together, on the goods after the discount code and the coins, and on the delivery (the API shares the delivery fee across the rates in proportion to the goods). Seen at the website's API on 2027-01-02: a bill of €15.67 (goods €8.68, delivery €6.99, 7 %) answers `vatTotal: 103` |
| When it changes | With every bill: a code or coins applied or removed, a changed cart. The line is part of the totals, which are drawn from the bill on the page |
| How it is written | By `formatMoney`, as every amount: "€0.49" in English, "0,49 €" in German. The words are `cart.totalTax` |
| Totals without the field | The line reads "Tax included." (`cart.totalNote`). The API of today always sends the field |
| Where | `BillTotals` with `withTax` (`src/components/cart/bill-summary.tsx`), which `CartBill` passes on from the checkout page alone |

### What is kept for the order

| Kept | Where | Note |
| --- | --- | --- |
| The form: the email address a visitor typed, the delivery address, the billing box and the billing address | `sessionStorage` `rf.checkout-form.v1` (`src/features/checkout/form-store.ts`) | So that a page loaded again, the way to the cart and back, and a checkout started anew find it. Never a card number, a `clientSecret` or a token |
| `discountCode` | `rf.cart-extras.v1` (`src/features/cart/cart-extras.ts`), a visitor | A customer's code is kept by the API with the stored cart. A visitor's code under its minimum is kept too ([discount codes](discount-codes.md#a-code-under-its-minimum)) |
| `email`, `emailToken` | `rf.cart-extras.v1`, a visitor with a code that is for some email addresses | The address the code is priced with, and the proof that it was confirmed |
| `note` | `rf.cart-extras.v1` | Cut at 500 characters |
| `news` | `rf.cart-extras.v1` | Whether the box is ticked. Never `true` unless the customer ticked it |

They live for the tab and are forgotten once the order is paid (`forgetCartExtras`, which forgets the form too). A code typed as a visitor is forgotten after a sign-in. With `sessionStorage` blocked they live in memory for the page. Nothing of them is sent anywhere but to the API.

The delivery address of a customer with saved addresses is the chosen card's, field by field ([below](#the-saved-addresses-of-a-customer)); nothing else of such a customer's delivery address is kept. A customer without a saved address types the address like a visitor, and it is kept the same way.

### The cart's notice that nothing was charged

`/{language}/cart?checkout=cancelled` (German: the proxy sends `/de/cart` on to `/de/warenkorb` with the query) shows once, above the lines, "You have not been charged. Your cart is as you left it." · "Ihnen wurde nichts berechnet. Ihr Warenkorb ist so, wie Sie ihn verlassen haben.", and takes the parameter out of the address (`withoutCancelledCheckout` in `src/features/checkout/cancelled.ts`). The checkout page sends nobody there: its way back is the plain link "Back to cart". The address is the way back of a payment page of Stripe: "Pay now" on an order that waits for its payment ([payments](payments.md)), and a checkout on Stripe's page that was open before the checkout page existed.

### The page after the payment

`/{language}/checkout/complete?checkout={checkoutId}&token={token}`: one frosted card in the frame of the shop (`src/app/[locale]/(shop)/checkout/complete/page.tsx`). It is not for search engines (`noindex`, and `robots.txt` closes it, since its address carries a token) and sends no referrer. The browser reads the two values from the address and asks `GET /v1/store/checkout/sessions/{checkoutId}?token={token}`; a reload asks again.

| The API says | The customer sees | And |
| --- | --- | --- |
| `completed` | "Thank you for your order", "Order {orderNumber}", "We sent the confirmation and your invoice by email.", the button "View your order" and "Back to the shop" | The button leads to the account's order page for `isGuest: false`, to the guest order page with `order.token` for a guest (by the shop's own routes, never by an address of the answer). See "Once per paid checkout" below |
| `processing` | "One moment, we are confirming your payment", with a spinner | Asks again: every second for ten seconds, then every three seconds, one minute in all |
| `open` | As `processing` for the first ten seconds. Then "Your order has not been paid yet" and "To the cart". "Back to the payment page" shows only for a checkout that has a page at Stripe (`url`, a secure web address); a checkout of the checkout page has none, and the cart leads back to the same checkout | Keeps asking for the minute: a payment that arrives late turns the page |
| `failed` | "We could not accept your order", "You have not been charged.", the sentence for the reason, and "To the cart" | – |
| `expired`, `replaced` | – | The browser goes to the cart |
| `404 CHECKOUT_NOT_FOUND`, a value the API refuses, or an address without its two values | "We cannot find this checkout", "To the cart" and "To my orders" | Nothing is asked for an address without the two values |
| Still `processing` after the minute | "We are still confirming your payment", "You get an email as soon as it is done.", "Back to the shop" | The cart is not emptied |
| No answer in the whole minute (the network, `429`) | "We could not check your payment." with the error's text and "Try again" | A new minute |

The reason of a refusal (`failure.reason`):

| Reason | Sentence |
| --- | --- |
| `discount_unavailable` | "The discount code was no longer available." |
| `rewards_unavailable` | "Your coins were no longer available." |
| `sold_out` | "A product sold out before your payment was completed." |
| `address_unusable` | "We cannot deliver to the address you entered." |
| `customer_blocked` | "This account cannot place orders. Please contact us." |
| Any other | "The payment could not be completed." |

**Once per paid checkout** (`firstTimePaid`, `localStorage` `rf.checkout.done.v1`): the cart of the browser is emptied, everything the shop keeps of a signed-in customer is asked for again (the cart, the orders, the coins), and the code, the proof of the address, the note, the box and the idempotency key are forgotten. A reload of the page, or the same link opened later, changes no cart. A guest's token is kept for the tab, so the order page opens without the query. A guest who ticked the box for news is subscribed at once and is told nothing more about it (since 2026-12-28; [where the yes to news is given](email-unsubscribe.md#where-the-yes-to-news-is-given)); a customer's yes counts from the start call.

`completeView`, `pollDelay`, `failureSentence` and `checkoutParams` in `src/features/checkout/complete.ts` are the tables above as functions.

## Rules

### The start call

`useShopCheckout` in `src/features/checkout/shop-checkout.ts` starts one checkout for the bill on the screen as soon as the page has it, and a new one whenever the bill is another one.

| | A customer | A visitor |
| --- | --- | --- |
| Call | `POST /v1/store/checkout/sessions` | `POST /v1/store/guest/checkout/sessions` |
| `ui` | `"elements"`: Stripe's fields inside the page of the shop | The same |
| The goods | The cart stored by the API; nothing is sent | `items`: the browser's cart, `{ variantId, quantity }` each |
| `expectedTotal` | `totals.total` of the bill on the screen | The same, of the preview on the screen |
| `language` | The language of the page | The same |
| Code | Kept with the cart by the API | `discountCode`, when the cart keeps one |
| The address a code is for | – | `email` and `discountEmailToken`, only together and only for a code that needed the confirmation |
| The record of the cart | – | `cartKey`, only while analytics are allowed and the cart is recorded ([cookie consent](cookie-consent.md#the-record-of-a-visitors-cart)) |
| Header | `Idempotency-Key` | The same |

No address, no note and no box: they travel with the form, so typing them makes no new checkout. `shopCheckoutInput` and `guestCheckoutInput` in `src/features/checkout/start.ts` build the two bodies.

**When a checkout is started** (`checkoutStamp`): once per bill. The stamp of a bill is who orders (a customer or a visitor), the total, the language, the lines with their quantities, a visitor's code and the address confirmed for it. The same stamp starts nothing again; another stamp starts a new checkout, and the API closes the one of before (`replaced`). Nothing is started while the bill on the page is not the latest or cannot be ordered, or while a visitor's code waits for its address ([below](#a-visitors-code-that-waits-for-its-address)).

| What happens | The checkout | Stripe's fields | The form |
| --- | --- | --- | --- |
| The page opens | Started | Opened | As kept for the tab |
| The page is loaded again, or left for the cart and opened again with the same cart | The same key, so the API answers the same checkout (`200`) | Opened again with the same `clientSecret` | Stays |
| A code or coins are applied or taken off on the page, or the cart changed in another tab | A new one, with a new key and the new `expectedTotal` | Opened anew with the new `clientSecret`: what was typed into them is gone, and the payment step says "Your total changed. Please enter your payment details again." | Stays, and is sent to the new checkout |
| The form call or the click finds the checkout closed, replaced or unknown, or Stripe's total is not the bill's | A new one for the same bill, with a new key (`restart`) | Opened anew | Stays |
| The same key answers a checkout that is over (`expired`, `replaced`, `failed`) | Started once more with a new key; a second such answer shows "The payment methods cannot be loaded right now. …" | – | Stays |

### The idempotency key

`checkoutKey` in `src/lib/checkout/order-attempt.ts` makes the key with the start call.

| Case | Key |
| --- | --- |
| First start | A fresh UUID (`crypto.randomUUID`, or 32 hexadecimal characters where that is missing), kept in `sessionStorage` with a fingerprint of the attempt |
| The same cart with the same bill again (the page was loaded again, the answer was lost) | The same key: the API answers the same checkout while it still stands |
| Anything of the start call changed (a line, a quantity, the total, the code, the language) | A key of its own |
| The checkout is thrown away (`restart`) or the order is paid | The key is dropped (`clearCheckoutKey`) |
| `sessionStorage` is blocked | The key lives in memory for the page |

The fingerprint (`attemptOf`) is a 32-bit FNV-1a hash of the body and the lines, with the length of the text. The key of the cart's record is no part of it, and of the proof of an address only whether there is one: neither is stored beside the key.

### What the start call can answer

| Answer | The customer sees | The page |
| --- | --- | --- |
| `201` or `200`, `open`, with `clientSecret` | The payment fields | Opens Stripe.js (`startAnswerOf`) |
| `200` with `completed` or `processing` (the same attempt, paid already) | The page after the payment | – |
| `409 ORDER_TOTAL_CHANGED` | At the top of the page "Prices have changed, please check your cart" with "The total was {before} and is now {after}." from the error's details | Reads the bill again and starts the checkout of the new one; the notice stays until the page is left |
| `409 DISCOUNT_NOT_APPLICABLE` | At the top "Your discount code {code} was removed", with the reason ([discount codes](discount-codes.md#the-reasons)) and "You can place the order without it or try another code." | A visitor's code is dropped; reads the bill again and starts its checkout. A customer's code that took nothing off (its products left the cart) leaves the same total behind: the bill that is read again is the one the page asked for already, so nothing is started by itself and the payment step shows "Try again", which starts it (seen in the browser tests on 2027-01-02; the cart showed such a code with "Remove" until that day, and shows nothing of it since) |
| `409 DISCOUNT_NOT_APPLICABLE` with `email_required` or `email_verification_required` (a visitor: the proof of the address ran out between the bill and the start) | What the bill that is read now says: [the code waits](#a-visitors-code-that-waits-for-its-address) | Keeps the code, drops the proof, reads the bill again; starts nothing for it |
| `409 REWARDS_NOT_APPLICABLE` | At the top "Your coins were not redeemed", with the reason | Reads the bill again and starts its checkout |
| `409 ORDER_ITEMS_NOT_ORDERABLE`, `409 CART_EMPTY` | The cart, which marks the lines | Goes to the cart |
| `409 ORDER_TOTAL_TOO_LOW` | In the payment step "The total is too low to be paid online." and "Try again" | – |
| `409 LEGAL_DOCUMENTS_MISSING`, `409 COMPANY_DETAILS_MISSING`, `503 PAYMENTS_NOT_CONFIGURED`, `502 PAYMENT_PROVIDER_ERROR`, no network, no publishable key | In the payment step "The payment methods cannot be loaded right now. Please try again in a moment." and "Try again" | "Try again" starts with a new key |
| `403 CUSTOMER_BLOCKED`, `429`, anything else | In the payment step the text of the error ([error handling](../api/error-handling.md)) and "Try again" | – |

`startProblemOf` in `src/features/checkout/start.ts` reads the answer. The button "Buy now" waits while there is no open checkout.

### A visitor's code that waits for its address

A code for some email addresses is not applied to a visitor's bill until the address is given and confirmed ([who a code is for](discount-codes.md#who-a-code-is-for)): the bill carries it with `applied: false` and the reason `email_required` or `email_verification_required`. The API refuses the start of a checkout for such a cart, so the page starts none (`waitingCodeOf` in `src/features/checkout/shop-checkout.ts`).

| Where | What shows |
| --- | --- |
| At the top of the page | "Your discount code {code} is not applied yet" · „Ihr Rabattcode {code} ist noch nicht eingelöst“, the bill's sentence for the reason, and "You can do that at the discount code, or remove the code to order without it." |
| The code in the summary | The field for the address, or the step that sends and takes the six digits ([discount codes](discount-codes.md#who-a-code-is-for)) |
| The payment step | "The payment methods show here once your discount code is confirmed or removed." · „Die Zahlungsarten erscheinen hier, sobald Ihr Rabattcode bestätigt oder entfernt ist.“ No placeholders, no payment fields |
| The button | Waits |

Once the address is confirmed or the code removed, the bill is another one: the notice goes and its checkout is started. A signed-in customer's code never waits: the account has its address.

### The form

`src/features/checkout/form.ts` and `src/features/checkout/address-schema.ts`.

| Field | Rule in the browser |
| --- | --- |
| `email` | Asked of a visitor without a confirmed address only; must be an email address. Sent trimmed and in lower case |
| First name, last name, street, house number, city | Required; the lengths of a saved address ([account](account.md#addresses)) |
| Postcode | Five digits |
| Company, address line 2 | Optional |
| Country | Always `DE` |
| Phone number | Optional. `0151 12345678`, `0049 151 …` and `+49 151 …` are all sent as `+49151…` (`internationalPhone` in `src/lib/format/phone.ts`); anything that is no phone number is refused |
| Billing address | `billingAddress: null` while the box is ticked; else the same fields without the phone number |
| `note` | The note, trimmed; `null` without one |
| `marketingOptIn` | The box as it stands, only while the page shows it; left out otherwise |

A field shows its problem after it was left, and every field after a click on the button. What the API refuses of a form (`400 VALIDATION_FAILED`) is shown at its field in the API's words until the form changes.

**When the form is sent** (`PUT /v1/store/checkout/sessions/{checkoutId}/form?token={token}`, always the whole form):

| When | Note |
| --- | --- |
| The form became valid | 0.7 seconds after the last change |
| A valid form changed (a field, the billing box, the note, the box for marketing emails) | The same |
| A new checkout was started, or Stripe.js was opened | The form on the screen is sent to it |
| The click on the button | Once more, unless the API and Stripe.js hold the form as it stands ([the click](#the-click)) |

A form that is not valid is never sent. One call runs after the other; the click waits for a call that is on its way. `stripe.email`, `stripe.shipping` and `stripe.billing` of the answer are handed to Stripe.js exactly as they came (`handOver` in `src/features/checkout/stripe.ts`: `updateEmail`, `updateShippingAddress`, `updateBillingAddress`). `updateEmail` is left out for a signed-in customer and for a visitor with a confirmed address: their session at Stripe has the address already.

| The form call answers | The customer sees | The page |
| --- | --- | --- |
| `200` | Nothing | Hands the answer to Stripe.js |
| `400 VALIDATION_FAILED` | The API's words at the fields it names | – |
| `403 CUSTOMER_BLOCKED` | "This account is blocked. Please contact Radhe." above the button, which waits until the form changes | – |
| `409 DELIVERY_COUNTRY_NOT_SERVED` | The text of that error above the button, which waits until the form changes | – |
| `409 CHECKOUT_NOT_OPEN` with `completed` or `processing` | The page after the payment | – |
| `409 CHECKOUT_NOT_OPEN` with another status, `404 CHECKOUT_NOT_FOUND` | The payment fields anew | Starts a new checkout; the form stays |
| No network | After a click: "We could not reach the shop. Please try again in a moment." | Without a click the form is sent again with the next change |
| Anything else | After a click: the text of the error | – |

`formProblemOf` in `src/features/checkout/form.ts` is this table as a function.

### The click

"Buy now" (`placeOrder` and `confirmOrder` in `src/features/checkout/stripe.ts`):

| Step | When it fails |
| --- | --- |
| 1. The form is checked | "Please check the marked fields." above the button, every problem at its field, and the first field with a problem gets the focus. Nothing is sent |
| 2. The form is sent once more. **Left out, with step 3, when the API and Stripe.js hold the form as it stands** (`confirmOrder`, since 2027-01-01) | The table above |
| 3. Its answer is handed to Stripe.js | Stripe's words in the payment step |
| 4. The total Stripe.js reports is compared with `totals.total` of the bill (`totalMatches`) | "Your total changed while you were here. Please check it and place the order again." The bill is read again and a new checkout started |
| 5. Stripe.js confirms the payment (`confirm` with `redirect: "if_required"`) | Stripe's words in the payment step (a declined card, missing details); where Stripe gives none: "The payment did not go through. Please check your details or choose another way to pay." The button can be pressed again |
| 6. The browser goes to `/{language}/checkout/complete?checkout={checkoutId}&token={token}` | – |

The comparison of step 4 is no calculation: it is the check that the session at Stripe and the bill on the screen are the same order. Worked example: the bill says 30.97 € (`3097`) and Stripe.js reports `minorUnitsAmount` 3097 with `minorUnitsAmountDivisor` 100 in `eur`: the same, the payment is confirmed. Stripe.js reports 2000: not the same, nothing is confirmed.

The button is disabled while there is no open checkout, while Stripe.js is not ready, while the bill on the page is not the latest, while an order is being placed, and while a blocked account or a country that is not served stops the form.

**Why steps 2 and 3 are left out.** The page sends the form whenever it changed and hands the answer to Stripe.js, so at the click both usually hold it already. The page then calls `confirm` in the moment of the click, with nothing to wait for before it. Apple Pay and Google Pay chosen in the list need that: a browser opens the sheet of a wallet only as the direct answer to a click, and not after the page waited for a server first. A click that comes before the form was handed over (right after the last letter was typed) takes the long way; a wallet may then not open, Stripe says so in the payment step, and the second click confirms at once.

**One payment at a time.** From the moment of the click (`paying` in `CheckoutView`) until Stripe.js answered, a second click on the button, a click on an express button and a change of the way of paying do nothing: the button is disabled and shows its spinner, the express row takes no click (`inert`), and the list is read-only (`readOnly`). An express button that is confirmed while a payment is on its way is told that the payment failed (`paymentFailed`) and confirms nothing. After a payment that went through, the page leaves and the button never comes back; after one that was refused, all three take a click again.

An express button confirms with what the wallet brings (`confirmWallet`: `confirm` with the event of the Express Checkout Element); the form is neither checked nor sent. An express payment that fails is told to the wallet's sheet (`paymentFailed`) and said in the payment step, which the page brings into view: the buttons stand far above it.

### Which ways of paying show

The page names no way of paying itself and draws no button of its own: every button and every row is Stripe's, and a way that cannot be used is left out by Stripe. Three things decide, in this order:

| Who | What | Where |
| --- | --- | --- |
| The API | The session allows the ways of the shop (card, Apple Pay, Klarna, Google Pay, PayPal, Link) that are switched on in the Stripe account, and no other | `excluded_payment_method_types` of the session; nothing for the shop to do |
| The shop | Which of them may be an express button (Apple Pay, Google Pay, Klarna, Link) and in which order; Apple Pay and Google Pay asked for with `"always"` ([below](#the-express-buttons)); the order of the list (card, Apple Pay, Klarna, Google Pay, PayPal); no Link in the list | `EXPRESS_OPTIONS`, `PAYMENT_OPTIONS` in `src/components/checkout/stripe-fields.tsx`; `EXPRESS_METHOD_ORDER`, `EXPRESS_METHODS` in `src/features/checkout/stripe.ts` |
| Stripe | Whether this customer can use the way now | Below |

| Way | Stripe shows it when | Seen with Stripe's test mode on 2027-01-01 and 2027-01-02 |
| --- | --- | --- |
| Card | Always | The first row, chosen and open |
| Apple Pay | As an express button, asked for with `"always"`: Safari, a browser on an iPhone or iPad, and Chrome, Edge or Firefox on a computer (there Apple shows a code to scan with an iPhone); not on an Android phone. An `https` address; the domain of the shop registered in the Stripe account (payment method domains, for the sandbox and for live mode each); a country Stripe shows it in: "For IP addresses in India, Stripe doesn't display Apple Pay in any mode". With `"always"` a wallet without a card gets the button too, and Apple asks for the card. No row of the list where it is a button ([below](#a-wallet-stands-in-one-place)) | Not seen by the shop's own tests: Stripe places the internet address of the development machine in India. The owner saw the button in Safari (the third brief of 2027-01-02). Stripe's answer to the website says the account and the domain are ready for it (2027-01-02): `apple_pay_preference: "enabled"`, `verified_payment_methods_on_domain.apple_pay: true`; and Stripe.js loaded Apple's script for the button in Chrome |
| Klarna | A row of the list: the customer is in a country Klarna serves: the country of the session's delivery address, else the country Stripe reads from the internet address. On this page it is the internet address: the addresses of the form reach Stripe with the payment, not before (`updateShippingAddress` and `updateBillingAddress` of Stripe.js send nothing). As an express button it is asked for (`klarna: "auto"`), and Stripe's guide for a page like this one names no such button ([below](#klarna-is-a-row-and-no-button)) | The owner saw the row and no button (the third brief of 2027-01-02). Not in the list and no button from an internet address outside Klarna's countries: Stripe answered the page with the ways `card`, `link`, `paypal`, with `klarna_info: null` and with `geocoding.country_code: "IN"` (2027-01-02, on `www.radhefoods.de`). The account has Klarna switched on: the API reads the payment method settings of the Stripe account and answers `GET /v1/store/payment-methods` with card, Apple Pay, Klarna, Google Pay, PayPal, Link. To be looked at from an internet address in Germany |
| Google Pay | As an express button, asked for with `"always"` (the third brief of 2027-01-02; a row of the list and no button between the second and the third): Chrome, Edge and Opera, an Android phone, and with `"always"` Safari, Firefox and the browsers of an iPhone too. An `https` address; the registered domain. In live mode Stripe shows no Google Pay to an internet address in India. With `"always"` a customer who is not signed in to Google Pay gets the button too, and Google asks to sign in. No row of the list where it is a button ([below](#a-wallet-stands-in-one-place)) | Not seen by the shop's own tests: the button did not show in the browser of the tests, also when it was asked for with `"always"` (the website between the first two briefs of 2027-01-02). The owner saw it in Chrome then (the third brief). Stripe's answer to the website says the account and the domain are ready for it: `google_pay_preference: "enabled"`, `verified_payment_methods_on_domain.google_pay: true`; Stripe.js loaded Google's script |
| PayPal | PayPal is switched on in the Stripe account | A row of the list. Stripe.js said PayPal is "not activated": shown in test mode, hidden in live mode until it is switched on |
| Link | As an express button: a browser Stripe supports it in (not Firefox) | The one express button seen by the shop's own tests, "Pay securely with Link" · "Sicher bezahlen mit Link": on `www.radhefoods.de` and on the development machine, in English and German (2027-01-01, 2027-01-02; above the contact on the development machine since the third brief of 2027-01-02) |

#### A wallet stands in one place

One thing is Stripe's own and cannot be set by the shop: **a wallet that is an express button is not repeated in the list**. Stripe's documentation of the Payment Element says that where both elements are on a page, "wallet payment methods such as Apple Pay and Google Pay are only displayed in the Express Checkout Element to avoid duplication". Apple Pay and Google Pay are express buttons, so the list reads card, Klarna, PayPal; it asks for the two all the same (`wallets.applePay` and `wallets.googlePay: "auto"`), so each has its row where it is no button.

The owner asked for both wallets in both places (the second and the third brief of 2027-01-02). Looked into on 2027-01-02 in Stripe's documentation of the two elements and of their options: it has no option and no integration for it.

| Way to it | What it would be | Verdict |
| --- | --- | --- |
| The wallets as express buttons (the page of today) | `paymentMethods.applePay` and `googlePay: "always"`: Stripe shows each wherever it supports it, also without a card in the wallet, Apple Pay in Chrome on a computer, Google Pay in Safari | Stripe's own way for the two elements together, and the one with the most customers who see a wallet |
| The wallets as rows of the list | `paymentMethods.applePay` and `googlePay: "never"`, so that the list has them. The list knows `"auto"` and `"never"` only: a row shows to a customer with "an active card" in the wallet, and the `"always"` that brings Apple Pay to Chrome on a computer and Google Pay to Safari belongs to the buttons alone | Supported, and fewer customers see a wallet. A wallet can be a button in one browser and a row in another, never both in one |
| A second session of Stripe.js on the page for the list | Two sessions of the same checkout side by side, so that the list does not know of the buttons | Not in Stripe's documentation, which has one session for all elements of a page. Not built |
| A row of the shop's own that opens the wallet | A row that is not Stripe's | The page draws no button and no row of its own ([above](#which-ways-of-paying-show)). Not built |

#### Klarna is a row and no button

The owner saw Klarna in the list and not among the express buttons (the third brief of 2027-01-02). The page asks for the button (`klarna: "auto"`, second in `EXPRESS_METHOD_ORDER` after the wallets) and cannot do more: `"auto"` is the only choice beside `"never"`.

| Looked at | Found |
| --- | --- |
| Stripe's guide to the Express Checkout Element with the Checkout Sessions API, which is what this page is (`ui_mode: elements`) | Its table of the supported ways has Amazon Pay, Apple Pay, Google Pay, Link and PayPal, and no Klarna |
| Stripe's guide to the same element with the Payment Intents API | Its table has the five and Klarna |
| The reference of the element for a checkout session (`checkout.createExpressCheckoutElement`) | Names `klarna` among `paymentMethods`, `buttonType` and `buttonTheme`; the page's option is taken without a warning |
| Stripe's answer to the page (`payment_pages/…/init`, 2027-01-02) | `klarna_express_config: { klarna_mid: null }`, and no flag that switches the button off (`elements_disable_express_checkout_button_klarna: false`). Read from an internet address in India, where Stripe offers no Klarna at all, so it says nothing certain about a customer in Germany |

So the button is Stripe's to give, and by its guide it does not give it to a page that pays through a checkout session. The other way to it, a page that pays through a payment intent, is another payment integration of the API and of the shop, and nothing of this task. Whether Stripe can switch the Klarna button on for this account is a question for Stripe's support. The row of the list stays as it is.

#### Link is a button and no part of the list

`wallets.link: "never"` in `PAYMENT_OPTIONS`, since 2027-01-01. Until then Stripe's Payment Element had Link in it, and the owner saw this on the page (2027-01-02, a picture of the page of before that day): the row of the card showed, in the place of the card number, Link's screen "Use your saved information" · "Gespeicherte Angaben verwenden" with six boxes for a one-time code, the email address of the customer and the Link logo.

| Question | Answer |
| --- | --- |
| Why the screen came | With Link in the list, Stripe.js asks Link about the email address as soon as the page has handed it over (the form is handed over whenever it changed): `POST https://api.stripe.com/v1/consumers/sessions/lookup`. For an address with a Link account Stripe then asks for the code in the row of the card; for any other address it puts a box for a new Link account there ("Save my information for faster checkout"). "Sometimes" is: for the customers who have a Link account |
| What `"never"` does | Stripe.js makes no such call, the list has no Link, and the row of the card has the card number, the expiry date and the security code. Seen on 2027-01-02 with the real Stripe.js and a session of the API's test mode: with `"auto"` the call followed the email address, with `"never"` there was none |
| Whether Link can be off in the list and on as a button | Yes, and without a setting of the Stripe account: `wallets.link` belongs to the Payment Element alone, and `paymentMethods.link: "auto"` of the Express Checkout Element keeps the button. Both were on the page together: the button "Pay securely with Link", and a list of card and PayPal |
| Not looked at | A customer with a Link account on the page of today (no such account was made for it), and a signed-in customer, whose session has the email address from the API and not from the page. Should Link's screen show there all the same, the session can say `wallet_options.link.display: "never"` (Stripe's Checkout Sessions API), which is the API's to set and may take the Link button with it |

#### The express buttons

The owner's order (the third brief of 2027-01-02): Apple Pay, Google Pay, Klarna, Link, at the top of the page above the contact. `EXPRESS_METHOD_ORDER` and `EXPRESS_METHODS` in `src/features/checkout/stripe.ts`:

| Way | Asked for with | Why |
| --- | --- | --- |
| Apple Pay, Google Pay | `"always"`, in every browser | Stripe then shows each button wherever it supports the wallet, also to a customer who has no card in it yet ("resulting in a sign-in flow"). Its table of browsers has two of them "only … when … set to `always`": Apple Pay in Chrome, Edge, Firefox and Opera on a computer, and Google Pay in Safari, in Firefox and in the browsers of an iPhone. It forces nothing: "This still won't force them to appear on unsupported platforms, or when the payment is in an unsupported currency." |
| Klarna, Link | `"auto"` | Stripe has no other choice for them beside `"never"` |
| PayPal, Amazon Pay | `"never"` | PayPal is a row of the list; Amazon Pay is no way of the shop |

What Stripe's table of browsers gives with these options (its guide to the element, read on 2027-01-02), for a customer in a country Stripe shows the wallets in:

| Browser | Apple Pay | Google Pay | Link |
| --- | --- | --- | --- |
| Chrome, Edge, Opera on a computer | Yes (a code to scan with an iPhone) | Yes | Yes |
| Firefox on a computer | Yes (the same) | Yes | No |
| Safari on a Mac | Yes | Yes | Yes |
| Safari and Chrome on an iPhone | Yes | Yes | Yes |
| Chrome on an Android phone | No | Yes | Yes |

The order before: Apple Pay, Klarna, Link with Google Pay as a row of the list (the second brief of 2027-01-02); Klarna, the wallet of the device (Apple Pay where the browser has `ApplePaySession`, Google Pay elsewhere, each with `"always"`), Link (the first brief of that day), which is the page the owner described in the third: Google Pay and no Apple Pay in Chrome, Apple Pay and no Google Pay in Safari; Apple Pay, Klarna, Link (2027-01-01).

**One row.** Stripe's element sets as many buttons side by side as fit when each is as wide as the widest of them must be: the number of columns is `floor((width − 8 + gap) / (minimum + gap))` with a gap of 8 px, and `maxColumns` only caps it (read in Stripe's own script of the element, 2027-01-02). The minimum is 100 to 140 px for Apple Pay, 90 px for Link, 48 px for Klarna, and for Google Pay what Google's button reports: 90 px for its mark alone, about 152 px with "Buy with", and 240 px once it shows the customer's card ("•••• 1234"), which Google draws for a customer who is signed in to Google. With that button three columns need 744 px, and the row of the page has 468 to 700 px: the third button went to a second row (the owner's picture of 2027-01-02). So from 640 px (`EXPRESS_ROW_FROM`) the element is asked for Google Pay as its mark alone (`buttonType: { googlePay: "plain" }`, `EXPRESS_BUTTON_TYPES`) and for as many columns as there are buttons (`maxColumns: 4`): every button then needs 100 to 140 px, and three or four fit from 432 to 584 px. Below 640 px the element is asked as before (`maxColumns: 3`, Google's button with its words), so that a phone keeps two large buttons per row. The element cannot be given new layout options once it is drawn, so it is drawn anew when the window crosses 640 px (`key` in `StripeFields`). Which buttons show, and that each pays through Stripe, is as before.

The page hides the row of the buttons until Stripe reports one (`ready` with `availablePaymentMethods`, and `availablepaymentmethodschange`), and that hides no button: the Link button opens the row on the website and on the development machine. The headers of the website stand in no way either (2027-01-02): the content security policy allows Stripe's frames and scripts and reported nothing, and the permissions policy names no `payment`.

#### The words inside a row are Stripe's

Under a way that leaves the page (PayPal, Klarna) the open row reads "PayPal selected." and "After submission, you will be redirected to securely complete next steps." Both sentences are drawn by Stripe inside its frame. The owner asked on 2027-01-02 for "You'll be redirected to PayPal to complete your purchase." (and the same for Klarna) instead, and for "PayPal selected" to go. The Payment Element has no option for the words of a row, and its Appearance API takes colours, type and spacing for these texts (`.Text`, `.RedirectText`) and no content and no way to leave one out (Stripe's Appearance reference, read on 2027-01-02). The shop therefore changed its own sentence under the list and left Stripe's words as they are. What could be done instead, each with its price: the shop's own sentence under the list while such a row is chosen, which says it twice; or the shop's own list of the ways of paying with one element per way, which is another checkout. Shrinking Stripe's text to nothing with type rules is not done: Stripe does not offer it, and a screen reader would still read it.

#### Asked for and not built: every way as a row, and no express buttons

The owner asked on 2027-01-02 (the fifth brief) to take the express buttons off the page and to show card, Apple Pay, Klarna, Google Pay, PayPal and Link as rows with a radio button, in this order, and to stop and report should Stripe not support a placement. It does not support one of them, so nothing of this was changed: the page has its express buttons and its list as before.

| Way | As a row of Stripe's list | How it was found |
| --- | --- | --- |
| Card, Klarna, PayPal | Yes: they are rows today | — |
| Apple Pay, Google Pay | Yes, with fewer customers than the buttons reach. The list knows `"auto"` and `"never"` for a wallet and no `"always"`: Stripe shows the row "when the Checkout Session has the `card` payment method and the customer is using a supported platform and have an active card in their account" (its reference of the Payment Element). The buttons are asked for with `"always"` and so also show Apple Pay in Chrome, Edge and Firefox on a computer, Google Pay in Safari and Firefox, and either to a customer without a card in the wallet ([the express buttons](#the-express-buttons)) | Stripe's reference. With the real Stripe.js on the website in test mode, the express element taken out in the browser alone: the development machine, whose Chrome has no card in a wallet and showed both buttons before, got no row for either |
| Link | **No.** Link is no row of the list. With `wallets.link: "auto"` and `link` in `paymentMethodOrder` the list had the rows Card and PayPal, and Link stood inside the row of the card: the box "Save my information for faster checkout" with fields for an email address, a mobile number and a name, and for a customer with a Link account the screen for a one-time code in the place of the card number ([above](#link-is-a-button-and-no-part-of-the-list)) | The same view, 2027-01-02. Stripe's guide says the same: "The default Payment Element integration includes a Link prompt in the card form." Stripe's script knows a switch `layout.linkInAccordion` that is in no reference and no type of `@stripe/stripe-js`; set to `true` it changed nothing for this account (it waits for a flag of Stripe's, `link_in_accordion_layout_available_in_stripejs`) |

What the owner can choose instead: the five rows without Link anywhere on the page; the five rows with Link inside the row of the card, as Stripe draws it; or the page as it is.

#### Why a way of paying is missing

Looked into on 2027-01-02, three times, at the owner's word ("Apple Pay, Klarna and Google Pay are still missing"; then "Neither Apple Pay nor Google Pay appears in the regular radio-button payment list" and "Klarna … is missing from Express Checkout", which are Stripe's two rules [above](#a-wallet-stands-in-one-place)). The account, the API and the page are in order; what shows is Stripe's answer for the place and the browser of the person who looks.

| Checked | Found |
| --- | --- |
| The Stripe account (the Dashboard) | Card, Apple Pay, Klarna, Google Pay, PayPal and Link are switched on: the API reads the payment method settings and names the six (`GET /v1/store/payment-methods`). PayPal is "not activated" for live mode |
| The domain | Stripe says of `www.radhefoods.de`: `verified_payment_methods_on_domain` with `apple_pay: true` and `google_pay: true` (the sandbox) |
| The session the API makes | Leaves the ways to the settings of the account and takes out SEPA Direct Debit alone (`excluded_payment_method_types`); it names no list of its own |
| What Stripe then offers | For the place of the customer. To an internet address in India: `card`, `link`, `paypal`, and no Klarna (a country Klarna does not serve) and no Apple Pay ("in any mode") |
| The page | Asks Stripe for every way in the owner's order and hides none. It cannot name a place: Stripe reads it from the internet address |
| The browser | Apple Pay: Safari, an iPhone or iPad, or a computer with an iPhone at hand. Google Pay: every browser of Stripe's table |

So Klarna, Apple Pay and Google Pay are to be looked at from Germany (a customer's place, or a VPN with a German address), in Chrome and in Safari, on a computer and on a phone.

### The saved addresses of a customer

The owner's design of 2027-01-01, after the checkout page of before 2026-12-28. It shows for a signed-in customer whose account has at least one address (`GET /v1/store/me/addresses`); `AddressCards` in `src/components/checkout/checkout-parts.tsx`, the rest in `src/components/checkout/checkout-view.tsx`.

| Part | What it is |
| --- | --- |
| A card | A radio button; the customer's own word for the address in small capitals, when there is one; the name in bold; the company; street and house number; the second line; postcode and city; "Standard" under the standard address. No phone number |
| "Edit" · "Bearbeiten" | In the upper right corner of each card, underlined |
| The chosen card | A leaf line of 2 px around it on the lightest leaf. The line is there on every card, clear on the others, so nothing moves with the choice |
| The columns | Two cards side by side where the step is at least 30 rem wide, one under the other where it is not: on a phone, and beside the summary on a screen of about 1024 px |
| "Add an address" · "Adresse hinzufügen" | Words with a plus, under the cards. Not offered at ten addresses, the most an account keeps |
| The box for the billing address | Under it, as for everybody |

| Rule | How |
| --- | --- |
| Which card is chosen at the start | The standard address; the first one when none is the standard |
| After a reload, or the way to the cart and back | The card whose address the form of the tab holds |
| A choice | Writes the address of the card into the form: first name, last name, company, street, house number, second line, postcode, city, phone number. The form goes to the API a moment later, like a typed one |
| The fields of an address | Not on the page while the cards are. They show only after "Add an address" (under "New address" · "Neue Adresse") and after "Edit" (under "Edit address" · "Adresse bearbeiten", with what the card holds), in the place of the cards |
| The form | `AddressForm` of the address book in its look with the labels inside the fields: "Label (optional)", first and last name, street and house number, "Address line 2 (optional)", postcode and city, "Phone (optional)", "Add a company", the checkbox "Use as my standard address" (for a new address, and for one that is not the standard), "Save address" and "Cancel". Its rules are the address book's ([account](account.md#addresses)) |
| "Save address" | `POST /v1/store/me/addresses` or `PATCH /v1/store/me/addresses/{id}`: the address is the account's, as if it had been saved in the address book. The cards come back with the answered list, and the saved address is the chosen one |
| "Cancel" | The cards come back as they were |
| "Buy now" while the form is open | Places no order: the step comes into view and says "Please save this address or cancel before you place your order." · "Bitte speichern Sie diese Adresse oder brechen Sie ab, bevor Sie bestellen." The step has no tick meanwhile |
| A field of the chosen address the API refuses | The API's words stand under the cards, until another card is chosen or the address is changed |
| While the addresses are on their way | Two grey blocks in the place of the cards |
| The addresses cannot be read | The fields, as for a customer without a saved address |
| While a payment is on its way | The cards, "Edit" and "Add an address" take no click |

An express button needs none of it: the wallet brings its addresses.


## Data and API

| When | Call | Notes |
| --- | --- | --- |
| The checkout page is rendered | `GET /v1/store/settings`, `GET /v1/store/categories`, `GET /v1/store/payment-methods` on the server | The delivery estimate, the sentence of the box for marketing emails and whether the newsletter is offered; the header; the marks under the button |
| The bill | `GET /v1/store/cart` (a customer), `POST /v1/store/cart/preview` (a visitor, with the code, and with `email` and `discountEmailToken` for a code that needs them) | [Cart](cart.md#data-and-api) |
| A customer's addresses | `GET /v1/store/me/addresses`; `POST /v1/store/me/addresses` ("Add an address") and `PATCH /v1/store/me/addresses/{id}` ("Edit") | Cached with the address book's key (fresh for a minute here). Every call answers the whole list, which replaces the cached one; the overview of the account is asked for again |
| A code, the coins | `PUT`/`DELETE /v1/store/checkout/discount`, `PUT`/`DELETE /v1/store/checkout/rewards` (a customer); the preview (a visitor's code) | The answered bill replaces the one on the page, and its checkout is started |
| The checkout | `POST /v1/store/checkout/sessions` or `POST /v1/store/guest/checkout/sessions` | With `Idempotency-Key`; once per bill |
| Stripe.js | `https://js.stripe.com/dahlia/stripe.js`, loaded by `@stripe/stripe-js` when the page has a checkout (`stripeFor` in `src/features/checkout/stripe-loader.ts`) | Never bundled and never served by the shop. Opened with `publishableKey` of the checkout (`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` when the API answers none) and `clientSecret`, in the language of the page |
| The form | `PUT /v1/store/checkout/sessions/{checkoutId}/form?token={token}` | Not cached |
| The page after the payment | `GET /v1/store/checkout/sessions/{checkoutId}?token={token}` | Up to about 28 times in the minute; not cached |

The `clientSecret` is given to Stripe.js and to nothing else: it is in no address, no storage, no log and no analytics call. The shop says no step of its own to the record of a cart: the start call records that a checkout was opened.

`api.checkout` and `api.guestCheckout` (`POST /v1/store/checkout`, `POST /v1/store/guest/checkout`) are still in the API client. No page calls them; the tests of the mock API place their orders with them.

## The guest order page

The emails about a guest order and the page after the payment lead to `/guest/orders/{orderNumber}?token={token}`. The page stands in the shop's frame, outside the account; it is not for search engines and sends no referrer.

| Case | What shows |
| --- | --- |
| A token in the address, or one kept for this tab | The order, read with `GET /v1/store/guest/orders/{orderNumber}` and the token as the query parameter `token` |
| No token, or the API refuses it | "This link is not valid.", with the advice to open the link of the email again, and "Back to the shop". A refused token is forgotten |
| The order is gone | "This order no longer exists.": "An order that was not paid is removed once it is given up." |
| Another error | The error's text with a retry; the network, `429` and `502` to `504` are tried twice more first |

The order itself is the page of an account's order (`OrderBody`, see [orders](orders.md)) without returns, problem reports, the withdrawal button and the review, and with a card "All your orders in one place" that leads to the sign-up. Opened with `?payment=success` for a paid order (the way back of "Pay now" on an order that waits for its payment, [payments](payments.md)), the page empties the browser's cart. It says nothing about the newsletter: since 2026-12-28 a guest who ticked the box is subscribed at once, and the notice "We sent you an email to confirm your newsletter subscription." is deleted with nothing in its place. A guest withdraws from the contract by the form of the footer ([legal pages](legal-pages.md#withdraw-from-a-contract)): the button on an order needs the session of an account.

## Behaviour

- **Phones.** One column: the express buttons, the steps, the summary, then the box, the legal notice and the button. The line "Order summary" with the total at the top leads down to the summary. Short fields share a row half and half (street and house number, postcode and city). The cart's pill at the foot leads down to the way on of the cart and starts nothing.
- **Keyboard and screen reader.** The express buttons are a region named "Express checkout", with a heading of the level of the steps. Each step is a region named by its heading; a complete step says "(Complete)" after its name. The saved addresses are a group of radio buttons named by the heading of the step; a card's name is its address, with "Standard" on the standard one, and its "Edit" is named with the person ("Edit the address of Priya Shah"). The form of a saved address is a group named "New address" or "Edit address"; its first field gets the focus when it opens, and the chosen card when it closes. A field's problem is tied to the field; after a click with problems the first such field gets the focus. The notices of a refused start and the alerts above the button are alerts; the placeholders of the payment step say "Loading the payment methods …". The closed express row is `inert`, and so is the open one while a payment is on its way. The list of the lines can be focused while it scrolls.
- **Motion.** The express row opens when Stripe reports a button, and moves the steps down by its height; the billing address and the form of a saved address rise in; a card takes its leaf line in 200 ms; the mark of a step turns into a tick. All of it stands still with reduced motion.
- **The look of Stripe's fields.** `APPEARANCE` in `src/components/checkout/stripe-fields.tsx` gives Stripe's frames the shop's green, ink, radius and floating labels (Stripe's Appearance API); what is inside the frames is Stripe's.
- **Stripe's fields and the form are apart.** `StripeFields` is mounted once per `clientSecret` (an open session cannot be given another one) and draws the express buttons and the list of the ways of paying into two places of the page through portals (above the contact, and in the payment step), so that the form between them is not mounted anew with a new checkout.

## Not tested

Tested here: the unit and render tests, and the browser tests against the mock API with a stand-in for Stripe.js (`e2e/stripe-stub.ts`), in a desktop and a phone size. The stand-in follows what the shop calls of Stripe.js; it is not Stripe. The payment step was also looked at once with Stripe.js itself and a test-mode session (2027-01-01, [which ways of paying show](#which-ways-of-paying-show)); nothing was paid there. Before a release, by hand against the API in Stripe's test mode:

| Test | Why |
| --- | --- |
| A card that pays (`4242 4242 4242 4242`) and one that asks for 3D Secure (`4000 0025 0000 3155`), as a customer and as a visitor | The real session, the real `confirm`, the way to the page after the payment |
| A way of paying that leaves the page (PayPal or Klarna) | Stripe sends the browser to the provider and back to `/checkout/complete`: the address it comes back to is the API's |
| From an internet address in Germany, on an `https` address with a registered domain: the express buttons Apple Pay, Google Pay and Link above the contact, in Chrome and Safari on a computer and on an iPhone, and Google Pay and Link on an Android phone; that three and four buttons stand in one row from 640 px, also for a customer who is signed in to Google (on the website in test mode, from the development machine, three stood in one row at 1024 and 1280 px with the options of 2027-01-02 on 2027-01-02); a payment with each, as far as the test mode lets it through | Stripe shows no wallet on `localhost`, and no Klarna and no Apple Pay to the internet address of the development machine, which it places in India; there is no Safari on that machine. The order (`EXPRESS_METHOD_ORDER`) is written after Stripe's names for the ways; only the Link button was seen, and Stripe.js took the options without a warning of its own about them |
| The list from Germany: the rows card, Klarna, PayPal in this order, and no row for a wallet that is a button | From the development machine Stripe offered the card and PayPal only ([which ways of paying show](#which-ways-of-paying-show)) |
| Whether a Klarna button shows among the express buttons | Stripe's guide for this kind of page names none ([above](#klarna-is-a-row-and-no-button)) |
| A second click while a payment is on its way, and an express button pressed then | The stand-in answers at once |
| A code and coins applied on the page, in both languages, on a phone | The new checkout and Stripe's fields opened anew |
| The `Content-Security-Policy` in the browser's console during a payment | A host of Stripe that the policy does not admit shows there |

## Not built

| Not in the shop | Note |
| --- | --- |
| A purchase event | The shop has no analytics of its own (no tag, no pixel), so nothing is sent from the page after the payment |
| "Create an account" on the checkout page | The sign-in page has the link to the sign-up |
| Saving the address a customer without saved addresses types to the account | That customer's address goes with the order alone, like a visitor's; the address book keeps addresses ([account](account.md#addresses)), and so does "Add an address" once the account has one |
| Changing the quantities on the checkout page | "Edit cart" and "Back to cart" lead to the cart |
| Changing an address of an order afterwards | No call for it |
| Delivery outside Germany, a choice of delivery method, date or time | One method is shown as chosen |
| Card fields of the shop's own | Stripe draws them ([payments](payments.md)) |
| Coins for a guest | `RedeemCoins` is rendered for customers only |
| A countdown to the end of a checkout | `expiresAt` is not shown; a checkout that ran out is started again with the next form call or click |
| A way back to an unpaid checkout from the page after the payment | That page offers "Back to the payment page" only for a checkout with a page at Stripe; the cart leads back to the checkout page, which opens the same checkout |

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(checkout)/layout.tsx` | The frame of the checkout page: the header, no footer |
| `src/app/[locale]/(checkout)/checkout/page.tsx` | The page: the title, `noindex`, the settings for `CheckoutView` |
| `src/components/checkout/checkout-view.tsx` | `CheckoutView`: the steps, the summary, the alerts, the button; sends the form, places the order |
| `src/components/checkout/checkout-parts.tsx` | `Step`, `AccountCard`, `AddressCards`, `AddressFields`, `OrderLines`, `CheckoutSkeleton`, the columns |
| `src/components/checkout/stripe-fields.tsx` | `StripeFields`: the session of one checkout at Stripe.js, the Express Checkout Element and the Payment Element, their look |
| `src/features/checkout/shop-checkout.ts` | `useShopCheckout`: one checkout per bill, `restart`, the notice of a refused start; `waitingCodeOf` |
| `src/features/checkout/start.ts` | The bodies of the start call, `attemptOf`, `startProblemOf` |
| `src/features/checkout/form.ts`, `src/features/checkout/form-values.ts` | The form: what is not valid, the body of the form call, what its errors mean |
| `src/features/checkout/form-store.ts` | The form kept for the tab (`useCheckoutForm`, `updateCheckoutForm`, `forgetCheckoutForm`) |
| `src/features/checkout/address-schema.ts` | The rules of an address of the form, and its body for the API |
| `src/features/checkout/stripe.ts` | `EXPRESS_BUTTON_TYPES`, `EXPRESS_ROW_FROM`, `publishableKeyOf`, `handOver`, `totalMatches`, `placeOrder`, `confirmOrder`, `confirmWallet` |
| `src/features/checkout/stripe-loader.ts` | `stripeFor`: Stripe.js from `js.stripe.com`, in the language of the page |
| `src/components/cart/cart-checkout.tsx` | `CartCheckout`: the summary of the cart and its way on |
| `src/components/cart/cart-bill.tsx` | `CartBill`: the bill with the coins, in the cart and on the checkout page; with `withCode` (the checkout page) the discount code above the subtotal |
| `src/features/cart/cart-extras.ts` | What the cart keeps beside its products, and `useCartExtras` |
| `src/features/cart/use-bill.ts` | `useBill`: prices a visitor's cart with the kept code; `replace` puts an answered bill on the page |
| `src/components/cart/discount-code.tsx`, `src/components/cart/redeem-coins.tsx` | The discount code and the coins |
| `src/features/checkout/cancelled.ts` | `withoutCancelledCheckout`: the cart's address without `?checkout=cancelled` |
| `src/app/[locale]/(shop)/checkout/complete/page.tsx` | The page after the payment: the title, `noindex`, no referrer |
| `src/components/checkout/checkout-complete.tsx` | `CheckoutComplete` (the questions, what follows a paid order) and `CheckoutResult` (each state as the customer sees it) |
| `src/features/checkout/complete.ts` | `pollDelay`, `completeView`, `failureSentence`, `checkoutParams`, `firstTimePaid` |
| `src/lib/checkout/order-attempt.ts` | The idempotency key (`checkoutKey`, `clearCheckoutKey`) |
| `src/features/orders/payment-url.ts` | `isSafePaymentUrl` |
| `src/lib/orders/guest-token.ts` | The token of a guest order in `sessionStorage` |
| `src/app/[locale]/(shop)/guest/orders/[orderNumber]/page.tsx` | The guest order page |
| `src/components/account/guest-order.tsx` | `GuestOrderView`: the token, the states, the order |
| `src/features/orders/order-access.ts` | The calls of an order page, by account or by token |
| `mocks/hosted-checkout.ts` | The mock API's checkout: the two start calls, the status, the form call, the order made of the form, and the fake payment page of a checkout at Stripe ([mock API](../development/mock-api.md)) |
| `e2e/stripe-stub.ts` | The stand-in for Stripe.js in the browser tests |

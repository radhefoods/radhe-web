# Checkout

The checkout turns a cart into an order. Since 2026-12-28 the shop has no checkout page: the customer goes from the cart straight to Stripe's payment page, which asks for the email address, the delivery address, the billing address and the acceptance of the terms, and takes the payment. **The order is made after the payment**, by the API. The shop starts the checkout from the cart, and shows the page the customer comes back to. A signed-in customer orders the cart stored by the API; a visitor may order as a guest.

> **Released on 2026-12-28.** Built that day on the branch `feature/stripe-checkout` and held back at first: German law (§ 312j BGB) is about the button that places the order, and that button is now Stripe's, so the brief left the release to the owner, after a test in Stripe's test mode and the confirmation of their legal adviser. The owner released it the same day ("yes do it live"). Until then the shop had the checkout page this document described before (`/en/checkout` · `/de/kasse`, with the address, the consent and "Buy now"). The browser tests of the new way had not been run at the release ([testing](../development/testing.md)).

> **In work since 2026-12-30: one checkout page on the website.** The owner's task "Replace Stripe-Hosted Checkout with Custom Radhe Foods Checkout" brings the checkout back onto a page of the shop, with payment fields that Stripe.js draws inside it (store-api.md, section 38). Its foundation is built; **the page is not**, so everything below is still what a customer gets. [The checkout page of the shop (in work)](#the-checkout-page-of-the-shop-in-work) says what exists and what waits.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | October 2026 (the day is not recorded) as a page of the shop. The guest checkout: 2026-11-01. On Stripe's page, started from the cart: built 2026-12-28 |
| **Pages** | The cart `/en/cart` · `/de/warenkorb` (where it starts); `/en/checkout/complete` · `/de/checkout/complete` (the page after the payment, the same path in both languages); `/en/checkout` · `/de/kasse` (lead to the cart); the guest order page `/en/guest/orders/{orderNumber}` · `/de/guest/orders/{orderNumber}` (the same path in both languages) |
| **Code** | `src/components/cart/cart-checkout.tsx`, `src/features/checkout`, `src/features/cart/cart-extras.ts`, `src/lib/checkout`, `src/app/[locale]/(shop)/checkout`, `src/components/checkout`, `src/app/[locale]/(shop)/guest/orders/[orderNumber]/page.tsx`, `src/components/account/guest-order.tsx` |
| **API** | [Orders and checkout](../api/endpoints.md#orders-and-checkout), [Cart](../api/endpoints.md#cart), [Settings and legal texts](../api/endpoints.md#settings-and-legal-texts) |
| **State** | The API; `sessionStorage` `rf.cart-extras.v1` (a visitor's code with the address confirmed for it, the note, the box for news), `rf.checkout.key.v1` and `rf.checkout.for.v1` (the idempotency key and the attempt it was made for), `rf.guest-order.v1:{ORDERNUMBER}` (a guest order's token); `localStorage` `rf.checkout.done.v1` (the last paid checkout, so its cart is emptied once); a guest's cart in `localStorage` `rf.cart.v2` |
| **Texts** | `checkout` (`discount`, `rewards`, `note`, `way`, `start`, `complete`), `cart`, `shipping`, `errors`; the guest order page: `orders`, `payment` |
| **Tests** | `src/features/checkout/start.test.ts`, `src/features/checkout/complete.test.ts`, `src/features/checkout/cancelled.test.ts`, `src/features/cart/cart-extras.test.ts`, `src/components/cart/cart-checkout.test.tsx`, `src/components/checkout/checkout-complete.test.tsx`, `src/app/[locale]/(shop)/checkout/page.test.ts`, `mocks/hosted-checkout.test.ts`, `mocks/shop-checkout.test.ts`, `src/features/checkout/form.test.ts`, `src/features/checkout/form-store.test.ts`, `src/features/checkout/stripe.test.ts`, `src/features/checkout/address-schema.test.ts`, `src/lib/format/phone.test.ts` (the last five and the mock's: the foundation of the checkout page of the shop), `src/lib/checkout/order-attempt.test.ts`, `src/lib/orders/guest-token.test.ts`; in a browser `e2e/checkout.spec.ts`, `e2e/guest.spec.ts`, `e2e/discounts.spec.ts`, `e2e/rewards.spec.ts`, `e2e/shipping.spec.ts` (rewritten for this flow on 2026-12-28, not run since) |
| **Backend reference** | [reference/backend/stripe-checkout.md](../reference/backend/stripe-checkout.md); [reference/backend/store-api.md](../reference/backend/store-api.md), section 37, and sections 9.6, 24, 29 and 34 for the code, the coins, the box for news and the record of a cart |

## The way of an order

```
the cart            the bill, the code, the coins, a note, the box for news
  →  "Secure Checkout"  (a visitor: "Sign in" or "Continue as guest")
  →  POST /v1/store/checkout/sessions          (a visitor: /v1/store/guest/checkout/sessions)
  →  { checkout: { checkoutId, token, url, status } }
  →  the browser leaves the shop for checkout.url   (Stripe's page)
       email address, delivery address, billing address, terms, payment
  →  paid:   /{language}/checkout/complete?checkout={checkoutId}&token={token}
     back:   /{language}/cart?checkout=cancelled
```

The shop sends no address, no phone number and no consent, and holds no card data ([payments](payments.md)). What Stripe's page shows and asks is set by the API ([stripe-checkout.md](../reference/backend/stripe-checkout.md)).

## What the customer sees

### In the cart

The summary of the cart page ([cart](cart.md#the-summary)) holds what Stripe's page cannot ask, and the way on. `CartCheckout` (`src/components/cart/cart-checkout.tsx`) renders, from top to bottom:

| Order | Part | Content |
| --- | --- | --- |
| 1 | Notes on free boxes | When a code or coins cost a free box ([shipping](shipping.md)) |
| 2 | The totals | [The rows of the bill](../business-logic/cart-and-bill.md#the-rows-of-the-totals); under them "You will earn {coins} coins with this order." while `rewards.earn` is above 0, and no sentence about when they can be redeemed (owner, 2026-12-30; [rewards](rewards.md#coins-in-the-cart)) |
| 3 | Discount code | "Add a discount code" opens the field, with "Apply"; an applied code is a tile with "Remove" ([discount codes](discount-codes.md)). A visitor's code that is for some email addresses asks for the address under the code, then for the six digits sent to it ([who a code is for](discount-codes.md#who-a-code-is-for)) |
| 4 | Coins | For signed-in customers ([rewards](rewards.md)) |
| 5 | A note | "Add a note to your order" opens the field "Note for Radhe (optional)", three lines high, at most 500 characters ("Up to 500 characters."). It stays open once something is typed |
| 6 | News by email | The box for marketing emails (`MarketingConsentBox`, `id="cart-news"`): beside it the admin's sentence `marketingConsent.text`, exactly as the API sends it. **No heading above it (owner, 2026-12-30):** the API's heading `marketingConsent.label` ("Marketing emails" · „Marketing-E-Mails“) stood here from 2026-12-28 until that day and was removed at the owner's word ("Remove the heading 'Marketing emails' above the marketing consent checkbox. Keep the existing checkbox and consent text unchanged."), as at the sign-up; the profile keeps it. Never ticked by default, never required. Not shown for a signed-in customer whose news are on already (`communication.marketingOptIn`), while `newsletter.enabled` is `false`, and while the settings carry no sentence ([where the yes to news is given](email-unsubscribe.md#where-the-yes-to-news-is-given)) |
| 7 | Alerts | Whatever stops or changed the order (the table below) |
| 8 | The way on | See below |

The code and the coins stand under the total and directly above the note since 2026-12-28 (owner: "Place this section below the Total amount and directly above 'Add a note to your order'"); until then they opened the summary, above the totals. Rows 3 to 6 share one hairline above them. Until the same afternoon a line under the coins said "You can also enter a code on the payment page if you have not used one here." while the cart had no code; the owner had it taken out ("only remove this text from the cart page"). Stripe's page still has its own code field where the API switches it on (`codeField`); the cart no longer says so.

**The way on** (`id="cart-way-on"`):

| Who | What shows |
| --- | --- |
| A signed-in customer | One button: "Secure Checkout" · "Sicher zur Kasse" (the owner's label, 2026-12-28), with an arrow |
| A visitor | "Sign in" · "Anmelden" (the filled button; the sign-in page, which comes back to the cart), "Continue as guest" · "Als Gast fortfahren" (the same call as a guest) |

Nothing stands under the buttons since 2026-12-30. Until then a visitor read "You enter your address on the next page." · "Ihre Adresse geben Sie auf der nächsten Seite ein." under "Continue as guest", and everyone read under the buttons "You enter your delivery address and pay on the secure page of our payment provider Stripe. Your order is placed there." · "Lieferadresse und Zahlung geben Sie auf der sicheren Seite unseres Zahlungsdienstleisters Stripe ein. Dort schließen Sie Ihre Bestellung ab."; the owner had both taken out ("Remove the entire highlighted text block from the cart summary"), and the two texts are deleted. The cart still says "You pay in the next step, by …" under the boxes ([cart](cart.md#the-summary), row 11), which names no payment provider.

The button of the cart does not place an order, and does not say so: no "Buy now", no "Order with obligation to pay". That button is Stripe's. "Secure Checkout" and "Continue as guest" are switched off while `bill.canOrder` is `false` and while the bill on the page is not the latest; pressed, they show the spinner until the browser has left. A page the browser brings back from its cache (the back button on Stripe's page) shows the button at rest again.

A visitor who signs in comes back to the cart (`returnTo=/cart`); the cart of the browser is handed to the account as always ([cart and bill](../business-logic/cart-and-bill.md#signing-in-and-signing-out)).

### What the cart keeps for the order

`src/features/cart/cart-extras.ts` keeps, in `sessionStorage` under `rf.cart-extras.v1`, what belongs to the cart and is not a product:

| Kept | For whom | Note |
| --- | --- | --- |
| `discountCode` | A visitor | A customer's code is kept by the API with the stored cart. A visitor's code under its minimum is kept too (since 2026-12-29): it is priced with every bill and applies by itself ([discount codes](discount-codes.md#a-code-under-its-minimum)) |
| `email`, `emailToken` | A visitor with a code that is for some email addresses | The address the code is priced with, and the proof that it was confirmed. No address without a code, no proof without an address |
| `note` | Both | Cut at 500 characters |
| `news` | Both | Whether the box is ticked. Never `true` unless the customer ticked it |

They live for the tab, survive the way to Stripe and back, and are forgotten once the order is paid (`forgetCartExtras`). A code typed as a visitor is forgotten after a sign-in: the code of an account is kept by the API with its cart. With `sessionStorage` blocked they live in memory for the page. Nothing of them is sent anywhere but to the API.

### Back from Stripe without paying

"Back" on Stripe's page leads to `/{language}/cart?checkout=cancelled` (German: the proxy sends `/de/cart` on to `/de/warenkorb` with the query). The cart shows once, above its lines, "You have not been charged. Your cart is as you left it." · "Ihnen wurde nichts berechnet. Ihr Warenkorb ist so, wie Sie ihn verlassen haben.", and takes the parameter out of the address (`history.replaceState`; `withoutCancelledCheckout` in `src/features/checkout/cancelled.ts`), so a reload does not say it again. The code, the note and the box are as they were.

### The page after the payment

`/{language}/checkout/complete?checkout={checkoutId}&token={token}`: one frosted card in the frame of the shop. It is not for search engines (`noindex`, and `robots.txt` closes it, since its address carries a token) and sends no referrer. The browser reads the two values from the address and asks `GET /v1/store/checkout/sessions/{checkoutId}?token={token}`; a reload asks again.

| The API says | The customer sees | And |
| --- | --- | --- |
| `completed` | "Thank you for your order", "Order {orderNumber}", "We sent the confirmation and your invoice by email.", the button "View your order" and "Back to the shop" | The button leads to the account's order page for `isGuest: false`, to the guest order page with `order.token` for a guest (by the shop's own routes, never by an address of the answer). See "Once per paid checkout" below |
| `processing` | "One moment, we are confirming your payment", with a spinner | Asks again: every second for ten seconds, then every three seconds, one minute in all |
| `open` | As `processing` for the first ten seconds. Then "Your order has not been paid yet", "Back to the payment page" (the checkout's `url`, only a secure web address) and "To the cart" | Keeps asking for the minute: a payment that arrives late turns the page |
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

### The old addresses

`/en/checkout` and `/de/kasse` lead to the cart in their language (`src/app/[locale]/(shop)/checkout/page.tsx`). No page links them any more. The sign-in page takes `returnTo=/checkout` from an older link as the cart (`parseReturnTo` in `src/lib/navigation/return-to.ts`).

## Rules

### What is sent

| | A customer | A visitor |
| --- | --- | --- |
| Call | `POST /v1/store/checkout/sessions` | `POST /v1/store/guest/checkout/sessions` |
| The goods | The cart stored by the API; nothing is sent | `items`: the browser's cart, `{ variantId, quantity }` each |
| `expectedTotal` | `totals.total` of the bill on the screen | The same, of the preview on the screen |
| `language` | The language of the page | The same |
| `note` | The note, trimmed, when one was typed | The same |
| `marketingOptIn` | `true`, only when the box is shown and ticked; left out otherwise | The same |
| Code | Kept with the cart by the API | `discountCode`, when the cart keeps one |
| The address a code is for | – | `email` and `discountEmailToken`, only together and only for a code that needed the confirmation |
| The record of the cart | – | `cartKey`, only while analytics are allowed and the cart is recorded ([cookie consent](cookie-consent.md#the-record-of-a-visitors-cart)) |
| Header | `Idempotency-Key` | The same |

No address, no phone number, no consent and no billing address: Stripe's page asks for them. `checkoutInput` and `guestCheckoutInput` in `src/features/checkout/start.ts` build the two bodies; the API refuses a field it does not know.

### The idempotency key

`checkoutKey` in `src/lib/checkout/order-attempt.ts` makes the key when the customer presses, not when the page opens.

| Case | Key |
| --- | --- |
| First press | A fresh UUID (`crypto.randomUUID`, or 32 hexadecimal characters where that is missing), kept in `sessionStorage` with a fingerprint of the attempt |
| The same cart with the same wishes again (the answer was lost, the page could not be opened, the customer came back from Stripe and pressed again) | The same key: the API answers the same checkout while it still stands |
| Anything changed (a line, a quantity, the total, the code, the note, the box, the language) | A key of its own |
| The order is paid | The key is dropped (`clearCheckoutKey`) |
| `sessionStorage` is blocked | The key lives in memory for the page |

The fingerprint (`attemptOf`) is a 32-bit FNV-1a hash of the body and the lines, with the length of the text. The key of the cart's record is no part of it, and of the proof of an address only whether there is one: neither is stored beside the key.

### What the API can answer, and what the customer sees

| Answer | The customer sees, in the cart | The cart |
| --- | --- | --- |
| `201` or `200` with `checkout.url` | The button at work, then Stripe's page | An address `isSafePaymentUrl` refuses is not followed: "The payment page cannot be opened right now. …" |
| `200` with `url: null` and `status: "completed"` (the same attempt, paid already) | The page after the payment | – |
| `409 ORDER_TOTAL_CHANGED` | "Prices have changed, please check your cart", with the total before and after from the error's details | Is read again |
| `409 ORDER_ITEMS_NOT_ORDERABLE` | "Some products cannot be ordered right now."; each line says what is wrong | Is read again |
| `409 CART_EMPTY` | "Your cart is empty." | Is read again |
| `409 DISCOUNT_NOT_APPLICABLE` | "Your discount code {code} was removed", with the reason (the API's sentence, [discount codes](discount-codes.md#the-reasons)) | A visitor's code is dropped; is read again |
| `409 DISCOUNT_NOT_APPLICABLE` with `email_required` or `email_verification_required` (a visitor: the proof of the address ran out) | "Your discount code {code} is not applied yet", with the reason and how to go on | Keeps the code, drops the proof, is read again; the code shows the step that confirms the address |
| `409 REWARDS_NOT_APPLICABLE` | "Your coins were not redeemed", with the reason | Is read again |
| `409 ORDER_TOTAL_TOO_LOW` | "The total is too low to be paid online." | – |
| `409 LEGAL_DOCUMENTS_MISSING`, `409 COMPANY_DETAILS_MISSING`, `503 PAYMENTS_NOT_CONFIGURED`, `502 PAYMENT_PROVIDER_ERROR`, no network | "The payment page cannot be opened right now. Please try again in a moment." | Stays as it is; the next press sends the same key |
| `403 CUSTOMER_BLOCKED`, `429`, anything else | The text of the error ([error handling](../api/error-handling.md)) | Is read again |

`startProblemOf` in `src/features/checkout/start.ts` is this table as a function. The alert "Please sort out the marked products first." shows without a refusal while a line of the cart has an issue.

## Data and API

| When | Call | Notes |
| --- | --- | --- |
| The cart page is rendered | `GET /v1/store/settings` on the server | The delivery estimate, the sentence of the box for news (`marketingConsent.text`; the heading `marketingConsent.label` is not read for the cart since 2026-12-30) and whether the newsletter is offered |
| The cart | `GET /v1/store/cart` (a customer), `POST /v1/store/cart/preview` (a visitor, with the code, and with `email` and `discountEmailToken` for a code that needs them) | [Cart](cart.md#data-and-api) |
| A code, the coins | `PUT`/`DELETE /v1/store/checkout/discount`, `PUT`/`DELETE /v1/store/checkout/rewards` (a customer); the preview (a visitor's code) | The answered bill replaces the one on the page |
| The button | `POST /v1/store/checkout/sessions` or `POST /v1/store/guest/checkout/sessions` | With `Idempotency-Key` |
| The page after the payment | `GET /v1/store/checkout/sessions/{checkoutId}?token={token}` | Up to about 28 times in the minute; not cached |

The shop no longer says that a checkout was opened (`step: "checkout"` of the cart's visit, 2026-12-27): the start call records it.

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

- **Phones.** Below `md` the pill at the foot of the cart shows the total and "Continue" · "Weiter", which leads down to the way on: the code, the note and a visitor's two choices stand there, so the pill starts no checkout itself.
- **Keyboard and screen reader.** The alerts of a refusal are alerts. The note's field is tied to its hint. On the page after the payment the headline of each state is the `h1`; while it waits, the state is announced politely.
- **Leaving the shop.** The address of the payment page is followed only when it is `https` (`http` for `localhost`), the same check as "Pay now" on an order (`isSafePaymentUrl`).

## The checkout page of the shop (in work)

The owner's task of 2026-12-30: no page at Stripe any more. One checkout page on the website (`/en/checkout` · `/de/kasse`) with the shop's own form (email; delivery address field by field; billing address with the box "the same as the delivery address"; the one delivery method), the bill with the discount code, the coins and the note, the notice of the legal texts, and the button "Order with obligation to pay" · "Zahlungspflichtig bestellen". The customer pays in the page, in the payment fields and the wallet buttons of Stripe.js (Stripe Elements with the Checkout Sessions API). The order is still made after the payment, and `/checkout/complete` stays as it is. The backend is finished: [reference/backend/checkout-on-the-shop.md](../reference/backend/checkout-on-the-shop.md) and [store-api.md](../reference/backend/store-api.md), section 38; the brief is `radhe-api/docs/integration/prompts/retail-website-checkout-on-the-shop.md`.

**State on 2026-12-30: the page is not built, and nothing a customer sees has changed.** The brief asks for the page to be built after the approved Radhe Foods checkout design and says to stop and ask when none is attached; none was. The cart still leads to Stripe's page (the API keeps both kinds of checkout side by side). What does not depend on the design is built and tested:

| Built | Where |
| --- | --- |
| The calls and their types: `ui: "elements"` in the start call; `ui`, `clientSecret` and `publishableKey` in a checkout; the form call `PUT /v1/store/checkout/sessions/{checkoutId}/form`; the error `CHECKOUT_NOT_OPEN` with `details.status` | `src/lib/api/types.ts`, `src/lib/api/store-api.ts` (`saveCheckoutForm`), `src/lib/api/errors.ts` |
| The body of the start call: `ui: "elements"`, the total on screen, the language. No note and no box: they travel with the form, so changing them does not make a new checkout. The `Idempotency-Key` rule is the cart's: the same cart is the same attempt (a page loaded again finds its session), a changed bill or cart a new one | `shopCheckoutInput` in `src/features/checkout/start.ts` |
| The form: what is not valid yet (the rules of a saved address; a visitor's email; the billing address only while its box is not ticked); the body of the form call (the whole form: `email` only for a visitor without a confirmed address, the address field by field, `billingAddress: null` while the box is ticked, the note or `null`, the box for marketing emails as it stands while the page has it); what each error of the form call means for the page | `src/features/checkout/form.ts` (`checkoutFormErrors`, `checkoutFormInput`, `formProblemOf`), `src/features/checkout/form-values.ts` |
| The phone number typed the German way: `0151 1234567` and `0049 151 …` are sent as `+49151…`; the address book keeps its own rule (a number in the international format) | `internationalPhone` in `src/lib/format/phone.ts`, `checkoutAddressSchema` and `toCheckoutAddressInput` in `src/features/checkout/address-schema.ts` |
| Stripe.js: `stripe.email`, `stripe.shipping` and `stripe.billing` of the form answer are handed over exactly as they came, in this order, the email left out when the session has one already (a signed-in customer, a visitor who confirmed an address for a code); the total Stripe.js reports is compared with `totals.total` of the bill; the click (send the form once more, hand over, compare, confirm with `redirect: "if_required"`) and the confirmation of a wallet button (with its event, no form) | `src/features/checkout/stripe.ts` (`handOver`, `totalMatches`, `placeOrder`, `confirmWallet`, `publishableKeyOf`) |
| Loading Stripe.js: from `js.stripe.com` only, when the page asks for it, in the language of the page | `src/features/checkout/stripe-loader.ts` |
| The form kept for the tab (`sessionStorage` `rf.checkout-form.v1`): what the customer typed, never a card number, a `clientSecret` or a token | `src/features/checkout/form-store.ts` |
| The packages `@stripe/stripe-js` ^9.17.0 and `@stripe/react-stripe-js` ^6.12.0, which load the Stripe.js release "dahlia", the one of the server's API version | `package.json` ([overview](../architecture/overview.md)) |
| The `Content-Security-Policy` admits Stripe.js, its frames and its calls, and Link | `next.config.ts` ([security](../architecture/authentication-and-security.md#content-security-policy)) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, used only when the API answers no key | `src/config/env.ts` ([configuration](../architecture/configuration.md)) |
| The mock API: `ui: "elements"`, the form call with its refusals, the order made of the form | `mocks/hosted-checkout.ts` ([mock API](../development/mock-api.md)) |

| Waits for the design | Note |
| --- | --- |
| The page `/checkout` itself and its parts: the express buttons, the contact, the two addresses, the delivery method, the payment fields, the summary, the box for marketing emails, the notice of the legal texts, the button with the total under it | `/en/checkout` · `/de/kasse` still lead to the cart |
| The cart's button leading to the page; whether the code, the coins, the note and the box stay in the cart too | The brief: "keep them in the cart too only if the design says so" |
| The texts of the page in English and German, and the look of Stripe's fields (`appearance`) | The look is the design's |
| Starting the checkout when the page opens and again when the bill changed; sending the form when it changed; forgetting the kept form once the order is paid | The logic above is written for it; the page calls it |
| A browser test with Stripe.js replaced: a customer and a visitor reach `/checkout/complete` | Needs the page |
| The tests by hand against the API in Stripe's test mode (the cards `4242 4242 4242 4242` and `4000 0025 0000 3155`, PayPal or Klarna, a code on the page, both languages, a phone) | Needs the page, and keys of Stripe's test mode |
| The release | The brief: not before the owner says so |

## Not built

| Not in the shop | Note |
| --- | --- |
| A checkout page of the shop: the address chooser and form, the billing address box, the consent box, "Buy now" | Removed on 2026-12-28; Stripe's page asks for all of it ([decision log](../decisions/decision-log.md)). In work again since 2026-12-30, with the form of the shop and Stripe's payment fields inside the page ([above](#the-checkout-page-of-the-shop-in-work)) |
| A purchase event | The shop has no analytics of its own (no tag, no pixel), so nothing is sent from the page after the payment |
| "Create an account" beside the visitor's two choices | The sign-in page has the link to the sign-up |
| Choosing a saved address in the shop | Stripe's page is filled in advance from the account's standard address by the API |
| Changing an address of an order afterwards | No call for it |
| Delivery outside Germany, a choice of delivery method, date or time | The estimate of the settings is all that is shown, in the cart |
| Card fields or a payment form | The payment happens on Stripe's page ([payments](payments.md)) |
| Coins for a guest | `RedeemCoins` is rendered for customers only |
| A countdown to the end of the payment page | `expiresAt` is not shown |

## Code map

| File | What it is |
| --- | --- |
| `src/components/cart/cart-checkout.tsx` | `CartCheckout`: the code, the coins, the bill, the note, the box, the alerts, the way on, and `start()` |
| `src/features/checkout/start.ts` | The two bodies, `attemptOf`, `startProblemOf` |
| `src/features/cart/cart-extras.ts` | What the cart keeps beside its products, and `useCartExtras` |
| `src/features/cart/use-bill.ts` | `useBill`: prices a visitor's cart with the kept code; `replace` puts an answered bill on the page |
| `src/components/cart/discount-code.tsx`, `src/components/cart/redeem-coins.tsx` | The discount code and the coins |
| `src/features/checkout/cancelled.ts` | `withoutCancelledCheckout`: the cart's address without `?checkout=cancelled` |
| `src/app/[locale]/(shop)/checkout/complete/page.tsx` | The page after the payment: the title, `noindex`, no referrer |
| `src/components/checkout/checkout-complete.tsx` | `CheckoutComplete` (the questions, what follows a paid order) and `CheckoutResult` (each state as the customer sees it) |
| `src/features/checkout/complete.ts` | `pollDelay`, `completeView`, `failureSentence`, `checkoutParams`, `firstTimePaid` |
| `src/app/[locale]/(shop)/checkout/page.tsx` | The old addresses: on to the cart |
| `src/lib/checkout/order-attempt.ts` | The idempotency key (`checkoutKey`, `clearCheckoutKey`) |
| `src/features/orders/payment-url.ts` | `isSafePaymentUrl` |
| `src/lib/orders/guest-token.ts` | The token of a guest order in `sessionStorage` |
| `src/app/[locale]/(shop)/guest/orders/[orderNumber]/page.tsx` | The guest order page |
| `src/components/account/guest-order.tsx` | `GuestOrderView`: the token, the states, the order |
| `src/features/orders/order-access.ts` | The calls of an order page, by account or by token |
| `mocks/hosted-checkout.ts` | The mock API's checkout: the two start calls, the status, the fake payment page, and for the page of the shop the form call and the order made of the form ([mock API](../development/mock-api.md)) |
| `src/features/checkout/form.ts`, `form-values.ts`, `form-store.ts`, `stripe.ts`, `stripe-loader.ts` | The foundation of the checkout page of the shop ([in work](#the-checkout-page-of-the-shop-in-work)); no page uses it yet |

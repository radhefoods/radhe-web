# Payments

A new order is paid on the checkout page of the shop, in payment fields that Stripe.js draws inside the page; an order that waits for its payment is paid on Stripe's hosted payment page. Both offer the ways of paying that are switched on in the Stripe account: cards, Apple Pay, Klarna, Google Pay, PayPal, Link. Which of them are offered now the API tells the shop, and every mark and every sentence about ways of paying in the shop is made from that answer ([below](#the-ways-of-paying)). A new order is made by the API after the payment ([checkout](checkout.md)); for an order that waits, the shop asks the API for the payment page, sends the browser there, and shows the outcome when the customer comes back. The shop holds no card data and has no secret key of Stripe; the API creates the session at Stripe, hears from Stripe and confirms the order.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | 2026-10-16. For guest orders: 2026-11-01. The ways of paying from the API: 2026-12-25. From the cart to Stripe's page, the order made after the payment: 2026-12-28. Paid on the checkout page of the shop, in Stripe's fields: built 2026-12-30 |
| **Pages** | The order page `/en/account/orders/{orderNumber}` · `/de/konto/bestellungen/{orderNumber}`; the guest order page `/en/guest/orders/{orderNumber}` · `/de/guest/orders/{orderNumber}`; the checkout page `/en/checkout` · `/de/kasse`; the page after the payment, `/en/checkout/complete` · `/de/checkout/complete` |
| **Code** | `src/components/account/order-payment.tsx`, `src/features/orders`, `src/features/payments`, `src/components/catalogue/payment-marks.tsx`, `public/payment-marks`, `src/components/checkout/stripe-fields.tsx`, `src/features/checkout/stripe.ts`, `src/features/checkout/stripe-loader.ts`, `src/components/checkout/checkout-complete.tsx` |
| **API** | [Payments](../api/endpoints.md#payments), [Orders and checkout](../api/endpoints.md#orders-and-checkout) |
| **State** | The API. The address of the order page carries the outcome of the way back (`?payment=success`, `?payment=cancelled`, `?pay=1`); a guest's token is in the address and in `sessionStorage` |
| **Texts** | `payment`; `checkout` (`page.payment`, `way`, `start`, `complete`); `product.info` (`paymentText`, `paymentTextPlain`, `paymentMethods`); `cart` (`payNote`, `payNotePlain`); `common.listOr`; `orders.paymentStatus`; the sentences of the help pages ([below](#the-sentences)) |
| **Tests** | `e2e/checkout.spec.ts`, `e2e/guest.spec.ts` (with the stand-in for Stripe.js, `e2e/stripe-stub.ts`), `e2e/account.spec.ts`, `src/features/checkout/stripe.test.ts`, `mocks/shop-checkout.test.ts`, `mocks/hosted-checkout.test.ts`, `src/features/checkout/start.test.ts`, `src/features/checkout/complete.test.ts`, `src/features/orders/payment-url.test.ts`, `src/features/orders/orders.test.ts`, `mocks/orders.test.ts`; for the ways of paying `src/features/payments/payment-methods.test.ts`, `src/features/payments/payment-texts.test.ts`, `src/components/catalogue/payment-marks.test.tsx`, `mocks/payment-methods.test.ts` |
| **Backend reference** | [reference/backend/store-api.md](../reference/backend/store-api.md), section 10 (10.6 for the ways of paying; section 20 for guest orders; section 37 for the checkout on Stripe's page; section 38 for the checkout on the page of the shop); [reference/backend/checkout-on-the-shop.md](../reference/backend/checkout-on-the-shop.md); [reference/backend/stripe-checkout.md](../reference/backend/stripe-checkout.md); [reference/backend/payments-and-refunds.md](../reference/backend/payments-and-refunds.md), sections 1 and 6 |

## What the customer sees

### On the checkout page

```
the checkout page   →  POST /v1/store/checkout/sessions  (a guest: POST /v1/store/guest/checkout/sessions), ui: "elements"
                    →  { checkout: { checkoutId, token, clientSecret, publishableKey, url: null } }
                    →  Stripe.js, loaded from js.stripe.com, opened with publishableKey and clientSecret
                    →  above the contact: Stripe's Express Checkout Element (the express buttons); in the payment step: the Payment Element (the list of the ways of paying)
                    →  "Buy now": Stripe.js confirms the payment
                    →  /{language}/checkout/complete?checkout=…&token=…   (the order is made by the API)
```

The browser stays on the shop unless the way of paying needs a page of its own (a bank's check, PayPal, Klarna): Stripe.js leads there and back to the page after the payment. What the page sends, what the API can answer, what Stripe's refusal looks like and what the page after the payment shows is in [checkout](checkout.md).

| Part | What it is | Who decides |
| --- | --- | --- |
| The express buttons, at the top of the page above the contact (since the third brief of 2027-01-02; first in the payment step from 2027-01-01 until then) | Stripe's Express Checkout Element, asked for Apple Pay, Google Pay, Klarna and Link in this order and for no others; Apple Pay and Google Pay with `"always"`, in every browser. From a width of 640 px every button stands in one row, Google Pay as its mark alone (owner, 2027-01-02; [checkout](checkout.md#the-express-buttons)). The row shows only while Stripe reports a button | Stripe: the device, the browser, the country, the account, the registered domain |
| The list of the ways of paying, in the payment step | Stripe's Payment Element as a list with a radio button per way, asked for the order card, Apple Pay, Klarna, Google Pay, PayPal (since 2027-01-01; Stripe's own order until then) and for no Link in it. A wallet that is an express button has no row: Stripe shows it in one place ([checkout](checkout.md#a-wallet-stands-in-one-place)). The billing details are not asked there (`fields.billingDetails: "never"`): the form of the page gives them | The order: the shop. Which rows there are: Stripe and the dashboard ([checkout](checkout.md#which-ways-of-paying-show)) |
| The amount | The session's, made by the API from the bill. The page compares it with the bill's total before it confirms and confirms nothing when they differ | The API |
| A refusal (a declined card, missing details) | Stripe's own sentence, in the payment step | Stripe |
| The look of the fields | The shop's colours and radius through Stripe's Appearance API (`APPEARANCE` in `src/components/checkout/stripe-fields.tsx`). The fields of the card are 56 px high since 2027-01-02 (64 px until then): Stripe adds 20 px for the floating label to the padding it is given, so 7 px above and 9 px below the 20 px of the text (`INPUT_PADDING`) | The shop, within what Stripe allows |
| The words inside an open row ("PayPal selected.", "After submission, you will be redirected to securely complete next steps.") | Stripe's, in its frame. The Payment Element has no option for them and the Appearance API none that changes or removes a text ([checkout](checkout.md#the-words-inside-a-row-are-stripes)) | Stripe |
| The sentence under the list | "Your payment is encrypted and processed by Stripe." · "Ihre Zahlung wird verschlüsselt und von Stripe abgewickelt." (owner, 2027-01-02) | The shop |

### Back on the order page

This is the way back of "Pay now" on an order that waits for its payment ([below](#paying-an-unpaid-order-again)). Stripe sends the browser to the order page: for an account to `/account/orders/{orderNumber}?payment=…`, for a guest to `/guest/orders/{orderNumber}?token=…&payment=…`. Both addresses are the API's, built from its setting of where the shop lives. The page reads `payment` only when it is `success` or `cancelled`.

At the top of the page stands the outcome (`PaymentOutcome`), the first case that fits:

| Order | Case | What shows |
| --- | --- | --- |
| 1 | "Pay now" was pressed and the page is opening | "Opening the payment page …" |
| 2 | The order is cancelled with the reason `sold_out` | In red: "A product sold out before your payment was captured": "Nothing was charged and this order was cancelled. Your cart is still there: check it and order again.", with "To the cart" |
| 3 | The payment is `paid` and the address says `payment=success` | In green: "Thank you, your order is paid": "The confirmation with your invoice is on its way to {email}." (a guest: "… is on its way by email.") |
| 4 | The order does not wait for its payment | Nothing |
| 5 | The payment is `failed` | "The payment did not go through": "Nothing was charged. Please try again, with another payment method if you like.", with "Pay now" |
| 6 | `payment=success`, the order still waits, and its payment page is still open | "Thank you. We are confirming your payment …": "This can take a moment. The page updates by itself; you do not need to pay again." After a while: "Your payment is still being confirmed" with "Check again". When asking failed: the error with a retry |
| 7 | Any other return (`payment=cancelled`, or `success` with no open page) | "Payment not completed": "Nothing was charged. Your order waits for its payment; you can pay whenever you like.", with "Pay now" |
| 8 | No return in the address | Nothing; the payment panel says what is open |

### The payment panel of an order

`PaymentPanel` is part of every order page ([orders](orders.md)); while the order waits for its payment it comes first on screens below `xl`.

| State | What shows |
| --- | --- |
| The order waits for its payment | "Amount" with `payment.amount`, both bold and as large as the text (`bill-total`, since 2026-12-25; the amount stood at 30 px until then); "Your order is placed and waits for the payment. It is confirmed as soon as the payment goes through; nothing is reserved until then." (after a failed attempt the sentence of case 5); "Pay {amount} now" with the line of the ways of paying under it: "By credit or debit card, Apple Pay, Klarna, Google Pay, PayPal or Link, on the secure page of Stripe.", or "On the secure page of Stripe." while the API names none |
| Online payment is not available (`payment.canPayOnline` is `false`) | Instead of the button: "Online payment is not available at the moment. Please try again later." |
| Paid or refunded | A check mark, "Paid on {date}", a dot, and what the order was paid with ([below](#what-an-order-was-paid-with)): "Apple Pay", "Link", "Card", "PayPal", "Klarna" |
| Cancelled and nothing was paid | "Nothing was charged for this order." |
| Credit notes, refunds | "Credited: {amount}", "Refunded: {amount}". Since 2026-12-17 the credited amount of a cancelled paid order includes its cancellation invoice ([orders](orders.md#how-a-document-is-named)) |
| An invoice exists | "Invoice {number}", a link to the documents of the page |
| Stripe has a receipt | "Receipt", a link to `payment.receiptUrl` in a new tab |

### Paying an unpaid order again

"Pay now" (`usePayNow`) is offered while the order waits and `canPayOnline` is `true`:

| Case | What happens |
| --- | --- |
| The order has an open payment page (`payment.checkout`) | The browser goes to its `url` |
| It has none | `POST /v1/store/orders/{orderNumber}/pay` (a guest: `POST /v1/store/guest/orders/{orderNumber}/pay` with the token) answers a page, and the browser goes there |
| The address of the order page carries `?pay=1` (the link of the payment-failed email) | The same starts by itself, once, as soon as the page knows the order waits and can be paid |
| The API answers `409 ORDER_NOT_PAYABLE` (paid or cancelled meanwhile) | The payment is asked again, so the page shows the real state; the error's text stands under the button |
| Another error | Its text under the button |

### The ways of paying

Since 2026-12-25 the shop writes no way of paying out by hand. The API answers which of the six ways of the shop are offered at this moment (`GET /v1/store/payment-methods`, section 10.6 of the reference: cards, Apple Pay, Klarna, Google Pay, PayPal, Link, as far as each is switched on in the Stripe account), and the shop shows and names exactly those, in the order of the answer. Link (`id: "link"`) is the sixth since 2026-12-26; the order of the answer is now card, Apple Pay, Klarna, Google Pay, PayPal, Link.

**One source.** `getPaymentWays` (`src/features/payments/data.ts`) is the only place that makes the call: on the server, at most once per page, kept for the five minutes the API allows. The layout of the shop reads it (`src/app/[locale]/(shop)/layout.tsx`) and hands the list to the footer and, through `PaymentWaysProvider`, to the parts that run in the browser (`usePaymentWays`, `usePaymentList`); the pages that write a sentence on the server read the same reader, which answers the same list within one request. `src/features/payments/payment-methods.ts` makes everything from the list: the marks (`paymentMarks`), the list of a sentence (`paymentList`), the names (`paymentNames`).

**When the call fails or answers nothing:** no marks, and every sentence names no way of paying. The shop has no list of its own to fall back to. An answer in another shape counts as no answer; an entry without an id or without a name in both languages is left out.

#### The marks

`PaymentMarks` (`src/components/catalogue/payment-marks.tsx`) shows one mark per entry: for `card` the marks of its `brands` (Visa, Mastercard, American Express), for every other way its own. A way or a network without a file in `public/payment-marks` has no mark. The marks are the official artwork of each brand, unchanged; where each file comes from and how large it stands is in [icons-and-images.md](../design-system/icons-and-images.md#payment-marks). Without a mark to show there is no row.

| Where | With |
| --- | --- |
| The foot of the footer, on every page of the shop (`src/components/shell/footer.tsx`), as chips | The spoken name "Accepted payment methods" |
| "Delivery and payment" on the product page (`src/components/catalogue/purchase-info.tsx`), as pills | "Secure payment at checkout" and the sentence of the table below. Without Klarna and Link (below) |

**The product page leaves two out.** Since 2026-12-29, at the owner's word, "Secure payment at checkout" on the product page shows and names neither Klarna nor Link: `productPageWays` takes the two ids `klarna` and `link` out of the answer before the card makes its marks and its sentence. It is the only place that does; the footer, the cart, the order page, "How it works", "About us", "Delivery and payment" and the payment page of Stripe are untouched, and nothing about paying changes. The rule only takes away: a way of paying the API does not name is still not shown.

#### The sentences

A sentence that lists ways of paying takes the list as `{methods}`: the names of the answer in its order, with commas and "or" / "oder" before the last (`common.listOr`). In English the name of the cards begins small inside the sentence ("credit or debit card"); the names of brands and German nouns stay as the API writes them. With fewer entries the sentence is shorter by itself. Each such sentence has a twin without the list (`…Plain`), shown while the API names no way of paying.

| Where | With the whole answer | Without an answer |
| --- | --- | --- |
| The product page, "Secure payment at checkout" (`product.info.paymentText`), without Klarna and Link | "Pay by credit or debit card, Apple Pay, Google Pay or PayPal securely through Stripe." / "Zahlen Sie mit Kredit- oder Debitkarte, Apple Pay, Google Pay oder PayPal sicher über Stripe." | "Securely through Stripe" |
| The cart, at the foot of its summary (`cart.payNote`) | "You pay in the next step, by credit or debit card, … or Google Pay." | "You pay in the next step." |
| The order page, under "Pay now" (`payment.payMethods`) | "By credit or debit card, … or Google Pay, securely through Stripe." | "Securely through Stripe." |
| "How it works", step 2 (`home.step2Text`) and the answer to "How do I pay?" (`help.howItWorks.a2`, also in the structured data of the page) | "Pay securely at checkout by credit or debit card, … or Google Pay. …"; "At checkout, by … securely through Stripe. …" | The same sentences without the list |
| "About us", "Secure payment" (`about.value4Text`) and the answer to "How can I pay?" (`about.a3`) | "You pay at checkout by …, securely through Stripe."; "By … at checkout, securely through Stripe. All prices include tax." | The same sentences without the list |
| "Delivery and payment", "Payment at checkout" | "You pay when you order, securely through Stripe:" and a list with one name per line, as the API writes them (`paymentNames`) | "You pay when you order, securely through Stripe.", without a list |

**"Securely through Stripe" (owner, 2027-01-01).** Until that day these sentences said "on the secure page of Stripe" or "on the secure payment page of Stripe" (German: „auf der sicheren Seite von Stripe“, „auf der sicheren Zahlungsseite von Stripe“). The brief of that day: "since the shop has its own checkout, the customer enters the payment details in Stripe's fields inside the shop's checkout and no longer leaves the shop." The words are "securely through Stripe" · „sicher über Stripe“ in all twelve sentences; the rest of each sentence is as it was.

Texts that cannot be made this way name no way of paying: the ticket card of the home page ("Payment: Securely at checkout"), the description of "Delivery and payment" for search engines ("payment at checkout"), the sentence after a failed payment ("with another payment method") and the one while a payment is being confirmed ("This can take a moment."). `src/features/payments/payment-texts.test.ts` fails when a text of `messages/` names a way of paying, a card network or cards by itself, in either language.

**Klarna** is named and shown like the others (except on the product page, above). The shop says nothing of its own about paying later, on invoice or in instalments; two sentences that ended in "and nothing is paid later" (the answer to "How do I pay?" on "How it works", and "Payment at checkout" on "Delivery and payment") lost that half on 2026-12-25, because with Klarna it would be a statement about paying later, and not a true one.

#### What an order was paid with

`paidWith` reads the payment block of a paid order (section 10.1 of the reference): `payment.wallet` when a card payment came from a wallet ("Apple Pay", "Google Pay", and since 2026-12-26 "Link" for `link`), else `payment.method` ("Card" / "Karte", "PayPal", "Klarna"; the words are `payment.method.*`). A way of paying the shop has no word for is shown as the API wrote it; a wallet it has no word for gives way to the method. These five words are the names of what a past order was paid with, not a list of what is offered now: an order paid with Klarna says so after Klarna was switched off.

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| Which ways of paying are named and shown | Those of `GET /v1/store/payment-methods`, in its order. None when the call fails: the shop has no list of its own | The Stripe account, through the API |
| The amount, the methods on offer, approval, capture, the invoice, confirming the order, emptying the cart | Nothing of it happens in the shop | The API and Stripe ([store-api.md](../reference/backend/store-api.md), section 10) |
| Where the browser may be sent | `isSafePaymentUrl` (`src/features/orders/payment-url.ts`): an address with `https`; plain `http` only for `localhost` and `127.0.0.1`, where the mock plays the payment page. Anything else is treated as `PAYMENT_PROVIDER_ERROR` and the browser stays | The browser |
| How the browser leaves | `window.location.assign(url)`: a full navigation, no pop-up, no frame | The browser |
| When the page asks for the payment | On every return from Stripe and while the order waits for its payment: `GET /v1/store/orders/{orderNumber}/payment`, never from a cache. The API asks Stripe about an open page first, so the answer is right the moment the customer comes back | The browser asks; the API answers |
| When it keeps asking | Only after `payment=success` while the order waits, the payment has not failed and a payment page is open: every 3 seconds for the first 40 answers (two minutes), then every 10 seconds | The browser (`usePaymentState`) |
| "Still being confirmed" | After 40 answers the calm message with "Check again" replaces "We are confirming …" | The browser |
| The order on the page after the payment changed | The order, the list of orders and the documents are read again as soon as the payment's answer differs from the order on the page | The browser |
| Whether "Pay now" is offered | `payment.canPayOnline` | The API |
| The cart after paying | Emptied in the browser by the page after the payment, once per paid checkout ([checkout](checkout.md#the-page-after-the-payment)); after "Pay now" on a guest's order, when the guest order page opens with `payment=success` and the order is paid | The browser ([cart-and-bill.md](../business-logic/cart-and-bill.md#signing-in-and-signing-out)) |

The browser computes nothing about a payment. The amounts are `payment.amount`, `payment.creditedAmount` and `payment.refundedAmount` of the API, printed.

### No card data

| Fact | Where it shows |
| --- | --- |
| Only the checkout page loads Stripe.js | `package.json` names `@stripe/stripe-js` and `@stripe/react-stripe-js`. `src/features/checkout/stripe-loader.ts` is the one file that imports the loader (its `/pure` entry, which asks for nothing until it is called), and `src/components/checkout/stripe-fields.tsx` the one that calls it, once the page has a checkout |
| Stripe.js comes from Stripe | The script is `https://js.stripe.com/dahlia/stripe.js`, never a copy in the shop's bundle. The `Content-Security-Policy` of `next.config.ts` admits scripts and frames from `js.stripe.com`, frames from `hooks.stripe.com`, calls to `api.stripe.com`, and Link ([security](../architecture/authentication-and-security.md#content-security-policy)). No other outside script or frame is admitted (but Vercel's toolbar on preview deployments), and forms post to the shop only |
| No field of the shop for a card number, an expiry date or a security code | The fields of the payment step are frames of Stripe: what is typed into them goes to Stripe and cannot be read by the page. The form of the shop asks for the email address, the addresses and the note |
| The `clientSecret` of a checkout stays in memory | Given to Stripe.js and to nothing else: in no address, no storage, no log and no analytics call |
| No secret key of Stripe | The shop has no secrets. The publishable key, which is made to be public, comes from the API with a checkout on the page of the shop; `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` is the fallback; see [configuration](../architecture/configuration.md) |

What the shop handles of Stripe: the two values a checkout is opened with (`publishableKey`, `clientSecret`), what Stripe.js reports of the session (its total, whether a wallet button is there, the words of a refusal), and addresses the API hands it: the payment page of "Pay now" (`url`) and the receipt (`payment.receiptUrl`).

## Data and API

| When | Call | Answer used for |
| --- | --- | --- |
| The checkout page has a bill | `POST /v1/store/checkout/sessions`, `POST /v1/store/guest/checkout/sessions` with `ui: "elements"` | `checkout.clientSecret`, `checkout.publishableKey` |
| The form of the checkout page | `PUT /v1/store/checkout/sessions/{checkoutId}/form` | `stripe.email`, `stripe.shipping`, `stripe.billing`, handed to Stripe.js unchanged |
| The page after the payment | `GET /v1/store/checkout/sessions/{checkoutId}?token=…` | `status`, `order`, `failure`, `url` ([checkout](checkout.md#the-page-after-the-payment)) |
| The order page opens after a return, or the order waits | `GET /v1/store/orders/{orderNumber}/payment` | `status`, `payment`, `documents` |
| The same for a guest | `GET /v1/store/guest/orders/{orderNumber}` with the token | The order, its payment and its documents in one answer; reads that start together share one request (`src/features/orders/order-access.ts`) |
| "Pay now" without an open page | `POST /v1/store/orders/{orderNumber}/pay`, `POST /v1/store/guest/orders/{orderNumber}/pay` | `url` |
| A page of the shop is rendered | `GET /v1/store/payment-methods`, by the server (`getPaymentWays` in `src/features/payments/data.ts`), kept 300 seconds (`REVALIDATE.payments`, tag `payments`) | `methods`: the marks and the sentences. On a failure: an empty list |

Errors: a failed read of the payment while "confirming" shows the error with a retry; the order itself stays on the page. `503 PAYMENTS_NOT_CONFIGURED` at the start of a checkout shows "The payment methods cannot be loaded right now. Please try again in a moment." with "Try again" in the payment step of the checkout page ([checkout](checkout.md#what-the-start-call-can-answer)).

## In development: the mock

The mock API stands in for Stripe ([mock API](../development/mock-api.md)).

| What | How |
| --- | --- |
| The checkout page of the shop | The start call with `ui: "elements"` answers a made-up `clientSecret` and the key `pk_test_mockRadheFoods`, which is no key of any Stripe account: **the real Stripe.js cannot open a session with it, so the payment step of the page says "The payment methods cannot be loaded right now." against the mock.** The browser tests put a stand-in for Stripe.js in its place (`e2e/stripe-stub.ts`); to pay by hand, run the shop against the API in Stripe's test mode |
| The payment page of a checkout without `ui` (Stripe's page; no page of the shop starts one) | `checkout.url` points at the mock's page `/__mock/checkout/{checkoutId}`: "Mock payment page" with "Pay by card" (the order is made at once; back to `/checkout/complete`), "Pay by card, the order takes a moment" (the checkout is `processing` for four seconds first, which plays "One moment, we are confirming your payment") and "Back" (to the cart with `?checkout=cancelled`). The mock asks for no address: the order gets the account's standard address or an address of its own making. `POST /__mock/checkout` puts a checkout into a state (`{ checkoutId, status, reason? }`) or pays it (`{ checkoutId, pay: true, email? }`), for the tests |
| The payment page of "Pay now" on an order that waits | `url` points at the mock's own page, `/__mock/stripe/{orderNumber}`: "Mock payment page", with one link per way of paying that is switched on ("Pay by card", "Pay with Apple Pay", "Pay with PayPal", "Pay with Klarna", "Pay with Google Pay", "Pay with Link") and "Cancel". Nothing is charged |
| Card, Klarna | Settles the order at once and returns with `payment=success`; `payment.method` is `card` or `klarna` |
| Apple Pay, Google Pay, Link | As a card, with `payment.wallet` `apple_pay`, `google_pay` or `link` |
| PayPal | Returns with `payment=success` and settles four seconds later, when the payment is asked for: this plays "We are confirming your payment …" |
| Cancel, or a page that is no longer open | Returns with `payment=cancelled` |
| The way back | To `/account/orders/{orderNumber}` or, for a guest order, to `/guest/orders/{orderNumber}` with its token |
| `MOCK_STRIPE=off` | Set when the mock is started (`MOCK_STRIPE=off npm run dev:mock`): online payment counts as not set up. The start of a checkout answers `503 PAYMENTS_NOT_CONFIGURED`, and an unpaid order has `canPayOnline: false` |
| `POST /__mock/stripe` | `{ "enabled": true }` or `false` switches the same while the mock runs; `POST /__mock/reset` goes back to what `MOCK_STRIPE` says |
| `POST /__mock/payment` | Settles, fails or expires the payment of an order, for the tests |
| `GET /v1/store/payment-methods` | The six ways of the shop, as in section 10.6 of the reference, until they are switched |
| `POST /__mock/payment-methods` | `{ "methods": ["card", "paypal"] }` is the whole list of what is switched on "at Stripe" (cards are always offered, as in the API); `{ "answering": false }` makes the call fail, `true` lets it answer again. `POST /__mock/reset` switches all five on |

## Behaviour

- **The outcome comes first.** It stands above everything else on the order page, and the payment panel moves to the top on small screens while something is to pay.
- **Screen reader.** "Pay {amount} now" is described by the line on the methods under it. A row of marks is a list named "Accepted payment methods"; each mark is a picture with the name of the way of paying in the language of the page, a card network with its own name.
- **While an order is placed.** The button of the checkout page shows its spinner and the fields are locked until the browser has left for the page after the payment, which waits, for up to a minute, until the API has made the order.

## Not built

| Not in the shop | Note |
| --- | --- |
| A card field or a wallet button of the shop's own | Stripe's Payment Element and Express Checkout Element draw them |
| A list of the shop's own to choose a way of paying from | The Payment Element offers the ways; the shop does not know which one was chosen until the order is paid |
| The checkout page for an order that waits for its payment | "Pay now" leads to Stripe's hosted page, as before |
| Saved cards, one-click payment | – |
| Paying on delivery, by invoice or by bank transfer | – |
| A countdown to the end of a checkout | `checkout.expiresAt` is not shown |
| The reason of a failed payment in words | `payment.lastFailure` is for developers; the shop shows a general sentence |
| A sentence of the shop's own about paying later, on invoice or in instalments | Klarna is named and shown like the others; Klarna's rules ask for Klarna's own wording for anything more ([payments-and-refunds.md](../reference/backend/payments-and-refunds.md), section 1). `src/features/payments/payment-texts.test.ts` keeps such a sentence out of the texts |
| A mark for a way of paying or a card network other than the eight files of `public/payment-marks` | An id or a network without a file is left out of the marks; its name still stands in the sentences |
| The ways of paying asked for by the browser | The server reads them; a page shows what the server knew when it rendered |
| A webhook endpoint in the shop | Stripe talks to the API |

## Code map

| File | What it is |
| --- | --- |
| `src/components/account/order-payment.tsx` | `usePaymentState`, `PaymentOutcome`, `PaymentPanel`, "Pay now" |
| `src/features/orders/payment-url.ts` | `isSafePaymentUrl` |
| `src/features/orders/order-access.ts` | The calls of an order page for an account and for a guest's token |
| `src/features/orders/orders.ts` | The query keys of an order, its payment and its documents |
| `src/components/checkout/stripe-fields.tsx` | `StripeFields`: the session at Stripe.js, the Express Checkout Element, the Payment Element and their look |
| `src/features/checkout/stripe.ts` | What is handed to Stripe.js, the comparison of the totals, the click that confirms (`placeOrder`, `confirmWallet`) |
| `src/features/checkout/stripe-loader.ts` | `stripeFor`: loads Stripe.js from Stripe |
| `src/components/checkout/checkout-complete.tsx` | The page after the payment |
| `src/features/payments/payment-methods.ts` | The rules of the ways of paying: `paymentWaysOf` (the answer, cleaned), `productPageWays` (the answer without Klarna and Link, for the product page), `paymentMarks`, `paymentList`, `paymentNames`, `paidWith` |
| `src/features/payments/data.ts` | `getPaymentWays`: the one place that reads `GET /v1/store/payment-methods` |
| `src/features/payments/payment-ways.tsx` | `PaymentWaysProvider`, `usePaymentWays`, `usePaymentList`: the list for the parts of a page that run in the browser |
| `src/components/catalogue/payment-marks.tsx` | `PaymentMarks`: the row of marks |
| `public/payment-marks/` | The seven official marks as SVG files ([icons-and-images.md](../design-system/icons-and-images.md#payment-marks)) |
| `mocks/payment-methods.ts` | The mock's ways of paying and their switch |
| `src/app/[locale]/(shop)/account/orders/[orderNumber]/page.tsx` | Reads `payment` and `pay` from the address for an account's order |
| `src/app/[locale]/(shop)/guest/orders/[orderNumber]/page.tsx` | The same for a guest order, with `token` |
| `mocks/payments.ts` | The mock's payment page of an order, settlement and `MOCK_STRIPE` |
| `mocks/hosted-checkout.ts` | The mock's checkout: the start calls, the form call, the status, paying |

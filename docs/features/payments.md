# Payments

An order is paid on Stripe's hosted payment page, with one of the ways of paying that are switched on in the Stripe account: cards, Apple Pay, Klarna, Google Pay, PayPal, Link. Which of them are offered now the API tells the shop, and every mark and every sentence about ways of paying in the shop is made from that answer ([below](#the-ways-of-paying)). The shop creates the order through the API, receives the address of the payment page, sends the browser there, and shows the outcome when the customer comes back to the order page. The shop holds no card data, loads no script of Stripe and has no key of Stripe; the API creates the payment page, hears from Stripe and confirms the order.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | 2026-10-16. For guest orders: 2026-11-01. The ways of paying from the API: 2026-12-25 |
| **Pages** | The order page `/en/account/orders/{orderNumber}` · `/de/konto/bestellungen/{orderNumber}`; the guest order page `/en/guest/orders/{orderNumber}` · `/de/guest/orders/{orderNumber}`; "Buy now" on `/en/checkout` · `/de/kasse` |
| **Code** | `src/components/account/order-payment.tsx`, `src/features/orders`, `src/features/payments`, `src/components/catalogue/payment-marks.tsx`, `public/payment-marks`, `src/components/checkout/checkout-view.tsx` |
| **API** | [Payments](../api/endpoints.md#payments), [Orders and checkout](../api/endpoints.md#orders-and-checkout) |
| **State** | The API. The address of the order page carries the outcome of the way back (`?payment=success`, `?payment=cancelled`, `?pay=1`); a guest's token is in the address and in `sessionStorage` |
| **Texts** | `payment`; `checkout` (`place`, `placing`, `notAvailableTitle`, `notAvailableText`); `product.info` (`paymentText`, `paymentTextPlain`, `paymentMethods`); `cart` (`payNote`, `payNotePlain`); `common.listOr`; `orders.paymentStatus`; the sentences of the help pages ([below](#the-sentences)) |
| **Tests** | `e2e/checkout.spec.ts`, `e2e/guest.spec.ts`, `e2e/account.spec.ts`, `src/features/orders/payment-url.test.ts`, `src/features/orders/orders.test.ts`, `mocks/orders.test.ts`; for the ways of paying `src/features/payments/payment-methods.test.ts`, `src/features/payments/payment-texts.test.ts`, `src/components/catalogue/payment-marks.test.tsx`, `mocks/payment-methods.test.ts` |
| **Backend reference** | [reference/backend/store-api.md](../reference/backend/store-api.md), section 10 (10.6 for the ways of paying; section 20 for guest orders); [reference/backend/payments-and-refunds.md](../reference/backend/payments-and-refunds.md), sections 1 and 6 |

## What the customer sees

### From "Buy now" to the payment page

```
"Buy now"  →  POST /v1/store/checkout  (a guest: POST /v1/store/guest/checkout)
           →  { created, order, checkout: { url, expiresAt } }   (a guest also: token)
           →  the browser leaves the shop for checkout.url
           →  Stripe's page, with the ways of paying switched on at Stripe
           →  back to the order page with ?payment=success or ?payment=cancelled
```

While the browser is on its way, the button reads "Taking you to the payment page …". What "Buy now" checks and sends is in [checkout](checkout.md).

### Back on the order page

Stripe sends the browser to the order page: for an account to `/account/orders/{orderNumber}?payment=…`, for a guest to `/guest/orders/{orderNumber}?token=…&payment=…`. Both addresses are the API's, built from its setting of where the shop lives. The page reads `payment` only when it is `success` or `cancelled`.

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

**One source.** `getPaymentWays` (`src/features/payments/data.ts`) is the only place that makes the call: on the server, at most once per page, kept for the five minutes the API allows. The two layouts read it (`src/app/[locale]/(shop)/layout.tsx`, `src/app/[locale]/(checkout)/layout.tsx`) and hand the list to the footer and, through `PaymentWaysProvider`, to the parts that run in the browser (`usePaymentWays`, `usePaymentList`); the pages that write a sentence on the server read the same reader, which answers the same list within one request. `src/features/payments/payment-methods.ts` makes everything from the list: the marks (`paymentMarks`), the list of a sentence (`paymentList`), the names (`paymentNames`).

**When the call fails or answers nothing:** no marks, and every sentence names no way of paying. The shop has no list of its own to fall back to. An answer in another shape counts as no answer; an entry without an id or without a name in both languages is left out.

#### The marks

`PaymentMarks` (`src/components/catalogue/payment-marks.tsx`) shows one mark per entry: for `card` the marks of its `brands` (Visa, Mastercard, American Express), for every other way its own. A way or a network without a file in `public/payment-marks` has no mark. The marks are the official artwork of each brand, unchanged; where each file comes from and how large it stands is in [icons-and-images.md](../design-system/icons-and-images.md#payment-marks). Without a mark to show there is no row.

| Where | With |
| --- | --- |
| The foot of the footer, on every page of the shop (`src/components/shell/footer.tsx`), as chips | The spoken name "Accepted payment methods" |
| "Delivery and payment" on the product page (`src/components/catalogue/purchase-info.tsx`), as pills | "Secure payment at checkout" and the sentence of the table below |
| The checkout's summary, under "Buy now" and under the boxes of an order priced by the box, as chips | The spoken name "Accepted payment methods" |

#### The sentences

A sentence that lists ways of paying takes the list as `{methods}`: the names of the answer in its order, with commas and "or" / "oder" before the last (`common.listOr`). In English the name of the cards begins small inside the sentence ("credit or debit card"); the names of brands and German nouns stay as the API writes them. With fewer entries the sentence is shorter by itself. Each such sentence has a twin without the list (`…Plain`), shown while the API names no way of paying.

| Where | With the whole answer | Without an answer |
| --- | --- | --- |
| The product page, "Secure payment at checkout" (`product.info.paymentText`) | "Pay by credit or debit card, Apple Pay, Klarna, Google Pay, PayPal or Link on the secure page of Stripe." / "Zahlen Sie mit Kredit- oder Debitkarte, Apple Pay, Klarna, Google Pay, PayPal oder Link auf der sicheren Seite von Stripe." | "On the secure page of Stripe" |
| The cart, under "Secure Checkout" (`cart.payNote`) | "You pay in the next step, by credit or debit card, … or Google Pay." | "You pay in the next step." |
| The order page, under "Pay now" (`payment.payMethods`) | "By credit or debit card, … or Google Pay, on the secure page of Stripe." | "On the secure page of Stripe." |
| "How it works", step 2 (`home.step2Text`) and the answer to "How do I pay?" (`help.howItWorks.a2`, also in the structured data of the page) | "Pay securely at checkout by credit or debit card, … or Google Pay. …"; "At checkout, by … on the secure page of Stripe. …" | The same sentences without the list |
| "About us", "Secure payment" (`about.value4Text`) and the answer to "How can I pay?" (`about.a3`) | "You pay at checkout by …, on the secure payment page of Stripe."; "By … at checkout, on the secure payment page of Stripe. All prices include tax." | The same sentences without the list |
| "Delivery and payment", "Payment at checkout" | "You pay when you order, on the secure payment page of Stripe:" and a list with one name per line, as the API writes them (`paymentNames`) | "You pay when you order, on the secure payment page of Stripe.", without a list |

Texts that cannot be made this way name no way of paying: the ticket card of the home page ("Payment: Securely at checkout"), the description of "Delivery and payment" for search engines ("payment at checkout"), the sentence after a failed payment ("with another payment method") and the one while a payment is being confirmed ("This can take a moment."). `src/features/payments/payment-texts.test.ts` fails when a text of `messages/` names a way of paying, a card network or cards by itself, in either language.

**Klarna** is named and shown like the others. The shop says nothing of its own about paying later, on invoice or in instalments; two sentences that ended in "and nothing is paid later" (the answer to "How do I pay?" on "How it works", and "Payment at checkout" on "Delivery and payment") lost that half on 2026-12-25, because with Klarna it would be a statement about paying later, and not a true one.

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
| A guest's cart after paying | Emptied in the browser when the guest order page opens with `payment=success` and the order is paid | The browser ([cart-and-bill.md](../business-logic/cart-and-bill.md#signing-in-and-signing-out)) |

The browser computes nothing about a payment. The amounts are `payment.amount`, `payment.creditedAmount` and `payment.refundedAmount` of the API, printed.

### No card data, no script of Stripe

| Fact | Where it shows |
| --- | --- |
| No package of Stripe is installed | `package.json` names none |
| No script of Stripe is loaded and none could be | The `Content-Security-Policy` of `next.config.ts` allows scripts from the shop itself only (and, on preview deployments, Vercel's toolbar), no frames in production, and forms that post to the shop only |
| No field for a card number, an expiry date or a security code | The checkout has an email address (guests), an address and a checkbox |
| No key of Stripe | The shop has no secrets; see [configuration](../architecture/configuration.md) |

The only things of Stripe the shop handles are two addresses the API hands it: the payment page (`checkout.url`) and the receipt (`payment.receiptUrl`).

## Data and API

| When | Call | Answer used for |
| --- | --- | --- |
| "Buy now" | `POST /v1/store/checkout`, `POST /v1/store/guest/checkout` | `checkout.url`; the order is cached for the order page |
| The order page opens after a return, or the order waits | `GET /v1/store/orders/{orderNumber}/payment` | `status`, `payment`, `documents` |
| The same for a guest | `GET /v1/store/guest/orders/{orderNumber}` with the token | The order, its payment and its documents in one answer; reads that start together share one request (`src/features/orders/order-access.ts`) |
| "Pay now" without an open page | `POST /v1/store/orders/{orderNumber}/pay`, `POST /v1/store/guest/orders/{orderNumber}/pay` | `url` |
| A page of the shop is rendered | `GET /v1/store/payment-methods`, by the server (`getPaymentWays` in `src/features/payments/data.ts`), kept 300 seconds (`REVALIDATE.payments`, tag `payments`) | `methods`: the marks and the sentences. On a failure: an empty list |

Errors: a failed read of the payment while "confirming" shows the error with a retry; the order itself stays on the page. `503 PAYMENTS_NOT_CONFIGURED` at the checkout shows "Checkout is not available right now" and switches "Buy now" off ([checkout](checkout.md)).

## In development: the mock

The mock API stands in for Stripe ([mock API](../development/mock-api.md)).

| What | How |
| --- | --- |
| The payment page | `checkout.url` points at the mock's own page, `/__mock/stripe/{orderNumber}`: "Mock payment page", with one link per way of paying that is switched on ("Pay by card", "Pay with Apple Pay", "Pay with PayPal", "Pay with Klarna", "Pay with Google Pay", "Pay with Link") and "Cancel". Nothing is charged |
| Card, Klarna | Settles the order at once and returns with `payment=success`; `payment.method` is `card` or `klarna` |
| Apple Pay, Google Pay, Link | As a card, with `payment.wallet` `apple_pay`, `google_pay` or `link` |
| PayPal | Returns with `payment=success` and settles four seconds later, when the payment is asked for: this plays "We are confirming your payment …" |
| Cancel, or a page that is no longer open | Returns with `payment=cancelled` |
| The way back | To `/account/orders/{orderNumber}` or, for a guest order, to `/guest/orders/{orderNumber}` with its token |
| `MOCK_STRIPE=off` | Set when the mock is started (`MOCK_STRIPE=off npm run dev:mock`): online payment counts as not set up. The checkout answers `503 PAYMENTS_NOT_CONFIGURED`, and an unpaid order has `canPayOnline: false` |
| `POST /__mock/stripe` | `{ "enabled": true }` or `false` switches the same while the mock runs; `POST /__mock/reset` goes back to what `MOCK_STRIPE` says |
| `POST /__mock/payment` | Settles, fails or expires the payment of an order, for the tests |
| `GET /v1/store/payment-methods` | The six ways of the shop, as in section 10.6 of the reference, until they are switched |
| `POST /__mock/payment-methods` | `{ "methods": ["card", "paypal"] }` is the whole list of what is switched on "at Stripe" (cards are always offered, as in the API); `{ "answering": false }` makes the call fail, `true` lets it answer again. `POST /__mock/reset` switches all five on |

## Behaviour

- **The outcome comes first.** It stands above everything else on the order page, and the payment panel moves to the top on small screens while something is to pay.
- **Screen reader.** "Pay {amount} now" is described by the line on the methods under it. A row of marks is a list named "Accepted payment methods"; each mark is a picture with the name of the way of paying in the language of the page, a card network with its own name.
- **No waiting screen in the shop.** Between "Buy now" and Stripe's page only the button changes.

## Not built

| Not in the shop | Note |
| --- | --- |
| A payment form in the shop (Stripe Elements, a card field, a PayPal button) | The payment is on Stripe's page |
| A choice of payment method in the shop | Made on Stripe's page |
| Saved cards, one-click payment | – |
| Paying on delivery, by invoice or by bank transfer | – |
| A countdown to the end of the payment page | `checkout.expiresAt` is not shown |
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
| `src/components/checkout/checkout-view.tsx` | "Buy now" and the hand-over to the payment page |
| `src/features/payments/payment-methods.ts` | The rules of the ways of paying: `paymentWaysOf` (the answer, cleaned), `paymentMarks`, `paymentList`, `paymentNames`, `paidWith` |
| `src/features/payments/data.ts` | `getPaymentWays`: the one place that reads `GET /v1/store/payment-methods` |
| `src/features/payments/payment-ways.tsx` | `PaymentWaysProvider`, `usePaymentWays`, `usePaymentList`: the list for the parts of a page that run in the browser |
| `src/components/catalogue/payment-marks.tsx` | `PaymentMarks`: the row of marks |
| `public/payment-marks/` | The seven official marks as SVG files ([icons-and-images.md](../design-system/icons-and-images.md#payment-marks)) |
| `mocks/payment-methods.ts` | The mock's ways of paying and their switch |
| `src/app/[locale]/(shop)/account/orders/[orderNumber]/page.tsx` | Reads `payment` and `pay` from the address for an account's order |
| `src/app/[locale]/(shop)/guest/orders/[orderNumber]/page.tsx` | The same for a guest order, with `token` |
| `mocks/payments.ts` | The mock's payment page, settlement and `MOCK_STRIPE` |

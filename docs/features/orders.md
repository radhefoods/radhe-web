# Orders

Where a customer follows what they ordered: the list of their orders, the page of one order with its progress, payment, bill and documents, the invoices page, and the page a guest opens with the link of an email. The API decides every status, amount and permission; the shop words and arranges them.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | 2026-10-16 (orders paid at the checkout); the guest's order page 2026-11-01; the boxes line 2026-11-20; the cancellation invoice 2026-12-17; the billing address 2026-12-25 |
| **Pages** | `/en/account/orders` · `/de/konto/bestellungen`, `/en/account/orders/RF-1084` · `/de/konto/bestellungen/RF-1084`, `/en/account/invoices` · `/de/konto/rechnungen`, `/en/guest/orders/RF-1084?token=…` · `/de/guest/orders/RF-1084?token=…` |
| **Code** | `src/components/account` (`order-list.tsx`, `order-detail.tsx`, `order-payment.tsx`, `order-bits.tsx`, `order-addresses.tsx`, `invoice-list.tsx`, `guest-order.tsx`), `src/features/orders`, `src/lib/orders` |
| **API** | [Orders and checkout](../api/endpoints.md#orders-and-checkout), [Payments](../api/endpoints.md#payments), [Invoices](../api/endpoints.md#invoices) |
| **State** | The API. TanStack Query entries `["orders", locale]`, `["order", number, locale]`, `["order-payment", number]`, `["order-documents", number]`, `["invoices"]` (a guest's with a `guest-` prefix); `sessionStorage` `rf.guest-order.v1:<number>`; `payment`, `pay` and `token` in the address bar |
| **Texts** | `orders`, `payment`, `documents`, `account`, `shipping`, `cart` (the bill rows) |
| **Tests** | `e2e/account.spec.ts`, `e2e/guest.spec.ts`, `src/features/orders/orders.test.ts`, `src/features/orders/payment-url.test.ts`, `src/lib/orders/guest-token.test.ts`, `src/components/account/order-addresses.test.tsx`, `mocks/orders.test.ts`, `src/i18n/messages.test.ts` (a text for every document and every reason of a credit note) |
| **Backend reference** | [reference/backend/store-api.md](../reference/backend/store-api.md) (sections 9 to 11, 20, and "Credit note reasons" in 13), [reference/backend/invoices.md](../reference/backend/invoices.md) (sections 1 and 2), [reference/backend/customer-accounts.md](../reference/backend/customer-accounts.md) (sections 2 and 5), [reference/backend/billing-address.md](../reference/backend/billing-address.md) (section 3: the two addresses of an order) |

Returns, problem reports and the review of an order are sections of the order page with documents of their own: [returns-and-reports.md](returns-and-reports.md), [reviews.md](reviews.md). The payment itself, with the way to Stripe and back, is in [payments.md](payments.md).

## What the customer sees

### The list

"Your orders": one row per order between hairlines, newest first, 25 at a time; "Show older orders" loads the next 25. A row (`OrderRow` in `src/components/account/order-bits.tsx`; owner, 2026-12-25: design A01, cards of glass until then) is one link, takes a faint ground under the pointer, and shows up to three small product pictures on white (two where the row has less than 26 rem of room, which is a phone, since 2027-01-02: the third left the date and the count a column of four words), "Order RF-1084", "Placed on 12 November 2026" (followed by the delivery method while the order is on its way), the status chips, "3 items" and the total, bold and as large as the text (`bill-total`). Without orders: "No orders yet" and "Browse the range".

| Room of the list | A row |
| --- | --- |
| Under 43.75 rem | The pictures, the number over its date and count, and the total in one line; the chips under them |
| From 43.75 rem | One line: pictures, number and date, the chips, the count, the total, an arrow |

The list is the container the row measures, so the latest orders of the overview, which stand in a column, keep the narrow shape on a wide screen.

### The page of an order

`OrderBody` in `src/components/account/order-detail.tsx`. The blocks stand on the page without boxes, each under a small bold headline (owner, 2026-12-25: design A01; panes of glass until then). Where the page's column is at least 53.75 rem wide they stand in two columns: on the left the progress, the items, the address, the returns, the problems and the review; on the right, staying in view under the header while the left column scrolls, the payment, the bill, the documents and "Cancel order". Narrower, they are one column in the order of the left column, with the bill, the documents and "Cancel order" last, and the payment first while the order waits for it.

| Block | Content |
| --- | --- |
| Head | The head of an account page ([account.md](account.md#the-head-of-a-page)): "All orders" (back), "Order RF-1084" with the status chips beside it, "Placed on …" |
| Outcome | One alert when the customer comes back from the payment page, when the last attempt failed, or when the API cancelled the order because a product sold out; "Your order is cancelled." after cancelling here |
| "Progress" | The timeline (below); "Track parcel" (opens the carrier's page in a new tab) when the order has `delivery.trackingUrl`; "Tracking number: …" when it has one |
| "Payment" | First in the right column; in one column the first block while the order waits for its payment |
| "Items" | Rows between hairlines. Per pack size: a small picture (44 px; a parcel on a white tile without one), name, size · quantity × unit price (the regular price struck through beside a reduced one), "2 of 3 delivered" when less arrived, "1 returned", and the line total (the final one once delivered). Nothing of a discount code stands on a row, neither the code nor its share of the row (`items[].discountAmount`, which the API still answers): the code is named once, in the bill (the owner, 2026-12-30; a pill with the code and that share stood after the price from 2026-12-26 until then; [the code on a row](../business-logic/cart-and-bill.md#the-rows-of-the-totals)). Under them "Corrections by Radhe" when the order has adjustments |
| "Bill" | The rows of `BillTotals` ([cart-and-bill.md](../business-logic/cart-and-bill.md)), among them "Discount {code}" · "Rabatt {code}" for an order with a discount code (since 2026-12-30; "Discount code {code}" until then); when the final total differs or there are adjustments, the final bill under "Final bill after delivery" with "Agreed at your order" and the first total below; the boxes line |
| "Shipping address" · "Lieferadresse" and "Billing address" · "Rechnungsadresse" | Side by side where the page's column is at least 30 rem wide, one under the other in a narrower one. The shipping address as ordered (`deliveryAddress`, with the phone number). The billing address (`billingAddress`) when the order has one of its own (`billingSameAsDelivery: false`); for an order with one address "Same as shipping address" · "Entspricht der Lieferadresse" stands in its place, and the address is not repeated. The same sentence shows for an order of an API that sends neither field (before 2026-12-25): such an order has one address. Under the two: "Your note: …" when the order has one, "You accepted our terms on …". Where the two addresses come from: Stripe's payment page asks for them since the checkout page went (2026-12-28; [Checkout](checkout.md#the-way-of-an-order)); until then the checkout page of the shop did |
| "Invoices and credit notes" (German: "Rechnungen und Korrekturen") | One row per document with its PDF, once the order has an invoice: the invoice, its credit notes, and the cancellation invoice of a paid order that was cancelled |
| "Legal texts of this order" | Under the addresses, after "You accepted our terms on …" ([below](#the-legal-texts-of-an-order)) |
| "Withdrawal from the contract" | For a signed-in customer, before "Problems" ([below](#withdrawing-from-the-contract)) |
| "Returns", "Problems", "Your review" | For a signed-in customer; see their documents |
| "Cancel order" | A button with a red outline while the API allows it |

While the order loads, three grey blocks stand in its place. When the API has no such order (`ORDER_NOT_FOUND`) the page says "This order is gone." with "An order that was not paid is removed once it is cancelled." and "All orders". Any other failure shows "We could not load this page." with "Try again" (network failures, `429` and `502` to `504` are retried twice first).

### The legal texts of an order

`OrderLegalTexts` in `src/components/account/order-withdrawal.tsx`, from `acceptedTerms` of the order (since 2026-12-27), on the page of an account's order and of a guest's:

| Line | Content |
| --- | --- |
| "Accepted at the checkout" | `acceptedTerms.documents`: the texts the customer accepted, each as a link named by its title alone ("Terms and Conditions", "Privacy Policy"). No number of a version is shown (owner, 2026-12-28: "Display only the document names") |
| "In force on the day of the order" | `acceptedTerms.applicable`: the versions of the other legal pages at that moment (the right of withdrawal, the imprint and the rest; since 2027-01-01 also the cookie policy, "Cookie Policy" · "Cookie-Richtlinie", which the API names for orders since 2026-12-31 and the shop left out until it had the type). Empty on an order of before 2026-12-26 and absent from an older API: the line is left out then |

Each link leads to the legal page with `?version=N`, the text as it was on the day of the purchase; the page says so when that is no longer the current version ([legal pages](legal-pages.md#a-text-published-in-the-admin-panel)). The names are the shop's short ones (`orders.legalTexts.names`).

**A page that was removed.** The shipping information and the refund policy were legal pages until 2027-01-01 ([legal pages](legal-pages.md#the-two-pages-that-were-removed-on-2027-01-01)). An order placed before may name `shipping` or `refund` in `acceptedTerms.applicable` (none does today: neither was ever published). Such an entry is shown by its name as plain text, "Shipping information" · "Versandinformationen" or "Refund policy" · "Rückerstattung", without a link: there is no page to show it. A type the shop has neither a page nor a name for is left out, and the page never fails on one (`isLegalType` in `src/lib/legal/pages.ts`; `src/components/account/order-documents-links.test.tsx`).

### Withdrawing from the contract

`OrderWithdrawal` in the same file, from `GET /v1/store/orders/{n}/withdrawals` (section 31 of the backend reference), for a signed-in customer; a guest uses the form of the footer, because the API's call needs the session of an account.

| State | What shows |
| --- | --- |
| The period runs, the order is delivered | "You can withdraw from this contract until 4 January 2027." (`period.endsOn`) and the outlined button "Withdraw from contract" · "Vertrag widerrufen" |
| The period runs, not delivered yet (`period.endsOn` is `null`) | "You can withdraw from this contract. The 14 days begin with the delivery." and the button |
| The period is over | "The withdrawal period ended on 4 January 2027. You can still declare a withdrawal: we check every declaration." and the button: it stays reachable, the shop decides whether a declaration holds |
| The button is pressed | A `Sheet`, the confirmation step: "Withdraw from the contract of order RF-1084", what the declaration means and that no reason is needed, the optional field "Goods you withdraw from" (empty: the whole order; at most 2,000 characters), and the second button "Withdraw from contract now" · "Vertrag jetzt widerrufen" beside "Not now" |
| The second button | `POST /v1/store/orders/{n}/withdrawals` with `confirm: true`, the goods when given, and the language of the page |
| `201` | The sheet closes; a green message takes the focus and is announced: "We received your withdrawal on 24 Dec 2026, 14:05. A confirmation is on its way to the email address of the order." The answer replaces the cached list |
| Any failure | Inside the sheet, announced at once: "Your withdrawal was not received." with "Nothing was stored. Please try again." and the sentence of the error; the goods typed stay |
| "Your declarations" | Under the button: every declaration of the order, newest first, with its status in words, what happens next, the dates and the shop's note (`WithdrawalDetails`, the display of [the status page](legal-pages.md#the-status-of-a-withdrawal)) |
| A declaration is `received` or `accepted`, or the order is cancelled | No button, as the API's document asks: nothing is left to declare. The declarations stay |
| The list cannot be read | A line with a link to the form of the footer, so that a withdrawal is always possible |

The dates are the API's (`period`, `returnDueOn`, `refundDueOn`); the page computes no period of its own.

### The timeline

Built in the browser by `buildTimeline` (`src/features/orders/orders.ts`) from the status, the payment and the three times the order carries; the API gives customers no history.

A step is done (a green tick), current (a halo, `aria-current="step"`), open (an empty ring) or a problem (red, with a cross). The marks are 22 px wide and stand on one thin line; the day of a step stands on a line of its own under its name.

| Step | Shown as | Line under it |
| --- | --- | --- |
| "Payment" | Done when paid or refunded; red when the last attempt failed; current while the order waits | "Paid." · "The last attempt did not go through." · "Pay now to confirm your order." · "Not paid." on a cancelled order |
| "Order confirmed" | With the day of the payment | "We have your order and get it ready soon." while current |
| "Being prepared" | – | "We are getting your order ready." while current |
| "On its way" | With the day of dispatch | The delivery method, once reached |
| "Delivered" | With the day of delivery | "Estimated delivery: …" with `delivery.estimate` of the settings, while not reached |
| "Everything returned" | Only for the status `returned` | – |
| "Cancelled" | Red; replaces every step after "Payment" | "A product sold out before the payment was captured. Nothing was charged." · "No payment arrived. Nothing was charged." · else who cancelled |

Example: status `dispatched`, payment `paid` on 12 November, dispatched on 13 November with DHL.

```
Payment          done      · 12 November 2026   "Paid."
Order confirmed  done      · 12 November 2026
Being prepared   done
On its way       current   · 13 November 2026   "Parcel with DHL"
Delivered        open                           "Estimated delivery: …"
```

### Paying an unpaid order

While the status is `pending_payment` the "Payment" panel shows "Amount" with the sum, a sentence that the order waits for its payment, the button "Pay €23.45 now" and under it the ways of paying the API names now ("By credit or debit card, Apple Pay, Klarna, Google Pay, PayPal or Link, securely through Stripe."; "Securely through Stripe." while it names none, see [payments.md](payments.md#the-sentences)). The button opens the order's open payment page, or asks the API for one. Without online payment (`payment.canPayOnline` false) the panel says "Online payment is not available at the moment. Please try again later." A link with `?pay=1` (the payment-failed email) opens the payment page at once. The alerts after the way back from Stripe are in [payments.md](payments.md).

A paid order shows "Paid on …" with what it was paid with: the wallet when the card came from one ("Apple Pay", "Google Pay", "Link"), else "Card", "PayPal" or "Klarna", and a way of paying the shop has no word for as the API wrote it ([payments.md](payments.md#what-an-order-was-paid-with)), "Credited: …" and "Refunded: …" when there are such amounts, and "Invoice …" (jumps to the documents). The receipt of Stripe is not linked (owner, 2026-12-28): the API still sends `payment.receiptUrl`, the page does not show it, and Radhe's own invoices stay as they are. A cancelled order that cost nothing says "Nothing was charged for this order."

### Cancelling

"Cancel order" opens a sheet "Cancel order RF-1084". Its introduction depends on the payment: "This order is not paid yet. If you cancel it, nothing is charged; your cart is still there for a new order." or "A placed order cannot be changed. You can cancel it here and order again; Radhe refunds what you paid and tells you by email." Then "Why do you cancel?" with five reasons ("I changed my mind", "I ordered by mistake", "I chose the wrong products", "The delivery is too late for me", "Another reason"), an optional text, "Cancel the order now" and "Keep the order".

### Invoices

"Invoices and credit notes" lists every document of the customer, newest first, 25 at a time ("Show older documents"). A row (`DocumentRow`): "Invoice" or "Credit note" with its number, "Issued on …", for a credit note "for invoice …" and "Return" or "Correction", a link to the order, the amount (a credit note with a minus) and the button "PDF". Without documents: "You have no invoices yet. An invoice is issued with every paid order."

### How a document is named

A row is named as the PDF behind its button is named (backend [invoices](../reference/backend/invoices.md), section 2), so that the list and the file agree. The API sends `type` and, on a credit note, `creditReason`; the shop words them and decides nothing else.

| `type` | `creditReason` | English | German | Reason in the second line |
| --- | --- | --- | --- | --- |
| `invoice` | `null` | "Invoice INV-2026-000184" | "Rechnung INV-2026-000184" | none |
| `credit_note` | `return` | "Credit note CN-2026-000007" | "Rechnungskorrektur CN-2026-000007" | "Return" · "Rücksendung" |
| `credit_note` | `adjustment` | "Credit note CN-…" | "Rechnungskorrektur CN-…" | "Correction" · "Korrektur" |
| `credit_note` | `cancellation` | "Cancellation invoice CN-…" | "Stornorechnung CN-…" | "Cancellation" · "Stornierung" |

- **The cancellation invoice** (since 2026-12-17) is the credit note the API issues when a paid order is cancelled: it takes back all that was left of the invoice. It reads, for example, "Stornorechnung CN-2026-000007", and under it "Ausgestellt am 17. Dezember 2026 · zu Rechnung INV-2026-000125 · Stornierung", with the amount as a minus ("-9,48 €"). It shows in the list of the account, on the order and on a guest's order page. An order that was never paid has no invoice and gets none.
- **"Rechnungskorrektur"** replaced "Gutschrift" in German on 2026-12-17, with the title "Rechnungen und Korrekturen" (before: "Rechnungen und Gutschriften"), because the PDF of the API reads so since that day. The English texts did not change.
- `payment.creditedAmount` of a cancelled paid order holds the cancelled amount; the payment block prints it in the line it always had ("Credited: …").

### A guest's order

`/guest/orders/RF-1084?token=…` is where the emails about a guest order and the way back from Stripe lead. The address is the same in both languages, is not indexed and sends no referrer. The page is the order page outside the account frame: "Back to the shop" in place of "All orders", no returns, problems or review, and at the foot "All your orders in one place" with "Create an account".

Without a usable token, or when the API refuses it (`ORDER_TOKEN_INVALID`, `VALIDATION_FAILED`), the page says "This link is not valid." with "Open the link from our email about this order again: it carries the key that opens the order." For `ORDER_NOT_FOUND` it says "This order no longer exists." with "An order that was not paid is removed once it is given up."

## Rules

### Statuses

| Order `status` | English wording | Chip | Payment `paymentStatus` | English wording | Chip |
| --- | --- | --- | --- | --- | --- |
| `pending_payment` | Waiting for payment | `wheat` | `pending` | Not paid yet | `wheat` |
| `confirmed` | Confirmed | `leaf` | `authorized` | Payment being confirmed | `wheat` |
| `processing` | Being prepared | `leaf` | `paid` | Paid | `green` |
| `dispatched` | On its way | `forest` | `failed` | Payment failed | `red` |
| `delivered` | Delivered | `green` | `refunded` | Refunded | `mute` |
| `returned` | Returned | `mute` | | | |
| `cancelled` | Cancelled | `mute` | | | |

The chip tones are set in `ORDER_STATUS_TONE` and `PAYMENT_STATUS_TONE`; `mute` is grey. Delivery methods: `radhe_delivery` "Delivered by Radhe", `dhl` "Parcel with DHL", `hermes` "Parcel with Hermes".

| Case | What happens | Decided by |
| --- | --- | --- |
| The payment chip beside the status chip | Not while `pending_payment`; on a cancelled order only for `paid` and `refunded`; otherwise always (`showsPaymentChip`) | The browser |
| Whether "Cancel order" is offered | `order.canCancel`, and the order not cancelled meanwhile | The API |
| Which introduction the sheet shows | The paid one when `payment.paidAmount` is above zero | The browser |
| After cancelling an unpaid order of an account | The customer lands on the list (the API hides the order) | The browser |
| After cancelling a paid order, or any guest order | The page stays, with the cancelled order and "Your order is cancelled." | The browser |
| After cancelling a paid order | The documents and the order are read again, so that the cancellation invoice and "Credited: …" show without a reload | The browser asks; the API issues the document |
| Which bill is shown | The final totals when `finalTotals.total` differs from `totals.total` or adjustments exist | The browser; the amounts are the API's |
| Whether "Pay now" is offered | Status `pending_payment`; the button only with `payment.canPayOnline` | The API |
| Where "Pay now" may lead | Only `https`, or `http` on the local machine (`isSafePaymentUrl`) | The browser |
| Which token opens a guest order | The one in the address when it is 8 to 256 letters, digits, `_` or `-`; else the one this tab kept | The browser; the API checks it |

For an order placed with delivery by the box (`order.shipping`, with at least one box) one line stands under the bill: "Delivery: {count} boxes, {weight} — " followed by "free with code {code}" (free by a code), "free" (no box paid), "{paid} × {perBox}" (no box free) or "{free} free, {paid} × {perBox}". Every figure is the order's own; see [shipping.md](shipping.md).

## Data and API

```
list         GET  /v1/store/orders?limit=25&cursor=…          read again at every visit
order        GET  /v1/store/orders/{n}                        read again at every visit
             GET  /v1/store/orders/{n}/payment                while waiting, or back from the payment page
             GET  /v1/store/invoices?orderNumber={n}&limit=100   once the order has an invoice
             GET  /v1/store/orders/{n}/returns | /issues | /review   once delivered
             GET  /v1/store/orders/{n}/withdrawals            for a signed-in customer
withdraw     POST /v1/store/orders/{n}/withdrawals            { confirm: true, items?, locale } -> 201
pay          POST /v1/store/orders/{n}/pay                    -> the address of the payment page
cancel       POST /v1/store/orders/{n}/cancel                 { reason, text? }
invoices     GET  /v1/store/invoices?limit=25&cursor=…
PDF          GET  /v1/store/invoices/{number}/pdf             with the session
guest        GET  /v1/store/guest/orders/{n}?token=…          order, payment and documents in one answer
             POST /v1/store/guest/orders/{n}/pay?token=… | /cancel?token=…
             GET  /v1/store/guest/orders/{n}/invoices/{number}/pdf?token=…
```

- `orderCalls` in `src/features/orders/order-access.ts` gives the page the same six calls for an account and for a guest; a guest's three reads share one request.
- The token travels in the query, never in a header. It is kept per order in `sessionStorage` when the page opens (and by the page after the payment of a guest's order), and forgotten when the API refuses it.
- A PDF is fetched by the browser with the session, turned into a file and saved as `<number>.pdf`; a failure shows under the row.
- When the payment call answers a status other than the order's, the order, the list and the documents are read again. Cancelling invalidates the list, the payment and the account's overview. Cancelling a paid order also invalidates its documents and the order itself: the API issues the cancellation invoice in a step after the cancellation, and the answer of the cancel call carries `payment.creditedAmount` from before it (read in the backend's code, `orders.service.ts`; the mock answers the same way). An order given up unpaid is not read again: the API hides it, and the page would lose it.
- A guest who comes back with `?payment=success` to a paid order has the browser's cart emptied.
- The server reads only `delivery.estimate` from the settings; everything else is read in the browser.

## Behaviour

- The cancel form is a `Sheet`: from the bottom on phones, from the right on larger screens ([design-system/components.md](../design-system/components.md)).
- The two columns of the order page fold into one where the page's column is narrower than 53.75 rem (a container query on the account's column, so the sidebar's width counts: up to a window of some 1175 px).
- The guest's order page has no frame around it; it gives its content the same measuring column, so the same two columns appear there.

## Not built

- Ordering the same again, and changing an order after it was placed.
- Tracking inside the shop: the page links to the carrier.
- A history of status changes with their times: the API gives customers none.
- Searching or filtering the orders; reading an invoice in the page (documents are downloaded).
- The coins an order earned: the coins page lists them ([rewards.md](rewards.md)).

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/account/orders/page.tsx`, `src/app/[locale]/(shop)/account/invoices/page.tsx` | The list page and the invoices page |
| `src/app/[locale]/(shop)/account/orders/[orderNumber]/page.tsx` | The order page: reads `payment`, `pay` and the delivery estimate |
| `src/app/[locale]/(shop)/guest/orders/[orderNumber]/page.tsx` | The guest's order page: also reads `token` |
| `src/components/account/order-list.tsx` | `useOrders`, the list, the empty state |
| `src/components/account/order-detail.tsx` | The order page: timeline, items, bill, address, documents, cancelling |
| `src/components/account/order-payment.tsx` | The payment block, the outcome alerts, "Pay now" |
| `src/components/account/order-bits.tsx` | Status chips, the row of an order (`OrderRow`), a document row with its download |
| `src/components/account/order-addresses.tsx` | The address block (`AddressBlock`) and the two addresses of an order, "Shipping address" and "Billing address" (`OrderAddresses`) |
| `src/components/account/invoice-list.tsx` | The invoices page |
| `src/components/account/guest-order.tsx` | The guest's page: the token, its states |
| `src/features/orders/orders.ts` | Cache keys, chip colours, `showsPaymentChip`, `buildTimeline` |
| `src/features/orders/order-access.ts` | The calls of the order page by access (account or guest) |
| `src/features/orders/payment-url.ts` | `isSafePaymentUrl` |
| `src/lib/orders/guest-token.ts` | Keeping, reading and forgetting a guest's token |

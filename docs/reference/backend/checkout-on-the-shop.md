# Checkout on the page of the shop

The checkout on one page of the website (`/checkout`), with no page at Stripe: the customer gives email, delivery address, billing address and phone number in the form of the shop, sees the delivery and the bill, and pays in the same page, in payment fields and wallet buttons that Stripe draws inside it (Stripe Elements with a Checkout Session). Stripe still takes the payment, checks it with the bank and refunds it. The order is made **after** the bank approved the payment, of the bill the page showed.

| | |
| --- | --- |
| **Status** | Implemented in the API (2026-12-30). The checkout on Stripe's page works beside it, unchanged, until the website has switched |
| **Since** | 2026-12-30 |
| **Code** | `src/modules/payments/hosted-checkout.service.ts` (`start` with `ui: "elements"`, `saveForm`, `formOf`), `hosted-checkout-rules.ts` (`stripeContactOf`, `isFormAddress`), `hosted-checkout.controller.ts`, `stripe-live.gateway.ts` (`wayBackOf`, `collectOf`) |
| **Collection** | `hostedCheckouts` (the same record as a checkout on Stripe's page, with `ui: "elements"`) |
| **Permissions** | None: these are routes of the shop |
| **Admin panel** | Nothing to build: an order of this checkout is an order like every other |
| **Retail website** | To build: the checkout page ([prompt](../integration/prompts/retail-website-checkout-on-the-shop.md)) |
| **Tests** | `test/shop-checkout.e2e-spec.ts`, `src/modules/payments/hosted-checkout-rules.spec.ts`, `src/modules/payments/stripe-live.gateway.spec.ts` |

Related: [checkout on Stripe's page](stripe-checkout.md) (the same checkout with Stripe's page as its front: the order after the payment, whose order it is, a payment the shop cannot accept, the job), [cart and checkout](cart-and-checkout.md) (the bill), [payments and refunds](payments-and-refunds.md) (settling, the webhook, the ways of paying), [billing address](billing-address.md), [Stripe setup](../setup/stripe.md#13-the-checkout-on-the-page-of-the-shop).

## 1. How it goes

1. **The page opens.** The website shows the bill of the cart (`GET /v1/store/cart`, or `POST /v1/store/cart/preview` for a visitor) and sends `POST /v1/store/checkout/sessions` (signed in) or `POST /v1/store/guest/checkout/sessions` (visitor) with `ui: "elements"` and the total the customer sees. The API prices the cart again, checks that it can be ordered, makes a Checkout Session at Stripe that has no page, and answers its `clientSecret`. **No order exists, and nothing is held back.**
2. **Stripe's part of the page.** With the `clientSecret`, Stripe.js draws two things into the page of the shop: the row of wallet buttons (Express Checkout Element) and the payment fields (Payment Element). Everything else on the page is the shop's own.
3. **The form.** The customer fills in the form of the shop. The website sends it to `PUT /v1/store/checkout/sessions/{checkoutId}/form`, gets it back in the shape Stripe.js takes it, and hands those values to Stripe.js.
4. **The click.** The customer clicks the button of the shop that places the order. The website sends the form once more (step 3), then asks Stripe.js to confirm the payment. The bank approves the amount; nothing is captured yet.
5. **The order.** Stripe tells the API (`checkout.session.completed`, the same webhook as before). The API makes the order of the bill it kept, with the fields of the form, and settles it the way every order is settled: the stock is taken, the money captured, the invoice issued, the cart emptied, the code used, the coins spent, the confirmation sent.
6. **The confirmation.** The website shows `<shop>/<language>/checkout/complete?checkout=<id>&token=<token>`, the page that exists for the checkout on Stripe's page, which asks `GET /v1/store/checkout/sessions/{id}?token=…`. A way of paying that leaves the website (PayPal, Klarna, the bank's own check of a card) comes back to that address by itself.

## 2. The same checkout with another front

Everything behind the page is the checkout of [Stripe's page](stripe-checkout.md), and that document holds for it:

| | On Stripe's page | On the page of the shop |
| --- | --- | --- |
| Start call | `ui` left out, or `"hosted"` | `ui: "elements"` |
| What the answer leads on with | `url`: the page at Stripe | `clientSecret` (and `publishableKey`): Stripe's fields inside the page of the shop |
| Email, name, addresses, phone number | Asked by Stripe: one field for the name, one line for street and house number | Asked by the form of the shop, field by field, and kept so on the order |
| Discount code | A field of Stripe's, for the codes Stripe can check, when the cart has no code and no coins | The field of the shop, for every code (`codeField` is always `false`) |
| Marketing emails | A list to choose from, while the consent sentence fits an entry of it (not since 2027-01-02: [Stripe's page](stripe-checkout.md), section 3) | A box of the shop, sent with the form |
| The words above the button, the label of the button | Stripe's button, a sentence of the shop beside it | All the shop's own |
| The look | The name, picture and colours sent to Stripe | The website's own; nothing of it is sent to Stripe |
| The customer at Stripe (`stripeCustomerId`) | Made and updated, to start Stripe's page with | Not used: the form starts with what the account has |
| **The same in both** | The bill and its checks; no order before the payment; one open checkout per cart; the webhook; who the order belongs to; a payment the shop cannot accept and its email; the status route and the page the customer comes back to; the job; the record and its 30 days | |

## 3. Starting

`POST /v1/store/checkout/sessions` and `POST /v1/store/guest/checkout/sessions` as in [checkout on Stripe's page, section 2](stripe-checkout.md#2-starting-a-checkout), with one field more:

| Field | What it is |
| --- | --- |
| `ui` | `"elements"`: the checkout happens on the page of the shop. Left out or `"hosted"`: on Stripe's page, as before |

`note` and `marketingOptIn` of the start call may be left out: the page sends them with the form (section 4). The answer `{ created, checkout }` has three fields more than before, in both kinds of checkout:

| Field | On the page of the shop | On Stripe's page |
| --- | --- | --- |
| `ui` | `"elements"` | `"hosted"` |
| `clientSecret` | What Stripe.js opens the session with, while the checkout can be paid; `null` once it was paid or closed | `null` |
| `publishableKey` | The publishable key of the Stripe account of the server (`STRIPE_PUBLISHABLE_KEY`), which is no secret; `null` when the server does not have it | `null` |
| `url` | `null` | The page at Stripe |
| `codeField` | `false` | As before |

- **The same key answers the same session** while it is open (`200`, `created: false`, the same `clientSecret`): a page that is loaded again goes on where it was. The website keeps the `Idempotency-Key` of the attempt as it does today.
- **A cart that changed is a new checkout.** A discount code or coins applied, a quantity changed, an item removed: the bill is another, so the website starts again with a new key and the new total. The API closes the session of before at Stripe (`replaced`), and the website opens Stripe's fields again with the new `clientSecret`. The form is sent again for the new checkout.
- **The email of an account is fixed.** For a signed-in customer the session is made with the email of the account, which Stripe does not let change, as on Stripe's page. The same holds for a visitor who confirmed an address for a discount code.
- The refusals are those of the start call of Stripe's page.

## 4. The form

`PUT /v1/store/checkout/sessions/{checkoutId}/form?token=…`, with or without a session; 60 calls a minute. The website sends the whole form whenever it changed (when the customer leaves the last field, or with a short delay) and once more before the payment is confirmed. The order is made of what was sent last.

| Field | Required | What it is |
| --- | --- | --- |
| `email` | A visitor: yes | Where the order emails go. Not looked at for a signed-in customer (the order has the email of the account) and for a visitor who confirmed an address for a code |
| `address` | yes | The delivery address: `firstName`, `lastName`, `company` (optional), `street`, `houseNumber`, `additionalLine` (optional), `postalCode`, `city`, `countryCode` (optional, `DE`), `phone` (optional, international format). The rules of a saved address ([customer accounts](customer-accounts.md)) |
| `billingAddress` | no | Who the invoice is made out to, when that is not the delivery address: the same fields without `phone`. Left out or `null` while "Billing address is the same as shipping address" is ticked ([billing address](billing-address.md)) |
| `marketingOptIn` | no | The box for marketing emails of the page as it stands now: `true` or `false`. Left out: as it was sent before. The words of the box are `marketingConsent` of `GET /v1/store/settings` |
| `note` | no | The note for Radhe Foods as it stands now, up to 500 characters; `null` or an empty text takes it off. Left out: as it was sent before |

The address layout the owner asked for is the website's to draw, with these fields: first name and last name in one row, street and house number in one row, postal code and city in one row, then country and phone number.

**The answer** is `{ checkout, stripe }`. `checkout` is the checkout as the status route answers it. `stripe` is the form in the shape Stripe.js takes it:

```json
{
  "checkout": { "checkoutId": "6790a1b2c3d4e5f6a7b8c9d0", "ui": "elements", "status": "open", "…": "…" },
  "stripe": {
    "email": "anna@example.com",
    "shipping": {
      "name": "Anna Maria van der Berg",
      "address": { "line1": "Am Alten Markt 12 a", "line2": "3. OG", "city": "Frankfurt am Main", "postal_code": "60313", "country": "DE" }
    },
    "billing": {
      "name": "Berta Berg",
      "address": { "line1": "Kaiserstraße 5", "line2": null, "city": "Frankfurt am Main", "postal_code": "60311", "country": "DE" }
    }
  }
}
```

**The website hands exactly these values to Stripe.js** (`updateEmail`, `updateShippingAddress`, `updateBillingAddress`; section 5) and nothing it composed itself. Stripe keeps one name and one street line; the API keeps the fields. When the payment arrives, the API knows the form again by this name and this address (section 6).

**What is said here, before any payment:**

| Refusal | When |
| --- | --- |
| `400 VALIDATION_FAILED` | A field is not valid, or a visitor sent no `email` (`details[]` names each `field` with its `problems`) |
| `403 CUSTOMER_BLOCKED` | The account, or the email address of the visitor, cannot place orders |
| `409 DELIVERY_COUNTRY_NOT_SERVED` | The shop does not deliver to the country of the address |
| `409 CHECKOUT_NOT_OPEN` | The checkout was paid, closed, replaced by a newer one, or is one of Stripe's page. `details.status` says which; the website starts again or shows the confirmation |
| `404 CHECKOUT_NOT_FOUND` | An unknown checkout or a wrong token |

A form that was refused changes nothing: the form sent before stays.

## 5. What the website does with Stripe.js

The exact names are Stripe's and change with its releases; the [prompt for the website](../integration/prompts/retail-website-checkout-on-the-shop.md) has the steps, and Stripe's guide is "Elements with Checkout Sessions API" ([docs.stripe.com/payments/checkout/custom-components](https://docs.stripe.com/payments/checkout/custom-components?ui=elements), read on 2026-12-30). What the API relies on:

| The website | Why |
| --- | --- |
| Loads Stripe.js from Stripe (`js.stripe.com`), of the release that fits the API version of the server (section 11) | Stripe asks that the two are of the same release |
| Opens the session with `clientSecret` and the publishable key | Nothing else of the session is needed in the browser |
| Draws the Express Checkout Element and the Payment Element | The only parts of the page that are Stripe's. Card numbers never touch the website or the API |
| Tells Stripe.js to ask for no billing details of its own in the Payment Element | The form of the shop asks for them; asked twice, the two could differ |
| Hands `stripe.email`, `stripe.shipping` and `stripe.billing` of the form answer to Stripe.js after every form call | The session needs an email, a delivery address and a billing address before it can be confirmed, and the API knows the form again by them |
| Compares the total Stripe.js reports with `totals.total` of the bill before confirming | Both come from the same bill; a difference means the page is out of date, and the website starts again |
| Confirms with the button of the shop, after the last form call succeeded | The order is made of the form the API has |
| Shows `/checkout/complete` when Stripe.js says the payment is confirmed | The status route makes the order when the webhook has not arrived yet |

## 6. The order

What the order is made of:

| Part of the order | From |
| --- | --- |
| Lines, prices, VAT, delivery fee, discount code, coins | The bill kept when the checkout started, as on Stripe's page |
| Delivery address, with first and last name, street and house number, company, phone number | **The form**, field by field, when the customer paid with it |
| Billing address | **The form**: `billingAddress` when one was sent, else the delivery address |
| Email | The account of a signed-in customer; else what Stripe has, which is the address of the form |
| Note, marketing emails | The form (or the start call, when the form sent none) |
| Consent | The versions of the legal texts in force when the checkout started; `acceptedAt` is the moment the payment was approved |

**A payment with a wallet button is another case.** Apple Pay, Google Pay and Link bring their own email, name, delivery address and billing address, and Stripe uses those for the payment, not what the form holds (Stripe's documentation of the Express Checkout Element, read on 2026-12-30). The customer confirmed that address in the wallet, so the order goes there:

- The API compares the delivery address of the paid session with the form (`isFormAddress`: name, street line, second line, postal code, city and country, without regard to capitals and spaces). **The same: the fields of the form.** **Another, or no form at all: what Stripe has**, divided as on Stripe's page (the last word of the name is the last name; a number at the end of the street line is the house number; [checkout on Stripe's page, section 5](stripe-checkout.md#5-the-order)).
- With a wallet the phone number is the one the wallet gave, when it gave one; the billing address is the one of the wallet.
- A wallet address in a country the shop does not deliver to cannot be refused before the payment: the approval is let go of, nothing is charged, and the customer gets the email `checkout_not_accepted` (`address_unusable`), as on Stripe's page. The session allows only the countries of `shippingRules.countries`, so a wallet normally offers no other.

**The record lets go of the form** once the checkout ended (completed or failed): the order has the name and the address from then on.

## 7. The ways of paying and the buttons at the top

- **Which ways are offered is decided at Stripe**, as for every payment: the ways switched on in the payment method settings of the account that fit the order, less the ones the shop does not name (`excluded_payment_method_types`; [payments and refunds](payments-and-refunds.md#the-ways-of-paying)). The Payment Element lists them: card, Klarna, PayPal, and Apple Pay or Google Pay where the device has one. `GET /v1/store/payment-methods` still says which ways the shop names.
- **The buttons at the top** (the owner's wish: Apple Pay, Klarna, Link) are the Express Checkout Element. Which buttons it may show and in which order is an option the website gives it; a button appears only where the device, the browser and the customer can use it (Apple Pay in Safari and on Apple devices; Klarna and Link not in Firefox). On Stripe's page the shop could not arrange them; here it can.
- **Apple Pay and Google Pay need the domain of the website registered at Stripe** (payment method domains), in the test account and in the live account ([Stripe setup](../setup/stripe.md#13-the-checkout-on-the-page-of-the-shop)).
- **Every way is approved first and captured afterwards**, as before (`capture_method: manual`), and reports through the same events.

## 8. The delivery

The shop has one way of delivering, which customers never choose ([shipping](shipping/README.md)). The page shows it as the one delivery method, already chosen: its fee is `totals.deliveryFee` of the bill (`delivery.freeFrom` and `delivery.missingForFree` say when it is free), and how long it takes is `delivery.estimate` of `GET /v1/store/settings`. The session at Stripe has the same fee as its one shipping option, which a wallet shows in its own sheet. An address does not change the fee: the shop delivers in Germany at one price.

## 9. What the page says and asks, in the shop's own words

- **Discount code and coins**: the field and the coins of the checkout page as the website had them (`PUT` and `DELETE /v1/store/checkout/discount`, `/v1/store/checkout/rewards`; a visitor sends `discountCode` with the preview and the start call). Every code works, with every rule: Stripe checks none.
- **The notice of the legal texts** stands above the button, in the owner's words of 2026-12-29 ([checkout on Stripe's page, section 3](stripe-checkout.md#3-what-stripes-page-asks-for)), with links to the terms, the privacy policy and the withdrawal instruction. No box is ticked. The order records the versions in force when the checkout started.
- **The button that places the order is the shop's own**, and can say what German law asks for (§ 312j BGB): "Zahlungspflichtig bestellen" / "Order with obligation to pay". This was the open legal point of Stripe's page, whose button could not be labelled. **The wallet buttons keep the labels of their wallets**; whether a wallet button may place the order directly is a question for the legal adviser, with the one below.
- **Marketing emails**: a real tick box, optional and never ticked for the customer, with the words of `marketingConsent`. Sent with the form. The address of the order, or the account, is subscribed when the order is paid, with the proof of the words and the place `checkout` ([newsletter](newsletter.md)).
- **The summary before the order** (products, prices, delivery, total, VAT) is the bill of the API, drawn by the website.

## 10. After the payment

The status route and its answers are those of Stripe's page ([section 7 there](stripe-checkout.md#7-asking-how-a-checkout-stands)): `open`, `processing`, `completed` with the order, `failed` with `failure.reason` (nothing was charged), `expired`, `replaced`. `clientSecret` is in the answer while the checkout is `open`, so a customer who comes back from PayPal or Klarna without having paid finds the page as it was. The order is made by whoever comes first: the webhook, the status route, or the job.

## 11. Setup

In [Stripe setup, section 13](../setup/stripe.md#13-the-checkout-on-the-page-of-the-shop): the publishable key (`STRIPE_PUBLISHABLE_KEY`), the domain of the website for the wallets, and the release of Stripe.js that fits the server. The secret key, its rights and the webhook are the ones in use; the session is made with the API version the Stripe library of the server is built for (`2026-08-26.dahlia` with `stripe` 22.6), where this kind of session is called `ui_mode: "elements"`. Nothing new in the database: `ui`, `clientSecret` and `form` are fields of `hostedCheckouts`.

## 12. API

The two start routes (with `ui: "elements"`) and the status route are the ones of [Stripe's page](stripe-checkout.md#12-api). The route of this front alone:

<!-- docs:routes /v1/store/checkout/sessions/:checkoutId/form -->

| Method | Path | Access | What it does |
| --- | --- | --- | --- |
| PUT | `/v1/store/checkout/sessions/{checkoutId}/form` | Public | Send the form of the checkout page of the shop: who orders and where the goods go |

<!-- docs:end -->

## 13. The record

`hostedCheckouts`, as for Stripe's page ([section 13 there](stripe-checkout.md#13-the-record)), with: `ui` (`hosted` or `elements`; a record of before 2026-12-30 has none and is one of Stripe's page), `clientSecret` (while the checkout is open), and `form` (the email of a visitor, `address`, `billingAddress`, `savedAt`). `url` is absent. `form` and `clientSecret` are taken off when the checkout ends; the record is deleted 30 days after it was made, and with the account when the account is closed.

## 14. What is not there

- **A waiting order paid again.** An order whose payment failed after the approval (`payment_failed`) is paid from its page with `POST /v1/store/orders/{orderNumber}/pay`, which still answers a page at Stripe. It is rare; it is not part of the checkout page.
- **Cards saved for the next order.** The session has no customer at Stripe; Link is the way to pay with saved details.
- **A phone number asked by Stripe.** It is a field of the form; an order can have none.
- **A delivery fee or a bill that changes inside an open session.** A cart that changed is a new checkout (section 3).
- **A discount code typed into a field of Stripe's.** The field of the shop takes every code.
- **Stripe Tax.** The VAT is the shop's own arithmetic, as before.

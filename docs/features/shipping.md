# Shipping

How the shop shows what delivery costs. The API knows two ways of pricing it: a flat fee per order that falls away from a value of goods, and delivery by the box, where every box has a fee and the value of the goods frees one box after the other. The shop shows whichever the bill carries. **Every weight, every count of boxes, every fee and every missing amount is the API's**; the shop picks the sentence that fits, formats the figures and draws the bars.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | The flat fee with its hint: October 2026 (phase 3 of the first build). Delivery by the box: 2026-11-20. The boxes as pills inside the summary: 2026-11-30 |
| **Pages** | `/en/cart` · `/de/warenkorb`, the order pages, and the delivery promises in the header, on the home page and on the product page |
| **Code** | `src/features/cart/shipping.ts`, `src/components/cart/box-shipping.tsx`, `src/components/cart/bill-summary.tsx`, `src/components/cart/free-delivery-progress.tsx`, `src/features/catalogue/delivery-promise.ts`, `src/lib/format/weight.ts` |
| **API** | [Cart](../api/endpoints.md#cart), [Settings and legal texts](../api/endpoints.md#settings-and-legal-texts) |
| **State** | None of its own: `shipping` and `delivery` of the bill, `shipping` and `deliveryFee` of the settings. The note on a lost free box is kept in the cart page |
| **Texts** | `shipping`; `cart` (`freeMissing`, `freeReached`, `freeFromLabel`, `delivery`, `deliveryFree`, `issue.too_heavy`); `home` (`trustFree`, `card.perBox`); `product.info`; `orders.boxes` |
| **Tests** | `e2e/shipping.spec.ts`, `e2e/checkout.spec.ts` (both rewritten on 2026-12-28 for the checkout on Stripe's page, not run since), `src/features/cart/shipping.test.ts`, `src/i18n/shipping-messages.test.ts`, `src/lib/format/weight.test.ts`, `mocks/shipping.test.ts` |
| **Backend reference** | [reference/backend/box-based-shipping-web-integration.md](../reference/backend/box-based-shipping-web-integration.md), [reference/backend/box-based-shipping.md](../reference/backend/box-based-shipping.md) |

## What the customer sees

### Which of the two

| The bill | The cart shows |
| --- | --- |
| `shipping` is `null` or absent | The flat fee: the hint on free delivery in the cart's summary and in the panel of the header's cart, and the row "Delivery" |
| `shipping` is set, with at least one box | The boxes as pills under the button of the summary, the row "Delivery" with a line under it, and no hint |
| `shipping` is set, `requiredBoxes` is 0 | The row "Delivery" alone |

The bill decides, not the settings. `shipping.boxBased` of the settings is read for two things only: the delivery promises (below), and whether the placeholder of a loading page holds room for the boxes.

### The flat fee: the hint on free delivery

`FreeDeliveryProgress` (`src/components/cart/free-delivery-progress.tsx`) opens the cart's summary. It shows nothing while the shop has no free tier (`delivery.freeFrom` or `delivery.missingForFree` is `null`).

| `delivery.missingForFree` | Sentence | Bar |
| --- | --- | --- |
| Above 0 | "Add **{amount}** more for free delivery", the amount being `missingForFree` | Part of the way; under its ends the value of the goods and "Free delivery from {amount}" |
| 0 | "Delivery is free for this order" | Full, also when a code and not the goods reached it |

### Delivery by the box: the pills

`BoxShipping` (`src/components/cart/box-shipping.tsx`) stands inside the summary of the cart page, under the way to the payment page ("Continue to payment", or a visitor's two choices). It has no card of its own. Until the checkout page went (built 2026-12-28, not released) it stood there too, under "Buy now". A screen reader finds it as the region "Your box" or "Your boxes". Its parts, in order:

1. **The pills**: one per box of `boxes`.
2. **"… and {count} more"**, when `requiredBoxes` is larger than the list. The API lists the first 50 boxes.
3. **One sentence**: the room in the box the next goods go into, and what is missing for the next free box.
4. **A thin meter** towards the next free box, only while there is something to unlock.

**A pill.**

| Part | Content | From |
| --- | --- | --- |
| Its place | "Your box" when the order needs one box; "1st box", "2nd box" … when it needs several; "Separate parcel" for a pack that travels alone | `requiredBoxes`, `boxes[].number`, `boxes[].separate` |
| Its delivery | "Free shipping" ("Kostenloser Versand") behind a check, in green; otherwise what it costs | `boxes[].free`, `boxes[].fee` |
| Its weight | "20 kg of 25 kg": what it weighs of what a box may weigh. A separate parcel names its weight alone | `boxes[].weight`, `box.maxWeight` |
| The line along its foot | 3 px high, as long as the box is full | `boxes[].utilization` percent, rounded, kept between 0 and 100 |

A pill is at least 15 rem wide (and never wider than its list), so that the name of a box and "Free shipping" or "Kostenloser Versand" stand whole on one line: one pill to a line in the summary beside the list and on a phone, two or more where the summary takes the width of the page. Up to three show at once (`VISIBLE_BOXES`). With more than three the list is at most 13.75 rem high, which is three lines and the top of a fourth, and scrolls inside; it can then be focused and carries the name of the region.

**The sentence** is put together from up to four parts, in this order:

| Part | Shown | Words |
| --- | --- | --- |
| The code | For the kind `freeByCode` | "Free with code {code}." |
| The room | While `currentBox` is set | One box: "**{room}** space available in your box." Several: "**{room}** space available in the 2nd box.", with the `number` of `currentBox`. The room is `currentBox.remaining`, rounded down. Under 500 g: "Your box is full. The next item starts a new box." or "The 2nd box is full. The next item starts a new box." |
| What is missing | For the kinds `oneBox`, `noneFree` and `someFree`, while `missingForNextFreeBox` is above 0 | One box: "Add **{amount}** more to unlock free shipping." Several: "Add **{amount}** more to unlock free shipping for the next box." |
| The estimate | While `weight.estimated` is `true` | "Weight is approximate." |

**The meter** shows while the sentence says what is missing and `shippingProgressOf` gives a length. It has no text of its own: the sentence above it says the amount.

`shippingMessageOf` in `src/features/cart/shipping.ts` picks the case of a bill, in this order:

| Kind | When | What is said of the way to a free box |
| --- | --- | --- |
| `none` | `requiredBoxes` is 0 | Nothing: `BoxShipping` shows nothing at all |
| `freeByCode` | `freeByCode`, and the bill names a free-delivery code | "Free with code {code}." leads the sentence; no meter |
| `free` | `paidBoxes` is 0 | Nothing: every pill reads "Free shipping" |
| `noThreshold` | A box is paid, and `freeThresholdPerBox` or `missingForNextFreeBox` is `null` | Nothing: no value of goods frees a box |
| `oneBox` | One box, and it is paid | "Add **{amount}** more to unlock free shipping.", and the meter |
| `noneFree` | Several boxes, `freeBoxes` is 0 | "Add **{amount}** more to unlock free shipping for the next box.", and the meter |
| `someFree` | Several boxes, some free and some paid | The same |

The wording is the owner's: a pill of a free box reads "Free shipping" in English and "Kostenloser Versand" in German (2026-12-24; "Ships free" and "Kostenlos" before); no text says "1 box free" or "1 box available" (`src/i18n/shipping-messages.test.ts` holds that for both languages).

### The row "Delivery" in the totals

`BillTotals` prints `totals.deliveryFee`, or "Free" in green when it is 0. Under it, a line:

| Case | Line |
| --- | --- |
| A free-delivery code made the delivery free, one box or the flat fee | "with code {code}" |
| The same, several boxes | "{count} boxes, free with code {code}" |
| Fewer than two boxes, or the flat fee | None |
| Several boxes, none paid | "{count} boxes, all free" |
| Several boxes, none free | "{count} boxes at {perBox} each" |
| Several boxes, some of each | "{count} boxes: {free} free, {paid} chargeable" |

With a free-delivery code under the box rules, what the delivery would have cost (`shipping.regularFee`) stands struck through before "Free".

### A code or coins that cost a free box

A discount code and coins are taken off the goods before the API counts the boxes, so applying one can turn a free box into a paid one. In the cart's summary, above the totals: "With this discount one box is no longer free. Add {amount} more to get it free again." (or "With these coins …"), the amount being the bill's `missingForNextFreeBox`. The note shows while the code or the coins are on the bill and a box is paid; removing them takes it away. The count of lost boxes is kept in the page, so a reload forgets the note.

### Packs that are too heavy, parcels that travel alone

| Case | What shows | Decided by |
| --- | --- | --- |
| A pack heavier than a box may be, which the shop does not send | The line's issue `too_heavy`: "This item is too heavy to be shipped. Please remove it or contact us."; the cart cannot be ordered; a start of the checkout refused for it is said in the cart, where the line carries the same sentence | The API |
| A pack that travels as a parcel of its own (`separate`) | A pill "Separate parcel" with its weight; no sentence on the room when every pack travels alone (`currentBox` is `null`) | The API |
| A product without an exact weight on record | "Weight is approximate." | The API (`weight.estimated`) |

### The delivery promises before there is a cart

`deliveryPromiseOf` in `src/features/catalogue/delivery-promise.ts` reads two figures from `GET /v1/store/settings`: `freeFrom` (`deliveryFee.freeFrom`) and, only while `shipping.boxBased` is `true`, `boxCapacity` (`shipping.boxCapacity`).

| Place | Flat fee | By the box |
| --- | --- | --- |
| The band above the header, from `lg` (`src/components/shell/header.tsx`) | "Free delivery from {amount}" | The same line (owner, 2026-12-20; from 2026-11-20 it had gone on "per box (up to {weight})") |
| The ticket card of the home page's hero (`src/components/home/delivery-promise-card.tsx`) | The tiles "Delivery" and "Free from" | The same tiles, and under them "Per box of up to {weight}" |
| "Delivery and payment" on the product page (`src/components/catalogue/purchase-info.tsx`) | "Free delivery from {amount}", or without a free tier "Delivery {fee} per order" | The same line "Free delivery from {amount}" (owner, 2026-12-20; "Free from {amount} per box (up to {weight})" before), or without a free tier "Delivery {fee} per box (up to {weight})" |
| The free-delivery hint of the cart (`src/components/cart/free-delivery-progress.tsx`) | "Free delivery from {amount}" under the end of the bar | Not shown: the cart shows the boxes instead |

Without `freeFrom` the header leaves the promise out. No threshold, weight or fee is written into the shop.

Since 2026-12-20 the promise is one sentence wherever it is made: "Free delivery from {amount}" · "Kostenlose Lieferung ab {amount}". Under the box rules the amount frees one box, not every order (an order of that value that needs two boxes pays for the second), so the conditions stay stated where a customer decides: the page "Delivery and payment" (what a box holds, the amount that frees a box, the fee of every other box), which the product page links right under the promise, the ticket card of the home page ("Per box of up to {weight}"), and the cart, which shows the boxes of the order and the exact fee before the order is placed.

The page "Delivery and payment" (`/en/delivery-and-payment` · `/de/lieferung-und-zahlung`, `src/app/[locale]/(shop)/delivery-and-payment/page.tsx`) lists the fees in full from the same settings: the steps of the flat fee, or, while `shipping.boxBased` is `true` and the box rules are complete, what a box holds, from which value of goods a box is free, and the fee per box by value. That page is described in [help and support](help-and-support.md).

### An order

The order page prints one line of what the order was placed with, from `order.shipping`: "Delivery: 2 boxes, {weight} — 1 free, 1 × {perBox}", or "— free", "— {paid} × {perBox}", "— free with code {code}". An order that paid the flat fee has no such line. The code is in `src/components/account/order-detail.tsx`; the page itself is described in [orders](orders.md).

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| Which pricing applies, the boxes, the weights, the fees, the missing amounts | Read from the bill | The API ([box-based-shipping.md](../reference/backend/box-based-shipping.md)) |
| Which sentence a bill gets | `shippingMessageOf` | The browser, from the API's counts |
| The length of the bars | See below | The browser |
| When a box is called full | `isBoxFull`: `currentBox.remaining` under `FULL_BOX_GRAMS`, 500 g. The API sends no "full" flag | The browser |
| Which code is named | `freeDeliveryCodeOf`: `discount.code` while `discount.applied` and `discount.type` is `free_delivery`; otherwise none | The browser, from the bill |
| How many boxes a code or coins cost | `lostFreeBoxes(before, after)`: `max(0, after.paidBoxes − before.paidBoxes)`; 0 when either bill has no `shipping` | The browser, from two bills |
| How a weight is written | `formatWeight`: grams under a kilogram ("850 g"), otherwise kilograms with at most one decimal ("7.5 kg", "7,5 kg" in German). The room in a box is rounded down, so it never says more than there is | The browser |

### The bars, worked

**The next free box** (`shippingProgressOf`):

```
requiredBoxes = 0                         →  no bar
paidBoxes = 0                             →  1 (full)
freeThresholdPerBox is null or 0          →  no bar
otherwise                                 →  (orderValue mod freeThresholdPerBox) ÷ freeThresholdPerBox
```

The meter is drawn at that part, rounded to a whole percent. With the figures of the tests (39.00 € of goods per free box):

| `orderValue` | `freeThresholdPerBox` | `paidBoxes` | Calculation | Meter | The API's `missingForNextFreeBox` |
| --- | --- | --- | --- | --- | --- |
| `1000` | `3900` | 1 | `1000 mod 3900 = 1000`; `1000 ÷ 3900 = 0.256` | 26 % | `2900`: "Add €29.00 more to unlock free shipping." |
| `5900` | `3900` | 1 | `5900 mod 3900 = 2000`; `2000 ÷ 3900 = 0.513` | 51 % | `1900`: "Add €19.00 more to unlock free shipping for the next box." |
| `7800` | `3900` | 0 | No box is paid: the length is 1 | Not drawn: nothing is left to unlock | `0`: no such sentence |

The amount in the sentence is always the API's; the browser never subtracts it.

**How full a box is**: the line along the foot of a pill is `boxes[].utilization` percent, as sent. In the tests a box of 2.1 kg, where a box may weigh 25 kg, arrives with `utilization` `8` and is drawn at 8 %.

**The room in a box**: a `currentBox` with `remaining` `19900` reads "19.9 kg space available in the 2nd box."; one with `remaining` `499` reads "The 2nd box is full. The next item starts a new box."

**The flat fee's bar**: `min(100, round((totals.subtotal − totals.discount) ÷ delivery.freeFrom × 100))` percent, and 100 when `missingForFree` is 0. With `freeFrom` `5000` and goods of `3250`: 65 %.

**Lost boxes**: goods of 78.00 € free two boxes, so `paidBoxes` is 0; after a code of 10 % the API answers `paidBoxes` 1. `lostFreeBoxes` gives `1 − 0 = 1`, and the note speaks of one box.

## Data and API

| Figure | From |
| --- | --- |
| The pills with their sentence, the row "Delivery", the hint | The bill: `GET /v1/store/cart` for a customer, `POST /v1/store/cart/preview` for a visitor, and the answer of every change, code and coin |
| The promises | `GET /v1/store/settings`, read on the server with the page |
| The line of an order | `shipping` of the order |

Nothing about delivery is sent by the shop: the checkout is started with `expectedTotal`, and a bill that changed with the rules is refused with `409 ORDER_TOTAL_CHANGED` and shown again ([checkout](checkout.md)). The mock API runs a copy of the rules and switches them with `POST /__mock/shipping` ([mock API](../development/mock-api.md)).

## Behaviour

- **Layout.** The pills are a grid of equal columns; a pill puts its place and its delivery in one line and its weight under them. A long name of a place is cut with an ellipsis; the delivery is never cut.
- **While a change is on its way** the pills and their sentence dim with the totals and keep the last figures.
- **Keyboard and screen reader.** The region has a heading that is not shown ("Your box", "Your boxes"). A list that scrolls takes the focus (`tabindex="0"`) and is named by that heading. The lines along the pills and the meter are decoration (`aria-hidden`): the pill says the weight in numbers, the sentence the amount. The struck-through fee is announced as "Regular delivery fee".
- **Motion.** The lines and the meter run to their length in half a second ([motion](../design-system/motion.md)).
- **Texts.** The `shipping` namespace travels with the cart page and the account only (`src/i18n/client-messages.ts`).

## Not built

| Not in the shop | Note |
| --- | --- |
| Working out a fee, a weight or a count of boxes in the browser | The API's, always |
| The hint for a cheaper box ("Add … more and delivery drops to … per box") | The backend's document offers it as an option |
| A toast after adding a product ("… more and your box ships free") | The same |
| The boxes in the slim cart bar on phones | The bar shows the count and the total |
| The boxes in the panel of the header's cart | The panel shows the row "Delivery" and the total; the pills are on the cart page |
| A sentence that sums the boxes up ("Your 1st box ships free"), the weight of the whole order, a line on what the paid boxes cost | The pills say it box by box, and the line under the row "Delivery" counts the boxes ([decision log](../decisions/decision-log.md#part-5-the-boxes-of-an-order-in-the-summary)) |
| A card of its own for the boxes, or a list that folds open | The boxes stand inside the summary, all of them in view or in a list that scrolls |
| A choice of carrier, delivery date or pick-up | – |
| Delivery outside Germany | Addresses are German; the text for `DELIVERY_COUNTRY_NOT_SERVED` exists for an API that answers it |
| The weight of a line in the cart | `lines[].weight` is in the bill and not printed |

## Code map

| File | What it is |
| --- | --- |
| `src/features/cart/shipping.ts` | `shippingMessageOf`, `shippingProgressOf`, `FULL_BOX_GRAMS`, `isBoxFull`, `freeDeliveryCodeOf`, `lostFreeBoxes` |
| `src/components/cart/box-shipping.tsx` | `BoxShipping`: the pills of the boxes, the sentence under them and the meter |
| `src/components/cart/cart-view.tsx` | Puts `BoxShipping` under the way to the payment page |
| `src/components/cart/cart-checkout.tsx` | The notes on a lost free box, above the totals |
| `src/components/cart/bill-summary.tsx` | `BillTotals`: the row "Delivery" and its line |
| `src/components/cart/free-delivery-progress.tsx` | `FreeDeliveryProgress`: the flat fee's hint |
| `src/features/catalogue/delivery-promise.ts` | `deliveryPromiseOf` |
| `src/components/shell/header.tsx` | The promise in the band above the header and at the end of the category bar |
| `src/components/home/delivery-promise-card.tsx` | The ticket card of the home page |
| `src/components/catalogue/purchase-info.tsx` | "Delivery and payment" on the product page |
| `src/components/account/order-detail.tsx` | The line of boxes on an order |
| `src/lib/format/weight.ts` | `formatWeight` |
| `src/i18n/shipping-messages.test.ts` | Every text of the `shipping` namespace in both languages, with plurals and ordinals |
| `mocks/shipping.ts` | The mock's copy of the rules |

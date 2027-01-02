# The cart and the bill

A cart is a list of pack sizes with a quantity each. A visitor's cart is kept in the browser, a customer's cart by the API. A bill is the API's answer to a cart: the lines with their prices, the delivery, the discounts and the total. **The browser adds nothing up that is charged**: every price, line total, fee, discount, VAT figure and total on a page is a field of the bill, printed as it came. The few things the browser does compute are listed in [What the browser computes](#what-the-browser-computes), each with its formula and an example. The rules behind the figures are the API's: [reference/backend/store-api.md](../reference/backend/store-api.md), section 8.

The pages that show a bill: [the cart](../features/cart.md), from which the customer goes on to the payment page ([checkout](../features/checkout.md)), and, for an order, [the order page](../features/orders.md).

## The guest cart

`src/lib/cart/guest-cart.ts` keeps the cart of a visitor who is not signed in.

| | |
| --- | --- |
| Where | `localStorage`, key `rf.cart.v2` (`GUEST_CART_KEY`) |
| Shape | A JSON array of `{ "variantId": "<24 hex characters>", "quantity": <whole number> }` |
| Never stored | Prices, names, pictures: `POST /v1/store/cart/preview` answers them |
| Limits | 100 lines (`CART_MAX_LINES`), 1 to 10000 units per line (`CART_MAX_QUANTITY`); they mirror the API's |
| Empty cart | The key is removed |
| Storage blocked | The cart reads as empty and a change is not kept; nothing is thrown |

What is read from storage is never trusted. `sanitizeCart` drops everything that is not an array, every entry whose `variantId` is not 24 hexadecimal characters or whose `quantity` is not a whole number from 1 to 10000, keeps the first of two entries with the same `variantId`, and cuts the list at 100 lines.

`setQuantity` of the same file is the one way a visitor's cart changes:

| Wanted quantity | Result |
| --- | --- |
| `0`, negative or not a number | The line is removed |
| A fraction | Cut to the whole number below (`Math.trunc`) |
| More than 10000 | 10000 |
| A pack size that is not in the cart, with 100 lines in it | Refused with `cart_full`; the shop says "Your cart is full. Remove a product to add another." |

Every change is written at once and announced with the window event `rf:guest-cart`; the `storage` event carries it to the other tabs of the browser (`src/features/cart/cart.tsx`).

### The first quantity: `clampToOrdering`

The add button (`AddToCart` in `src/components/catalogue/add-to-cart.tsx`) puts a pack size into the cart with `clampToOrdering(minQuantity, ordering)`:

```
min = max(1, ordering.minQuantity)
max = min(10000, ordering.maxQuantity)
max < min  →  min
otherwise  →  the wanted quantity, cut to a whole number, kept between min and max
```

| `minQuantity` | `maxQuantity` | Wanted | In the cart |
| --- | --- | --- | --- |
| 1 | 12 | 1 | 1 |
| 2 | 5 | 2 | 2 |
| 3 | 2 (the stock is below the minimum) | 3 | 3; the API then reports the line's issue |
| no `ordering` | – | 1 | 1 |

`minQuantity` and `maxQuantity` are the API's (`Ordering` in `src/lib/api/types.ts`); see [prices and availability](prices-and-availability.md).

## The customer's cart

A signed-in customer's cart is stored by the API. The shop reads it with `GET /v1/store/cart`, whose answer is the bill; the lines of that bill are the cart. The answer is cached under the query key `["cart", locale]` for 30 seconds (`cartQueryKey`), and every later answer of a cart endpoint replaces it.

`CartProvider` gives both carts one face (`useCart`): `ready`, `mode` (`guest` or `customer`), `items`, `units` (the sum of all quantities), `quantityOf`, `setQuantity`, and `problem`, the last change that failed. `ready` is `false` until the browser's cart is read, the session is known, a customer's first bill has arrived and a waiting hand-over is done; a page shows its placeholder until then.

## Signing in and signing out

| Moment | What happens | Decided by |
| --- | --- | --- |
| A visitor with products signs in or signs up | Once per page load the browser's cart is sent with `POST /v1/store/cart/merge`. The answered bill becomes the cached cart, the key `rf.cart.v2` is removed, and every open cart is told | The browser sends; the API merges (for a pack size in both carts the larger quantity wins) |
| The hand-over fails | The browser's cart stays where it is and is sent again at the next page load; the customer goes on with the stored cart, and the error shows as the cart's `problem` | The browser |
| Another customer signs in on the same browser | Everything cached but the session is dropped (`forgetCachedData` in `src/features/session/session.ts`) | The browser |
| The customer signs out | The page is loaded afresh (`useSignOut` in `src/features/session/sign-out.ts`). Nothing writes to `rf.cart.v2`: the stored cart stays with the account, and the visitor starts with whatever the browser holds, which is nothing after a hand-over that went through | The browser |
| A guest order is paid | The guest order page empties `rf.cart.v2` when it is opened with `?payment=success` and the order is paid (`forgetGuestCart`) | The browser |
| A customer's order is paid | The API empties the stored cart | The API |

## How a quantity change is sent

The number the customer chose shows at once on every control; the prices follow from the API.

**A visitor.** The change is written to `localStorage` straight away. `useBill` (`src/features/cart/use-bill.ts`) waits 350 ms after the last change (`PREVIEW_DELAY_MS`) and then asks `POST /v1/store/cart/preview` for the bill of the whole cart. The bill on the page stays until the next one is there (`keepPreviousData`); an answer is reused for 30 seconds for the same cart.

**A customer.**

```
tap  →  the wanted quantity is kept as "pending" and shown at once
     →  a timer of 300 ms per pack size starts again (DEBOUNCE_MS)
     →  the timer runs out: PUT /v1/store/cart/items/{variantId} with the last quantity (0 removes)
     →  the answer is the whole bill and replaces the cached one
```

| Case | What the code does |
| --- | --- |
| Quick taps on one pack size | They are collected: one request with the last quantity |
| Changes of several pack sizes | Their requests go out one after the other, in the order of the taps (one promise chain), so an older bill never overwrites a newer one |
| A read of the cart is on its way when an answer arrives | The read is cancelled; the answer of the change is newer |
| The request fails | The error becomes the cart's `problem`, and the cart is read again from the API, so the number falls back to what is stored |
| The customer changed the quantity again while a request travelled | The newer choice stays on the screen and is sent next |

While the bill on the page is not the bill of the cart on the page (a line more or less, or another quantity) or a request is on its way, `useBill` reports `updating`: the totals dim, the region is `aria-busy`, a screen reader hears "Updating prices …", and the way to the payment page is switched off. A line the customer removed leaves the list at once.

## The bill

`Bill` in `src/lib/api/types.ts` is the answer of every cart endpoint:

| Field | Holds |
| --- | --- |
| `canOrder` | Whether the cart can be ordered as it is |
| `lines[]` | One per pack size: `variantId`, `quantity`, `unitPrice`, `lineTotal`, `issue`, `ordering`, `product` (the list entry with this size, `null` when it is gone) and the line's shares of the discounts |
| `totals` | `subtotal`, `discount`, `rewards`, `deliveryFee`, `total`, and the VAT figures |
| `delivery` | Under the flat fee: `fee`, `freeFrom`, `missingForFree` |
| `shipping` | Delivery by the box; `null` or absent under the flat fee ([shipping](../features/shipping.md)) |
| `discount` | The discount code kept with the cart, or `null` ([discount codes](../features/discount-codes.md)) |
| `rewards` | The customer's coins on this bill; `null` for a visitor ([rewards](../features/rewards.md)) |

### The rows of the totals

`BillTotals` in `src/components/cart/bill-summary.tsx` prints the same rows on the cart page and on an order:

| Row | Text | Shown | Amount |
| --- | --- | --- | --- |
| Goods | "Subtotal" · "Zwischensumme" | Always | `totals.regularSubtotal`: the goods at their regular prices. From an API that does not send the field yet, `totals.subtotal` |
| Reduced prices | "Product discount" · "Produktrabatt" | While `totals.productDiscount` is above 0 | Minus `totals.productDiscount`: what reduced prices take off |
| Code | "Discount {code}" · "Rabatt {code}" (since 2026-12-30; "Discount code {code}" · "Rabattcode {code}" until then) | While `totals.discount` is above 0 | Minus `totals.discount`; the code is `discount.code` of an applied code, written as the API answers it |
| Coins | "Coins redeemed ({coins})" | While `totals.rewards` is above 0 | Minus `totals.rewards`; the count is `rewards.coins` |
| Delivery | "Delivery" | Always | `totals.deliveryFee`, or "Free" in green when it is 0. The line under it and the struck-through fee of a free-delivery code are in [shipping](../features/shipping.md) |
| Total | "Total", with "Tax included." under it; in the summary of the checkout page the tax as an amount instead, "Including {amount} in taxes" · "Inkl. {amount} MwSt." with `totals.vatTotal` (owner, 2027-01-02; [checkout](../features/checkout.md#the-tax-under-the-total)) | Always | `totals.total`, bold and as large as the amounts above it, like its word (`bill-total`; the one large number of a bill until 2026-12-25) |

Of the VAT figures of the bill the checkout page prints one, `vatTotal`, under its total (since 2027-01-02). `netTotal` and `vat[]` are not printed on a bill; the invoice carries them.

## What the browser computes

Nothing in this list reaches the API or changes what is charged.

| What | Where | Formula |
| --- | --- | --- |
| The length of the free-delivery bar | `FreeDeliveryProgress` in `src/components/cart/free-delivery-progress.tsx`, on the cart page and in the panel of the header's cart | `min(100, round(value ÷ freeFrom × 100))` percent, with `value = totals.subtotal − totals.discount`; 100 when `missingForFree` is 0 |
| The length of the meter towards the next free box, under the pills of the boxes | `shippingProgressOf` in `src/features/cart/shipping.ts`, drawn by `src/components/cart/box-shipping.tsx` | `(orderValue mod freeThresholdPerBox) ÷ freeThresholdPerBox`; see [shipping](../features/shipping.md#the-bars-worked). The line along a pill is the API's `utilization`, not worked out |
| The amount on the button of the product page, before a size is in the cart | `BuyControls` in `src/components/catalogue/product-purchase.tsx` | `pricing.price × number`; see [the product page](../features/product-page.md#the-amount-on-the-button) |
| Boxes that stopped being free | `lostFreeBoxes` in `src/features/cart/shipping.ts` | `max(0, paidBoxes after − paidBoxes before)` |
| Counts | `useCart`, `CartCount` | The number of lines and the sum of the quantities |

**The rows, worked.** The API's example (section 2 of the backend's `invoices.md`), in cents: `regularSubtotal` `4329`, `productDiscount` `210`, `subtotal` `4119`, `discount` `300` with the code WELCOME3, `deliveryFee` `499`, `total` `4318`. The page prints "Subtotal" 43.29 €, "Product discount" −2.10 €, "Discount WELCOME3" −3.00 €, "Delivery" 4.99 € and "Total" 43.18 €. `regularSubtotal − productDiscount = subtotal`: `subtotal` holds the reduced prices already, so the product discount is never taken off it a second time, and neither figure is worked out in the shop. Until 2026-12-26 the shop summed the difference between regular and reduced prices over the lines itself (`saleSavingsOf`) and called the row "Discount"; that sum is gone.

**The code on a row.** There is none (the owner, 2026-12-30; [reference/backend/discount-codes.md](../reference/backend/discount-codes.md), section 10, "How a code is shown"): no product row of the cart or of an order, for a customer or a guest, shows the discount code or the share of it that fell to that row, neither beside nor under the product. The API still answers that share (`lines[].discountAmount` of a bill, `items[].discountAmount` of an order), the types of `src/lib/api/types.ts` keep it, and the amount of a row is the API's as before; it is not drawn on a row. The code and all it took off stand once, in the row "Discount {code}" of the bill and, in the cart, in the tile of the applied code. A row keeps its price per pack, the regular price struck through beside a reduced one, the product's own reduction ("−20%", on a line of the cart), the quantity and its amount. Before: from 2026-12-26 a row the code reached carried a small pill with a green tint, the code in bold capitals and beside it what it took off that row (the component `DiscountTag`); the summary of the checkout lost it that evening, the lines of the cart page on 2026-12-27, and the rows of an order, the last place, on 2026-12-30, when the component was removed.

**The bar, worked.** With a threshold of 50.00 € (`freeFrom` `5000`) and goods of 32.50 € after the code (`3250`): `round(3250 ÷ 5000 × 100)` = 65 percent. The sentence beside it prints the API's `missingForFree` (17.50 €); it is not `5000 − 3250` worked out in the browser.

## Line issues

The API marks a line that cannot be ordered as it is with `issue` (`CartLineIssue`). The cart page prints the text of the code under the line and dims its picture; the summary says "Please sort out the marked products first." The panel of the header's cart prints the same text on the line and offers the bin alone.

| `issue` | Text | What the shop offers |
| --- | --- | --- |
| `product_not_found` | "This product is no longer available. Please remove it." | The bin; the line has no stepper and no link |
| `quantity_below_minimum` | "The minimum order for this product is {min}." | "Set to {min}", one tap |
| `quantity_above_maximum` | "Only {max} can be ordered right now." | "Set to {max}", one tap, while `max` is above 0 |
| `product_unavailable` | "Currently not available. Please remove it to order the rest." | The bin |
| `sold_out` | "Sold out. Please remove it to order the rest." | The bin |
| `too_heavy` | "This item is too heavy to be shipped. Please remove it or contact us." | The bin |

`{min}` and `{max}` are `ordering.minQuantity` and `ordering.maxQuantity` of the line. The stepper of a line stops at `maxQuantity` and goes down to 1, also below `minQuantity`: the API then reports `quantity_below_minimum`.

## `canOrder`

`canOrder` is the API's word on whether the cart can be ordered: `true` only for a cart that is not empty and has no line with an issue.

| Page | Rule in the browser |
| --- | --- |
| Cart | "Secure Checkout" (a visitor: "Continue as guest") works while `canOrder` is `true` and the bill is not `updating`; otherwise it is switched off. The pill of a phone follows the same rule |

## A bill that is refused when the checkout starts

The button of the cart sends `totals.total` of the bill on the screen as `expectedTotal` (since 2026-12-28 to `POST /v1/store/checkout/sessions`; the checkout page did the same with the order until then). When the API refuses, the cart says why and is read again:

| Answer | The cart | The bill |
| --- | --- | --- |
| `409 ORDER_TOTAL_CHANGED` | "Prices have changed, please check your cart", with the two totals from the error's details | Read again |
| `409 ORDER_ITEMS_NOT_ORDERABLE`, `409 CART_EMPTY` | A notice; the lines say what is wrong | Read again |
| `409 DISCOUNT_NOT_APPLICABLE` | "Your discount code {code} was removed", with the reason | Read again; a visitor's code is dropped first. A visitor's code whose address has to be confirmed (again) stays ("Your discount code {code} is not applied yet"); its proof is dropped |
| `409 REWARDS_NOT_APPLICABLE` | "Your coins were not redeemed", with the reason | Read again |
| `409 ORDER_TOTAL_TOO_LOW` | "The total is too low to be paid online." | Kept |
| The page cannot be opened now (`LEGAL_DOCUMENTS_MISSING`, `COMPANY_DETAILS_MISSING`, `PAYMENTS_NOT_CONFIGURED`, `PAYMENT_PROVIDER_ERROR`, no network) | "The payment page cannot be opened right now. Please try again in a moment." | Kept |
| Any other error | The text of the error | Read again |

The customer then presses the button again with the bill that is on the screen. Applying or removing a code or coins needs no second read: the API answers the whole bill, and the page takes it over (`replace` of `useBill`). Between the start and the payment the API checks once more, on its own: an order that cannot be made after all is refused and nothing is charged, which the page after the payment says. The whole order of events is in [checkout](../features/checkout.md).

## Code map

| File | What it is |
| --- | --- |
| `src/lib/cart/guest-cart.ts` | The visitor's cart: storage, limits, `sanitizeCart`, `setQuantity`, `clampToOrdering` |
| `src/lib/cart/guest-cart.test.ts` | Its unit tests |
| `src/features/cart/cart.tsx` | `CartProvider` and `useCart`: both carts, the hand-over on sign-in, the sending of changes |
| `src/features/cart/use-bill.ts` | `useBill`: the bill of the cart, `loading`, `updating` |
| `src/components/cart/bill-summary.test.tsx` | The rows of `BillTotals` in both languages, and the name of the code's row |
| `src/components/cart/bill-summary.tsx` | `BillTotals` |
| `src/components/cart/free-delivery-progress.tsx` | `FreeDeliveryProgress` |
| `src/lib/api/types.ts` | `Bill`, `BillLine`, `Totals`, `CartLineIssue`, `Ordering` |
| `src/lib/format/money.ts` | `formatMoney`: cents to "€19.99" or "19,99 €", without a float between |

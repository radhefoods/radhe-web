# Cart

The cart collects the pack sizes a customer wants to order, lets them change the quantities, shows the bill the API works out for them with the coins, and leads to the checkout page, where the order is placed and paid ([checkout](checkout.md)). Every visitor has one: a visitor's cart is kept in the browser, a signed-in customer's cart by the API.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | October 2026 (the day is not recorded). The page as it is: 2026-11-24. The boxes of an order inside the summary: 2026-11-30. The cart of the header is a link to this page since 2026-12-07 (it opened a panel from 2026-11-30 until then). The total as large as the other amounts: 2026-12-25. A row without its line total and without the heart: 2026-12-25. The page behind the link of a reminder email: 2026-12-27. The code and the coins in the summary: 2026-12-28. The way on leads to the checkout page of the shop, which asks for the note and the box for marketing emails: built 2026-12-30 |
| **Pages** | `/en/cart` · `/de/warenkorb`; `/en/cart/recover` · `/de/cart/recover` (the link of a reminder email) |
| **Code** | `src/app/[locale]/(shop)/cart/page.tsx`, `src/components/cart`, `src/features/cart`, `src/lib/cart`, `src/components/shell/cart-link.tsx`; `src/app/[locale]/(plain)/cart/recover/page.tsx`, `src/components/public/cart-recover-view.tsx` |
| **API** | [Cart](../api/endpoints.md#cart) |
| **State** | `localStorage` `rf.cart.v2` for visitors; the API for customers, cached under the query key `["cart", locale]`; the context of `CartProvider`; `sessionStorage` `rf.cart-extras.v1` (a visitor's code, and the note and the box for marketing emails of the checkout page: [checkout](checkout.md#what-is-kept-for-the-order)) |
| **Texts** | `cart`, `checkout` (the code, the coins, the way on), `product` (the stepper, "Your cart is full …"), `shipping` (the boxes of an order), `nav` (the spoken name of the header's cart), `cartRecover` (the page of a reminder's link) |
| **Tests** | `e2e/checkout.spec.ts`, `e2e/shipping.spec.ts`, `src/lib/cart/guest-cart.test.ts`, `src/components/cart/bill-summary.test.tsx`, `src/components/cart/cart-checkout.test.tsx`, `src/features/cart/cart-extras.test.ts`, `src/lib/cart/cart-key.test.ts`, `src/lib/cart/visit-source.test.ts`, `src/features/cart/cart-visit-share.test.ts`, `src/features/cart/shipping.test.ts`, `src/lib/cart/recovery.test.ts`, `mocks/cart-recovery.test.ts`, `e2e/cart-recovery.spec.ts` (written on 2026-12-27, never run). No test opens the panel of the header's cart |
| **Backend reference** | [reference/backend/store-api.md](../reference/backend/store-api.md), sections 8 and 35; [reference/backend/shopping-carts.md](../reference/backend/shopping-carts.md), section 8 |

The rules of the cart and of the bill (storage, limits, how changes are sent, every row of the totals, line issues) are in [business-logic/cart-and-bill.md](../business-logic/cart-and-bill.md). This document says what the customer sees.

## What the customer sees

### The cart page

The page is not for search engines (`robots: noindex, nofollow`). Its regions, in reading order:

| Region | Content |
| --- | --- |
| Title | "Your cart", and beside it the count: "3 products · 4 items" (`CartCount`: the number of lines and the sum of the quantities). No count for an empty cart and until the cart is known |
| Back from a payment page of Stripe | Above the list, once, for the address `?checkout=cancelled`: "You have not been charged. Your cart is as you left it." ([checkout](checkout.md#the-carts-notice-that-nothing-was-charged)) |
| A failed change | Above the list: "Your cart is full. Remove a product to add another." or the text of the API's error |
| The list | One frosted panel, named "Your cart" for assistive technology, one row per pack size |
| The summary | A frosted card beside the list from `lg`, under it below. It holds the bill, the coins and the way to the checkout page (no field for a discount code since 2027-01-02); for a bill priced by the box also the boxes of the order, under its button |
| The pill | Below `md`: the total and "Continue" · "Weiter", fixed above the tab bar; the button leads down to the way on in the summary. It is there while the way on is below the screen, and gone once it is reached (since 2027-01-02) |

Below `lg` the order is list, summary. The page suggests no other products.

### A line

| Part | Content | From |
| --- | --- | --- |
| Picture | The picture of the pack size on white; dimmed when the line has an issue | `line.product.image` |
| Brand | Small capitals over the name; left out when the admin gave none or a placeholder such as "N/A" | `brandOf` in `src/lib/format/product-name.ts` |
| Name | The name as a link to the product page of that size, the size after it in brackets: "Guava / Jamfal (500g)" | `formatProductName`, `formatPackSize` |
| Price per pack | `line.unitPrice`. When it is below the regular price: in red, the regular price struck through beside it, and the reduction as a small red badge ("−20%"). Nothing of a discount code stands on the line (owner, 2026-12-27; from 2026-12-26 until then a pill with the code and what it took off the line stood after the price): the code and its amount stand once, in the row "Discount {code}" of the summary (so named since 2026-12-30; [the code on a row](../business-logic/cart-and-bill.md#the-rows-of-the-totals)) | `line.unitPrice`, `product.pricing.regularPrice`, `product.pricing.discountPercent` |
| Stepper | Minus, the number, plus, as a pill of clear glass. Minus stops at 1, plus at the most that can be ordered | `ordering.maxQuantity` |
| Bin | "Remove {name} from the cart": sets the quantity to 0 | – |
| Issue | A red note across the row with the API's reason and, where one tap settles it, "Set to {count}" | `line.issue` |

A row holds no amount for the line and no heart (owner, 2026-12-25: "Remove … Individual product total amount. Wishlist (heart) icon"; both stood between the stepper and the bin until then). What the cart comes to is in the summary beside the list; the bill still carries `line.lineTotal`, and the order page prints it.

A line whose product is gone (`product` is `null`) shows "Currently not available" as its name, no price and no stepper; the bin stays. The six issues and what each offers are in [cart-and-bill.md](../business-logic/cart-and-bill.md#line-issues).

### The summary

| Order | Content | Shown |
| --- | --- | --- |
| 1 | "Summary" | Always |
| 2 | The free-delivery hint: "Add **{amount}** more for free delivery" with a bar, or "Delivery is free for this order"; the order value and "Free delivery from {amount}" under the ends of the bar | Under the flat fee, while the shop has a free tier ([shipping](shipping.md)) |
| 3 | "Delivery: …" with `delivery.estimate` of the settings, behind a van | While the settings have an estimate (the checkout page said it until 2026-12-28) |
| 4 | The totals: Subtotal, Product discount, Discount {code}, Coins redeemed, Delivery, Total with "Tax included."; "You will earn {coins} coins with this order." (the coins from the bill's `rewards.earn`; nothing about when they can be redeemed, owner, 2026-12-30; [rewards](rewards.md#coins-in-the-cart)) | Always ([the rows](../business-logic/cart-and-bill.md#the-rows-of-the-totals)) |
| 5 | For a signed-in customer the coins, under the total. **No discount code**: the cart has no field for one (owner, 2027-01-02: "Completely remove the Add a discount code option from the cart page"; the field stood here from 2026-12-28 until then). A code is typed, changed and removed in the summary of the checkout page ([checkout](checkout.md#the-checkout-page)). The cart still prices a code that is kept (the account's, or a visitor's for the tab) and shows it as the row "Discount {code}" of the totals, or at the delivery for a free-delivery code; a code that is kept and does not apply shows nothing here and is said on the checkout page | Customers with coins to speak of ([discount codes](discount-codes.md), [rewards](rewards.md)) |
| 6 | "Please sort out the marked products first." | While a line has an issue |
| 7 | The way on, to the checkout page. A signed-in customer: "Secure Checkout" · "Sicher zur Kasse". A visitor: "Sign in" and "Continue as guest". No sentence stands under them (owner, 2026-12-30; [checkout](checkout.md#in-the-cart)) | Links while the bill can be ordered and is up to date; otherwise disabled buttons of the same name |
| 8 | The boxes of the order: one pill per box, a sentence on the room in the box and on what is missing for the next free box, and a thin meter (`BoxShipping`) | While the bill has `shipping` with at least one box ([shipping](shipping.md#delivery-by-the-box-the-pills)) |
| 9 | "You pay in the next step, by credit or debit card, Apple Pay, Klarna, Google Pay, PayPal or Link.": the ways of paying the API names now, in its order ([payments](payments.md#the-sentences)); "You pay in the next step." while it names none | Always |
| 10 | "Keep shopping", a link to all products | Always |

Rows 4 to 7 are `CartCheckout`, and rows 4 and 5 in it `CartBill` (`src/components/cart/cart-bill.tsx`), which the checkout page shows too. The cart starts no checkout: the checkout page does, and asks for the note and the box for marketing emails, which stood here from 2026-12-28 until the checkout page was built ([checkout](checkout.md)). The way on reads "Secure Checkout" · "Sicher zur Kasse", the owner's label (2026-12-28). It may not say that it places an order.

The boxes take the place of the free-delivery hint; the two never show together.

### States

| State | What shows |
| --- | --- |
| Loading | Two grey rows in a frosted panel and a grey summary; a taller summary when the shop's settings say delivery is by the box, so the page does not jump |
| Empty | A frosted panel: a bag icon, "Your cart is empty", "Put something in it: everything you add stays here until you order.", the button "Browse the range" |
| The bill could not be read | "We could not load the prices of your cart." with the error's text and a retry. This comes before "empty": a stored cart that could not be read is not an empty one |
| A change is on its way | The totals, the pill's total and the boxes of the order dim, the steppers fade a little, the way on is switched off, a screen reader hears "Updating prices …" |
| A change failed | The message above the list; the numbers fall back to what the API holds |

### The cart outside its page

| Where | What | Code |
| --- | --- | --- |
| Header, from `md` | A cart icon with the sum of the quantities at its corner, white on leaf ("99+" above 99); its spoken label carries the count ("Cart, 1 item", "Cart, empty"). It is a link: a press leads straight to the cart page in the language of the page, and nothing opens (owner, 2026-12-07). The icon bobs when a product is added | `src/components/shell/cart-link.tsx`, `src/features/cart/leaf-burst.ts` |
| Tab bar on phones | The same count on the cart tab, which leads to the cart page | `src/components/shell/tab-bar.tsx` |
| Bar on phones | Below `md`, as soon as something is in the cart: one slim green line above the tab bar with the count, the bill's total after a dot, and "View cart". Not on the cart page, the page after the payment, the sign-in page and the product page, which have a bar or a summary of their own | `src/components/cart/cart-summary-bar.tsx` |
| Any page | A toast for eight seconds when a change of the cart failed: the cart is full, the product is gone, the shop cannot be reached. The cart page shows the same message in its own place | `src/components/cart/cart-problem.tsx` |

### The link of a reminder email

Since 2026-12-27 the API can remind a customer by email of a cart that was left behind ([reference](../reference/backend/shopping-carts.md), section 8). The shop sends no such email and decides nothing about it; it has the page behind the button "Back to my cart": `/cart/recover?token=…` on the address of the shop, without a language (the proxy adds it; the path is the same in both, `/de/cart/recover`). The page stands in the plain frame of the pages behind email links, says `noindex, nofollow` and `referrer: no-referrer`, and `robots.txt` closes it.

The page shows the headline "Back to your cart" · "Zurück zu Ihrem Warenkorb" and "One moment, we are opening your cart." while it asks the API **once** what the link leads to (`GET /v1/store/cart-recovery/{token}`; reading changes nothing, so it asks as it opens). Then:

| Answer | What happens |
| --- | --- |
| `ready`, `signInRequired: true` (the cart of an account) | Signed in: the cart page. Else: the sign-in page with `returnTo=/cart`, and from there the cart. The answer holds no product of an account: the cart is in the account and shows after signing in |
| `ready`, the cart of a guest | The pack sizes of `items` go into the cart at hand (the browser's; the account's for a customer who is signed in), **only those it does not hold**, each with its quantity. A pack size the cart holds stays as it is, whatever the reminder says: no quantity is lowered, and none is raised. Then the cart page opens, where prices, availability and the bill come from the API as always |
| `empty` | The cart page (empty, or with what the browser holds) |
| `ordered` | In place, in green: "You have already ordered this cart" · "Sie haben diesen Warenkorb bereits bestellt", with "The products of this cart are ordered and paid for. There is nothing left to do here." and the button "To the shop" · "Zum Shop" (the home page) |
| `404 CART_RECOVERY_LINK_INVALID`, any other `404`, a token the API refuses as data, or no token in the address (nothing is asked then) | In place: "This link is not valid any more" · "Dieser Link ist nicht mehr gültig", with "The link of a reminder works for 30 days. You can go on shopping at any time." and the button "To the shop" |
| No answer (network, `429`) | The error's sentence with "Try again", and "To the shop". The address keeps the token, so that loading the page again asks again |

**The token.** The browser reads it from the address, passes it on to the API exactly as it came and holds it in memory only while the call runs. When the API has answered, it is taken out of the address (`history.replaceState`), and the ways on replace the page in the history (`router.replace`), so "back" does not lead to the link. It is never written to storage and never sent anywhere else: the server of the shop does not read it, the page sends no referrer, and what the shop remembers of a visit with a yes to analytics is the origin of the referrer and the three `utm_…` tags only ([cookie consent](cookie-consent.md#what-the-shop-says-of-the-visit)).

`recoveryMove` in `src/lib/cart/recovery.ts` is the table above as a function; `missingFromCart` picks the pack sizes to add and checks what the API sent like anything from outside (ids, whole quantities, at most what a cart may hold).

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| Prices, line totals, delivery, discounts, the total | Printed from the bill | The API |
| Whether the cart can be ordered | `bill.canOrder` | The API |
| The way to the checkout page | Open while `canOrder` is `true` and the bill on the page is the bill of the cart on the page | The browser (`src/components/cart/cart-checkout.tsx`) |
| A visitor's code | Kept for the tab and priced with every preview, so the bill of the cart is the bill of the order | The browser (`src/features/cart/use-bill.ts`, `src/features/cart/cart-extras.ts`) |
| The most of a line | The stepper's plus stops at `ordering.maxQuantity` | The API gives the number; the browser stops |
| Below the minimum of a product | The stepper goes down to 1; the API answers `quantity_below_minimum` and the line offers "Set to {min}" | The API |
| A line the customer removed | Leaves the list at once, before the API answered | The browser |
| The bar on phones asks for a bill | Only while it is visible (a phone, something in the cart, a page without its own summary): the preview is rate-limited | The browser (`src/components/cart/cart-summary-bar.tsx`) |
| The total in the bar on phones | Shown only while the bill is up to date; otherwise the count alone | The browser |
| Guest or customer | A visitor's cart lives in the browser and is priced by the preview; a customer's is stored and answered by the API; on sign-in the first is handed to the second | [cart-and-bill.md](../business-logic/cart-and-bill.md#signing-in-and-signing-out) |

The browser computes two things on the cart page: the length of the free-delivery bar, and the counts beside the title. The formulas and worked examples are in [cart-and-bill.md](../business-logic/cart-and-bill.md#what-the-browser-computes).

## Data and API

| Step | Visitor | Customer |
| --- | --- | --- |
| The page opens | The server renders the title and reads the settings (`getSettings`) for the size of the placeholder and the delivery estimate. The cart itself is read in the browser | The same |
| The cart | `localStorage` | `GET /v1/store/cart`, asked together with the session |
| The bill | `POST /v1/store/cart/preview`, 350 ms after the last change, with the code the cart keeps | The answer of `GET /v1/store/cart` and of every change |
| The way on | `POST /v1/store/guest/checkout/sessions` | `POST /v1/store/checkout/sessions` |
| A change | Written to `localStorage`, then a preview | `PUT /v1/store/cart/items/{variantId}` 300 ms after the last tap on that pack size; quantity `0` removes |
| After sign-in | `POST /v1/store/cart/merge`, once | – |
| The link of a reminder email | `GET /v1/store/cart-recovery/{token}`, once; the pack sizes of a guest's cart go into `localStorage` | The same call; the pack sizes of a guest's cart go to the API like any change |

Answers are kept for 30 seconds (TanStack Query). An error of the first read shows the error state with a retry; an error of a change shows the message above the list and reads the cart again. The endpoints themselves are in [api/endpoints.md](../api/endpoints.md#cart).

## Behaviour

- **Layout.** From `lg` two columns: the list, and the summary 380 px wide beside it, which stays in view while the page scrolls. From `sm` the list is one grid of four columns (picture, texts, stepper, bin) and every row a subgrid of it, so the steppers and the bins of all rows stand under each other. On phones the texts take the first row beside the picture; the stepper stands under them and the bin at the right end of that second row.
- **The total.** "Total" and its amount are bold and exactly as large as the rows above them (16 px; owner, 2026-12-25: the amount stood at 28 px and the word at 18 px until then). One utility, `bill-total` in `src/app/globals.css`, sets every final amount of the shop: this summary, the pill on phones, the summary of the checkout, the bill, the card and the payment of an order, a row of the invoices ([typography](../design-system/README.md#typography)).
- **The pill on phones.** Below `md` the total and "Continue" float above the tab bar. The button is a link to the way on in the summary (`#cart-way-on`), where a visitor's two choices stand; it starts no checkout itself. It follows the same rule as the buttons of the summary. Since 2027-01-02 the pill is drawn only while the way on is below the screen: once its upper edge stands above the bars at the foot of a phone (136 px from the lower edge of the window), or the page is scrolled past it, the pill is taken off the page, and it is back when the customer scrolls up again (`useWayOnReached` in `cart-view.tsx`, measured once a frame while the page moves; until the first measurement the pill is not drawn, so a short cart whose buttons are on the screen from the start never shows it). Until then it said the total a second time beside the buttons it leads to and lay on the footer below them; the chat button, which stands above every bar marked `data-foot-bar`, comes down with it.
- **The line of the cart on other pages.** "{count} · {total}" and "View cart" · "Zum Warenkorb" above the tab bar (`CartSummaryBar`) keep to one line at every width (since 2027-01-02): below 360 px the type is 13 px and the line stands 12 px from the edges, and a count too long for its room is cut with an ellipsis. In German at 320 px each half broke into two lines before.
- **Keyboard and screen reader.** The stepper is a group named "Quantity of {name}" with the buttons "One less" and "One more"; the number is announced when it changes. A reduced price is read as "Price: …" and "Regular price: …". The summary is a landmark named "Summary".
- **Motion.** The panels rise as they arrive, one after the other. An amount that changed drops into place (the total, the count beside the title); the bar runs to its length. The reduced-motion preference stills all of it ([motion](../design-system/motion.md)).

## Not built

| Not in the shop | Note |
| --- | --- |
| Suggested products on the cart page | The row "Popular right now" stood under the list from 2026-11-24 and was removed on 2026-11-25 at the owner's word; the home page and the product page keep theirs |
| "Save for later", and a heart on a row | A row had a heart until 2026-12-25, which saved the product and left the line in the cart. The heart of a card and of the product page saves a product ([wishlist](wishlist.md)) |
| What a line comes to (price times quantity) on the row | Shown until 2026-12-25. The row gives the price of a pack and the number; the sum of all lines is "Subtotal" |
| Undo after removing a line | – |
| "Empty the cart" | The API has `DELETE /v1/store/cart`; no page calls it |
| A panel under the cart of the header (the "mini cart") | It was there from 2026-11-30 to 2026-12-07 and showed the lines, the total and the ways on over a dimmed page. The owner asked for the cart of the header to lead straight to this page; the panel is gone ([header](header-navigation-footer.md#not-built)) |
| Typing a quantity | The stepper has no field |
| A discount code in the cart | The field stood in the summary from 2026-12-28 to 2027-01-02. The owner wants codes on the checkout page alone ([checkout](checkout.md#the-checkout-page)); the cart shows the row of a code that is kept |
| Reserving stock | The API reserves nothing before the payment; `ordering.remaining` can change while a product is in the cart |

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/cart/page.tsx` | The page: title, count, the texts of the `shipping` namespace |
| `src/components/cart/cart-view.tsx` | `CartView` (list, summary, pill, the states, the notice after a cancelled checkout), `CartLine`, `CartCount` |
| `src/components/cart/cart-checkout.tsx` | `CartCheckout`: the bill and the way to the checkout page ([checkout](checkout.md)) |
| `src/components/cart/cart-bill.tsx` | `CartBill`: the notes on free boxes, the totals and the coins; the cart and the checkout page show it, the checkout page with the discount code above the totals (`withCode`) |
| `src/components/cart/discount-code.tsx`, `src/components/cart/redeem-coins.tsx` | The discount code (shown on the checkout page alone) and the coins |
| `src/features/cart/cart-extras.ts` | What the cart keeps beside its products for the tab |
| `src/components/cart/bill-summary.tsx` | `BillTotals`: the rows of a bill |
| `src/components/cart/free-delivery-progress.tsx` | `FreeDeliveryProgress`: the flat fee's hint of the cart page |
| `src/components/cart/box-shipping.tsx` | `BoxShipping`: the boxes of an order as pills, inside the summary |
| `src/components/cart/cart-summary-bar.tsx` | The slim bar on phones |
| `src/components/cart/cart-problem.tsx` | The toast for a change that failed |
| `src/features/cart/cart.tsx` | `CartProvider`, `useCart`, the hand-over on sign-in, `forgetGuestCart` |
| `src/features/cart/use-bill.ts` | `useBill`: the bill, `loading`, `updating`, `replace` |
| `src/features/cart/cart-tracker.tsx`, `src/lib/cart/cart-key.ts` | The record of a visitor's cart while analytics are allowed ([cookie consent](cookie-consent.md#the-record-of-a-visitors-cart)) |
| `src/features/cart/cart-visit.tsx`, `src/features/cart/cart-visit-share.ts`, `src/lib/cart/visit-source.ts` | What the shop says of the visit of a cart: where it came from, only with a yes to analytics ([cookie consent](cookie-consent.md#what-the-shop-says-of-the-visit)) |
| `src/features/cart/shipping.ts` | The case of a bill priced by the box and the length of the meter towards the next free box |
| `src/features/cart/leaf-burst.ts` | The leaves that burst from an add button, and the bob of the cart icon ([Product card](product-card.md)) |
| `src/lib/cart/guest-cart.ts` | The visitor's cart in `localStorage` |
| `src/app/[locale]/(plain)/cart/recover/page.tsx`, `src/components/public/cart-recover-view.tsx` | The page behind the link of a reminder email: the one call, the token out of the address, the ways on |
| `src/lib/cart/recovery.ts` | `recoveryMove` (where an answer leads), `missingFromCart` (what goes into the cart), `recoveryTokenOf` |
| `src/components/ui/quantity-stepper.tsx` | The stepper |
| `src/components/shell/cart-link.tsx` | `CartLink`: the cart of the header, a link to this page, with its count (`CartBadge`) |

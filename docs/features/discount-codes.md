# Discount codes

A customer who has a promotional code enters it in the summary of the checkout page, under the products and above the subtotal (`CartBill` with `withCode`). The cart page has no field for a code since 2027-01-02 (owner); it prices a code that is kept and shows its row. The API checks the code against the cart and answers the bill with the discount; the shop shows what the code does and starts the checkout with the total on the screen. One code per order. Customers and guests can both use one; what a code is worth, whom it is for and when it stops applying is decided by the API.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | 2026-10-27. A guest's code: 2026-11-01. Free-delivery codes: 2026-11-20. The field behind "Add a discount code": 2026-11-24. The field on the checkout page alone, under the products: 2027-01-02. Codes for some categories or brands (what a code is for, the reason `no_matching_products`): 2026-12-15. Who a code is for (customers with an account, some email addresses, a guest who confirms the address) and the API's own sentences for a refusal: 2026-12-24. In the cart, a visitor's code kept for the tab: 2026-12-28. A code under its minimum waits in the field with the API's amount to add: 2026-12-29. The row of the bill reads "Discount {code}" and no product row carries a tag of the code: 2026-12-30 |
| **Pages** | `/en/checkout` · `/de/kasse`; the row of an applied code also in the cart (`/en/cart` · `/de/warenkorb`) and on the order pages |
| **Code** | `src/components/cart/discount-code.tsx`, `src/components/cart/cart-checkout.tsx`, `src/features/cart/waiting-code.ts`, `src/features/cart/cart-extras.ts`, `src/features/cart/use-bill.ts`, `src/components/cart/bill-summary.tsx`, `src/features/cart/shipping.ts`, `src/lib/countdown.ts` |
| **API** | [Orders and checkout](../api/endpoints.md#orders-and-checkout), [Cart](../api/endpoints.md#cart) |
| **State** | A customer's code: the API, with the stored cart. A visitor's code, the email address given for it and the proof that the address was confirmed: `sessionStorage` `rf.cart-extras.v1`, for the tab, until the order is paid ([checkout](checkout.md#what-is-kept-for-the-order)). A customer's code that waits for its minimum: the page alone, gone with a reload ([below](#a-code-under-its-minimum)) |
| **Texts** | `checkout.discount` (with `email` and `confirm` for the guest's steps), `errors.DISCOUNT_EMAIL_CODE_INVALID`, `cart.discountCode`, `shipping` (`withCode`, `summaryWithCode`, `regularFee`, `lostByCode`, `statusByCode`, `nextByCode`) |
| **Tests** | `src/components/cart/cart-checkout.test.tsx` (that the cart has no field and shows the row of a kept code; the code on the checkout page, the address and its confirmation for a visitor, where a code under its minimum stands), `src/components/checkout/checkout-view.test.tsx` (the field under the lines and above the subtotal), `src/features/cart/waiting-code.test.ts` (what an answer means for the field, and how a waiting code follows the cart), `src/features/cart/cart-extras.test.ts`, `src/features/checkout/start.test.ts` (the code in the start call, `409 DISCOUNT_NOT_APPLICABLE`), `mocks/hosted-checkout.test.ts`, `src/features/cart/shipping.test.ts`, `mocks/discounts.test.ts`, `src/components/cart/bill-summary.test.tsx` (the name of the row in both languages); in a browser `e2e/checkout.spec.ts`, `e2e/discounts.spec.ts`, `e2e/shipping.spec.ts` (moved from the cart to the checkout page on 2027-01-02 and run then in both sizes: [testing](../development/testing.md)) |
| **Backend reference** | [reference/backend/store-api.md](../reference/backend/store-api.md), section 9.6, and section 37 with [reference/backend/stripe-checkout.md](../reference/backend/stripe-checkout.md) (section 4) for a code on Stripe's page; for free-delivery codes [reference/backend/box-based-shipping-web-integration.md](../reference/backend/box-based-shipping-web-integration.md), section 9. The backend's own document on discount codes, with the rules, the arithmetic, the codes for categories and brands (section 2.1), who may use a code (section 2.2) and how a guest confirms the email address (section 5.1): [reference/backend/discount-codes.md](../reference/backend/discount-codes.md), copied again on 2026-12-29 for the amount that is missing for a minimum (its sections 2 and 5) |

## What the customer sees

The code has one place in the shop: the summary of the checkout page, directly under the products and above the subtotal (owner, 2027-01-02: "Display it directly below the product list and above the Subtotal row"; [checkout](checkout.md#the-checkout-page)). The cart page had the field as well from 2026-12-28 until 2027-01-02, under its total; it has none now (owner: "Completely remove the Add a discount code option from the cart page. Customers should only be able to enter, apply and remove discount codes on the checkout page"). The cart still prices a code that is kept with it and shows it as the row "Discount {code}" of its bill, or at the delivery for a free-delivery code, with nothing to change it; a kept code that does not apply shows nothing in the cart. Stripe's page has a code field of its own for a cart without a code and without coins (`codeField` of the started checkout; the API decides); the cart does not say so (owner, 2026-12-28: the line "You can also enter a code on the payment page if you have not used one here." was taken out).

### The field

| State | What shows |
| --- | --- |
| No code, at first | One quiet line with a ticket icon: "Add a discount code" |
| The line was tapped | The label "Discount code", a field that takes the focus, and "Apply". The field shows capitals and takes up to 40 characters; "Apply" is switched off while the field is empty |
| The code is on its way | "Apply" shows that it is busy |
| The code is refused | The reason in red under the field (the table below); the field is marked invalid. Typing clears the message |
| The cart is under the minimum of the code (`below_minimum`, since 2026-12-29) | The same red sentence under the field, in the API's words with the amount to add: "Add €10.50 more to your cart to use this discount code." The code stays in the field and waits: the sentence follows the cart, and once the cart is large enough the tile "Code {code} applied" takes the field's place ([below](#a-code-under-its-minimum), with what that means now that the cart changes on another page). Typing in the field ends the waiting |
| Another error (the network, too many attempts) | The error's text under the field |
| A code is applied | A white tile: the ticket icon in green, "Code {code} applied", what it does, what it is for when it is not for every product, and "Remove" |
| A code is kept with the cart and stopped applying | The same tile in a warning tone: "Code {code} no longer applies" with the reason, what the code is for when it is not for every product, and "Remove". A customer's code that was applied and fell under its minimum reads so too, with the amount to add, and applies again by itself with the bill of a larger cart. On the checkout page the tile stands only until the start of the checkout has taken such a code off ([below](#when-the-checkout-is-started-and-after-the-payment)); the cart shows nothing of it |
| A guest's code that is for some email addresses, before the address is confirmed (`email_required`, `email_verification_required`) | The tile in the warning tone: "Code {code} is not applied yet", what is missing, and "Remove"; inside the tile first the field for the address, then the step "Confirm your email address" ([below](#a-guest-confirms-the-email-address)) |
| A code on the bill that is not for this customer (`sign_in_required`, `email_not_eligible`) | The tile in the warning tone: "Code {code} cannot be used", the reason, and "Remove" |

What an applied code does, in the second line of the tile:

| `discount.type` | Line |
| --- | --- |
| `percent`, `fixed` | "You save {amount}.", the amount being `discount.amount` |
| `free_delivery` | "Free delivery.", and after it "You save {amount}." when the bill says what the delivery would have cost (`shipping.regularFee`, under the box rules) |
| A type the shop does not know | "You save {amount}." when `discount.amount` is above 0; otherwise the code alone |

### What a code is for

Since 2026-12-15. A code can be for some categories, some brands, or both; the bill then names them in `discount.scope`, the categories in the language of the page. The tile says it in a third, muted line. A code for all products has `scope: null` (an older API sends no `scope` at all) and no such line.

| `discount.scope` | Line | Example |
| --- | --- | --- |
| `null`, absent, or both lists empty | None | – |
| Categories only, brands only | "Valid for: {names}": the names of the categories, then the brands, with commas | "Valid for: Rice" · "Gilt für: Reis" |
| Categories and brands: a product must be of one of the brands in one of the categories | "Valid for {brands} in {categories}" | "Valid for India Gate in Rice" · "Gilt für India Gate in Reis" |

The API takes the discount off the lines of those products only; the other lines of the summary keep their line total. The line also stands under a code that stopped applying, where it says which products would bring the code back.

### The reasons

The API names why a code cannot be applied or stopped applying (`DiscountReason`). Since 2026-12-24 it sends the sentence too, and the shop shows that one: `discount.message` of the bill, in the language the bill was asked for, and `details.messages.en` / `.de` of `DISCOUNT_NOT_APPLICABLE`, of which the page takes its own language. Where the API sends none (an older API), the shop's own sentence for the reason stands in. The two can differ in wording: for `expired` the API says "This code has expired.", the shop's own sentence is "This code is no longer valid."

| `reason` | The shop's own sentence (the fallback) |
| --- | --- |
| `not_found` | "This code does not exist." |
| `inactive` | "This code is no longer valid." |
| `not_started` | "This code is not valid yet." |
| `expired` | "This code is no longer valid." |
| `exhausted` | "This code has been used up." |
| `already_used` | "You have already used this code." |
| `below_minimum` | "Add more to your cart to use this code." |
| `nothing_eligible` | "This code does not apply to products on sale." |
| `no_matching_products` (since 2026-12-15) | "This code is not valid for the products in your cart." · "Dieser Code gilt nicht für die Produkte in Ihrem Warenkorb.": the code is for some categories or brands, and the cart has none of their products |
| `sign_in_required` (since 2026-12-24) | "This code is for customers with an account. Please sign in to use it." · "Dieser Code gilt für Kundinnen und Kunden mit Konto. Bitte melden Sie sich an, um ihn einzulösen." |
| `email_required` (since 2026-12-24) | "This code is for certain email addresses. Please enter your email address first." · "Dieser Code gilt für bestimmte E-Mail-Adressen. Bitte geben Sie zuerst Ihre E-Mail-Adresse ein." |
| `email_verification_required` (since 2026-12-24) | "This code is for certain email addresses. Please confirm your email address to use it." · "Dieser Code gilt für bestimmte E-Mail-Adressen. Bitte bestätigen Sie Ihre E-Mail-Adresse, um ihn einzulösen." |
| `email_not_eligible` (since 2026-12-24) | "This code is not valid for your email address." · "Dieser Code gilt nicht für Ihre E-Mail-Adresse." |

Since 2026-12-29 the API's sentence for `below_minimum` says the amount to add, worked out with every answer: "Add €10.50 more to your cart to use this discount code." · „Legen Sie noch Artikel im Wert von 10,50 € in den Warenkorb, um diesen Rabattcode zu nutzen.“ (the German amount with a non-breaking space before the euro sign). The shop prints it as it comes: it builds no such sentence and formats no such amount. The shop's own sentence of the table stays the fallback for an answer without one.

The four of 2026-12-24 are the API's sentences word for word. The sentence stands in three places, each fed the same way (`DiscountRefusal` in `src/components/cart/discount-code.tsx`): under the field, in the tile of a code that is kept, and in the warning after the start of the checkout was refused.

### A code under its minimum

Since 2026-12-29. A code can require goods of a certain value (`minOrderValue`, before the discount, delivery not counted). For a cart under it the API says what is missing: the sentence above, and beside it the two figures in cents, `minOrderValue` and `missingAmount`, on the bill's `discount` and in `details` of `DISCOUNT_NOT_APPLICABLE`. The shop shows the sentence, lets it follow the cart, and takes it away when the bill says that the code is applied. It reads neither figure and has no timer or check of its own for the minimum.

The code waits in the field: the field keeps it, marked invalid, with the sentence in red under it, the look of every refusal.

Since 2027-01-02 the field stands on the checkout page, where the cart does not change. The table holds for a cart that changes while that page is open (another tab, the cart read again), and the unit tests check it so. The usual way is another: a customer reads the amount, goes to the cart by "Edit cart", adds to it, comes back and types the code again (a customer's waiting code is the page's state and is gone once the page was left). A visitor's code is taken off at once by the start of the checkout (the last row), so a visitor reads the amount in the warning at the top of the page, and types the code again after adding to the cart.

| | A customer | A visitor |
| --- | --- | --- |
| What the API answers to "Apply" | `400 DISCOUNT_NOT_APPLICABLE` with `reason: "below_minimum"`; nothing is kept with the cart | The preview's bill with `discount.applied: false`, `reason: "below_minimum"` and the sentence in `message` |
| Where the code waits | In the field, as the page's state alone: after a reload, or once the page was left, the field is empty | With the cart in the browser, for the tab (`rf.cart-extras.v1`), as every code of a visitor: after a reload the field is open and holds the code |
| How the sentence follows the cart | After every change of the cart that succeeded the same `PUT /v1/store/checkout/discount` is sent again: 600 ms after the last change, once the cart's own bill is on screen, and one call at a time (`followCart`) | Every pricing of the cart carries the code (`useBill`): the sentence is the one of the bill on screen. The field sends nothing of its own |
| The minimum is reached | `200` with the bill: it replaces the one on the page, and the tile "Code {code} applied" stands where the field was | The bill says `applied: true`: the same tile |
| The API names another reason | The sentence of that reason shows under the field, and nothing is sent any more | The tile "Code {code} no longer applies" with that reason and "Remove", as for every kept code |
| A call fails (the network, too many attempts) | The shop's own sentence without an amount takes the place of the last one, which may be wrong by now, and the error shows under it; the next change of the cart tries again | The cart says that its bill could not be read, as ever |
| The waiting ends | When the field is typed over or emptied, when another code is applied, with the sign-out, and when the page is left or the cart is empty | When the field is typed over or emptied (the cart forgets the code), and when another code is applied |
| A code that was applied and falls under its minimum later | The API keeps it with the cart: the tile "Code {code} no longer applies" with the amount to add, and "Remove". It applies again by itself with the bill of a larger cart | The field again, with the code and the sentence |
| At the start of the checkout | The API holds no code: the checkout starts at the total on screen, without one | The code travels with the start call like every kept code. The API refuses it (`409 DISCOUNT_NOT_APPLICABLE` with the amount in its sentence), the warning "Your discount code {code} was removed" says so, the cart forgets the code, and the button starts the checkout without it |

Worked example, with a code that takes 5.00 € off from 20.00 € of goods (`WELCOME5` of the mock API) and a bag of atta at 12.99 €:

| Step | Goods | What the API answers | What shows |
| --- | --- | --- | --- |
| "Apply" | 12.99 € | `below_minimum`, `minOrderValue` 2000, `missingAmount` 701 | "Add €7.01 more to your cart to use this discount code." under the field |
| A pack of toor dal (4.49 €) joins | 17.48 € | `below_minimum`, `missingAmount` 252 | "Add €2.52 more to your cart to use this discount code." |
| A second pack joins | 21.97 € | The bill with the discount: `applied: true`, `message: null`, both figures `null` | "Code WELCOME5 applied", "You save €5.00."; the sentence is gone |

### Who a code is for

Since 2026-12-24. A code is for all customers (as every code until then), for customers with an account, or for some email addresses. The API decides who may use it, when the code is applied, on every later bill, when the checkout is started and again when the order is made after the payment; the shop explains the answer and, for a guest, lets them confirm the address.

| `reason` | Who gets it | What the page does |
| --- | --- | --- |
| `sign_in_required` | A guest, with a code for customers with an account | The sentence, followed by the link "Sign in" · "Anmelden" to `/sign-in?returnTo=/cart`: the sign-in comes back to the cart, and the cart of the browser comes along. Nothing is kept; the code is typed again after the sign-in |
| `email_required` | A guest, with a code for some email addresses, who has given no address for it yet | The code is kept and its tile says so. Inside the tile stands the field "Email address for this code" · "E-Mail-Adresse für diesen Code" with "Continue" · "Weiter" (`AskEmail`; the cart has no other email field). A whole address is kept with the code, and the bill is asked for again with `email`; anything else says "Please enter a valid email address." |
| `email_verification_required` | A guest whose address is not confirmed: no proof yet, a proof of another address, a proof that ran out | The code is kept, and its tile shows the step "Confirm your email address" |
| `email_not_eligible` | A customer whose account's address is not on the code; a guest whose confirmed address is not on it | The sentence. For a customer the code is refused under the field; for a guest who confirmed the address under a kept code the tile reads "Code {code} cannot be used" |

A customer who is signed in has nothing to do: the address of the account counts, and the sign-up confirmed it. No step shows for a customer.

#### A guest confirms the email address

The step stands inside the tile of the code, under a hairline, with the heading "Confirm your email address" · "E-Mail-Adresse bestätigen".

| Step | What shows | Call |
| --- | --- | --- |
| At first | "We send a six-digit code to {email}.", the button "Send code", and under the step the text button "Use another address" · "Andere Adresse verwenden", which forgets the address and its proof and shows the field for the address again | – |
| "Send code" | "If this code is for your address, we have sent a confirmation code to {email}.", the field "Confirmation code" (six digits, it takes the focus) with "Confirm", and "Send again ({seconds} s)", switched off until the API's `resendAfterSeconds` are over, then "Send again" | `POST /v1/store/checkout/discount/email-verification` with `{ discountCode, email }`; the answer is always `202` |
| "Confirm" with six digits | The button is busy until the bill with the discount is there; then the tile reads "Code {code} applied" and the step is gone | `POST /v1/store/checkout/discount/email-verification/confirm` with `{ email, verificationCode }`; on `200` the cart keeps `discountEmailToken` with the address (for the tab) and asks for the bill again with `{ items, discountCode, email, discountEmailToken }` |
| The digits are refused (`400 DISCOUNT_EMAIL_CODE_INVALID`) | The API's sentence in red under the field ("The confirmation code is not right or no longer valid. Please request a new one."; the shop's own text is the same), the field emptied and marked invalid. "Send again" asks for a new code | – |
| The confirmed address is not on the code | The tile: "Code {code} cannot be used", "This code is not valid for your email address." | – |
| Another error (the network, too many attempts) | The error's text under the step | – |

The sentence after "Send code" is the same whether the code is for the address or not, as the API's answer is: the page cannot tell, and does not try to.


### On the bill

| Code | Rows of the totals |
| --- | --- |
| Takes something off the goods | "Discount {code}" · "Rabatt {code}" with minus `totals.discount`, between the goods and the delivery; the total is the API's. The code is written as the API answers it ("Discount DWARKA5"). Since 2026-12-30; "Discount code {code}" · "Rabattcode {code}" until then |
| Frees the delivery | No row of its own. The row "Delivery" reads "Free", with "with code {code}" under it (or "{count} boxes, free with code {code}"), and under the box rules the regular fee struck through before it |

The row shows wherever the bill is printed (`BillTotals`): in the summaries of the cart page and of the checkout page and in the bill of an order, for a customer and for a guest ([orders](orders.md)). It is the one place that names the code with all it took off (the owner, 2026-12-30; [reference/backend/discount-codes.md](../reference/backend/discount-codes.md), section 10, "How a code is shown").

No product carries a tag of the code. A row of the cart and a row of an order keep the price per pack, the regular price struck through beside a reduced one, the percentage of a product discount ("−20%", on a row of the cart), the quantity and the amount of the row; neither the code nor the share of it that fell to the row stands beside or under a product. The API still answers that share (`lines[].discountAmount` of a bill, `items[].discountAmount` of an order; the row amounts carry it), and the shop's types keep the field; it is not drawn. No other page draws it either: the page after the payment has no product rows, the rows of a return and of a problem report show the product and its quantity, and an invoice is the API's PDF. (From 2026-12-26 until 2026-12-30 a row of an order the code reached showed its share in a pill with the code, the component `DiscountTag`; the rows of the cart carried that pill for a day, until 2026-12-27.) In the cart the tile of the applied code stands beside the row, as before.

### When the checkout is started, and after the payment

| Case | What the customer sees |
| --- | --- |
| The code still applies | Stripe's page opens with the discount in its total. For a code that needed the confirmation, Stripe's page starts with the confirmed address and does not let it be changed ([stripe-checkout.md](../reference/backend/stripe-checkout.md)) |
| The code stopped applying since the cart was priced (`409 DISCOUNT_NOT_APPLICABLE` to the start call) | A warning at the top of the checkout page: "Your discount code {code} was removed", the reason, and "You can place the order without it or try another code." The bill is read again without the code, and the button starts the checkout at the new total |
| A guest's address is not confirmed any more: the proof ran out after its two hours (`409 DISCOUNT_NOT_APPLICABLE` with `email_verification_required`, or `email_required`) | A warning in the summary: "Your discount code {code} is not applied yet", the reason, and "You can do that at the discount code, or remove the code to order without it." No checkout is started. The code stays, the proof is dropped, the bill is read again, and the tile shows the step "Confirm your email address" again |
| The code ran out while the customer was on Stripe's page (the checkout is `failed` with `discount_unavailable`) | On the page after the payment: "We could not accept your order", "You have not been charged." and "The discount code was no longer available." ([checkout](checkout.md#the-page-after-the-payment)) |
| The order is paid | A visitor's code, the address and its proof are forgotten with the rest the cart kept |

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| Whether a code exists, is valid, fits the cart and the customer | Answered as a bill or as a reason | The API |
| What the code takes off, and off which lines | `totals.discount`, `lines[].discountAmount`, `lines[].lineTotal` | The API |
| One code per order | A second code replaces the first | The API |
| Which products a code is for, and their names | `discount.scope`; the discount is on their lines only | The API. The browser joins the names it is given and decides nothing about any product |
| Who a code is for | A bill with the discount, or one of the four reasons above | The API. The browser never learns, guesses or stores which addresses a code is for: no answer carries them, and an address that is not confirmed gets the same answer whether it is on the code or not |
| The sentence of a refusal | The API's (`discount.message`, `details.messages`); the shop's own where there is none | The API; the fallback is the browser's (`DiscountRefusal`, `refusalText`) |
| What a cart lacks for the minimum of a code | The API's sentence with the amount. `minOrderValue` and `missingAmount` are typed and not read | The API |
| When a customer's waiting code is sent again | 600 ms after the last change of the cart whose bill is on screen; never while a call for it is on its way; not for a cart it was already refused for. A bill that comes back for a cart that changed meanwhile is not used: the cart is read again | The browser (`followCart` in `src/features/cart/waiting-code.ts`); the API takes 20 such calls a minute |
| When the sentence goes | When the bill says `discount.applied: true` | The API |
| Which guest code is priced with an email address | Only a code the API answered `email_required` for: only then does the cart ask for an address. Any other code is priced without one; applying another code forgets the address and its proof | The browser (`applyGuestCode` in `src/components/cart/cart-checkout.tsx`, `useBill` in `src/features/cart/use-bill.ts`), from the API's answer |
| When the address prices the code | With "Continue" under the code, once the field holds a whole address (`checkEmail`) | The browser |
| The proof of the address | `discountEmailToken`, kept for the tab with the address it is for (`rf.cart-extras.v1`). It travels with the bill and with the start of the checkout, together with that address; another address or another code drops it, and so does the paid order | The browser keeps it; the API decides what it is worth (two hours, this address only) |
| When a new confirmation code can be asked for | After `resendAfterSeconds` of the API's answer | The API; the browser counts the seconds down |
| How the code is sent | As typed, trimmed; the API puts it in capitals. The capitals in the field are only how it is shown | The browser (`src/components/cart/discount-code.tsx`) |
| An empty field | Nothing is sent | The browser |
| Which line the tile shows | By `discount.type`, as in the table above | The browser |
| The row "Discount {code}" | Shows while `totals.discount` is above 0, so never for a free-delivery code | The browser (`src/components/cart/bill-summary.tsx`) |
| The code on a product row | Never: no row of the cart or of an order names the code or its share | The owner (2026-12-30) |
| Which code frees the delivery | `freeDeliveryCodeOf`: the applied code whose `type` is `free_delivery` | The browser, from the bill |

The browser computes nothing here: no percentage, no share, no total.

### A customer's code and a guest's code

| | A customer | A guest |
| --- | --- | --- |
| Applying | `PUT /v1/store/checkout/discount` with `{ code }`; the answer is the bill with the discount | `POST /v1/store/cart/preview` with the browser's cart and `discountCode`; the answer is the bill. When it answers `email_required`, the cart asks for the address; the preview is then asked with `email` and, once the address is confirmed, `discountEmailToken` |
| A refusal | `400 DISCOUNT_NOT_APPLICABLE` with `details.reason` and `details.messages` | The preview answers a bill whose `discount` has `applied: false`, a `reason` and a `message`; the page treats it as the same refusal (`refusedDiscount` in `src/components/cart/cart-checkout.tsx`) and keeps no code. The exceptions: a code that waits for the address or its confirmation (`email_required`, `email_verification_required`) is kept, and so is a code under its minimum (`below_minimum`, since 2026-12-29) |
| Who the customer is | The session: the address of the account | The address given under the code, and the proof that it was confirmed. A code for everyone asks for no address in the shop |
| Where the code lives | With the stored cart, in the API: it is on every bill until the order is paid or the code is removed | With the cart, in the browser, for the tab (`rf.cart-extras.v1`). Every pricing of the cart carries it (`useBill`), also after a reload and after the way back from Stripe's page; it is forgotten when the order is paid |
| Removing | `DELETE /v1/store/checkout/discount`; the answer is the bill without it | The cart forgets the code, its address and its proof, and asks the preview without it |
| At the start of the checkout | Nothing is sent: the API uses the code of the cart | `discountCode` travels with `POST /v1/store/guest/checkout/sessions`, and next to it `email` and `discountEmailToken` for a code that needed the confirmation |
| Stopped applying at the start | The API takes it off the cart | The cart forgets it; a code whose address has to be confirmed again stays |

In both cases the bill the API answers replaces the one on the page, so the row and the total change at once. For a customer the answer is written into the cached cart (`replace` of `useBill`); for a guest the cart asks the preview again under the code it keeps.

### With coins

| Case | What shows | Decided by |
| --- | --- | --- |
| The shop's rules do not allow coins beside a code | Under the code, instead of the coins: "Coins cannot be combined with a discount code." (`rewards.reason` is `code_applied`) | The API ([rewards](rewards.md)) |
| Both are allowed | Both tiles, and both rows on the bill | The API |
| A guest | No coins at all | The browser renders the coins for customers only |

### With free boxes

Under delivery by the box a code is taken off the goods before the boxes are counted.

| Case | What shows |
| --- | --- |
| Applying a code turns a free box into a paid one | Above the totals: "With this discount one box is no longer free. Add {amount} more to get it free again." (with several: "… {count} boxes are no longer free. Add {amount} more to get one of them free again."), the amount being the bill's `missingForNextFreeBox`. The count is `lostFreeBoxes` of the bill before and the bill after |
| The code is removed | The note goes |
| A free-delivery code | The sentence under the pills of the boxes begins "Free with code {code}."; it names nothing to unlock and has no meter. The line under the row "Delivery" reads "{count} boxes, free with code {code}" for several boxes |

The detail is in [shipping](shipping.md). Worked example of the count, from the backend's scenario: goods of 78.00 € free two boxes (`paidBoxes` 0); with a code of 10 % the goods count 70.20 € and the API answers `paidBoxes` 1; `1 − 0 = 1` box is no longer free.

## Data and API

```
"Apply"  →  customer: PUT /v1/store/checkout/discount      guest: POST /v1/store/cart/preview { items, discountCode }
         →  200 with the bill  →  the bill replaces the one on the page; the field empties
         →  refused            →  the reason under the field; nothing is kept
         →  below_minimum      →  the API's sentence with the amount under the field; the code waits
              customer: the cart changed  →  PUT /v1/store/checkout/discount again (600 ms later, one at a time)
                        →  400 below_minimum: the new sentence   →  200: the bill, the code is applied   →  400, another reason: its sentence, the end
              visitor:  every POST /v1/store/cart/preview carries discountCode  →  the bill's sentence, or the bill with the discount
"Remove" →  customer: DELETE /v1/store/checkout/discount   guest: POST /v1/store/cart/preview { items }
the way on →  customer: POST /v1/store/checkout/sessions   guest: POST /v1/store/guest/checkout/sessions { …, discountCode }
         →  409 DISCOUNT_NOT_APPLICABLE  →  the warning; the bill is read again

A guest, with a code for some email addresses:
"Apply"     →  POST /v1/store/cart/preview { items, discountCode }                →  email_required: the field for the address
"Continue"  →  POST /v1/store/cart/preview { items, discountCode, email }         →  email_verification_required: the step
"Send code" →  POST /v1/store/checkout/discount/email-verification { discountCode, email }   →  202, always
"Confirm"   →  POST /v1/store/checkout/discount/email-verification/confirm { email, verificationCode }
            →  200 { discountEmailToken, expiresAt }
            →  POST /v1/store/cart/preview { items, discountCode, email, discountEmailToken } →  the bill with the discount
the way on  →  POST /v1/store/guest/checkout/sessions { …, discountCode, email, discountEmailToken }
            →  409 DISCOUNT_NOT_APPLICABLE, email_verification_required  →  the proof is dropped; the step again
```

The two confirmation calls carry the language of the page as `Accept-Language`: the email with the six digits comes in it.

Nothing is cached apart from the bill itself. The API limits how often a code can be tried; the answer to too many attempts shows as the general error under the field ([error handling](../api/error-handling.md)). The mock API knows codes in every state (`mocks/data/discounts.ts`, `mocks/discounts.ts`; see [mock API](../development/mock-api.md)).

## Behaviour

- **The field opens on a tap** and takes the focus it was opened for. It is a size smaller than the fields of a form; on phones its text stays 16 px, since a smaller one makes iOS zoom.
- **Keyboard and screen reader.** Enter in the field applies. A refusal is an alert tied to the field (`aria-describedby`, `aria-invalid`). While a code waits for its minimum the alert stays the same element and only its text changes, so the new amount is read out the way the refusal was. "Remove" is announced as "Remove the code {code}".
- **While a call is on its way** "Apply" and "Remove" do not act twice; neither do "Send code", "Send again" and "Confirm".
- **The step of a guest.** Its sentence is a status that is read out when "Send code" replaces it; the field of the six digits takes the focus then, takes digits only, and offers the code from the message on phones (`autocomplete="one-time-code"`). Refused digits are an alert tied to the field. Another address ("Use another address") starts the step again.

## Not built

| Not in the shop | Note |
| --- | --- |
| Several codes on one order | One code per order |
| A code in a link (`?code=…`), or one that applies without having been typed | A code that was typed and waits for its minimum is the one case of a code that applies by itself |
| A customer's waiting code kept beyond the page | The API keeps nothing for a refused code, and the shop stores none for an account: after a reload it is typed again |
| An amount to add worked out or formatted in the browser | The API's sentence is printed |
| A list of the customer's codes, or of codes on offer | – |
| A guest's code carried into an account | A visitor's code is kept for the tab, not handed to the account. After the sign-in that a code for customers with an account asks for, the code is typed again |
| A guest's code or the proof of the address kept beyond the tab | Both are in `sessionStorage`: a new tab or a new visit starts without them |
| The shop's own handling of a code typed on Stripe's page | Stripe's page and the API settle it; the shop sees the result on the order |
| Which addresses a code is for, shown or guessed | The API tells nobody but the admin |
| The step for a customer who is signed in | The address of the account counts; there is nothing to confirm |
| A percentage or an amount worked out in the browser | The API's figures are printed |

## Code map

| File | What it is |
| --- | --- |
| `src/features/cart/waiting-code.ts` | A code that waits for its minimum: `tryCode` (what an answer means for the field), `followCart` (sends a customer's code again after the cart changed), `waitsForMinimum`, `cartStamp`; `refusalText` |
| `src/components/cart/discount-code.tsx` | `DiscountCode`: the line, the field, the tile, the reasons, the code that waits (`follow`, `heldByCart`); `DiscountRefusal` (the sentence of a refusal, with the link to the sign-in); `AskEmail` and `ConfirmEmail`, the steps of a guest; `compactInput`, shared with the coins |
| `src/components/cart/cart-bill.tsx` | `CartBill`: where the field stands (with `withCode`, which the checkout page sets and the cart does not); `applyGuestCode`, `removeGuestCode`; the note on a lost free box |
| `src/features/cart/cart-extras.ts` | A visitor's code, the address given for it and the proof, kept for the tab |
| `src/features/cart/use-bill.ts` | Prices a visitor's cart with the kept code, address and proof |
| `src/features/checkout/start.ts` | `guestCheckoutInput` (the code in the start call), `startProblemOf` and `waitsForEmail` (what a refused start means for the code) |
| `src/lib/countdown.ts` | `useNow`, `secondsUntil`: the seconds until a code can be sent again, shared with the sign-up |
| `src/components/cart/bill-summary.tsx` | The row "Discount {code}" and the line under "Delivery" |
| `src/features/cart/shipping.ts` | `freeDeliveryCodeOf`, `lostFreeBoxes` |
| `src/lib/api/store-api.ts` | `applyDiscount`, `removeDiscount`, `previewCart` with `discountCode`, `email` and `discountEmailToken`, `requestDiscountEmailCode`, `confirmDiscountEmail` |
| `src/lib/api/types.ts` | `BillDiscount`, `DiscountScope`, `DiscountReason`, `DiscountType`, `OrderDiscount`, `RefusalMessages`, `DiscountEmailCodeInput`, `DiscountEmailCodeRequested`, `DiscountEmailConfirmInput`, `DiscountEmailConfirmed` |
| `mocks/discounts.ts` | The mock's rules for codes |

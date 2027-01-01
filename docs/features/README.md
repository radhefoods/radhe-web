# Features and their state

Every feature of the shop, with the state it is in. One document per feature says what it shows, its rules, its calls and its code; this page is the list.

| Status | Means |
| --- | --- |
| **Implemented** | Built in the shop and served by the API |
| **Partially implemented** | Part of it is built; the note says what is missing |
| **Planned** | Wanted by the owner or offered by the API, and not built in the shop |
| **Deprecated** | Still in the code, replaced or switched off |

Four features are built and wait for a switch in the admin panel: **delivery by the box**, **loyalty coins**, **back-in-stock emails** ("Notify me") and the **AI chatbot**. The shop shows them the moment the API says they are on, without a release; while they are off, customers see the flat delivery fee, no coins, no "Notify me" and no chat button.

## Implemented

### Browsing

| Feature | Status | Since | Note |
| --- | --- | --- | --- |
| [Home page](home.md) | Implemented | 2026-10 | The banners are the admin's; without a live banner a fixed band stands in their place. Since 2026-12-19 the regions under the hero are the admin's sections once the admin switches that page on; until then the built-in regions. Since 2026-12-27 every row of a section carries "View all". Since 2026-12-28 every product card of a section the API answers with `bestsellerTag: true` carries the Bestseller tag, and no other card (the live section "Bestsellers" answered `true` that day) |
| [Header, navigation and footer](header-navigation-footer.md) | Implemented | 2026-10 | The category bar in groups since 2026-11-11; the header as it is, with the panels of account and cart, and the footer in five columns since 2026-11-30, with the shop's contact details and the newsletter field since 2026-12-18 and the buttons of its profiles (Instagram, Facebook, X, Reddit) since 2026-12-20; since the evening of that day the contact details and the profiles are the admin's, read from the API's settings; since 2026-12-24 the columns "About us" and "Support", ten legal links, YouTube among the profiles the shop has a mark for, and the newsletter field with its button inside it; since the evening of that day "About us & FAQ" with five links and "Support" with the two details alone; since 2026-12-25 without its pane, on a ground of leaf (design F01 of the Footer lab) |
| [Search](search.md) | Implemented | 2026-10 | The live dropdown since 2026-10-28; the field and the dropdown as they look since 2026-11-30; the search of the API (corrections, marks, one call) since 2026-12-14 |
| [Catalogue](catalogue.md) | Implemented | 2026-10 | Brands are a filter of the lists; there are no brand pages |
| [Product card](product-card.md) | Implemented | 2026-10-16 | The pill of "Notify me" on a card that cannot be ordered since 2026-11-30; the trolley button, the leaves of the tap and the deal badge since 2026-12-07 |
| [Product page](product-page.md) | Implemented | 2026-10 | Pictures per pack size since 2026-11-11; the page as it is (the box of the pictures that stays in view, the buying row with a number, the three rows) since 2026-11-30; the texts as drawers under delivery and payment since 2026-12-25 (tabs until then) |

### Buying

| Feature | Status | Since | Note |
| --- | --- | --- | --- |
| [Wishlist](wishlist.md) | Implemented | 2026-10-19 | Several named lists for customers since 2026-11-01 |
| [Back-in-stock emails](back-in-stock.md) ("Notify me") | Implemented, not offered by the live API yet | 2026-11-26 | For a pack size that cannot be ordered: one tap for a customer, an address and a confirmation link for a visitor. On a card the control is a pill with its words since 2026-11-30. `GET /v1/store/settings` had no `stockAlerts` field on 2026-11-26: the backend's release brings the switch, and the admin panel switches it on |
| [AI chatbot](chatbot.md) | Implemented, switched off in the live API | 2026-12-28 | The button "Ask Radhe" in the corner of every shop page and a chat window in which the API's AI assistant answers, with product cards, contact details and thumbs. `GET /v1/store/settings` answered `chatbot.enabled: false` on 2026-12-28: the admin panel switches it on |
| [Cart](cart.md) | Implemented | 2026-10 | The page in the owner's chosen design since 2026-11-24; the cart of the header is a link to it since 2026-12-07; the page behind the link of a reminder email (`/cart/recover`) since 2026-12-27; its way on leads to the checkout page (built 2026-12-30), which asks for the note and the box for marketing emails |
| [Checkout](checkout.md) | Implemented | 2026-10 | Guest checkout since 2026-11-01. From 2026-12-28 the cart led to Stripe's payment page (released by the owner that day). Built 2026-12-30 and 31: one checkout page on the website (`/en/checkout` · `/de/kasse`) with the shop's form, Stripe's payment fields inside the page (store-api.md 38) and the button "Buy now" · "Jetzt kaufen" (the owner's words since 2027-01-01; "Order with obligation to pay" until then); nobody is sent to a page at Stripe. Designed without a handed-over design at the owner's word. **Not released:** the release and the tests in Stripe's test mode are the owner's. The page after the payment is `/checkout/complete` |
| [Shipping](shipping.md): the flat fee | Implemented | 2026-10 | What the live shop charges while delivery by the box is off |
| [Shipping](shipping.md): delivery by the box | Implemented, switched off in the live API | 2026-11-20 | The boxes as pills inside the summary of the cart since 2026-11-30 (also of the checkout page, while there is one). `GET /v1/store/settings` answered `shipping.boxBased: false` on 2026-11-25. Switched on in the admin panel (Settings → Shipping) |
| [Discount codes](discount-codes.md) | Implemented | 2026-10-27 | In the cart since 2026-12-28, and in the summary of the checkout page; codes for some categories or brands say what they are for since 2026-12-15 |
| [Payments](payments.md) | Implemented | 2026-10-16 | A new order: Stripe's payment fields inside the checkout page (Stripe.js, loaded from Stripe on that page alone). An order that waits for its payment: Stripe Checkout by a redirect. The shop holds no card data. Since 2026-12-25 the marks and the names of the ways of paying come from the API (`GET /v1/store/payment-methods`), with no list of the shop's own |

### The customer's account

| Feature | Status | Since | Note |
| --- | --- | --- | --- |
| [Authentication](authentication.md) | Implemented | 2026-10-18 | Email and password; the emailed code at the sign-up since 2026-11-01; the pages in two halves, the form and a cover, since 2026-11-30 |
| [Account](account.md) | Implemented | 2026-10 | The overview since 2026-11-01; the look of every page since 2026-12-25 (design A01 "Hairline Sidebar": no boxes, lists as rows between hairlines) |
| [Orders](orders.md) | Implemented | 2026-10-16 | Tracking is a link to the carrier; the guest's order page since 2026-11-01; the cancellation invoice of a cancelled paid order is named as such since 2026-12-17 |
| [Returns and problem reports](returns-and-reports.md) | Implemented | 2026-10 | Problem reports since 2026-11-01; neither is offered for a guest's order |
| [Rewards](rewards.md) | Implemented, switched off in the live API | 2026-11-02 | `GET /v1/store/rewards/program` answered `enabled: false` on 2026-11-25. Switched on in the admin panel. The rules of 2026-12-30 (coins with the payment on what was paid, 15 days pending, 100 coins = 1.00 euro, a validity per credit) are built since that day |
| [Referrals](referrals.md) | Implemented | 2026-11-01 | |
| [Reviews](reviews.md) | Implemented | 2026-11-02 | One review per delivered order; products carry no stars |

### Content and help

| Feature | Status | Since | Note |
| --- | --- | --- | --- |
| [Blog](blog.md) | Implemented | 2026-10-24 | |
| [FAQ](faq.md) | Implemented | 2026-10-24 | Since 2026-12-25 as wide as the page; since 2026-12-26 every topic with its questions on the one page, under a row of topics with pictures that stays in view below the header and marks the topic that is being read |
| [Legal pages](legal-pages.md) | Implemented | 2026-10 | Seven pages from the admin panel (the legal guarantee and the accessibility statement since 2026-12-27, the cookie policy since 2027-01-01; the shipping information and the refund policy were two more until 2027-01-01, and their old addresses are redirected); no legal text of the shop's own since 2027-01-01: a page without a published text answers "not found"; earlier versions by `?version=N`; "Withdraw from a contract" sends the declaration to the API since 2026-12-27, with a page for its status |
| [Cookie consent and the record of a visitor's cart](cookie-consent.md) | Implemented | 2026-12-26 | The banner ("Your privacy matters to us" with "Accept", "Decline" and "Customise" since 2027-01-01), the cookie settings with the kinds of the API, "Cookie settings" in the footer; a visitor's cart goes to the API only while "Analytics" is allowed; since 2026-12-27 with where the visit came from (kept in the browser only with that yes); the step "checkout page opened" of that day is recorded by the start of the checkout itself once the checkout on Stripe's page is released. A notice with "OK" until then. The texts of the cookie page and of the privacy policy wait for the owner |
| [Email unsubscribe](email-unsubscribe.md) | Implemented | 2026-10 | |
| [Error pages](error-pages.md) | Implemented | 2026-10 | The health route since 2026-11-21 |

## Partially implemented

| Feature | Built | Missing |
| --- | --- | --- |
| [Help and support](help-and-support.md) | The pages "How it works", "Delivery and payment" and, since 2026-12-24, "About us"; the email address and the phone number of the settings in the footer and on "About us" | A form to write to Radhe Foods and a chat with a person (the [AI chatbot](chatbot.md) answers questions and gives the contact details). The messages a customer can send from the shop are a problem report and a return |
| WhatsApp ([account](account.md)) | The switch `NEXT_PUBLIC_FEATURE_WHATSAPP` and, when it is on, an opt-in for messages in the profile | Everything else: there is no WhatsApp button or chat. The switch is off in production |

## Planned

Named by the owner or prepared in the backend, and not in the shop's code.

| Feature | State |
| --- | --- |
| Trustpilot | Not built, and removed from the API on 2026-12-28 by the owner's decision (`GET /v1/store/trustpilot` is gone). The backend had offered the figures since 2026-11-25; the owner put it off on 2026-11-26. The code and the texts never named it; what customers say comes from the shop's own [order reviews](reviews.md) |
| A country field, address suggestions while typing, and a phone field with a dialling-code chooser at the checkout and in the address book | Asked for by the owner on 2026-11-25; a recommendation was given first, nothing is built. Today the country is always Germany, the address is typed by hand, and the phone number is one field in international form ([forms and validation](../business-logic/forms-and-validation.md)). Address suggestions need an outside service and an endpoint of the backend; other delivery countries need the backend's list of countries and its postcode rule to grow |
| Discount code and coins on the cart page, "save for later", undo after removing | Shown in the cart design the owner chose and left out when it was built on 2026-11-24, because the shop has no such functions there ([decision log](../decisions/decision-log.md)). Waiting for the owner's word |

## Deprecated

No feature is in this state: what was replaced was removed from the code. Functions and texts that are defined and no longer used are listed in the [audit findings](../archive/2026-11-25-audit-findings.md).

## Removed

What the shop had and has no more. The reasons are in the [decision log](../decisions/README.md).

| Was | Removed | Replaced by |
| --- | --- | --- |
| Pre-orders: cargo cycles, the countdown, paying later by a link | 2026-10-16 | A shop that sells from stock and is paid at the checkout |
| Sign-in with an emailed code, and Google sign-in | 2026-10-18 | [Email and password](authentication.md) |
| The delivery note at the checkout | 2026-10-22 | Nothing |
| The first theme (white pages, two fonts) | 2026-10-31 | [Liquid Glass](../design-system/liquid-glass.md), Inter only |
| Product reviews and order feedback (built 2026-11-01, never in production) | 2026-11-02 | [Order reviews](reviews.md) |
| The sentence with a bar and the per-box bars of the first build of delivery by the box (`ShippingProgress`, `BoxCapacity`) | 2026-11-24 | A card of the boxes under the summary, itself replaced on 2026-11-30 (below) |
| A guest's address card with "Save address" at the checkout | 2026-11-24 | The address typed into the page |
| The checkout page of October to December 2026: the address chooser and form of the address book, the consent box, "Buy now", the order made before the payment | 2026-12-28 | Stripe's payment page, started from the cart; then the checkout page of 2026-12-30 with Stripe's payment fields inside it ([checkout](checkout.md)) |
| The start of a checkout from the cart and the way to Stripe's payment page; the note and the box for marketing emails in the cart | 2026-12-30 | The checkout page ([checkout](checkout.md)) |
| "Popular right now" under the list of the cart page (built 2026-11-24) | 2026-11-25 | Nothing: the [cart page](cart.md) suggests no products |
| The card of the boxes under the summary of cart and checkout: a status line, two meters, a closing line and the folded list "Box by box" (built 2026-11-24) | 2026-11-30 | The boxes as pills inside the summary ([shipping](shipping.md#delivery-by-the-box-the-pills)) |
| On the product page: the chips above the name, the heart on the picture, the two cards that folded open ("About this product", "Product details"), the row "Shop by category" | 2026-11-30 | The [product page](product-page.md) as it is: the brand in "Product details", the heart in the buying row, tabs (drawers in the right column since 2026-12-25), the row "Popular categories" |
| The round bell of "Notify me" on a product card (built 2026-11-26) | 2026-11-30 | A pill with its words ([back-in-stock emails](back-in-stock.md#on-a-product-card)) |

## Not built

Each feature document ends its description with a section "Not built": what a reader might expect there and the shop does not have, each confirmed by a search of the code. The ones asked about most often:

| Not in the shop | See |
| --- | --- |
| Brand pages, a brand index | [Catalogue](catalogue.md) |
| Product reviews and stars | [Reviews](reviews.md) |
| A contact form, a chat with a person | [Help and support](help-and-support.md) |
| A newsletter sign-up with a confirmation email, or anywhere but the footer | [Email unsubscribe](email-unsubscribe.md) |
| Tracking inside the shop | [Orders](orders.md) |
| Delivery outside Germany, a choice of delivery date | [Checkout](checkout.md) |
| Changing a quantity in the cart of the header; that cart on phones | [Cart](cart.md) |

## Adding a feature

A feature document from the [template](../development/feature-template.md), a row on this page, its rules in the [index of the rules](../business-logic/README.md), its page in [routing](../architecture/routing.md), its calls in [endpoints](../api/endpoints.md). The [standard](../development/documentation-standard.md) has the whole list.

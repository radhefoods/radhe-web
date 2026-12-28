# Product card

The card that stands for one pack size of a product in every list and row of the shop: picture, badges, brand, name with the size, price, and the round trolley that puts the size into the cart. It shows what the API answers for that size and adds nothing of its own.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | 2026-10-16 (one card per pack size); the pill of "Notify me" since 2026-11-30; the trolley button, the leaves of the tap and the deal badge since 2026-12-07 (a basket that opened to the left from 2026-11-25 until then) |
| **Pages** | The product lists, the rows of the home page and of the product page, the wishlist |
| **Code** | `src/components/catalogue/product-card.tsx`, `src/components/catalogue/add-to-cart.tsx`, `src/components/catalogue/price.tsx`, `src/components/catalogue/product-image.tsx`, `src/components/catalogue/deal-badge.tsx`, `src/features/cart/leaf-burst.ts` |
| **API** | [Catalogue](../api/endpoints.md#catalogue) for the data; [Cart](../api/endpoints.md#cart) and [Wishlist](../api/endpoints.md#wishlist) for its two controls |
| **State** | None of its own: the quantity comes from the cart store, the heart from the wishlist store |
| **Texts** | `product` |
| **Tests** | `e2e/catalogue.spec.ts` ("the add button of a product card", "the cart of a visitor"), `e2e/polish.spec.ts`, `src/features/cart/leaf-burst.test.ts`, `src/features/catalogue/availability.test.ts`, `src/lib/format/product-name.test.ts`, `src/lib/format/money.test.ts`, `src/lib/catalogue/pictures.test.ts` |
| **Backend reference** | [store-api.md](../reference/backend/store-api.md) (section 7.1), [variant-images.md](../reference/backend/variant-images.md) |

## What the customer sees

A solid white card with soft corners. Its parts from top to bottom:

| # | Part | Content | Shown when |
| --- | --- | --- | --- |
| 1 | Picture tile | The main picture of the pack size on white, square; a link to the product page of that size. The picture is described by the product (`productImageAlt`: "Akash Basmati Rice (1kg)"; [picture descriptions](../design-system/icons-and-images.md#picture-descriptions)) and the tile is not read aloud, since the name follows | Always; without a picture the Radhe mark with "coming soon" |
| 2 | Badges, top left of the tile | The deal badge of a reduced price: a deep red pill with a flame, "Deal" (German: "Angebot") and the discount ("−20%"), crossed by a band of light every few seconds; "Only N left" in wheat, one under the other, and both under the Bestseller tag where the card carries one (row 4a) | See the rules |
| 3 | Heart, top right of the tile | Saves the product to the wishlist | Always |
| 4 | Pill, bottom right of the tile | "Sold out" or "Currently not available" with an icon | The size cannot be ordered |
| 4a | Tag, top left of the tile, first of the badges | "Bestseller": a pill of deep leaf green with the word in white, without an icon ([the Bestseller tag](#the-bestseller-tag)). The deal badge and "Only N left" stand under it | The card stands in a section of the admin's homepage that the API answers with `bestsellerTag: true` |
| 5 | Brand | A small tracked line in capitals | The product has a brand |
| 6 | Name | The product's name and, in a quieter tone, the pack size in brackets: "Guava / Jamfal (500g)". A link to the product page. Two lines, kept even when one would do | Always |
| 7 | Price row | The price, the regular price struck through when reduced, the price per unit under it; at the right end the add button, or the stepper in its place | The add button and the stepper only when the size can be ordered. For a size that cannot, the pill of "Notify me" stands in the button's place while the shop offers it ([back-in-stock emails](back-in-stock.md#on-a-product-card)); otherwise nothing stands there |

Nothing else is on a card: other pack sizes, the description and the delivery promise are on the [product page](product-page.md).

### The add button and the stepper

| Moment | What stands at the end of the price row |
| --- | --- |
| The size is not in the cart | A round leaf button, 40 px, with a supermarket trolley in it and no word ("Trolley Roll", design A07 of the Product Card Lab) |
| The pointer arrives on it | The trolley rolls forward and back once (550 ms) and the green shadow grows; the button keeps its size. The keyboard's focus shows the shop's outline |
| It is pressed | Nine small leaves burst from the button and fall ("Leaf Burst", design M06), the cart icon bobs, "Added" is spoken, and the stepper unfolds in the button's place |
| The size is in the cart | A leaf pill with minus, the number and plus, 80 px wide (84 px from `sm`) |
| The quantity is at its minimum | Minus is a bin; pressing it takes the size out of the cart and the button returns |
| The quantity is at its maximum | Plus is disabled |

A page that opens with the size already in the cart shows the stepper at once, without the unfolding.

### States

| State | The card |
| --- | --- |
| Can be ordered | Parts 1 to 3 and 5 to 7 |
| Few left | The wheat badge, and the same words for screen readers |
| Sold out, or switched off | The picture at 40 % and grey, the pill on the tile, no deal badge, no add button; price and name stay. While "Notify me" is offered, its pill in the button's place: a bell and "Notify me", or a check and "We'll email you" once the customer waits |
| "Notify me" learnt that the size can be ordered again | The add button in the slot, the picture in colour, no pill ([back-in-stock emails](back-in-stock.md#what-the-api-refuses)) |
| No picture, or its file cannot be loaded | The Radhe mark ghosted on the tile with "coming soon" |
| Adding fails (cart full, the API refuses) | A red message at the top of the window; see [Cart](cart.md) |

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| Which pack size a card shows, and its place in the list | As answered | The API ([Catalogue](catalogue.md)) |
| Price, regular price, discount percentage, price per unit | Printed as answered | The API ([Prices and availability](../business-logic/prices-and-availability.md)) |
| Deal badge | `pricing.onSale` and the size can be ordered; the percentage is `pricing.discountPercent`, printed by `formatDiscount` ("−20%", German "−20 %") | The API gives the facts; the browser hides the badge on a size that cannot be ordered |
| The word on the deal badge | "Deal" / "Angebot" from the `product` texts; it gives way on a narrow card (see the layout) and the flame and the percentage stay | The browser |
| "Only N left" | The size can be ordered and `ordering.remaining` is 10 or fewer (`fewLeft`) | The API counts; the threshold is the shop's |
| The pill | `ordering.canOrder` is false; the text follows `ordering.reason` | The API |
| Brand line | The API's `brand`, unless it is empty or a placeholder such as "N/A" or "-" (`brandOf`) | The browser |
| Name | `formatProductName` and `formatPackSize` in `src/lib/format/product-name.ts`; the API's `displayName` is never printed | The browser |
| The quantity of the first press | The smallest quantity the size may be ordered in (`clampToOrdering` of `minQuantity`) | The API sets the limits; the browser applies them |
| What the heart saves | The product; see [Wishlist](wishlist.md) | – |

### The layout of the price row

The card is a container (`@container`) and decides by its own width, as it stands in grids and rows of every width.

| Card width | Price row |
| --- | --- |
| 14 rem or wider | The price at the left, as wide as its figures; a slot at the right takes the rest of the row, never less than 80 px (84 px from `sm`), 40 px high. The add button and the stepper stand at the slot's right end |
| Narrower than 14 rem | The price on a line of its own; the slot under it, the full width, its content at the right |

The slot is as large with the add button in it as with the stepper, so the price neither moves nor wraps differently when the stepper opens.

A card whose size cannot be ordered has no add button. The pill of "Notify me" is wider than the button and has a slot of its own (`notifySlot`): at the right end of the price row from 14 rem, on a row of its own under the price where the two do not fit side by side or the card is narrower, and the bell alone on the narrowest cards. The widths are in [back-in-stock emails](back-in-stock.md#on-a-product-card).

### The deal badge on a narrow card

The badge shares the top of the tile with the heart (36 px, 8 px from the edge), so its word gives way where the two would meet. The card decides by its own content width (a container query on the word):

| Content width of the card | Badge |
| --- | --- |
| 12.5 rem or wider | Flame, word, percentage, in both languages |
| 10.25 rem to 12.5 rem | English: flame, "Deal", percentage. German: flame and percentage ("Angebot" is longer) |
| Narrower than 10.25 rem | Flame and percentage |

**Worked example.** On a phone 412 px wide a card is 184 px wide and its content 168 px (10.5 rem): the English badge reads "Deal −20%", the German one "−20 %" behind the flame. In the rows of the product page (228 px cards) both languages show the word.

**Worked example, the first press.** A size with `minQuantity: 2` and `maxQuantity: 12`: the press puts 2 into the cart, the stepper shows 2, minus is the bin, and plus stops at 12.

### The Bestseller tag

Since 2026-12-27 (owner): "Add a premium, modern Bestseller tag". Since 2026-12-28 the tag follows the field `bestsellerTag` of the section a card stands in (owner: "true = every card of that section is marked, false or missing = none"; the backend's brief `radhe-api/docs/integration/prompts/retail-website-homepage-bestseller-tag.md`). Until then the shop marked the products of the sections with `source: "bestsellers"` on every card of the shop and on the product page; the live section "Bestsellers" is picked by hand, so no card was ever marked.

| Case | What happens |
| --- | --- |
| Which cards | Every product card of a section of the admin's homepage that answers `bestsellerTag: true`, on the home page and on the page of that section. `SectionCards` tells the card (`bestseller`), by `marksBestsellers` in `src/features/catalogue/homepage.ts` |
| Who decides | The API: `true` when the admin switched the tag on for the section, and always for a section with `source: "bestsellers"`. The shop reads neither the source nor the title of a section nor a tag of a product |
| `false`, or no such field (an API older than 2026-12-27) | No card of the section is marked |
| The same product elsewhere | Not marked: in a section without the tag, in the lists of all products and of a search, on a category page, in the built-in rows of the home page, in the rows of the product page and of the cart, in the wishlist. The product page shows no tag |
| Categories and brands | Never marked: their cards are other cards |
| A row or a grid | The same mark in both |
| Where on the card | The top left corner of the picture, first of the badges there (owner, 2026-12-28: "Give the Bestseller tag first priority. If other tags are present, display them below it."; the bottom left corner until then). Under it, one gap of 4 px apart and starting at the same edge: the deal badge, then "Only N left" |
| A size that cannot be ordered | The tag stands in the same corner, alone: such a card shows neither the deal badge nor "Only N left", and the pill "Sold out" has the bottom edge of the picture |
| Beside the heart | The heart has the top right corner. On a card whose inside is at most 8.25 rem wide (the rows of the home page on phones up to about 370 px) the tag is set in 11 px with less room at its ends, at most 7.25 rem in 10 px, so that the two keep a gap ([measured](#the-bestseller-tag-on-a-narrow-card)) |
| How fresh | With the homepage's answer: the catalogue's cache of five minutes |
| Words | "Bestseller" in English and in German (`product.badge.bestseller`) |
| Screen readers | The badges on the picture are part of the picture's link, which is hidden from them; the card says "Bestseller" as text after its name, as it says "Only N left" |

The pill has the height and the weight of the deal badge, carries the word alone (owner, 2026-12-28: "Remove the icon before the Bestseller text"; a small medal in wheat stood there until then) and does not move: only an offer shimmers.

#### The Bestseller tag on a narrow card

Measured in Chromium with the shop's style sheet and Inter on 2026-12-28, as a static page of the card's markup: the room between the badges and the heart, by the width of the card.

| Card | Where | The tag | Room to the heart |
| --- | --- | --- | --- |
| 126.7 px | A row of the home page on a phone 320 px wide | 10 px, 58.3 px wide | 0.4 px: they touch and do not overlap. The deal badge under the tag reaches 9.8 px under the heart there, as it did before the tag stood above it |
| 138 px | A grid on a phone 320 px wide | 11 px, 65.7 px wide | 4.3 px (1.5 px beside the deal badge) |
| 144.3 px | A row of the home page on a phone 360 px wide | 11 px, 65.7 px wide | 10.6 px |
| 150.9 px | The same row on a phone 375 px wide | 12 px, 78.5 px wide | 4.4 px |
| 158 px and wider | Grids on phones, every card on tablets and desktops | 12 px, 78.5 px wide | 11.5 px and more |

The badges stand 4 px apart at every width, and three of them (tag, offer, "Only N left") end 80 px under the upper edge of the picture, which is at least 110 px tall.

## Data and API

The card makes no request to show itself: it renders the entry of the list (`ProductSummary`) it is given, and carries the Bestseller tag when the section it stands in tells it to (`bestseller`). Its controls call the stores:

| Control | Store | Leads to |
| --- | --- | --- |
| Add button, stepper | `useCart` in `src/features/cart/cart.tsx` (`setQuantity`) | The visitor's cart in the browser, or the API for a signed-in customer; see [Cart](cart.md) |
| Heart | `useWishlist` in `src/features/wishlist/wishlist.tsx` | The browser's list or the API; see [Wishlist](wishlist.md) |

Both links of a card (the tile and the name) are `IntentLink`: the product page behind them is prefetched when the pointer, a finger or the focus arrives, not when the card scrolls into view. The picture comes in the API's three widths (320, 800, 1600 px); the browser picks one.

## Behaviour

**The leaves of the tap** (`leafBurst` in `src/features/cart/leaf-burst.ts`; owner, 2026-12-07, "Leaf Burst"). On the press nine leaves of 10 px, in two greens and the wheat of the shop, burst from the middle of the button in a fan over its upper half (36 to 62 px far), turn, fall 26 px and fade, in 780 ms. After 220 ms the cart icon bobs: the cart of the header from `md`, the cart tab of the tab bar on phones (the first visible element with `data-cart-target`). The leaves are one fixed layer that takes no click and is removed when they are gone; only transforms and opacity move. The same happens on the button of the product page. With the reduced-motion preference nothing bursts and the icon does not bob. The count of the cart has changed before the leaves start. Until 2026-12-07 the picture of the tile flew into the cart instead (owner, 2026-10-16).

**Motion.** The card lifts 4 px and its shadow deepens a little under the pointer, gliding for 300 ms (`shadow-lift`: a hairline, a close soft layer and one fall of 14 px drawn in under the card, so that it reads as the card standing a little higher and never as a dark frame or a glow; see [the shadow of a card in a row](../design-system/motion.md#hover-and-press)). The same lift shows while the keyboard's focus is on one of its links or buttons (`has-[:focus-visible]`), with the shop's outline on the control itself; a press on a control shrinks that control, not the card. The card stays lifted while the pointer rests anywhere on it, its lower edge included (`hold-pointer`; until 2026-12-20 the lift jumped, and a pointer on the lowest 4 px made the card shake: see [motion](../design-system/motion.md#hover-and-press)); the picture grows by 5 % (not with reduced motion). The stepper unfolds from the right; its number pops on every change. The add button shrinks to 94 % when pressed, and its trolley rolls once under the pointer. The band of light of the deal badge crosses it every 3.4 s (`deal-shimmer`); with the reduced-motion preference there is no band.

**Keyboard and screen reader.**

| Element | How it is announced |
| --- | --- |
| The card | An `article`; its name is a heading (`h3` unless told otherwise, `h2` in the product lists) |
| The picture link | Hidden from the tab order and from screen readers; the name links to the same page |
| The add button | "Add to cart: {name with size}" (German: "In den Korb: …"); the trolley is an icon without a text of its own |
| The deal badge | Part of the picture link, which is hidden from screen readers; the price row says the same in words ("Price", "Regular price") |
| After the press | "Added", through a status region, for 1.5 s |
| The stepper | A group "Quantity of {name}" with "One less", "One more" and, at the minimum, "Remove from cart"; the number is announced as it changes |
| The heart | A toggle "Save to wishlist: {name}" or "Remove from wishlist: {name}"; "Saved to your wishlist" is spoken |
| The pill of the reason ("Sold out") | Plain text, not a button |
| The pill of "Notify me" | A toggle "Notify me when {name} is back"; while the customer waits "We'll email you. Cancel the notification for {name}" |

**Many cards.** A list holds seventy and more controls. Each reads only its own number from the cart and its own answer from the wishlist and renders again only when that changes (`memo`).

**Phones.** The grid has two cards in a row and the rows show two and a sliver, so most cards are narrower than 14 rem and stack the price over the slot.

## Not built

- A choice of pack size on the card: each size is a card of its own, or is chosen on the product page.
- Stars or a rating: reviews are about orders ([Reviews](reviews.md)).
- A quick view, a comparison, or a second picture on hover.
- Storage badges ("Chilled", "Frozen") or badges from the tags of a product ("New", "Bestseller") on the card; storage and tags are filters of the lists. The Bestseller tag above is a section's, not a product's.
- A quantity field to type into: the stepper moves one by one.
- A word on the add button ("Add"): the button of 2026-11-25 opened to the left and said so; the trolley of 2026-12-07 is an icon alone.
- The flight of the picture into the cart: replaced by the leaves on 2026-12-07.

## Code map

| File | What it is |
| --- | --- |
| `src/components/catalogue/product-card.tsx` | `ProductCard`: the layout, the badges, the name, the price row with its slot |
| `src/components/catalogue/add-to-cart.tsx` | `AddToCart`: the round trolley (`look="card"`), the full button of the product page's phone bar, the stepper, the pill |
| `src/components/catalogue/deal-badge.tsx` | `DealBadge`: the badge of a reduced price, on the card and beside the price of the product page |
| `src/components/catalogue/bestseller-tag.tsx` | `BestsellerTag`: the tag of a bestseller, first of the badges on the picture of a card |
| `src/components/home/section-cards.tsx` | `SectionCards`: the cards of a section of the admin's homepage; the only place that sets `bestseller` |
| `src/components/catalogue/card-slot.ts` | `cardSlot`: the classes of the slot at the end of the price row; `notifySlot`: those of the slot of the pill of "Notify me" |
| `src/components/catalogue/notify-me.tsx` | `NotifyMeBell`: the pill of "Notify me" in the add button's place ([back-in-stock emails](back-in-stock.md)) |
| `src/components/catalogue/price.tsx` | `Price`: price, regular price, price per unit |
| `src/components/catalogue/product-image.tsx` | `ProductImage`: the picture in three widths, and the mark for none or a broken one |
| `src/components/catalogue/wishlist-button.tsx` | `WishlistButton`: the heart |
| `src/components/catalogue/intent-link.tsx` | `IntentLink`: a link prefetched on intent |
| `src/components/catalogue/product-grid.tsx` | `ProductGrid`: the cards of a list |
| `src/components/ui/quantity-stepper.tsx` | `QuantityStepper`, size `card` |
| `src/features/cart/leaf-burst.ts` | `leafBurst`: the leaves of the tap; `leafPath`: where each flies; the cart controls carry `data-cart-target` |
| `src/features/catalogue/availability.ts` | `orderingReason`, `fewLeft`, `FEW_LEFT` |
| `src/lib/format/product-name.ts` | `formatProductName`, `formatPackSize`, `productTitle`, `brandOf` |
| `src/lib/cart/guest-cart.ts` | `clampToOrdering` |
| `src/app/globals.css` | `surface`, `deal-shimmer`, `--animate-trolley-roll`, the animations |

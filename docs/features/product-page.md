# Product page

The page of one product, opened on one of its pack sizes: pictures, name, price, the choice of size, the row that puts it into the cart, what delivery and payment are like, the product's texts, and more products to go on with. It is one page for every pack size of the product: each size has an address of its own, and choosing another size changes the page in place.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | Phase 2 of the original plan, before 2026-10-11 (the log gives no day); one page for all pack sizes since 2026-10-16, pictures per pack size since 2026-11-11, this layout since 2026-11-30, the pictures on one white card since 2026-12-20, the texts as drawers in the right column since 2026-12-25 (tabs under both columns until then) |
| **Pages** | `/en/products/[slug]` · `/de/produkte/[slug]` |
| **Code** | `src/app/[locale]/(shop)/products/[slug]/page.tsx`, `src/components/catalogue/product-purchase.tsx`, `src/components/catalogue/product-gallery.tsx`, `src/components/catalogue/product-information.tsx`, `src/features/catalogue/nutrition.ts`, `src/components/catalogue/purchase-info.tsx`, `src/features/catalogue/best-value.ts`, `src/lib/catalogue/pictures.ts` |
| **API** | [Catalogue](../api/endpoints.md#catalogue), [Settings](../api/endpoints.md#settings-and-legal-texts) |
| **State** | The address bar (the pack size); the chosen size, the chosen picture and the number to add in component state; an open drawer is the browser's own (`details`); the fresh stock in the TanStack Query cache (`product-ordering`) |
| **Texts** | `product`, `home`, `common`, `nav`, `catalogue` |
| **Tests** | `e2e/catalogue.spec.ts` ("languages and addresses", "the cart of a visitor", "the shop at a glance"), `src/components/catalogue/product-information.test.tsx`, `src/features/catalogue/nutrition.test.ts`, `src/features/catalogue/best-value.test.ts`, `src/lib/catalogue/pictures.test.ts`, `src/lib/seo/title.test.ts`, `src/lib/seo/json-ld.test.ts`, `src/features/catalogue/availability.test.ts` |
| **Backend reference** | [store-api.md](../reference/backend/store-api.md) (section 7), [variant-images.md](../reference/backend/variant-images.md), [product-display-order.md](../reference/backend/product-display-order.md) |

## What the customer sees

From `md` two columns: on the left the pictures on a white card of their own, kept in view under the header while the right column scrolls and let go where that column ends; on the right, open on the page without a box, what the customer decides by, and under it the texts of the product as drawers that fold open. Under both columns three rows. On phones one column in the same order, and nothing stays in view.

| # | Region | Content | Shown when |
| --- | --- | --- | --- |
| 1 | Breadcrumbs | "Home", the product's categories, the product's name | Always |
| 2 | Gallery | The large picture of the chosen size on a white card; thumbnails beside or under it, two arrows and a counter on it; "Zoom" ([the gallery](#the-gallery)) | Thumbnails, arrows and counter with 2 or more pictures; without a picture the Radhe mark with "coming soon" |
| 3 | Headline | The name, and the chosen size after it in a quieter tone: "Basmati Rice (5kg)" | Always |
| 4 | Subtitle | The product's `subtitle`, else its `shortDescription` | When there is one |
| 5 | Price | The price of the chosen size, large; when reduced, in red, with the regular price struck through and the deal badge of the cards (a deep red pill with a flame, "Deal −20%", `DealBadge`; a pale chip with the percentage until 2026-12-07); then "Tax included.", a link to "Delivery and payment". A product with one size shows its price per unit before the note: "€4.00 / kg · Tax included." Under the price, since 2026-12-15, one muted line "Lowest price of the last 30 days: {price}" where the API states such a price below the regular one ([Prices and availability](../business-logic/prices-and-availability.md#automatic-discounts-and-the-lowest-price-of-the-last-30-days)) | Always |
| 6 | Pack sizes | Capsules on a recessed track, one per size, each with the size and its price per unit; a white thumb lies under the chosen one | The product has 2 or more sizes |
| 7 | Note line | "In stock", or "Only N left" in wheat; "Best value" when no other size costs less per unit; the delivery estimate of the settings behind a truck | The size can be ordered; each part when there is one |
| 8 | Buying row | The number, the button "Add to cart", the heart of the wishlist ([the buying row](#the-buying-row)) | The size can be ordered; else a pill "Sold out" or "Currently not available" with the heart beside it, and under the row "Notify me" while the shop offers it ([back-in-stock emails](back-in-stock.md)) |
| 9 | Limits | "At most {count} per order", "Minimum order: {count}" | See the rules |
| 10 | Delivery and payment | One white glass card: two rows with round green medallions (free delivery or the fee; the secure payment with the marks of Visa, Mastercard, American Express, Apple Pay, Google Pay and PayPal as pills of one width, as far as the API names them; never Klarna or Link), and "All about delivery and payment" on a tinted foot with a round arrow | Always |
| 11 | The texts of the product | Drawers under "Delivery and payment", in the right column: "About this product", "Ingredients and allergens", "Nutrition", "Product details" ([the drawers](#the-drawers)) | Always; a drawer without a text is left out |
| 12 | "More from {category}" | Up to 12 [cards](product-card.md) of other products, one per product, with "View all" to the category | The category holds another product |
| 13 | "Popular items" | The popular products of the [home page](home.md), without this product, with "View all" to all products | There is one |
| 14 | "Popular categories" | The categories with products as cards, with "See all" to the page of all categories, as the row of that name on the home page | There is one |

The page has no chips above the headline: the category is in the breadcrumbs, the brand in "Product details", the discount beside the price. The headline is 22 px on a phone, 24 px from `sm`, 28 px from `lg` and 30 px from `xl`, bold, with a line height of 1.2 (1.15 from `lg`): a name, smaller than the price under it (owner, 2026-12-25: "Reduce the product title font size … it currently appears too large"; it was 28 to 44 px). The three rows carry headings of the size the home page's rows have.

On phones a bar fixed above the tab bar repeats the name with the size, the price and the add control (the button, the stepper once the size is in the cart), so the button is always in reach.

### The gallery

`ProductGallery` (`src/components/catalogue/product-gallery.tsx`) draws the pictures of the chosen size on one white card, the surface of the product cards (`surface`). Nothing is drawn around the large picture a second time: it lies on the card itself, and the card's rounded corners are the only frame (owner, 2026-12-20; until then a white tile with an outline inside a glass box).

| Part | Content | Shown |
| --- | --- | --- |
| The large picture | A square that reaches the card's edges, with 20 px of white around the picture, 24 px from `sm` and 32 px from `lg`. The first picture of a size is the page's main picture and loads at once | Always; the Radhe mark with "coming soon" for a size without a picture |
| Thumbnails | Tiles with an outline, the chosen one ringed in leaf, on the same card. From `lg` a strip at the left of the picture, as tall as the picture, that scrolls inside; below `lg` a row under the picture that scrolls sideways | 2 or more pictures |
| Arrows | Two round buttons on the picture, "Previous picture" and "Next picture". They go around the ends: after the last picture comes the first | 2 or more pictures |
| Counter | "01 / 03" at the lower left of the picture | 2 or more pictures |
| "Zoom" | A chip at the lower right of the picture | A picture, and a pointer that hovers (`@media (hover: hover)`) |

A click on the picture or on "Zoom" doubles the picture around the pointer and asks for its large file (`ZOOM_SIZES`); moving the pointer moves the picture; a second click, Escape or leaving the tile lets go. The enlarged picture is cut at the card's edges and, beside the thumbnails, 12 px before their strip. Another picture or another size lets go too. On a touch screen there is no zoom of the shop's: two fingers enlarge the page as anywhere.

### The buying row

`BuyControls` in `src/components/catalogue/product-purchase.tsx`: one row with the number, the button and the heart, all 54 px high.

| | Before the size is in the cart | Once it is in the cart |
| --- | --- | --- |
| The number | Chosen on the page, from the minimum to the most that can be ordered. Nothing is sent | The quantity of the cart itself: every tap changes the cart at once. At the minimum, minus becomes "Remove from cart" |
| The button's place | "Add to cart · {amount}": puts that many into the cart. Leaves burst from the button, the cart icon bobs and "Added" is spoken | A pale green pill "In your cart" with an arrow, a link to the cart page (spoken: "In your cart: {name}. View cart") |
| The heart | Saves the product with the chosen size to the [wishlist](wishlist.md) | The same |

Each size has a number of its own: another size starts at its minimum. Taking the size out of the cart with the stepper brings the button back.

The row fits itself to its own width, not to the window's (a container query on the row):

| Width of the row | The button shows |
| --- | --- |
| Under 22 rem | The words alone: "Add to cart", in German the shorter "In den Korb" (`product.addCompact`) |
| From 22 rem | "Add to cart" · "In den Warenkorb" |
| From 27 rem | A cart icon before the words |
| From 32 rem | The amount after the words |

The pill "In your cart" shows its arrow from 22 rem and a check from 27 rem.

### The drawers

`ProductInformation` (`src/components/catalogue/product-information.tsx`) shows the texts of the product directly under the card "Delivery and payment", in the right column (owner, 2026-12-25: "expandable and collapsible drawers directly below 'All about delivery and payment' on the right side"; from 2026-11-30 until then they were tabs over one large glass pane under both columns). A drawer is a row between two hairlines, with no box, no ground and no shadow: a small leaf icon, the title, and a chevron in a circle that turns when the drawer is open (`Disclosure` with `look="row"`, the rows of the FAQ). Each drawer opens and shuts by itself, so several can be open at once. All of them are shut when the page opens, "About this product" too (owner, 2026-12-25, late evening: "all sections, including 'About this product', are collapsed by default"; until then the first one was open). The texts of a shut drawer are in the HTML the server sends all the same.

| Drawer | Content | Shown when |
| --- | --- | --- |
| "About this product" | The description, with its line breaks, and "Good for" with the uses as chips | There is a description or a use |
| "Ingredients and allergens" | "Ingredients" and "Allergens", each a small heading over its text (`Texts`): they are sentences, and a table would squeeze them into a narrow column | There is one of the two |
| "Nutrition" | A table (`Nutrition`): what the amounts are for ("Per 100 g") as its caption, then one row per nutrient with the amount at the right; a part of the row above ("of which saturates", "davon Zucker") is indented and quieter | There is a text |
| "Product details" | A table (`Facts`): Storage, Origin, Brand / manufacturer, Item number; a row without a value is left out | Always: the item number is always there |

"Brand / manufacturer" is the product's `food.manufacturer`, else its brand; a placeholder such as "N/A" counts as none (`brandOf`). The item number is the chosen size's and follows it.

**The tables.** The rows are by turns tinted (`leaf-50` at 70 %, with rounded ends) and plain, beginning with a tinted one; no lines and no frame. The name of a row is its header (`th scope="row"`), and the table carries the title of its drawer as its name.

**Nutrition as a table.** The API sends nutrition as one text of the admin, such as "Per 100 g: Energy 1525 kJ / 365 kcal, Fat 0 g, of which saturates 0 g, Carbohydrate 90 g, of which sugars 80 g, Protein 0 g, Salt 0 g." `nutritionTable` (`src/features/catalogue/nutrition.ts`) reads it into rows: the part before the first colon is the basis, the entries are parted by commas, semicolons or line breaks, and each entry is a name followed by its amount (from the first number on; a comma between two digits is a decimal comma, as in "0,5 g"). It is strict: when any entry is not a name with an amount, or fewer than two rows come out, there is no table and the text shows exactly as the admin wrote it, with its line breaks. Nothing is computed, rounded or translated.

**Worked example.** "Per 100 g: Energy 1525 kJ / 365 kcal, Fat 0 g, of which saturates 0 g" becomes the caption "Per 100 g" and three rows: "Energy" with "1525 kJ / 365 kcal", "Fat" with "0 g", and, indented, "of which saturates" with "0 g". "Rich in fibre and iron. Store in a cool place." has no amounts and stays a paragraph.

Every drawer is in the HTML the server sends, open or not, so a search engine and the browser's own search read all of them. The pictures stay in view beside the drawers while the page scrolls through them ([behaviour](#behaviour)).

### States

| State | What shows |
| --- | --- |
| The chosen size is sold out or switched off | The pill in the place of the number and the button (also in the phone bar), the heart beside it; no note line and no limits. The price, the pictures and the other sizes stay. While "Notify me" is offered: its block under the row, and its button in the pill's place in the phone bar ([back-in-stock emails](back-in-stock.md#on-the-product-page)) |
| Another size cannot be ordered | Its capsule has the size struck through and says "Sold out" or "Currently not available" in the place of its price per unit; it can still be chosen |
| A picture's file is gone | The Radhe mark in its place, never the browser's sign for a broken picture (`ProductImage`) |
| The product, or the size of the address, does not exist | The 404 page ([Error pages](error-pages.md)). A size Radhe Foods switched off is not listed and its address answers 404 |
| The API does not answer | The error page with "Try again" |
| The related products or the popular products cannot be read | That row is left out |
| The fresh stock cannot be read | The page keeps the stock it was rendered with |

## Rules

### Addresses

| Case | What happens | Decided by |
| --- | --- | --- |
| The address of a size | The slug of that size in the page's language: `/en/products/basmati-rice-5kg` · `/de/produkte/basmati-reis-5kg` | The API gives the slugs |
| The base slug of the product (`basmati-rice`) | A permanent redirect to the default size (`basmati-rice-1kg`) | The API picks the size, the shop redirects |
| The slug of the other language under this language's address | A permanent redirect to this language's slug | The shop |
| The language switch | Leads to the same size in the other language, also after the size was changed on the page (`LocaleAlternates`) | The browser |

### Choosing a pack size

Every size came with the page, so a change needs no request. A capsule is a link to the size's own address (it opens in a new tab with a modifier key, and a crawler can follow it); a plain click switches in place (`select` in `PackSizes`).

| Changes with the size | Stays |
| --- | --- |
| Headline, price with regular price and discount, the line of the lowest price of the last 30 days, pictures (starting at the size's main picture), the capsule under the thumb, the note line, the buying row and its number, limits, item number, the size the heart remembers, the phone bar | Breadcrumbs, subtitle, the texts of the drawers and which of them are open, delivery and payment, the rows below |
| The address (`history.pushState`) and the title of the tab | The description, canonical address and structured data the server sent for the size of the first address |

Back and forward move between the sizes that were looked at, still without a request.

The title of the tab is watched, not written once (since 2026-11-30): the router writes the title of the first address again whenever the address changes, and a change of size is one. `PackSizes` observes the page's head and puts the title right whenever it names another size of this product. Before that the tab kept the first size's name (found by the test "pack sizes switch on the product page in place", which had stopped at an earlier step until then).

**Worked example.** `/en/products/basmati-rice-1kg` shows "Basmati Rice (1kg)", the price €5.99 and, in "Product details", the item number `RF-00041` (the mock's data). A click on the capsule "5kg", which reads "€4.00 / kg", changes the headline to "Basmati Rice (5kg)", the price to €19.99, the item number to `RF-00042`, the beginning of the tab's title to "Basmati Rice (5kg)" and the address to `/en/products/basmati-rice-5kg`; the page is not loaded again. Back restores the 1 kg size.

### Best value

"Best value" (in German "Günstigster Grundpreis") stands in the note line of the size that costs least per kilogram, litre or piece. `bestValueOf` in `src/features/catalogue/best-value.ts` reads the price per unit the API states with every size (`pricing.basePrice`) and compares; it works no price out.

| The sizes of the product | "Best value" |
| --- | --- |
| One size | None |
| Sizes priced in different units (`basePrice.per` differs: a bag by the kilogram, a bottle by the litre) | None |
| Two or more sizes share the lowest `basePrice.amount` | None |
| One size has the lowest `basePrice.amount` | On that size, while it is the chosen one and can be ordered |

Only the sizes that can be ordered now are compared (`PackSizeNote` filters by the fresh `ordering` before it asks `bestValueOf`): a sold-out size is no offer, so the cheapest per unit of the others reads "Best value".

**Worked example.** Basmati Rice in 1 kg at `599` per kg and in 5 kg at `400` per kg: `400` is the lowest and no other size has it, so the 5 kg size reads "Best value" and the 1 kg size does not. Were both `400` per kg, neither would.

### The amount on the button

Before the size is in the cart the button names what the chosen number costs: the price of the chosen size as the page has it, times the number (`pricing.price × number`). It is the one figure the product page multiplies, and it is for the eye only: it is hidden from screen readers and nothing is sent with it. What the customer pays is the bill the API works out for the cart ([Cart and bill](../business-logic/cart-and-bill.md)).

**Worked example.** The 5 kg size at `1999` with the number 3: `1999 × 3 = 5997`, so the button reads "Add to cart · €59.97" where the row is 32 rem wide or more, and in German "In den Warenkorb · 59,97 €".

### Price, stock and limits

| Case | What shows | Decided by |
| --- | --- | --- |
| Price, regular price, discount, price per unit | Printed as answered for each size | The API ([Prices and availability](../business-logic/prices-and-availability.md)) |
| The lowest price of the last 30 days | The line under the price, when `pricing.lowestPriorPrice` of the chosen size is below its `regularPrice`; no line when it is `null`, absent or not lower | The API states both prices; the browser compares them |
| Can the size be ordered | `ordering.canOrder`, asked again when the page opens | The API |
| "Only N left" | `ordering.remaining` is 10 or fewer | The API counts; the threshold is the shop's |
| "At most {count} per order" | `maxQuantity` is below `remaining`: the product's own limit caps the quantity, not the stock (`cappedByLimit`) | The API sets, the browser compares |
| "Minimum order: {count}" | `minQuantity` is above 1 | The API sets |
| The number of the buying row | Starts at `minQuantity` and goes up to `maxQuantity`; a number chosen before the fresh stock arrived is brought back inside the two (`clampToOrdering`) | The API sets, the browser applies |
| "Add to cart" in the buying row | Puts the chosen number into the cart | The browser |
| "Add to cart" in the phone bar | Puts `minQuantity` into the cart; its stepper goes up to `maxQuantity` | The API sets, the browser applies |
| "Best value" | See [above](#best-value) | The API states the prices per unit, the browser compares |

**Worked example.** `ordering: { canOrder: true, minQuantity: 1, maxQuantity: 12, remaining: 37 }` shows "In stock" and "At most 12 per order", and the number runs from 1 to 12. With `remaining: 8, maxQuantity: 8` it shows "Only 8 left" and no limit line.

### Delivery and payment

Every number comes from the settings; nothing is promised that the API does not say (`PurchaseInfo`).

| Settings | First row | Its second line |
| --- | --- | --- |
| A free-delivery amount above 0 | "Free delivery across Germany" | "Free delivery from {amount}" · "Kostenlose Lieferung ab {amount}" |
| The same, delivery priced by the box | "Free delivery across Germany" | The same line (owner, 2026-12-20; "Free from {amount} per box (up to {weight})" from 2026-11-20 until then). What a box holds and what a further box costs is on the page the foot of the card leads to, and in the cart |
| No free-delivery amount, a fee above 0 | "Delivery across Germany" | "Delivery {fee} per order", or "… per box (up to {weight})" |
| No free-delivery amount, a fee of 0 | "Free delivery across Germany" | None |
| The settings cannot be read | "Delivery across Germany" | None |

The second row is always "Secure payment at checkout", with the ways of paying the API names now (`GET /v1/store/payment-methods`, since 2026-12-25): the sentence "Pay by credit or debit card, Apple Pay, Google Pay or PayPal securely through Stripe." (until 2027-01-01 "… on the secure page of Stripe.") and their marks (`PaymentMarks` with `look="pill"`), both in the order of the answer and shorter with fewer ways. **Klarna and Link are not shown in this row** (owner, 2026-12-29), neither as a mark nor in the sentence: `productPageWays` (`src/features/payments/payment-methods.ts`) takes the two out of the answer for this card alone; the footer, the cart, the other pages and the payment page of Stripe keep them ([Payments](payments.md#the-ways-of-paying)). The pills are all 70 px wide and stand in a grid, by the room the row has: all six in one line from 450 px (a window of about 1,250 px and wider, and a window of about 570 to 767 px), three to a line under that, two to a line on a phone of 320 px. While the API names none, the row reads "Securely through Stripe" and has no marks. With the mock the first row reads "Free delivery across Germany" and "Free delivery from €50.00". The delivery rules themselves are in [Shipping](shipping.md), the payment in [Payments](payments.md).

### The three rows under the product

| Row | Holds | Its link |
| --- | --- | --- |
| "More from {category}" | The products of the product's own category (the last breadcrumb); when that holds nothing else, those of its top-level category. It asks for 13 products with `view=product`, takes this product out and shows up to 12 | "View all" to that category |
| "Popular items" | The products the admin marked as featured, or, while none is, the first of the catalogue (`popularProducts`, as on the [home page](home.md)); without this product | "View all" to all products |
| "Popular categories" | Every parent category with at least one product, in the admin's order (`CategoryTiles`) | "See all" to `/en/categories` · `/de/kategorien` |

The order is fixed. A row without content is left out. The API knows no popularity: "popular" is the admin's choice of featured products and the admin's order of the categories.

## Data and API

```
server   GET /v1/store/products/{slug}                 404 → not found; other slug → redirect
         GET /v1/store/products?category=…&view=product&limit=13     related (up to two tries)
         GET /v1/store/products?featured=true&limit=8   popular (else ?limit=8)
         GET /v1/store/settings · GET /v1/store/categories
browser  GET /v1/store/products/{slug}                 when the page opens: fresh stock and pictures
```

| Call | Cached | On failure |
| --- | --- | --- |
| The product, on the server | 300 s, tag `catalogue` | `PRODUCT_NOT_FOUND` or `NOT_FOUND`: the 404 page; anything else: the error page |
| Related, popular | 300 s | The row is left out |
| Settings, categories | 300 s | The estimate and the numbers are left out; no category tiles |
| The product, from the browser | Fresh for 30 s in the tab | Ignored: the page's own data stays |

The page is not built ahead of time: it is rendered at the first visit and kept for 300 seconds (`revalidate = 300`).

**How stock stays current on a cached page.** A cached page can be five minutes old, and nothing is reserved before a payment. `PackSizes` therefore asks the API for the product when the page opens (one request for all sizes) and takes two things from the answer for every size: its `ordering` (the buying row, the note line, limits, the picker's "Sold out") and its pictures (`currentGalleryOf`: the API deletes a picture's file when the admin replaces it). Until the answer is there the page shows what it was rendered with. The name, the texts and the prices stay those of the page; the cart and the start of the checkout always price with the API ([Cart and bill](../business-logic/cart-and-bill.md)).

**For search engines.** The title names the pack size of the address (`productPageTitle`); the description is the admin's, else the short description, else the beginning of the description, else a sentence of the shop. Structured data: a `ProductGroup` with one `Product` per size (address, item number, price, in stock or out of stock, its own pictures) and a `BreadcrumbList`. More in [SEO](../architecture/seo.md).

## Behaviour

- **Layout.** From `md` the two columns are `minmax(0,1.04fr) minmax(0,1fr)`. The box of the pictures is `position: sticky` at `top-header` ([responsive layout](../design-system/responsive-layout.md)): its cell is as tall as the column beside it, so the box travels with the window until that column ends. An open drawer makes the right column longer, and the pictures stay beside it for as long; they are let go at the foot of that column and never lie over the rows below. Below `md` one column, and nothing sticks.
- **Gallery.** Every picture says what it shows: the admin's words for it, else the product with its size, and from the second picture on "…, picture 2 of 3" ([picture descriptions](../design-system/icons-and-images.md#picture-descriptions)). A thumbnail is a button "Picture 2 of 3" with `aria-pressed`, and shows its picture in the large tile; the arrows are buttons "Previous picture" and "Next picture". The counter is for the eye; the pressed thumbnail says the same. "Zoom" is a button with `aria-pressed`, and Escape lets go. The picture grows and shrinks in 300 ms. The main pictures of the other sizes are fetched when the page is idle (not on a connection that asks to save data), so a change of size shows its picture at once. A size without a picture never shows the picture of another size.
- **Picker.** The list is named "Pack size". The chosen capsule carries `aria-current="page"`; the white thumb slides to it in 420 ms. A reduced size shows its price per unit in red. From `sm` a track of few sizes is only as wide as they need (7 rem each); below `sm` it takes the width of the column. Every capsule keeps at least 5.5 rem, and a track of many sizes scrolls sideways.
- **Buying row.** The stepper is a group "Quantity of {name}" with "One less" and "One more"; before the size is in the cart, minus is switched off at the minimum. The button is named "Add to cart: {name}" whatever it shows. The pill "In your cart" rises once when it takes the button's place.
- **Drawers.** A region named "Product information" (its heading is for screen readers only). Each drawer is a native `details` whose title is a heading (`h3`) inside the `summary`: Tab reaches every title, Enter or Space opens and shuts it, and it works before any script has loaded. The content glides open where the browser can animate `details` (`disclosure-fold`). The amounts of the tables are set in tabular figures, so they stand under each other.
- **Add to cart.** Leaves burst from the button as on a card ([Product card](product-card.md#behaviour)); "Added" is spoken.

## Not built

- Reviews or stars of a product, and a drawer for them: customers review orders ([Reviews](reviews.md)), and the API has no reviews of a product.
- Nutrition values as fields of their own, daily reference amounts or a second column per portion: nutrition is one text of the admin, which the page reads into a table where it is a list ([the drawers](#the-drawers)).
- A separate large view of the pictures (a lightbox, full screen); zoom on a touch screen; videos.
- Typing a quantity: the number has no field.
- A line "{count} in your cart": the pill in the button's place says that the size is in the cart, the number says how many.
- The amount on the button of the phone bar, and a number chosen before adding there: that button adds the minimum.
- Tabs for the texts (they were tabs from 2026-11-30 to 2026-12-25), and one drawer that shuts when another opens: each opens by itself.
- The product's `highlights`, which the API sends and the page does not show.
- The GTIN on the page (it is in the structured data only), share buttons, "recently viewed".
- A page per brand: the brand is text in "Product details".

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/products/[slug]/page.tsx` | The page: reads the product, redirects, lays out the regions, puts the drawers together, metadata and structured data, the three rows |
| `src/components/catalogue/product-purchase.tsx` | `PackSizes` (the chosen size, fresh stock and pictures) and the parts that follow it: `PackSizeGallery`, `PackSizeHeadline`, `PackSizePrice`, `PackSizePicker`, `PackSizeNote`, `PackSizeSku`, `PackSizeWishlist`, `BuyControls`, `ProductPurchase` |
| `src/components/catalogue/product-gallery.tsx` | `ProductGallery` (the box, the arrows, the counter, the zoom), `GALLERY_SIZES`, `ZOOM_SIZES` and `usePicturesAhead` |
| `src/components/catalogue/product-information.tsx` | `ProductInformation`: the texts of the product as drawers; `Facts` (a table of names and values), `Texts` (labelled texts), `Nutrition` (the table, or the text as written) |
| `src/features/catalogue/nutrition.ts` | `nutritionTable`: the admin's nutrition text as rows, or `null` |
| `src/components/ui/disclosure.tsx` | `Disclosure`: one drawer |
| `src/components/catalogue/purchase-info.tsx` | `PurchaseInfo`: delivery and payment |
| `src/components/catalogue/payment-marks.tsx` | The marks of the ways of paying the API names, as chips or as pills: the official files of `public/payment-marks` |
| `src/components/catalogue/add-to-cart.tsx` | The pill of a size that cannot be ordered; the button with its stepper in the phone bar |
| `src/components/catalogue/wishlist-button.tsx` | The heart at the end of the buying row (`look="row"`) |
| `src/components/ui/quantity-stepper.tsx` | The number of the buying row (`size="lg"`, `look="field"`) |
| `src/features/catalogue/best-value.ts` | `bestValueOf` |
| `src/components/catalogue/breadcrumbs.tsx`, `src/components/catalogue/category-tiles.tsx`, `src/components/home/product-row.tsx` | Shared parts: breadcrumbs, "Popular categories", the rows |
| `src/lib/catalogue/pictures.ts` | `packSizesOf`, `galleryOf`, `currentGalleryOf`, `mainPicturesOfOtherSizes`, `srcSetOf` |
| `src/features/catalogue/availability.ts` | `orderingReason`, `fewLeft`, `cappedByLimit` |
| `src/lib/seo/title.ts` | `productPageTitle` |
| `src/lib/seo/json-ld.tsx` | `productJsonLd`, `breadcrumbJsonLd` |

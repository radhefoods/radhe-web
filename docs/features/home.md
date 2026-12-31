# Home page

The first page of the shop for every visitor: the banners of the admin (or, while none is live, the promise of the shop), then either the sections the admin arranged (products, categories or brands, since 2026-12-19; each as a row or as a grid, since 2026-12-20) or, while the admin's page is switched off, the built-in regions (the categories, the popular products, one row of products per category), and what customers say. Every product, price and picture on it comes from the API; the page arranges them.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | Phase 2 of the original plan, before 2026-10-11 (the log gives no day); in this make-up since 2026-11-02 |
| **Pages** | `/en` · `/de` |
| **Code** | `src/app/[locale]/(shop)/page.tsx`, `src/components/home`, `src/components/catalogue/category-tiles.tsx`, `src/features/catalogue/home.ts`, `src/features/catalogue/homepage.ts`, `src/features/catalogue/categories.ts` |
| **API** | [Catalogue](../api/endpoints.md#catalogue), [Homepage sections](../api/endpoints.md#homepage-sections), [Banners](../api/endpoints.md#banners), [Settings](../api/endpoints.md#settings-and-legal-texts), [Order reviews](../api/endpoints.md#order-reviews) |
| **State** | None of its own: the API, read on the server; the further cards of a row are kept in the row's component |
| **Texts** | `home`, `reviews`, `product`, `site` |
| **Tests** | `e2e/catalogue.spec.ts` ("the shop at a glance"), `e2e/homepage-sections.spec.ts`, `src/features/catalogue/home.test.ts`, `src/features/catalogue/carousel-track.test.ts`, `src/features/catalogue/homepage.test.ts`, `src/components/home/section-cards.test.tsx`, `src/features/catalogue/categories.test.ts`, `src/features/catalogue/delivery-promise.test.ts`, `src/lib/navigation/shop-link.test.ts`, `mocks/homepage.test.ts` |
| **Backend reference** | [store-api.md](../reference/backend/store-api.md) (sections 7, 17 and 30), [homepage.md](../reference/backend/homepage.md), [banners.md](../reference/backend/banners.md), [product-display-order.md](../reference/backend/product-display-order.md) |

## What the customer sees

The regions in reading order. A region without data is left out; the page never shows an empty heading.

| # | Region | Component | Data | Shown when |
| --- | --- | --- | --- | --- |
| 1 | Banner carousel | `HeroCarousel` in `src/components/home/hero-carousel.tsx` | `GET /v1/store/banners` | At least one banner is live |
| 1 | Hero band with the ticket | The page itself and `DeliveryPromiseCard` in `src/components/home/delivery-promise-card.tsx` | `GET /v1/store/settings` | No banner is live, or the banners could not be read |
| 2 to 4 | One region per section of the admin | `HomepageSections` in `src/components/home/homepage-sections.tsx` | `GET /v1/store/homepage` | The admin's page is switched on and answers a section |
| 2 | "Popular categories" | `CategoryTiles` in `src/components/catalogue/category-tiles.tsx` | `GET /v1/store/categories` | The admin's page is not shown, and a parent category holds a product |
| 3 | "Popular right now" | `ProductRow` in `src/components/home/product-row.tsx` | `GET /v1/store/products` | The admin's page is not shown, and the API answers a product |
| 4 | One row per category | `CategoryRow` in `src/components/home/category-row.tsx` | `GET /v1/store/products` per category | The admin's page is not shown, and the category's first page holds a card |
| 5 | "What our customers say" | `CustomerReviews` in `src/components/home/customer-reviews.tsx` | `GET /v1/store/reviews` | A review is published |

Between the hero and the reviews stands one of two pages, never a mix: the admin's sections, or the three built-in regions. The built-in regions are the page while the answer of `GET /v1/store/homepage` says `enabled: false`, holds no section, or does not arrive. So nothing changed for a visitor on the day the sections were built: the admin's page starts switched off.

The frame around the page (announcement band, header, footer, tab bar) is described in [Header, navigation and footer](header-navigation-footer.md). The home page has no trust items of its own: the three promises stand in the band above the header.

### 1. The hero

**With banners.** One slide per live banner in the admin's order, each picture in a box of its own ratio and never cropped. On phones the carousel runs edge to edge; from `sm` it is a rounded tile inside the page. The page's `h1` is the text `home.metaTitle` ("Indian groceries, delivered across Germany"), for screen readers only. Dots on a dark glass pill over the foot of the picture turn the slides; a single banner shows no dots.

**Without banners.** The dark woven band (`hero-band` in `src/app/globals.css`): the eyebrow "Straight from India", the headline `home.title`, the lead `home.lead`, the buttons "Shop now" (to `/en/products` · `/de/produkte`) and "How it works", and beside them the ticket:

| Part of the ticket | Text | Source | Left out when |
| --- | --- | --- | --- |
| Label | "In stock now" | Fixed | Never |
| Headline | "{estimate} to your door." | `delivery.estimate` of the settings, in the page's language | Without an estimate it reads "Delivered across Germany." |
| Tile "Delivery" | The fee | `deliveryFee.tiers[0].fee` | No tier |
| Tile "Free from" | The amount | `deliveryFee.freeFrom` | `null` |
| Tile "{days} to return" | The number of days | `returns.windowDays` | `0` or missing |
| Line "Per box of up to {weight}" | The weight of a box | `shipping.boxCapacity` while `shipping.boxBased` | Flat delivery fee, or both delivery tiles missing |
| Facts | "Payment: Securely at checkout" (it names no way of paying since 2026-12-25: those come from the API, and five names do not fit a fact), "Delivery area: All of Germany" | Fixed | Never |
| Seal | "Secure checkout" | Fixed | Never |

With the mock API the ticket reads "2 to 4 working days to your door.", €4.99, €50.00 and 14.

### 2 to 4. The admin's sections

Since 2026-12-19 the admin arranges the home page in the admin panel: any number of sections, each of products, categories or brands, in an order, with a title and a limit ([homepage.md](../reference/backend/homepage.md)). The shop shows one region per section in the order answered: the `title` as the heading, "View all" beside the arrows of a section that is a row ([where it leads](#view-all)), and every item of the answer, laid out as the admin chose for that section ([the layout of a section](#the-layout-of-a-section)).

| `type` of the section | A card | Leads to |
| --- | --- | --- |
| `products` | The [product card](product-card.md) of the lists, as the pack size the item names (`variantId`). A sold-out product stands in its place with "Sold out", as in the lists | The product page |
| `categories` | `CategoryCard`: picture, name, tagline, and no count of products (owner, 2026-12-25). A category without a picture shows the ghosted Radhe mark; no product picture stands in | The category page |
| `brands` | `BrandCard`, the category card for a brand: the picture the API sends (one product of the brand, whole on white) or the mark, and the name | The product list with `brand=<name>` |

The first four pictures of the first section load at once, as those of "Popular right now" do; every other picture loads lazily. A section is complete as answered, in either layout: the browser asks the API for no further cards.

#### The layout of a section

Since 2026-12-20 each section carries `displayLayout`, the admin's choice for that section alone ([homepage.md](../reference/backend/homepage.md), section 1.4). Products, categories and brands take both values.

| `displayLayout` | What shows | Arrows | Component |
| --- | --- | --- | --- |
| `horizontal_scroll` | One row that moves sideways, as before: it scrolls smoothly, follows a finger and snaps card by card | From `md`, while the row holds more than fits. One press moves the row by **one card** | `ProductRow` |
| `full_grid` | Every item at once, in as many lines as they need. Nothing scrolls sideways | None | `SectionGrid` in `src/components/home/section-grid.tsx` |
| Missing, or any other value | The row: an API older than 2026-12-20 sends none, and a later API may know a layout this shop does not | As the row | `sectionLayout` in `src/features/catalogue/homepage.ts` |

The head of the region is the same component in both (`SectionHeading`), the cards are the same cards (`SectionCards`), and the items and their order are the ones answered. Beside the layout one thing differs: a row carries "View all", a grid does not.

The columns of the grid are the cards a row shows at rest, with the row's gaps:

| Width | Columns | Gap |
| --- | --- | --- |
| Below `sm` (640 px) | 2 | 12 px |
| From `sm` | 3 | 16 px |
| From `lg` (1024 px) | 4 | 16 px |
| From `xl` (1280 px) | 5 | 16 px |

So from `sm` a card of a grid is exactly as wide as a card of a row above or below it, and their left edges line up. On phones the row shows two cards and a sliver of the third (44 % each); the grid shows two whole cards, a little wider. Every card of one line of the grid is as tall as the tallest of the line, and the lines are one gap apart. A last line that is not full stays at the left.

#### View all

Since 2026-12-27 (owner) every section that is laid out as a row carries "View all" beside its arrows, whether or not the admin switched "See all" on for it, and a section that is a grid carries none: it shows every item already. Until then the link showed in both layouts, and only where the admin had switched it on.

Where it leads (`viewAllLink` in `src/features/catalogue/homepage.ts`), the first of these that applies:

| The section | The link |
| --- | --- |
| `displayLayout: "full_grid"` | None: the heading stands alone |
| The admin named an address: `seeAll.linkUrl` with `isExternal: true` | The address, in a new tab with `rel="noopener noreferrer"` |
| The admin named a path: `seeAll.linkUrl` with `isExternal: false` | The path as a link in the page's language (`shopLink`), with the query string it carries |
| Products with `source: "deals"` | `/en/products?onSale=1` · `/de/produkte?onSale=1` |
| Products with `source: "new_arrivals"` | The same list with `?sort=newest` |
| Products with `source: "category"` | The page of `category.slug` |
| Categories with `source: "main"` | `/en/categories` · `/de/kategorien` |
| Every other section: picked by hand, `bestsellers`, `featured`, categories with `all`, brands | [The page of the section](#the-page-of-one-section): `/en/selection/[id]` · `/de/auswahl/[id]` |

The four lists are the ones a section follows: they hold everything of that kind, where the section holds its first `maxItems`. For the others the shop has no list of what the section holds, so the section has a page of its own. `seeAll.target` of the answer is not read any more: it named the list of all products for a section picked by hand, which is not what the section holds.

The admin's switch "See all" (`showSeeAll`) therefore decides nothing in the shop but one thing: the API answers the admin's address only while the switch is on.

The visible text is "View all" · "Alle ansehen"; a screen reader hears it with the title ("View all Deals & Offers" · "Angebote: alle ansehen"). The built-in rows and the rows of the product page say the same words.

#### The page of one section

`/en/selection/[id]` · `/de/auswahl/[id]` (`src/app/[locale]/(shop)/selection/[id]/page.tsx`), since 2026-12-27: the breadcrumbs ("Home", the title), the section's title as the headline, and every item of the section at once as the grid of a section, each the card of the home page, in the order and the number the API answered.

| Case | What happens |
| --- | --- |
| The data | `GET /v1/store/homepage`, the read of the home page (`getHomepage`), from which the section with the id of the address is taken. Nothing else is asked for: a section has no further pages, and no count is said |
| The section is not live: switched off, over, emptied, deleted, the homepage switched off, the answer not readable | "Not found" (404) |
| A section that is a grid on the home page | Has no link to its page, but the page answers when its address is typed |
| Search engines | `noindex, follow`: the items stand on the home page and in the lists already, and the address ends with the section |
| Freshness | Rendered at every visit like the home page (`revalidate = 0`), from the catalogue's cache of five minutes |

The id in the address is the section's id of the API: the API gives a section no name for an address.

#### The Bestseller tag

Every section of the answer carries `bestsellerTag` (since 2026-12-27; built on 2026-12-28 after the backend's brief `radhe-api/docs/integration/prompts/retail-website-homepage-bestseller-tag.md`). The API decides, the shop draws:

| The section answers | What its cards show |
| --- | --- |
| `bestsellerTag: true` (the admin switched the tag on for the section, or the section has `source: "bestsellers"`, which the API always answers with `true`) | Every product card of the section carries the mark "Bestseller" ([product card](product-card.md#the-bestseller-tag)), in a row and in a grid alike |
| `bestsellerTag: false` | No card of the section carries it |
| No such field (an API older than 2026-12-27), or anything that is not `true` | As `false` |
| A section of categories or of brands | Never: the API answers `false` there, and the cards of a category and of a brand have no such mark |

The mark belongs to the section (`marksBestsellers`, handed to the cards by `SectionCards`). The same product in a section without the tag, in the list of all products, in a search, on a category page, in the wishlist or on its own page is not marked because of it. The page of one section (`/selection/[id]`) is that section with all its items, so its cards are marked as on the home page. Nothing is read from the source of the section, from its title or from a field of a product.

### 2. Popular categories

The parent categories that hold at least one product (`shopCategories`), in the admin's order, as a row of `CategoryCard`: picture, name and tagline. "See all" leads to `/en/categories` · `/de/kategorien` ([Catalogue](catalogue.md)). A category without a picture shows the picture of the first product of its row (`standInPictures`); without either, the ghosted Radhe mark.

### 3. Popular right now

Up to eight [product cards](product-card.md), one card per product. "See all" leads to the list of all products. The first four pictures load at once.

### 4. One row per category

For every parent category with products, in the admin's order: the category's name as the heading, its tagline, "See all" to the category page, and a row of cards with one card per pack size "in rounds" (the smallest size of every product first). The server renders the first eight cards; the browser fetches the following pages as the visitor turns towards the end.

### 5. What our customers say

The heading row with the average as stars and as the text `reviews.summary` ("{average} of 5 from {count} orders") and the pill "All reviews" (to `/en/reviews` · `/de/bewertungen`), then the three newest published reviews as cards. The rules of a review are in [Reviews](reviews.md).

### States

| State | What shows |
| --- | --- |
| A section in the layout `full_grid` | All its items in lines, without arrows |
| A section whose layout the shop does not know, or without one | The row |
| The catalogue does not answer | Hero only (carousel or band); no categories, no rows. No error page: every list of the home page is read with a fallback |
| The settings do not answer | The ticket with "Delivered across Germany." and without tiles |
| The banners do not answer | The hero band |
| Nothing is marked featured | "Popular right now" shows the first eight products of the whole catalogue |
| The sections of the admin do not answer | The built-in regions, as if the admin's page were switched off |
| The admin's page is on, and no section has anything to show | The built-in regions: the API answers no section |
| A section is a grid | The heading without "View all" |
| A row's next page is on its way | Four grey cards at the end of the row; the first announces "Loading more products" |
| A row's next page fails | Nothing; the next scroll or turn asks again |

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| Which banners are live, their order, links and periods | Shown as answered | The API ([banners.md](../reference/backend/banners.md)) |
| A banner's link | `isExternal`: new tab with `rel="noopener noreferrer"`. A path of the shop: turned into a link in the page's language by `shopHref` in `src/lib/navigation/shop-link.ts`; an unknown path is used as it is and the proxy adds the language. No `linkUrl`: the picture is not a link | The browser |
| Whether the admin's sections or the built-in regions show | The sections, when the answer says `enabled: true` and holds a section the page can show; else the built-in regions (`homepageSections`) | The API's switch; the shop only reads it |
| What a section holds, in which order, how many, and whether sold-out products are in it | Shown as answered: nothing is sorted, filtered, cut or filled up | The API ([homepage.md](../reference/backend/homepage.md), section 2) |
| How a section is laid out | As its `displayLayout` says: `full_grid` is the grid, everything else the row (`sectionLayout`). The layout changes nothing about which items show, their order or their number | The API stores the admin's choice; how a row and a grid look is the shop's |
| How far an arrow moves a row | One card, for every row of the shop: the rows of the admin's sections, the built-in rows of the home page, the rows of the product page and of the cart (`rowTurn`; owner, 2026-12-20: "I want the carousel to move only one product per click". The rows outside the admin's sections moved by one screen until then). The distance is measured at the press: the width of the row's first card plus the gap of the row | The shop |
| A section of a type the shop does not know, or without an item | Passed over. The API answers neither today; a later type would otherwise break the page | The browser's side of the shop |
| Whether a section carries "View all" | A row does, a grid does not (`viewAllLink`; owner, 2026-12-27). The admin's switch for "See all" is not asked | The shop, by the layout the admin chose |
| "View all" with an address of the admin that is no `https://` address (external) or no path of the shop (internal) | The address is passed over, and the link leads where it would without one. The API refuses such addresses already | The shop, as a second guard |
| A "View all" path of the admin the shop does not know by name, or one with `#` | Used as it is; the proxy adds the language, as for a banner | The shop |
| Which cards carry the Bestseller tag | Every product card of a section that answers `bestsellerTag: true`, and no other card (`marksBestsellers`). A missing field is `false`. The source, the title and the products of a section are not asked | The API, by the admin's switch of the section and always for `source: "bestsellers"`; the look of the mark is the shop's |
| Which products are popular | The featured ones; while none is featured, the first of the catalogue (`popularProducts`) | The API marks, the shop picks the fallback |
| Which categories get a row, and their order | Parent categories with `productCount > 0`, in the API's order | The API; the filter is `shopCategories` |
| The cards of a row and their order | `view=variants_by_size`, eight per page | The API ([product-display-order.md](../reference/backend/product-display-order.md)) |
| A card arrives twice | Shown once: a `variantId` the row already shows is dropped (`moreRowCards`) | The browser |
| Prices, discounts, stock on the cards | Shown as answered | The API ([Prices and availability](../business-logic/prices-and-availability.md)) |

**Worked example, a banner link.** `linkUrl: "/categories/rice"` on the German page becomes the link `/de/kategorie/rice`; the category page then moves to its German slug. `"/products/basmati-rice-1kg"` becomes `/de/produkte/basmati-rice-1kg`. `"/some/other/path"` is not known by name and stays as it is.

**Worked example, "View all" of five sections.** A row "Angebote" with `source: "deals"` links to `/de/produkte?onSale=1` on the German page, with `seeAll: null` as well as with the admin's switch on. A row with `seeAll.linkUrl: "/products?brand=MDH"` links to `/de/produkte?brand=MDH`: the path is translated, the query string kept. One with `linkUrl: "https://example.com/recipes", isExternal: true` opens that address in a new tab. A row "Bestsellers" picked by hand (`source: "manual"`, `seeAll: null`, id `6b2f…47d`) links to `/de/auswahl/6b2f…47d`, the page with its twelve products as a grid. The grid "See All Categories" has no link.

**Worked example, the Bestseller tag.** The live homepage of 2026-12-28 answers five sections. "Bestsellers" is picked by hand (`source: "manual"`) and answers `bestsellerTag: true`: all twelve of its cards carry the mark. "Deals & Offers" and "New Arrivals" answer `false`: none of their cards carries it, also not the card of a product that stands in "Bestsellers" too. The two sections of categories answer `false` and show category cards. The product page of a product of "Bestsellers" shows no mark.

**Worked example, one card per press.** At 1280 px a row shows five cards of 230.4 px, 16 px apart, so card `n` begins 246.4 px times `n` from the row's start. The row stands at its start. "Scroll forward" scrolls it to 246.4 px: the second card is now the first in view. Pressed again while the row is still on its way, at 200 px, the row counts from the card it is nearest to (card 1) and goes to card 2, 492.8 px: a press always lands on the edge of a card (`rowTurn`). "Scroll back" at the start does nothing; the button is dimmed there. At 800 px the same row shows three cards of 240 px: a press moves it by 256 px, one card, and two cards stay in view from before.

**Worked example, a grid.** A section "Deals & Offers" with `displayLayout: "full_grid"` answers ten products. At 1280 px they stand in two lines of five; at 800 px in three lines of three and one card; on a phone in five lines of two. No arrow shows at any width, and no "View all" stands beside the heading.

**Worked example, a row that loads on.** A category has 60 cards, so its query has 8 pages. The server renders cards 1 to 8 and hands `pages = 8` and their ids to `CategoryRow`. When the visitor scrolls within one screen width of the end, the browser asks for page 2; `nextRowPage({ page: 2, totalPages: 8 })` is `3`, and after page 8 it is `null`: the forward arrow dims at the end. If page 2 answers the cards `h` and `i` while the row already shows `h` (the admin reordered meanwhile), `moreRowCards` adds `i` alone.

## Data and API

All calls are made on the server while the page renders. The first round decides which page shows; the products of the built-in regions are asked for only when those regions show.

```
round 1 (parallel)   settings · categories · homepage sections · banners · reviews
with sections        nothing more: the sections carry their items
without sections
  round 2 (parallel)   featured products
                       one request per parent category with products
  round 3              first products of the catalogue (only when nothing is featured)
later, in the browser   page 2, 3, … of a built-in row, on scroll or on the forward arrow
```

The categories are read in round 1 either way: the header of every page needs them, and the page shares that one read.

| Call | Query | Cached | On failure |
| --- | --- | --- | --- |
| `GET /v1/store/settings` | – | 300 s, tag `settings` | `null`: the ticket loses its numbers |
| `GET /v1/store/categories` | `locale` | 300 s, tag `catalogue` | Empty list: no categories, no rows |
| `GET /v1/store/homepage` | `locale` | 300 s, tag `catalogue` | `{ enabled: false, sections: [] }`: the built-in regions |
| `GET /v1/store/products` | `featured=true&limit=8` (`featuredQuery`) | 300 s, tag `catalogue` | Empty: the fallback below |
| `GET /v1/store/products` | `limit=8` (`catalogueQuery`), only without featured products | 300 s | No "Popular right now" |
| `GET /v1/store/products` | `category=<slug>&view=variants_by_size&limit=8` (`rowQuery`) | 300 s | That row is left out |
| `GET /v1/store/banners` | `locale` | Never (`no-store`) | Empty: the hero band |
| `GET /v1/store/reviews` | `limit=3` | See [Reviews](reviews.md) | No reviews section |
| `GET /v1/store/products` from the browser | `rowQuery(category, page)` | Not by the shop; the API answers from its own cache | The page stays due |

The page itself is rendered at every visit (`revalidate = 0`) from these cached answers, so a price on it is as old as on a category page, five minutes at most. The same holds for the admin's page: a section that is added, reordered, switched or given another layout, and the switch of the whole page, show after five minutes at most (plus the minute the API keeps its own answer). More in [Rendering and caching](../architecture/rendering-and-caching.md).

The page carries two blocks of structured data, `Organization` and `WebSite` with the search address; see [SEO](../architecture/seo.md).

## Behaviour

**The carousel.**

The fault of 2026-12-26 ("After manually switching banners two or three times, the carousel sometimes displays a blank area"): the jump from a copy back to its slide waited for the end of the glide, and a glide that a press cut short has no end. The track stayed on the copy, and the next swipe or the next step of the slideshow moved it one further, onto the empty ground behind the last picture, where it stayed. Now a track that is taken is first brought back among the slides, and no step can leave them.

The fault of 2026-12-31 ("I have added a banner link through the Admin Panel, but the banner is still not clickable"): the link was there (the admin panel saved it, the API answered `linkUrl`, and the page drew the picture inside its link), and a tap on a phone followed it. With a mouse nothing happened. The carousel took the pointer for itself (`setPointerCapture`) at every press, to follow a drag, and a browser sends the click of a taken pointer to the element that took it, here the frame of the carousel, so the link never heard of it. With a single banner there is nothing to drag, the pointer was not taken, and the banner could be clicked, which hid the fault. Now the pointer is taken only when the press becomes a drag.

| What | How |
| --- | --- |
| Autoplay | Every 6 s; the dot of the shown slide fills meanwhile |
| Autoplay waits | While the keyboard's focus is in it, a drag is under way or the tab is hidden, and while it is paused by its button (next row). Not under a pointer that rests on it (owner, 2026-12-25: \"Hovering does not pause or reset the existing autoplay timer\"; it waited there until then), and not after a click with the mouse |
| "Pause" · "Play" | Since 2026-12-27 (accessibility audit of 2026-12-26: content that moves by itself for more than five seconds needs a way to stop it). A round button before the dots, on the same dark glass pill, 24 px at least, reached with the keyboard: it shows the pause mark and is named "Pause" · "Pause" while the slideshow runs, the play mark and "Play" · "Abspielen" while it is stopped (a changing name, also as a tip). Pressed, the slideshow stands until the button is pressed again; a dot or a swipe still turns the slide and does not start it. Shown only where the slideshow runs by itself: not with a single banner, and not for a visitor who asked for less motion |
| After a swipe or a dot | The slideshow goes on, and the six seconds begin anew, so the slide the visitor chose is not taken away a moment later (owner, 2026-12-26: \"Automatic rotation stops after manually navigating between banners\"; until then a swipe or a dot stopped it for good, as the way to stop moving content) |
| Reduced motion | No autoplay; every change jumps |
| A press on a banner | The whole picture of a banner with a link is the link, with the hand of a link under a mouse; a press that does not move (less than 6 px) follows it, in the shop or in a new tab (the rules below), with a mouse, a finger or Enter on the shown slide. A banner without a link is a picture and nothing else. Fixed on 2026-12-31: with two or more banners a click with the mouse did nothing (the fault below) |
| Drag | The track follows the finger or the mouse; a drag of a fifth of the width or a quick flick turns the slide; a vertical movement scrolls the page instead; a drag never opens the banner's link. The carousel takes the pointer for itself only once the press has moved 6 px sideways, and gives up a press that leaves it before that. The track can be taken at any moment, in the middle of a glide too: it is read where it stands and carried on from there, and it comes to rest at most one slide from where it was taken |
| Loop | Seamless: after the last slide the first follows, and the other way round. A copy of the last slide stands before the first and a copy of the first after the last; on a copy the track jumps, unseen, to the slide itself, when the glide ends or, should that end not be told, 780 ms after it began. Nothing moves the track past a copy (`src/features/catalogue/carousel-track.ts`) |
| Screen reader | A region named "Offers and news", each slide a group "Slide 1 of 3", the dots buttons "Go to slide 1 of 3" (the shown one marked as the current), and a line that says which slide of how many is shown, announced only while the slideshow stands, so a running one does not talk. A picture's text alternative is the admin's (`image.alt` of the banner); a banner the admin gave no description is called "Radhe banner 1 of 3" · „Radhe-Banner 1 von 3“ (`home.carousel.picture`; owner, 2026-12-28: every picture has a description), so a linked banner always has a name ([picture descriptions](../design-system/icons-and-images.md#picture-descriptions)). The two copies that make the loop seamless are hidden from a screen reader and cannot be reached (`aria-hidden`, `inert`), so a slide that stands in the page twice is read once; slides that are not shown cannot be reached either |
| Pictures | The first loads at once with high priority. Once the page has loaded, the pictures of the shown slide's two neighbours are fetched ahead, so a slide never glides in without its picture; with more than three banners the others wait until the slideshow comes near them. The browser picks one of the API's three widths |

**The rows.** Two cards and a sliver on phones, three from `sm`, four from `lg`, five from `xl`. A row snaps card by card, scrolls smoothly, follows a finger and bleeds into the page gutter. From `md` two round arrows ("Scroll back", "Scroll forward") move it by one card per press, so the number of cards in view stays as it is. They are hidden while everything fits and no further page exists, and each is dimmed at its end of the row. A turn asked for at the end while a page loads goes on when the cards arrive.

**The grids.** A section in the layout `full_grid` has no arrows and no scroll box: its list is a grid, and the page scrolls past it. On a touch screen a swipe across it scrolls nothing sideways.

## Not built

- Other layouts than the row and the grid (a carousel of large tiles, a list, a different number of columns per section): the API knows the two, and the columns of the grid are the shop's.
- A grid that folds ("show more") or loads further lines: a grid shows every item of the answer, and the admin's limit (`maxItems`) is what keeps it short.
- Sections of other kinds than products, categories and brands (banners, free text, reviews): the API has none. The carousel stays the admin's banners, the reviews the shop's own region.
- A logo per brand: the API has no brands as records, so a brand's tile shows a product of the brand. The tile shows no number of products.
- A note that an external "See all" opens a new tab, and a different home page per customer, per device or per language beyond the titles.
- An offers section, "How it works" steps or a newsletter band on the home page ("How it works" is a page of its own, see [Help and support](help-and-support.md); the news of the shop have a band in the footer of every page, with a field that takes an email address, see [Header, navigation and footer](header-navigation-footer.md#footer)).
- Arrows on the carousel: dots, swipe and the pause button only. A pause while the pointer rests on it: the owner had that taken out on 2026-12-25; the brief of the accessibility audit of 2026-12-26 says "Keep the pause on hover", which was not there to keep, so it is left to the owner ([decision log](../decisions/decision-log.md)).
- Personal recommendations or "recently viewed": "Popular right now" is the same for everyone.
- A popularity ranking of categories: the order is the admin's; the API knows none.

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/page.tsx` | The page: reads everything, decides hero and regions, metadata and structured data |
| `src/components/home/hero-carousel.tsx` | The banner carousel: track, drag, dots, autoplay |
| `src/features/catalogue/carousel-track.ts` | Where the track of the carousel stands and where it goes next: the step of the slideshow, the jump from a copy to its slide, taking the track in the middle of a glide, where it rests when let go, which pictures are fetched ahead |
| `src/components/home/delivery-promise-card.tsx` | The ticket of the hero band |
| `src/components/home/homepage-sections.tsx` | `HomepageSections`: one region per section of the admin, by its type and its layout |
| `src/components/home/product-row.tsx` | `ProductRow` and `ProductRowItem`: the scrolling row with its arrows, shared with the product page and the cart. An arrow moves it by one card (`rowTurn`) |
| `src/components/home/section-grid.tsx` | `SectionGrid` and `SectionGridItem`: a section whose cards all show at once, in lines |
| `src/components/home/section-heading.tsx` | `SectionHeading`: the head of a row and of a grid, the heading with its tagline and the link to the full list. The link can be missing, a plain path or another site |
| `src/components/home/category-row.tsx` | A row that fetches its further pages in the browser |
| `src/components/home/customer-reviews.tsx` | The reviews section; `HOME_REVIEWS` is 3 |
| `src/components/catalogue/category-tiles.tsx` | The category cards as a row, or with `grid` as a grid (a section of the admin) |
| `src/components/catalogue/category-card.tsx` | One category as a card; `tileCardStyles` and `TileArrow`, which the brand card shares |
| `src/components/catalogue/brand-card.tsx` | `BrandCard`: one brand as a card in the same look |
| `src/components/catalogue/category-picture.tsx` | `PictureTile`, the picture tile of both cards, and `CategoryPicture` |
| `src/features/catalogue/home.ts` | `ROW_SIZE`, the three queries, `nextRowPage`, `moreRowCards`, `popularProducts`, `rowTurn` (where a press on an arrow scrolls a row to) |
| `src/features/catalogue/homepage.ts` | `homepageSections` (which sections show, or none for the built-in page), `sectionLayout` (row or grid), `viewAllLink` and `sectionHref` (where "View all" leads), `marksBestsellers` (whether the cards of a section carry the Bestseller tag), `brandLink` |
| `src/components/home/section-cards.tsx` | `SectionCards`: the items of a section as cards, for the home page and for the page of one section; tells a product card whether its section carries the Bestseller tag |
| `src/app/[locale]/(shop)/selection/[id]/page.tsx` | The page of one section |
| `src/features/catalogue/categories.ts` | `shopCategories`, `standInPictures` |
| `src/features/catalogue/delivery-promise.ts` | `deliveryPromiseOf`: free-delivery amount and box capacity from the settings |
| `src/features/catalogue/data.ts` | The server's readers of the catalogue, with their caching and fallbacks; `getHomepage` and `HOMEPAGE_OFF` |
| `src/lib/navigation/shop-link.ts` | A path of the API as a link of the shop: `shopHref` (a banner), `shopLink` (with a query string, "View all") |

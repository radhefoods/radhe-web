# Responsive layout

Every page is written for a phone first and widens in four steps. One utility, `container-page`, gives every section the same width and side gutter. Product lists step from two to five columns; a product card decides its own inner layout by its own width (a container query), because it stands in grids and rows of every width, and so does the buying row of the product page. On phones the everyday navigation moves to a tab bar at the foot of the screen, and the one action of a page floats above it. The values are in `src/app/globals.css` and in the components named below.

## Breakpoints

| Prefix | From | What changes there |
| --- | --- | --- |
| (none) | 0 | Phones: one column, the tab bar, floating bars, sheets from the bottom |
| `sm` | 40 rem | The gutter grows to 1.5 rem; sheets come from the right; toasts and the cookie banner move to a corner; the cart list becomes a grid with aligned columns; rows show three cards; the hero is a rounded tile inside the page |
| `md` | 48 rem | The header sticks to the top; account and cart appear in the header, each with its panel, and the tab bar goes; the phone bars of cart and product page go; filters are a row of pills instead of a sheet; rows get their arrows; the product page has two columns, and the box of its pictures stays in view |
| `lg` | 64 rem | The gutter grows to 2 rem; the announcement band and the category bar appear and the menu button goes; the search stands in the first row of the header, which draws together once the page is scrolled; the search dropdown has two columns and shows its key hints; cart and checkout have two columns with a summary that stays in view; the checkout's floating pill goes; the navigation of the account is a sidebar that stays in view; the sign-in pages show the form and the cover side by side; the footer has five columns; on the product page the thumbnails stand at the left of the picture, and the bar of the tabs stays in view and shows its icons |
| `xl` | 80 rem | Rows and wide lists show five cards; every group of the category bar has its own item (below, the last ones share "More"); the overview of the account has two columns under its greeting, and its four figures stand in one row |
| `2xl` | 96 rem | The five figures of the account's overview, while the coins are on, stand in one row (three and two from `xl`) |

`--breakpoint-xs` (26 rem) is defined in `@theme`; no class uses `xs:`. `2xl:` is used in that one place (`src/components/account/overview.tsx`). `src/components/cart/cart-summary-bar.tsx` asks the browser for `(max-width: 47.99rem)`, the same line as `md`, so that it does not fetch a bill on screens where it is hidden.

## The page container

| Utility or value | What it sets | Used by |
| --- | --- | --- |
| `container-page` | `width: 100%`, `max-width: 84rem`, centred; `padding-inline` 1 rem, 1.5 rem from 40 rem, 2 rem from 64 rem | Every section of the shop frame: the header bar, the category bar, pages, the footer |
| `max-w-[72.5rem]` | A narrower page | The checkout's page, under the header of the shop |
| `max-w-3xl` | A column of text, 48 rem | "Delivery and payment", an article of the blog. The legal pages had it until 2026-12-20 and the FAQ until 2026-12-25; both are as wide as the page since (`src/components/legal/legal-frame.ts`, `src/app/[locale]/(shop)/faq/page.tsx`). An answer of the FAQ is at most 60 rem wide inside its row |
| `lg:max-w-[54rem]` | The search field, centred in the first row of the header | `src/components/shell/header.tsx` |
| `lg:max-w-[80rem]` | The dark band as a rounded tile | The home page while no banner is live |
| `sm:container-page` | Edge to edge on phones, inside the page from `sm` | The hero carousel |
| `max-w-[65.625rem]` | The slab of the sign-in pages (1050 px), in the middle of the page | `AuthPage` in `src/components/auth/auth-page.tsx` |
| `max-w-xl` | A single card in the middle | The choice between sign-in and guest at the checkout |
| `lg:grid-cols-[13.5rem_minmax(0,1fr)]`, 3 rem apart | The account: its sidebar and the page beside it. The page's column is a container (`@container`): what stands in it widens by the column's room, `@[45rem]:` and the like, not by the window | `AccountFrame` in `src/components/account/account-shell.tsx` |
| `md:grid-cols-[minmax(0,1.04fr)_minmax(0,1fr)]` | The product page: the box of the pictures and, beside it, the column of the decision; the gap between them grows from 1.75 rem to 3 rem at `lg` and 4 rem at `xl` | `src/app/[locale]/(shop)/products/[slug]/page.tsx` |

The body is a column of at least the height of the window (`flex min-h-dvh flex-col`), and `main` takes the room that is left (`flex-1`), so the footer stays at the foot of a short page.

## Lists of products

| List | Phones | `sm` | `md` | `lg` | `xl` | File |
| --- | --- | --- | --- | --- | --- | --- |
| `ProductGrid` | 2 columns, gap 12 px | 2, gap 16 px | 3 | 4 | 4; 5 when `wide` | `src/components/catalogue/product-grid.tsx` |
| Product lists and search (`wide`) | 2 | 2 | 3 | 4 | 5 | `src/components/catalogue/product-listing.tsx` |
| The wishlist | 2 | 2 | 3 | 4 | 5 | `src/components/wishlist/wishlist-view.tsx` |
| A row (`ProductRowItem`) | 44% of the row each: two and a sliver of the third | 3 | 3 | 4 | 5 | `src/components/home/product-row.tsx` |
| All categories (picture cards) | 2 | 2 | 3 | 4 | 5 | `src/components/catalogue/category-directory.tsx` |
| The blog | 1 | 2 | 2 | 3 | 3 | `src/components/blog/blog-listing.tsx` |

A row bleeds into the gutter of the page on either side (`-mx-4 px-4`, `sm:-mx-6`, `lg:-mx-8`) so that a swipe on a phone runs edge to edge, snaps card by card (`snap-x snap-mandatory`, `scroll-px-*` equal to the gutter) and hides its scrollbar (`no-scrollbar`). The arrows show from `md`, and only while the row holds more than fits.

## Container queries

Two parts of the shop decide by their own width, not by the window's: the product card and the buying row of the product page.

### The product card

`ProductCard` (`src/components/catalogue/product-card.tsx`) is a `@container`; the width that counts is the width of its content. Its last row:

| Card width | The last row |
| --- | --- |
| Below 14 rem (two columns on a phone, rows on small tablets) | The price has a line of its own; the slot for the add button and the stepper stands under it, at the right, as wide as the card |
| From 14 rem (`@min-[14rem]:`) | Price and slot side by side on one baseline; the slot takes the room the price leaves (`flex-1`) |

The slot is 40 px high and never narrower than the stepper (`min-w-20`, `sm:min-w-21`), so the price neither moves nor wraps differently when the stepper takes the add button's place. The stepper is 80 px wide and 32 px high on phones, 84 by 36 px from `sm`. The name always keeps two lines (`line-clamp-2 min-h-10`), so prices and baskets of a row line up.

A card whose size cannot be ordered carries the pill of "Notify me" in the add button's place, while the shop offers it. The pill is wider than the button and has a slot of its own (`notifySlot` in `src/components/catalogue/card-slot.ts`), and the price row of such a card may wrap:

| Card width | The pill of "Notify me" |
| --- | --- |
| From 14 rem | At the right end of the price row; on a row of its own under the price where the two do not fit side by side |
| Below 14 rem | On a row of its own under the price, at the right |
| Below 10.25 rem (`@max-[10.25rem]:`) | Smaller: the words at 12 px, less padding |
| Below 9.25 rem in German (`[&:lang(de)]:@max-[9.25rem]:`) | The bell alone, a circle of 40 px: a phone 360 px wide |
| Below 8.25 rem in every language (`@max-[8.25rem]:`) | The bell alone |

### The buying row of the product page

The row of the number, the button and the heart (`ProductPurchase` in `src/components/catalogue/product-purchase.tsx`) is the container `@container/buy`. The column it stands in is half a page on a desktop and the whole page on a phone, so the window says little about its width:

| Row width | The button |
| --- | --- |
| Below 22 rem | The short word (`product.addCompact`), tighter padding, 15 px type on the pill "In your cart" |
| From 22 rem (`@min-[22rem]/buy:`) | The whole word; the arrow of "In your cart" |
| From 27 rem (`@min-[27rem]/buy:`) | An icon before the word; wider padding |
| From 32 rem (`@min-[32rem]/buy:`) | The amount after the word |

The buttons of the stepper in that row are `clamp(2.375rem, 12cqw, 2.75rem)` wide: 44 px, down to 38 px in a narrow row.

## Phones

### The header

Below `md` the header is not sticky: it scrolls away with the page. The logo, the language switch, the wishlist heart and the menu button share the first line; the search field takes a line of its own under them (`order-last w-full`). Account and cart are in the tab bar, as links to their pages; at the checkout, which has no tab bar, the page's "Back to the cart" leads to the cart. Below `lg` the announcement band and the category bar are hidden, and the menu button opens the categories.

### The tab bar

`TabBar` (`src/components/shell/tab-bar.tsx`) is fixed to the foot of the window below `md`: `glass-strong`, `rounded-t-3xl`, four tabs of 56 px height (Shop, Search, Cart, Account), the active one with its icon on a white thumb. It pads itself by `env(safe-area-inset-bottom)`. The cart tab is where a product lands when it is added ([motion.md](motion.md)). The checkout and the plain frame have no tab bar.

### What floats above it

| Bar | Shown | Position | File |
| --- | --- | --- | --- |
| Cart bar: units and total, one tap to the cart | Below `md`, once something is in the cart; not on the cart, the checkout, the sign-in and the product page | `inset-x-4`, `bottom: calc(4.75rem + env(safe-area-inset-bottom))`, at least 44 px high | `src/components/cart/cart-summary-bar.tsx` |
| Cart pill: total and "Checkout" | Below `md`, on the cart page | `inset-x-2.5`, `bottom: calc(4.25rem + env(safe-area-inset-bottom))` | `src/components/cart/cart-view.tsx` |
| Product bar: name, price, add to cart | Below `md`, on the product page | Full width, `rounded-t-2xl`, `bottom: calc(3.75rem + env(safe-area-inset-bottom))` | `src/components/catalogue/product-purchase.tsx` |
| Checkout pill: total and "Buy now" | Below `lg`, on the checkout | `inset-x-2.5`, `bottom: calc(0.75rem + env(safe-area-inset-bottom))` (no tab bar there) | `src/components/checkout/checkout-view.tsx` |
| Cookie banner | Until a choice is kept | Below `sm`: `inset-x-3`, `bottom: calc(4.75rem + env(safe-area-inset-bottom))`; from `sm`: bottom left corner, at most `max-w-md` | `src/components/shell/cookie-consent.tsx` |

Pages keep room for them: the footer ends with `pb-40` below `md` (`md:pb-7`), and its ground of leaf runs under them to the foot of the page, the checkout's `main` with `pb-28` (`lg:pb-16`), and the product page adds a spacer of 48 px below `md`.

### The folding menu

The menu button (44 px, `lg:hidden`) opens a `Sheet` with the categories in the groups of the category bar; a tap folds one group open at a time, and the group of the page the customer is on is open when the menu opens. The panel and the dialog code behind it are fetched when the button is first touched (`src/components/shell/mobile-menu.tsx`, `src/components/shell/mobile-menu-panel.tsx`). See [features/header-navigation-footer.md](../features/header-navigation-footer.md).

### Other changes on phones

| Element | On phones | Wider |
| --- | --- | --- |
| `Sheet` | From the bottom, at most `88dvh` high, with a grab handle | From the right, 26 rem wide, from `sm` |
| The topics of the FAQ (`FaqNav`) | One row that moves sideways, 28 px between two topics; it stays at the top of the window while the page moves, the header having left | From `md` it stays directly under the header; from `lg` 36 px between two topics. The seven topics of the live shop fit without moving from about 1280 px |
| Filters | Two buttons ("Filters", "Sort") that open one sheet | A row of pills with panels, from `md` |
| Cart line | Picture and texts in the first row; stepper, total and the two buttons share the second | One row, every column aligned across lines (`grid-cols-subgrid`), from `sm` |
| Account navigation | A strip of words from edge to edge that scrolls sideways, "Sign out" at its end; it stays at the top of a phone's screen | A sidebar of 13.5 rem without a box, a hairline at its edge, with the customer's name, three groups and "Sign out", from `lg` |
| Sign-in pages | The form, and under it the cover as a short card | Two halves side by side, from `lg` |
| Footer | The logo across the footer, "Shop" and "About us & FAQ" side by side, "Legal" across with its links in two columns, the contact details one under the other; the ground turns to leaf within 104 px | From `md` the three link lists side by side and the contact details two by two, and the ground turns to leaf within 150 px; five columns from `xl`, "Legal" still with two columns of its own |
| Hero | Edge to edge | A rounded tile, from `sm` |
| Search dropdown | One column: the left groups, then the right ones | Two columns with a line of key hints, from `lg` |
| Toasts | Across the top (`inset-x-3`) | Top right corner, at most `max-w-sm`, from `sm` |

## Sticky and fixed elements

| Element | Position | Layer |
| --- | --- | --- |
| The line of `NavigationProgress` | Fixed, top of the window, 3 px | `z-[60]` |
| The skip link, when focused | Fixed, `top-3 left-3` | `z-50` |
| `Sheet` and its dim; `Tooltip`; toasts; the cookie banner | Fixed (toasts: `top-3`) | `z-50` |
| The search form and its dropdown | The form is `relative z-50`, so it stays above its own dim | `z-50` |
| A menu of the category bar | Absolute, flush under the bar, as wide as the header | `z-50` |
| The panels of the account and of the cart | Absolute, 12 px under their tool, flush with its right edge; never wider than the window less 2 rem | `z-50` |
| The leaves that burst from an add button | Fixed | `z-index: 50` |
| The header of the shop and of the checkout | `md:sticky md:top-0` | `z-40` |
| The tab bar | Fixed, bottom | `z-40` |
| The phone bars (cart bar, cart pill, product bar, checkout pill) | Fixed, see above | `z-30` |
| The dims of the search, of the category bar and of the header's panels; the panel of a filter pill | Fixed; absolute | `z-30` |
| The box of the pictures on the product page | `md:sticky md:top-header`; its cell is as tall as the column beside it, so it is let go where that column ends | – |
| The summary of the cart | `lg:sticky lg:top-header` | – |
| The summary of the checkout | `lg:sticky lg:top-header` | – |
| The side column of the report page | `lg:sticky lg:top-header` | – |
| The sidebar of the account | `lg:sticky lg:top-header`; at most `calc(100dvh - 8.25rem - 1.5rem)` high, more scrolls inside it | The strip of entries: `sticky top-0` below `md`, where the header scrolls away; it scrolls with the page from `md` to `lg`, where the header stays |

The header that stays above them is, from `lg`, a first row of 4.75 rem (76 px), a hairline and the category bar of 3.125 rem (50 px): 127 px at the top of a page, and 115 px once the page is scrolled and the first row has drawn together to 4 rem (64 px). The announcement band above it (38 px) is not sticky. Between `md` and `lg` the sticky header is the logo's line and the search's line.

What stays in view stops at one place, `top-header`: the theme token `--spacing-header`, 8.25 rem (132 px), which is the 115 px of the scrolled header and 17 px of air. The summaries of cart and checkout, the side column of the report page, the sidebar of the account and the bar of the tabs on the product page use it from `lg`, the box of the pictures on the product page from `md`. `html` sets `scroll-padding-top` to the same token, for an anchor or a field brought into view; the panels of the checkout add `scroll-mt-24`, the documents of an order `scroll-mt-28`.

An element with `backdrop-filter` holds its fixed children; what must be fixed to the window from inside a frosted panel renders on `document.body` ([liquid-glass.md](liquid-glass.md)).

## Safe areas and small screens

| Rule | Where |
| --- | --- |
| `viewportFit: "cover"`, `width: "device-width"`, `initialScale: 1` | The `viewport` of `src/app/[locale]/layout.tsx` |
| `env(safe-area-inset-bottom)` added to the padding or the offset | The tab bar, the four phone bars, the cookie banner, the body and the footer of a `Sheet` |
| Heights in `dvh`, so the browser's own bars are counted | `min-h-dvh` on the body, `max-h-[88dvh]` on a sheet, the search dropdown (measured in pixels by `useRoomBelow`; until then `min(100dvh - 8.25rem - 1rem, 46rem)`), a menu of the category bar (`calc(100dvh - 12rem)`), the lines in the panel of the header's cart (`min(19rem, 40dvh)`), the sidebar of the account (`calc(100dvh - 9.5rem)`) |
| 16 px text in every field | `controlStyles`: iOS does not zoom into the field |
| `-webkit-text-size-adjust: 100%` | `html` |
| Nothing wider than the window | The category bar clips sideways only (`overflow-x-clip`); wide tables of a legal text scroll inside their own box; long German words in headlines may break (`hyphens: auto` in `font-display`) |

## Rules for a layout

1. Write the phone layout first; add `sm:`, `md:`, `lg:`, `xl:` only where the table of breakpoints says something changes.
2. A section of a page is a `container-page`; do not set a page width by hand.
3. A list of cards uses `ProductGrid` or `ProductRow`; a card is never given a fixed width in pixels.
4. Something fixed to the foot of a phone adds `env(safe-area-inset-bottom)`, stands above the tab bar where there is one, and the page keeps room for it.
5. A column that stays in view under the header of the shop stops at `top-header`. No part of the shop sets a place of its own.6. A component that appears in places of different widths decides by its own width (`@container`), not by the window's.

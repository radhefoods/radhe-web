# Catalogue

The lists a visitor browses: all products, the page of a category, and the page of all categories. Each list has filters, a sorting and pages, and its whole state is in the address, so every view can be linked, shared and reached with the back button. The cards are described in [Product card](product-card.md), the search in [Search](search.md).

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | Phase 2 of the original plan, before 2026-10-11 (the log gives no day); the filter panel 2026-10-15, the views 2026-10-24, the page of all categories 2026-10-25, as a directory from 2026-12-13, as a grid of picture cards since 2026-12-20 (five to a line on a desktop since 2026-12-25), the long description of a category 2026-12-25; no counts of products on category cards, on the chips of the sub-categories and beside the sorting since 2026-12-25 |
| **Pages** | `/en/products` · `/de/produkte`, `/en/category/[slug]` · `/de/kategorie/[slug]`, `/en/categories` · `/de/kategorien` |
| **Code** | `src/app/[locale]/(shop)/products/page.tsx`, `src/app/[locale]/(shop)/category`, `src/app/[locale]/(shop)/categories`, `src/components/catalogue`, `src/features/catalogue` |
| **API** | [Catalogue](../api/endpoints.md#catalogue) |
| **State** | The address bar; nothing is stored |
| **Texts** | `catalogue`, `filters`, `product`, `nav` |
| **Tests** | `e2e/catalogue.spec.ts` ("finding products"), `e2e/public.spec.ts` ("all categories"), `src/features/catalogue/listing-state.test.ts`, `src/features/catalogue/facets.test.ts`, `src/features/catalogue/categories.test.ts`, `src/features/catalogue/rich-description.test.ts` |
| **Backend reference** | [store-api.md](../reference/backend/store-api.md) (section 7), [product-display-order.md](../reference/backend/product-display-order.md), [category-descriptions.md](../reference/backend/category-descriptions.md) |

## What the customer sees

### All products

The heading "All products", the line "Everything Radhe has in stock, straight from India.", then the list (`ProductListing` in `src/components/catalogue/product-listing.tsx`).

### A category page

Breadcrumbs ("Home", the categories above, the category itself, not a link), the category's name as the heading, its description (or, without one, its tagline), its sub-categories as chips with their names alone (owner, 2026-12-25: "Dals & Lentils 35 → Dals & Lentils"), then the list. The list holds the products of the category and of its sub-categories. Below the list and its page numbers, directly above the footer, stands the long description of the category, when the admin wrote one.

### The long description of a category

A long, formatted text the admin writes for a category or a sub-category in a rich text editor, in English and in German (since 2026-12-25; the API has it since 2026-12-24). It arrives as `richDescription` of `GET /v1/store/categories/{slug}`: HTML in the language of the page, or `null`. The short `description` under the heading is another field and is untouched.

| Part | What it is |
| --- | --- |
| The section | One pane of `glass-strong` as wide as the list, named "About {name}" · "Über {name}" for a screen reader. It has no heading of its own: the text brings its headings, from `h2` down, under the page's `h1` |
| The text | A column of at most 60 rem (about 100 characters to a line on a wide screen), from `lg` a little larger and airier, as on the legal pages |
| Headings | `h2`, `h3`, `h4` in three clear steps (28, 21 and 18 px from `sm`; 24, 19 and 16 px on a phone), in the display type; more room above a heading than below it |
| Paragraphs, lists | One line of room between them; bullets and numbers in leaf; a list inside a point is indented |
| Bold, italic, underlined, struck through, sub- and superscript | As set; bold in the darker ink |
| Links | Leaf, semi-bold, underlined; the line thickens under the pointer. A link with `target="_blank"` opens a new tab and carries the `rel` the API wrote |
| A quote | A leaf line at its left, the text in ink and a touch larger |
| A line (`hr`) | A hairline with room above and below |
| A table | In a box with a hairline and round corners: the caption as its title, the head row on a wash of leaf, hairlines between the rows, the foot row smaller. A header cell is bold |
| The alignment | `style="text-align:…"` (`left`, `center`, `right` or `justify`) of a paragraph, a heading or a cell takes effect as it is: the shop's Content-Security-Policy allows `style` attributes |

| Case | What happens | Decided by |
| --- | --- | --- |
| `richDescription` is `null` (none in this language), or an older API sends no field | Nothing of the section is rendered: no pane, no name, no room | The API says whether there is a text |
| The text exists in the other language only | No section. The API never sends the other language in its place | The API |
| Page 2 and after of the list | No section: the text belongs to the category, not to a page of its products (`descriptionOfPage`) | The shop, as the API's document asks |
| The first page, sorted or filtered | The section shows | The shop |
| A table wider than the screen | It scrolls sideways inside its box (`rich-text-table`); the page never does. The box takes focus and is named "Table", so the arrow keys scroll it. Words in a cell stay whole | The shop |
| A long word or address outside a table | It wraps | The shop |
| A long text | Shown in full. Nothing is folded behind "Read more" | The shop |

The section is rendered by the server component of the page: the whole text is in the HTML the server sends, and the browser loads nothing of it afterwards. The API cleans the HTML with an allow-list, when it stores it and again when it answers, so the shop puts it into the page as it is and adds no cleaning of its own. One thing is added while rendering: every `<table>` gets its scrolling box around it (`withScrollingTables`), because the HTML has no wrappers and a table that scrolls inside itself loses what it is to a screen reader.

### The list

| Region | Content |
| --- | --- |
| Controls | Wide screens: one pill per filter, the two switches, "N products" and the sorting at the right. Phones: the buttons "Filters" (with the number of applied values) and "Sort", and "N products" |
| Applied filters | One wheat chip per applied value, each a link that takes that value off, and "Clear all filters" |
| Grid | Two cards in a row on phones, three from `md`, four from `lg`, five from `xl`; the first four pictures load at once |
| Pages | Numbers of one size and one shape (44 px, the current page the same shape in leaf) with an arrow at either end, only when there is more than one page |

### The page of all categories

One grid of picture cards (owner, 2026-12-20: "beautiful, premium and professionally designed category cards", without the sub-categories; `CategoryDirectory`). Under the heading "All categories" and its intro line, and beside them a pill of glass that counts the categories ("19 categories" · "19 Kategorien"):

| Part | What it shows |
| --- | --- |
| The grid | Every parent category with products, in the admin's order: two cards to a line on phones, three from `md`, four from `lg`, five from `xl` (owner, 2026-12-25: five to a line on a desktop; four from `xl` until then). These are the steps of the shop's product lists. The cards of a line are one height, and from `md` a card is between 228 and 314 px wide at every width of the screen |
| A card | One link to the category, in the build of the shop's category cards (white, soft corners, rising 4 px under the pointer): the picture, four to three and of one size on the whole page, with an arrow in its lower right corner that turns leaf under the pointer; under the picture the name (17 px; 18 px on the two wide cards of a small tablet) and the tagline, the tagline on two lines at most; nothing else: no count of products (owner, 2026-12-25; a leaf pill "N products" stood at the foot of the card until then, and the card ends under its texts now, with no room left for it). Nothing but the arrow lies on the picture: the admin's pictures carry the name of the category along their upper edge |
| The picture | The one the admin gave the category, cropped to the tile. Until there is one: the icon of the category, the icon of the header's menus, in a round medallion of glass on a wash of leaf |

The sub-categories are not on this page (owner, 2026-12-20: "Remove subcategories from the presentation of this page only"). They stay in the header's menus, in the phone menu, on the page of their category and in the filters; nothing of the category structure changed.

A product's picture does not stand in for a missing picture here as it does in the rows of the home page: a packshot on white beside the photographs is what made the page look patched on 2026-12-13.

**Worked example.** On 2026-12-25 the live shop has nineteen parent categories. At 1280 px the page shows them in four lines (five, five, five, four); a card is 230 px wide and its picture 214 by 161 px (243 px and 227 by 170 px from 1344 px on, where the page stops growing). At 1024 px they stand in five lines of four (the last with three), at 820 px in seven lines of three (the last with one), on a phone in ten lines of two (the last with one). The page scrolls sideways at none of these widths.

Before: from 2026-12-13 a directory, group by group (the groups of the header's bar as headings with a row of pills leading to them, each parent category a panel with a tile of 64 to 80 px and its sub-categories as tiles of one width); before that a grid of the home page's cards with the sub-categories as chips under each.

### States

| State | What shows |
| --- | --- |
| A change is on its way | The chosen value shows at once; the grid dims to 60 % and is marked busy |
| The list is empty without filters | "Nothing found" with "This category has no products yet." (a category) or the search's text, and the button "Show all products"; on "All products" itself the text `catalogue.emptyText` without a button |
| The filters leave nothing | "No products match", "Try removing a filter, or clear them all.", the button "Remove “{name}” to see N products" for the one filter whose removal brings back the most, and "Clear all filters" |
| A page number beyond the last | The 404 page |
| An unknown or hidden category | The 404 page |
| The API does not answer | The error page with "Try again" ([Error pages](error-pages.md)) |
| No category holds a product | "No categories to show right now. Please try again later." |

## Rules

### One card per product, or per pack size

| List | The shop asks for | One card is | Decided by |
| --- | --- | --- | --- |
| All products, a search | `view=variants_by_product` | A pack size; the sizes of a product stand together, smallest first | The shop (`listingView`) |
| A category page | No `view` | What the admin set for the category (`listingView` of the category; `variants_by_size` unless changed) | The admin, through the API |
| Rows of the home page | `view=variants_by_size` | A pack size, in rounds | The shop ([Home page](home.md)) |
| "More from …" on a product page, the search dropdown | `view=product` | A product, as its default size | The shop |

The order of the cards is the admin's unless a sorting is chosen. The rules of the views are in [product-display-order.md](../reference/backend/product-display-order.md).

### Filters

A filter with several values means "any of them"; different filters narrow each other. The values and their counts come from `GET /v1/store/products/facets`; a count says how many products choosing the value would leave.

| Filter | Label | In the address | Values | Shown when |
| --- | --- | --- | --- | --- |
| Brand | "Brand" | `brand`, repeated | The brands of the list | At least 2 brands have products |
| Storage | "Keep in" | `storageType`, repeated | `ambient` "Pantry", `chilled` "Chilled", `frozen` "Frozen" | At least 2 have products |
| Price | "Price" | `minPrice` and `maxPrice` in cents | The API's price bands, one at a time, or "Any price" | At least 2 bands have products |
| Pack size | "Pack size" | `packSize`, repeated (`500g`, `1kg`, `0.5l`, `6pcs`) | The sizes of the list | At least 2 sizes have products |
| Labels | "Highlights" | `tag`, repeated | The tags of the list; `bestseller`, `new` and `seasonal` are translated, any other shows with a capital letter | At least 1 tag has products |
| Reduced | "Offers" (switch) | `onSale=1` | – | Some products are reduced and some are not |
| In stock | "Orderable now" (switch) | `orderable=1` | – | Some can be ordered and some cannot |

A filter in use is always shown, so it can be taken off. While the list is narrowed, the panel keeps every value of the unfiltered list (`mergeFacets`): a value the other filters leave nothing for shows the count 0, is dimmed and cannot be chosen. A long list of values shows the first 8 (6 in the sheet) and the chosen ones, with "Show all {count}".

### Sorting, pages and counts

| Thing | Rule | Decided by |
| --- | --- | --- |
| Sorting | `sort`: "Recommended" (the default, not written in the address; while there is a search it is called "Relevance", the API's best answer first, see [Search](search.md)), `newest` "Newest first", `price_asc` "Price: low to high", `price_desc` "Price: high to low", `discount` "Biggest saving", `name` "Name A–Z" | The API orders |
| Page size | 24 cards (`PAGE_SIZE`) | The shop |
| Page | `page`, left out for page 1; every filter or sorting change goes back to page 1 | The shop |
| How many products the list holds | The facets' `total`, which counts products. Not on the screen (owner, 2026-12-25: "74 products" stood beside the sorting until then): the line is said to a screen reader only (`role="status"`, `sr-only`), so that a change of filters is still announced. The button "Show N products" of the phone sheet and the counts beside the values of a filter stay: they say what a choice would leave | The API |
| Number of pages | The list's `totalPages`, which counts cards | The API |
| Page numbers shown | The first, the last, the current and its two neighbours; gaps as "…" (`pageWindow`) | The shop |

**Worked example, counts.** A category holds 4 products with 6 pack sizes and lists one card per size. The page shows six cards, and a screen reader hears "4 products".

**Worked example, page numbers.** Page 5 of 10 shows `1 … 4 5 6 … 10`; page 1 of 3 shows `1 2 3`.

**Worked example, a price band.** The API answers the bands 0 to 199, 200 to 499 and 5000 upwards (cents, both ends inclusive). They read "Under €2.00", "€2.00 to €4.99" and "€50.00 and over" (`filterLabels`); choosing the second writes `?minPrice=200&maxPrice=499`.

### The address

A full example: `/en/products?q=dal&brand=MDH&brand=Amul&storageType=chilled&minPrice=500&maxPrice=999&onSale=1&sort=price_asc&page=2`. The parameters are the API's own names; defaults are left out, so the plain list has no query. Whatever arrives is checked before it is sent on (`parseListingState`), so a hand-edited address never produces an error:

| Parameter | Accepted | Otherwise |
| --- | --- | --- |
| `q` | 2 to 80 characters after trimming | Shorter: ignored. Longer: cut |
| `sort` | One of the six values (`relevance` reads as the default) | "Recommended" |
| `page` | A whole number from 1 to 500 | Page 1 |
| `brand`, `tag` | Up to 20 different values of at most 80 characters | The rest is dropped |
| `storageType` | `ambient`, `chilled`, `frozen` | Dropped |
| `packSize` | A number and a unit without a space (`g`, `kg`, `ml`, `l`, `pcs`) | Dropped |
| `minPrice`, `maxPrice` | Whole cents from 0; `maxPrice` not below `minPrice` | The price filter is dropped |
| `onSale`, `orderable` | `1` | Off |
| `priceBand` | `200-499` or `5000-`, sent by the form without scripts | Dropped |

### Other rules

| Case | What happens | Decided by |
| --- | --- | --- |
| The address names a category by the slug of the other language | A permanent redirect to the slug of the page's language | The shop's server; the API answers to either slug |
| Search engines | Searched, sorted and filtered views and a category without products say `noindex, follow`; page 2 and later of the plain list name themselves as canonical | The shop ([SEO](../architecture/seo.md)) |
| Which categories the page of all categories shows | Those with `productCount > 0` (`shopCategories`), parents and children alike | The shop |
| The groups of the page of all categories | Those of the header's bar, in its order, each category in the admin's order inside its group (`sectionsOf(navItems(…))`, [header](header-navigation-footer.md#rules)). A group is not a category and has no page | The shop |
| The tile of a category on that page | Its own picture, else its icon (`categoryIconKey`) | The API gives the picture, the shop the icon |

Prices, discounts and stock on the cards are the API's ([Prices and availability](../business-logic/prices-and-availability.md)).

### Brands

A brand is a text on a product. The shop has: the brand filter of every list (`?brand=`), the brand entries of the search dropdown, which lead to `/en/products?brand=<brand>`, the brand line on a card and the row "Brand / manufacturer" in the tab "Product details" of a product page (not a link). There are no brand pages and no list of all brands.

## Data and API

All calls are made on the server while the page renders.

```
category page    GET /v1/store/categories/{slug}        → 404, redirect, or the page
every list       GET /v1/store/products                  the cards of this page
                 GET /v1/store/products/facets           counts under the current filters
                 GET /v1/store/products/facets           counts without filters (only while narrowed)
empty + filters  GET /v1/store/products/facets           once per applied value, without it
all categories   GET /v1/store/categories
                 GET /v1/store/products                  per category without a picture (the home page's row request)
```

The long description is part of the category's answer: no call of its own. Every answer is cached for 300 seconds under the tag `catalogue`, so a text the admin saved shows after five minutes at most. The list pages are rendered per request (they read the query of the address); the page of all categories is kept for 300 seconds. A failure of the list, the facets or the categories of the page of all categories leads to the error page; a failed count for the "remove this filter" suggestion counts as 0. More in [Rendering and caching](../architecture/rendering-and-caching.md).

A non-empty list carries an `ItemList` block of structured data, a category page a `BreadcrumbList`.

## Behaviour

- **Changes apply at once.** Choosing a value replaces the address (`router.replace`, no scroll, no entry in the history per click) and the server renders the list again. Chips and "Clear all filters" are links.
- **Without scripts** the same form works: the pills open as plain `details`, and an "Apply" button sends the form.
- **Wide screens.** A pill opens a panel under it; one panel at a time; Escape or a press outside closes it. A pill with chosen values turns leaf and counts them; "Clear" inside empties that filter.
- **Phones.** "Filters" and "Sort" open one sheet titled "Filters": the sorting, then every filter as a section that is open and can be folded, then the switches. Its foot holds "Clear all filters" and "Show N products", which counts as the customer chooses and closes the sheet. Focus returns to the button that opened it.
- **Screen reader.** "N products" is a status and is announced when it changes; the applied filters are a list named "Applied filters"; each chip is named "Remove filter: {name}"; the pages are a navigation "Pages" with "Page 2 of 5" on every number.
- **Sub-category chips** scroll sideways on phones and wrap from `sm`.

## Not built

- "Load more" or endless scrolling on the lists: they have numbered pages. (The rows of the home page load on, see [Home page](home.md).)
- Brand pages, a brand index, a logo per brand.
- A free price range (slider or two fields): the price filter offers the API's bands.
- A choice of cards per page, or a switch between grid and list.
- Filters by `available` or `featured`, which the API accepts and the shop does not offer.
- "Read more" on a long description of a category: the text shows in full.
- A long description anywhere but on the category page: the API sends it with one category only, not with the tree, a homepage section or a product.

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/products/page.tsx` | "All products" and the search results |
| `src/app/[locale]/(shop)/category/[slug]/page.tsx` | A category page: breadcrumbs, heading, sub-categories, the list, the long description |
| `src/components/catalogue/category-description.tsx` | `CategoryDescription`: the section with the long description |
| `src/features/catalogue/rich-description.ts` | `descriptionOfPage` (first page only, none without a text), `withScrollingTables` (the box around a table) |
| `src/app/globals.css` (`rich-text`) | The look of every element of the text |
| `src/app/[locale]/(shop)/categories/page.tsx` | The page of all categories: the heading and the categories with products |
| `src/components/catalogue/category-directory.tsx` | `CategoryDirectory`: the grid of that page and its cards (`DirectoryCard`) |
| `src/components/catalogue/category-picture.tsx` | `CategoryPicture`: the tile of a category (picture, stand-in, icon or mark), shared with `CategoryCard`; `PictureTile` under it, shared with the brand card of the home page |
| `src/components/catalogue/product-listing.tsx` | The list: reads products and facets, empty states, pages |
| `src/components/catalogue/filters/listing-controls.tsx` | The controls: pills, switches, sorting, chips, the sheet |
| `src/components/catalogue/filters/facet-popover.tsx` | A pill with its panel |
| `src/components/catalogue/filters/facet-options.tsx` | The values of a filter with their counts |
| `src/components/catalogue/product-grid.tsx` | The grid of cards |
| `src/components/catalogue/breadcrumbs.tsx` | The breadcrumbs |
| `src/components/catalogue/category-card.tsx` | A category as a card of a row (home page, product page) |
| `src/components/ui/pagination.tsx` | The page numbers, shared with the blog |
| `src/features/catalogue/listing-state.ts` | The state of a list: parsing the address, the API query, the address of a state, applied filters, `pageWindow` |
| `src/features/catalogue/facets.ts` | `visibleFacets`, `mergeFacets` |
| `src/features/catalogue/filter-labels.ts` | The words of the filter values |
| `src/features/catalogue/categories.ts` | `shopCategories`, `standInPictures` |
| `src/features/catalogue/data.ts` | The server's readers with their caching |

# Search

The search field of the header and the page of results behind it. Every visitor uses it to find a product by a word of its name, its brand or its item number. The field suggests products, search terms, categories and brands while the customer types; Enter leads to the product list narrowed to the words.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | Phase 2 of the original plan, before 2026-10-11 (the log gives no day); the live dropdown since 2026-10-28; the dropdown as it is, with categories among the suggestions, since 2026-11-30; the plain field, the brands by relevance and no key hints since 2026-12-07; the wider field, the larger dropdown and its measured height since 2026-12-13 |
| **Pages** | The field: every shop page and the checkout. The results: `/en/products?q=…` · `/de/produkte?q=…` |
| **Code** | `src/components/shell/search-form.tsx`, `src/features/catalogue/category-search.ts`, `src/features/catalogue/brand-search.ts`, `src/app/[locale]/(shop)/products/page.tsx`, `src/features/catalogue/listing-state.ts` |
| **API** | [Catalogue](../api/endpoints.md#catalogue) |
| **State** | The address bar (`q`) for the results; the typed text and the open dropdown in component state; answers in the TanStack Query cache of the tab. Nothing is stored in the browser |
| **Texts** | `common` (the field and the dropdown), `product` (why an entry cannot be ordered, "Only {count} left", the count of a category), `catalogue` (the results page) |
| **Tests** | `e2e/catalogue.spec.ts` ("finding products"), `src/features/catalogue/category-search.test.ts`, `src/features/catalogue/brand-search.test.ts`, `src/features/catalogue/listing-state.test.ts` |
| **Backend reference** | [store-api.md](../reference/backend/store-api.md) (section 7, `GET /v1/store/products`) |

## What the customer sees

### The field

A white field with softly rounded corners in the header, with the placeholder "Search 2500+ products" (German: "Über 2.500 Produkte suchen"; the owner's words of 2026-12-07) and a magnifier at its start. A hairline runs around it. With the focus the hairline becomes one leaf line of 2 px along the edge of the field: its focus mark ([accessibility](../design-system/accessibility.md#focus)). Until 2026-12-07 a band of five colours ran along its rim and a violet line stood around it; both are gone, at the owner's word. At its end:

| Element | Shown | Does |
| --- | --- | --- |
| A cross, "Clear the search" | While the field holds text | Empties the field and keeps the focus in it |
| A leaf button with an arrow, "Search" | Always | Sends the form |

From `lg` the field stands centred between the logo and the tools and takes the room the row leaves it, at most 54 rem (owner, 2026-12-13; 42.5 rem before, which left a third of the row empty on a wide screen); on smaller screens it is a row of its own under the logo. It is a plain form that sends `q` to the product list, so it works before any script has loaded.

### The dropdown

With the focus in the field (a click, Tab, typing or an arrow key) the page behind dims and a panel of frosted glass unfolds under the field, exactly as wide as the field, with a quieter rim of colour and a light that follows the pointer. From `md` it has two columns, the words narrower than the products. What it holds (the numbers are those of 2026-12-13; they were 4, 4, 3, 4, 4 and 6 before):

| State | When | Left column | Right column |
| --- | --- | --- | --- |
| Loading | An answer is on its way | A spinner and "Searching …" | – |
| Empty field, or one character | Fewer than 2 characters typed | "Popular right now": up to 6 of the first products of the catalogue that are not featured, shown beside featured ones only | "Recommended for you": up to 6 featured products. While none is featured: "Popular right now" with the first 6 products of the catalogue, in two halves across the panel, so that no half of it stays empty. Under both columns, across the panel: "Popular categories", the first 8 parent categories as chips of one width (two to a row, three from `sm`, four from `lg`) |
| Results | 2 to 80 characters, after a pause of 250 ms | "Suggestions": up to 5 search terms; when there is none, one row "Search for “{q}”". "Categories": up to 4 categories of any level, each with its icon, "in {parent}" for a sub-category, and "{n} products". "Brands": the brands that belong to the search, at most 5, as rows; none where none belongs (see the rules) | "Products", with the API's total beside the heading: up to 6 products. At the foot of the panel, under both columns: "View all results for “{q}”" |
| Nothing | The API finds no product | "No products match “{q}”", "Check the spelling, or try a shorter or more general word.", and under "Browse a category" the first 4 parent categories | – |
| Error | The request failed | "The search is not available right now. Please try again in a moment." | – |

A group without entries is left out; with nothing to show for an empty field (no product and no category), no dropdown opens.

A product is a row: the picture (56 px), the brand in small capitals (left out when the admin gave none or a placeholder), and the name with the size, on two lines when one is too short for it. Only where there is something to say, a line under the name: a size that cannot be ordered says "Sold out" or "Currently not available" in red; one of which few are left says "Only {n} left" in wheat ([prices and availability](../business-logic/prices-and-availability.md)). At the end of the row stands the price, in red with the regular price struck through when it is reduced. The price per unit is not shown here (owner, 2026-12-07); it stands on the card and on the product page. The name of a category takes a second line too, instead of being cut, and so does a chip of the empty field.

"View all results" is the foot of the panel: it stays in place while the list above it scrolls, and it shows whenever there are results, also when all of them are in the panel (owner, 2026-12-13; before, a row under the products, shown only while the API had more): the list page shows every pack size as a card of its own and can be filtered.


Where each entry leads:

| Entry | Address |
| --- | --- |
| A product | Its product page |
| A search term, "Search for …", "View all results …" | `/en/products?q=<words>` |
| A category, as a row or a chip | Its category page |
| A brand | `/en/products?brand=<brand>`: the list filtered by the brand, without the typed words |

The dropdown closes on Escape, on a press on the dimmed page, when the focus leaves the form, and when an entry is followed or the form is sent. Following an entry or sending the form also takes the focus off the field, so a phone puts its keyboard away and the next visit to the field opens the dropdown again.

### The results page

The product list ([Catalogue](catalogue.md)) with the heading "Results for “{query}”" in place of "All products" and without the intro line. Filters, sorting and pages work as on every list and keep the words. An empty result shows "Nothing found", "We found nothing for “{query}”. Check the spelling or try a shorter word." and the button "Show all products".

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| What matches | Every typed word must begin a word of the product's name, subtitle, brand, tags, search keywords or the item number of one of its sizes; umlauts are folded | The API ([store-api.md](../reference/backend/store-api.md)) |
| The order of results | The admin's order unless a sorting is chosen | The API |
| The products of the dropdown | One entry per product (`view=product`). The shop asks for twelve and shows the first six; the other six only lend their names to the search terms | The API; the shop asks for that view |
| Whether "View all results" shows | Whenever the API finds a product | The browser |
| The cards of the results page | One card per pack size, the sizes of a product together (`view=variants_by_product`) | The API; the shop asks for that view |
| Fewer than 2 characters | The field refuses to submit (`minlength`); typed into the address by hand, `q` is ignored and the plain list shows | The browser (`parseListingState`) |
| More than 80 characters | The field takes no more (`maxlength`); a longer `q` in the address is cut to 80 | The browser |
| The categories of the dropdown | Matched in the browser against the category tree the header hands to the field; see below | The browser (`matchCategories` in `src/features/catalogue/category-search.ts`) |
| The icon of a category entry | The icon of the category ([header](header-navigation-footer.md#rules)); a sub-category whose own slug gives only the tag takes the icon of its parent | The browser |
| "Popular categories" and "Browse a category" | The first 8 and the first 4 parent categories, in the order the API answers them | The API orders, the browser cuts |
| How tall the dropdown is | As tall as its content, at most the room under the field and never more than 46 rem; see "Sizes" | The browser (`useRoomBelow`) |
| The brands of the dropdown | Chosen from the `brands` of the facets for the same words by `relevantBrands`; see below. Placeholders such as "N/A" are no brands (`brandOf`) | The API counts, the browser chooses |
| The search terms of the dropdown | Derived from the products found; see below | The browser (`termsOf`) |
| What a product entry says about its stock | `ordering` of the entry, worded by `orderingReason` and `fewLeft` | The API decides, the browser words |
| Which answer shows | Only the answer for the words in the field: answers are keyed by the words they were asked for | The browser |
| Search engines | A results page says `noindex, follow` | The browser ([SEO](../architecture/seo.md)) |

**How the search terms are made.** The browser takes the names and brands of the (at most 12) products the API answered, of which the dropdown shows six, splits them into words, and keeps a word when it has at least 3 characters, begins with one of the typed words (case and accents ignored) and is not the typed text itself. The words are ordered by how many products carry them; the first 5 show. The beginning that matches is marked in a term, in the name of a category and in a brand: bold, on a lilac ground.

**How the categories are found.** The API has no search of categories, and the category tree is on the page already (the header's menus are drawn from it), so the names are matched without a request. A category of any level matches when every typed word begins a word of its name; case and accents are ignored, and a name is split at everything that is not a letter or a digit ("Dals & Pulses" is "dals" and "pulses"). A category without products is left out. A name that begins with the first typed word comes first, then the category with more products; the first 3 show.

**How the brands are chosen.** The API answers every brand that has at least one product for the words, with the number of those products. Until 2026-12-07 the dropdown showed the first three of that list, whatever their share: there were nearly always three, and often two of them had next to nothing to do with the search. `relevantBrands` (`src/features/catalogue/brand-search.ts`) shows a brand only when it belongs:

| Kind | Rule | Order |
| --- | --- | --- |
| A brand the customer is typing | Every typed word begins a word of the brand's name; case and accents are ignored | First, the one with more products first |
| A brand that stands out among the products found | It has at least 2 of them, and at least half as many as the brand with the most | After those, the one with more products first |

At most 5 show (`BRANDS`; 4 until 2026-12-13); the number is a ceiling, never filled up.

**Worked example, the brands.** The counts are those of the shop's API on 2026-12-07.

| Typed | The API's brands | Shown | Why |
| --- | --- | --- | --- |
| "rice" (144 products) | India Gate 16, Annam 15, MTR 9, Acecook 7, … (55 brands) | India Gate, Annam, MTR | Half of 16 is 8: MTR is in with 9, Acecook out with 7 |
| "haldi" (94 products) | Haldiram's 87, AliBaba 1, Everest 1, … (8 brands) | Haldiram's | It is being typed, and no other brand has even 2 products. Before, "AliBaba" and "Everest" stood beside it |
| "moong" (20 products) | Haldiram's 4, AliBaba 3, TRS 3, Annam 2, Heera 2, Nived 2, … | Haldiram's, AliBaba, TRS, Annam, Heera | Six stand out; five is the ceiling |
| "chai", with one product each of two brands | Tata 1, Society 1 | None | One product is not enough |

**Worked example, the terms.** The customer types "ma". After 250 ms the browser asks `GET /v1/store/products?q=ma&limit=12&view=product` and `GET /v1/store/products/facets?q=ma`. Suppose the API answers two products, "Garam Masala" and "Kesar Mango", with a `total` of 2. `termsOf` yields "Masala" and "Mango" (each begins with "ma", each from one product; "Garam" and "Kesar" do not begin with "ma"), shown as "**Ma**sala" and "**Ma**ngo". "View all results for “ma”" stands at the foot of the panel. Had the API answered nine products, six would show, and the names of all nine would be read for terms. Enter with no entry chosen leads to `/en/products?q=ma`, whose heading is "Results for “ma”".

**Worked example, the categories.** With the tree of the unit test: "Rice" (75 products) with "Basmati Rice" (16) and "South Indian & Other Rice" (26); "Spices & Masalas" (228) with "Masala Blends" (74) and "Recipe Mixes" (0); "Dals & Pulses" (74).

| Typed | Found, in this order | Why |
| --- | --- | --- |
| "ri" | "Rice"; "South Indian & Other Rice" in Rice; "Basmati Rice" in Rice | "Rice" begins with the typed word; the two others hold a word that does, the one with more products first |
| "rice bas" | "Basmati Rice" in Rice | Every typed word must begin a word of the name, in any order |
| "mas" | "Masala Blends" in Spices & Masalas; "Spices & Masalas" | The name that begins with the typed word comes before the larger category |
| "recipe" | Nothing | "Recipe Mixes" holds no product |

## Data and API

The dropdown talks to the API from the browser; the results page is rendered on the server.

| Call | When | Kept fresh for | On failure |
| --- | --- | --- | --- |
| `GET /v1/store/products?featured=true&limit=6&view=product` | The dropdown opens | 300 s | The group is left out |
| `GET /v1/store/products?limit=12&view=product` | The dropdown opens | 300 s | The group is left out |
| `GET /v1/store/products?q=…&limit=12&view=product` | 250 ms after the last keystroke, 2 to 80 characters | 60 s | The error line |
| `GET /v1/store/products/facets?q=…` | With the request above | 60 s | No brands |
| `GET /v1/store/products?q=…&view=variants_by_product&limit=24` and the facets | The results page, on the server | 300 s, tag `catalogue` | The error page |

The categories cost no call: the field is handed the tree the layout read for the header (`GET /v1/store/categories`, on the server). No request is repeated on failure (`retry: false`); a request whose words are outdated is cancelled. The typed text is debounced by `useDebounced`: one request per pause, not per key.

## Behaviour

**Keyboard.**

| Key | Effect |
| --- | --- |
| Arrow down, arrow up | Opens the dropdown when closed; else moves through the entries in the order they are drawn, the left column before the right one and what stands under both last, wrapping round; arrow up from the field goes to the last entry |
| Enter | With an entry chosen: opens it. Otherwise: submits the field and leads to the results |
| Escape | Closes the dropdown |

The order of the entries: with an empty field the popular products, the recommended products, the category chips; with results the terms, the categories, the brands, the products, "View all results"; when nothing is found, the categories to browse.

**Screen reader.** The field is a combobox named "Search" that controls a listbox named "Suggestions"; every entry is an option, and the chosen one is announced through `aria-activedescendant`. The headings over the groups are for the eye; the groups carry the same words as their label. "No products match …" and the error are spoken through a status region, since they are not options.

**Motion.** The dropdown unfolds in 320 ms and glides to the height of its content, a change of content fades over 150 ms, and the entries appear one beat after another (`reveal-stagger` in `src/app/globals.css`); folded up, it leaves the page after 220 ms. The reduced-motion preference stills all of it ([motion](../design-system/motion.md)).

**Sizes.** The field is 48 px high; from `lg` 54 px, and 48 px once the page is scrolled. The dropdown is as tall as its content, never taller than the room under the field and never more than 46 rem (41 rem until 2026-12-13); more scrolls inside it, under a thin scrollbar, while "View all results" stays at its foot. The room is measured, not guessed (`useRoomBelow`): from the foot of the field down to the foot of what the customer sees, less 12 px of air above and below. What the customer sees ends at the foot of the window, on a phone at the top of the tab bar (the panel lay under it before), and with the on-screen keyboard open at the keyboard (the visual viewport). It is measured again whenever the window, the keyboard or the page moves, once per painted frame; with very little room the panel keeps 192 px. Until the first measurement the room under the header stands in (the height of the window less 132 px and 16 px). An entry chosen with the arrow keys stops clear of the foot that stays (`scroll-padding`). Only an entry chosen with the arrow keys is scrolled into view: an entry under the pointer is in view already, and scrolling for it moved the list under the pointer and cut its top off (corrected on 2026-12-07).

**Smaller screens.** Below `md` the dropdown holds one column, the left groups before the right ones. The tab "Search" of the tab bar leads to the product list, where the field is at the top of the page.

**Pictures.** A product without a picture shows the Radhe mark without a caption.

## Not built

- Tolerance for typing mistakes, synonyms or matches inside a word: the API matches the beginnings of words.
- Blog posts or help pages among the suggestions. The blog has a search of its own ([Blog](blog.md)).
- A key that leads to the field from anywhere on the page, and a line that names the keys of the dropdown. Both were there from 2026-11-30 (the key "/" and "↑ ↓ to move, Enter to open, Esc to close") and went on 2026-12-07 at the owner's word; the arrow keys, Enter and Escape work as before. The single key went with its sign: a shortcut of one character that nothing on the screen names and that cannot be switched off is a barrier for people who use speech input.
- The price per unit in the suggestions (removed on 2026-12-07).
- A list of recent searches: the shop keeps nothing in the browser that it does not need.
- Popular search terms: the API has no such data. "Popular right now" and "Popular categories" are the first products and the first categories of the catalogue.
- The words of a search in the header's field on the results page: the field starts empty on every page, and the heading names the words.
- A brand page: a brand suggestion leads to the product list filtered by that brand ([Catalogue](catalogue.md)).
- Adding to the cart from the dropdown: an entry leads to the product page.

## Code map

| File | What it is |
| --- | --- |
| `src/components/shell/search-form.tsx` | `SearchForm`: the field, the queries, the content of the dropdown, keyboard and motion; `termsOf`, `highlight`, `entriesOf`, `useRoomBelow` |
| `src/components/shell/tab-bar.tsx` | Carries `data-tab-bar`, by which the dropdown finds the bar it must end above |
| `src/features/catalogue/category-search.ts` | `matchCategories`: the categories for the words typed; `fold`: lower case without accents |
| `src/features/catalogue/category-icon.ts`, `src/components/catalogue/category-icon.tsx` | The icon of a category entry |
| `src/features/catalogue/availability.ts` | `orderingReason`, `fewLeft`: what an entry says about its stock |
| `src/components/shell/header.tsx` | Places the field (`id="header-search"`) and hands it the category tree |
| `src/app/[locale]/(shop)/products/page.tsx` | The results page: heading, title and `robots` for a search |
| `src/features/catalogue/listing-state.ts` | `parseListingState` reads and checks `q`; `listingView` chooses the view |
| `src/components/catalogue/product-listing.tsx` | The list and its empty state |
| `src/components/catalogue/product-image.tsx` | The pictures of the entries |
| `src/lib/format/product-name.ts` | The names of the entries; `brandOf` |
| `src/lib/seo/json-ld.tsx` | `websiteJsonLd`: the search address a search engine may offer |

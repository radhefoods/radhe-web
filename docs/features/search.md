# Search

The search field of the header and the page of results behind it. Every visitor uses it to find a product. The search itself is the API's ([search.md](../reference/backend/search.md)): it understands slips ("Basmti"), spellings that sound the same ("Magi", "Tuwar Dal"), other names of a thing ("Chickpeas" and "Kichererbsen" find Chana), parts of words and pack sizes ("Rice 5kg Daawat"), and puts the best answer first. **The shop shows what the API answers, in the order it answers.** It does not match, rank, correct or filter.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | Phase 2 of the original plan, before 2026-10-11 (the log gives no day); the live dropdown since 2026-10-28; the dropdown as it looks since 2026-11-30 and 2026-12-13; **the search of the API, the corrections, and the field that keeps every letter since 2026-12-14** |
| **Pages** | The field: every shop page. The results: `/en/products?q=…` · `/de/produkte?q=…` |
| **Code** | `src/components/shell/search-form.tsx`, `src/lib/format/highlight.ts`, `src/app/[locale]/(shop)/products/page.tsx`, `src/components/catalogue/product-listing.tsx`, `src/features/catalogue/listing-state.ts` |
| **API** | [Catalogue](../api/endpoints.md#catalogue) |
| **State** | The address bar (`q`) for the results; the text of the field in the field itself (it is not controlled), a tidied copy of it and the open dropdown in component state; answers in the TanStack Query cache of the tab. Nothing is stored in the browser |
| **Texts** | `common` (the field and the dropdown), `product` (why an entry cannot be ordered, "Only {count} left", the count of a category), `catalogue` (the results page), `filters` ("Relevance") |
| **Tests** | `e2e/catalogue.spec.ts` ("finding products"), `src/lib/format/highlight.test.ts`, `src/features/catalogue/listing-state.test.ts`, `mocks/server.test.ts` (the search of the mock) |
| **Backend reference** | [search.md](../reference/backend/search.md) (all of it; sections 6, 8 and 10 are the shop's), [store-api.md](../reference/backend/store-api.md) (sections 7 and 28) |

## What the customer sees

### The field

A white field with softly rounded corners in the header, with the placeholder "Search 2500+ products" (German: "Über 2.500 Produkte suchen"; the owner's words of 2026-12-07) and a magnifier at its start. A hairline runs around it. With the focus the hairline becomes one leaf line of 2 px along the edge of the field: its focus mark ([accessibility](../design-system/accessibility.md#focus)). While the field is empty it keeps room at its end for the button alone (60 px below `sm`, 64 px from there, 72 px from `lg`), and for the cross beside it (108 px) once something is typed (since 2027-01-02): with the room of both at all times the placeholder was cut short on a phone of 360 px ("Search 2500+ produ…"). Both placeholders stand whole from 360 px; at 320 px the English one just fits and the German one is shortened with an ellipsis. At its end:

| Element | Shown | Does |
| --- | --- | --- |
| A cross, "Clear the search" | While the field holds text | Empties the field and keeps the focus in it |
| A leaf button with an arrow, "Search" | Always | Sends the form. It stands 6 px from the top, the right and the bottom edge of the field and is as high as the room between them, at every height of the field, with corners of 14 px that run with the field's 20 px (since 2026-12-25; a pill of a fixed height until then, which stood a hair off the middle and whose round ends did not follow the field's corners) |

From `lg` the field stands centred between the logo and the tools and takes the room the row leaves it, at most 54 rem (owner, 2026-12-13); on smaller screens it is a row of its own under the logo. It is a plain form that sends `q` to the product list, so it works before any script has loaded.

On the results page the field holds the words of the search; on every other page it is empty when the page arrives (see "The text of the field").

### The dropdown

With the focus in the field (a click, Tab, typing or an arrow key) the page behind dims and a panel of frosted glass unfolds under the field, exactly as wide as the field, with a light that follows the pointer and no line of any kind around it: the pane and its fall onto the dimmed page (`glass-pop-plain`; owner, 2026-12-26: "Completely remove the unwanted coloured outline border surrounding the search results dropdown"). Until then it carried a rim of two colours (`prism-edge`, mint and sky) and under it the white hairline of the panels that hang from a control ([liquid glass](../design-system/liquid-glass.md)).

| State | When | What it holds |
| --- | --- | --- |
| Empty field, or one character | Fewer than 2 characters typed | Unchanged since 2026-12-13. "Popular right now": up to 6 of the first products of the catalogue that are not featured, beside "Recommended for you": up to 6 featured products; while none is featured, "Popular right now" in two halves across the panel. Under both: "Popular categories", the first 8 parent categories as chips of one width |
| Searching | 2 to 80 characters, and no answer to keep | A spinner and "Searching …" |
| Results | The API found products | The four kinds of the answer, each as it came: "Suggestions" (`terms`), "Categories", "Brands", "Products" with `products.total` beside the heading. At the foot of the panel: "View all results for “{q}”" |
| Nothing, with other searches | No product, and `search.alternatives` not empty | "No products match “{q}”" and, under "Try:", one chip per alternative: "{query} ({total})" |
| Nothing | No product, no alternative | "No products match “{q}”", "Check the spelling, or try a shorter or more general word.", and under "Browse a category" the first 4 parent categories |
| Error | The request for the words in the field failed | "The search is not available right now. Please try again in a moment." After `429`: "Please try again in a moment." |

**Each kind as it comes.** The shop draws the entries of a kind in the order of the API and never fills a kind up. A kind with an empty list is not drawn: no heading, no placeholder row. One row is the shop's own: "Search for “{q}”" stands under "Suggestions" when the API offers no term and products were found.

| Kind | An entry shows | Leads to |
| --- | --- | --- |
| Suggestion (`terms[]`) | `text` | `/en/products?q=<text>` |
| Category (`categories[]`) | The shop's icon of the category (from the tree of the header, by `id`), `name`, "in {parent.name}" for one below another. No count of its products (since 2026-12-25) | Its category page, by `slug` |
| Brand (`brands[]`) | `name` | `/en/products?brand=<name>`: the list filtered by the brand, without the typed words |
| Product (`products.items[]`) | The picture (56 px), the brand in small capitals (left out for a placeholder such as "N/A"), the name with the size, the price (red beside the struck regular price when reduced), and only where there is something to say a line "Sold out" / "Currently not available" in red or "Only {n} left" in wheat ([prices and availability](../business-logic/prices-and-availability.md)) | Its product page: `slug` is the one of the pack size shown |

A search that names a pack size ("rice 5kg") is answered with entries that already are that size: name, price and address. The shop shows them as they come.

**Marks.** Every text of the dropdown comes with `highlight`: pairs `[start, end)` of character positions. The shop marks exactly those parts, bold on a lilac ground, in a suggestion, the name of a category, a brand, and the name and the brand of a product. It never looks for the typed letters in a text: "Magi" marks "**Maggi**", "Basmti" marks "**Basmati**", and a product found by another name ("Chickpeas" finds "Chana Dal") has no mark at all.

**How the API read the words.** From `search` of the answer:

| `search` says | The dropdown shows |
| --- | --- |
| `correction: null` | Nothing |
| `correction.applied: true` | A quiet line at the top: "Showing results for **{correction.query}**". The entries are those of the corrected words |
| `correction.applied: false` | The first entry: "Did you mean **{correction.query}**?", which leads to `/en/products?q=<correction.query>` and is reached with the arrow keys like every entry |
| No product, `alternatives` not empty | "Try:" with the chips above |

"View all results" keeps the typed words in either case.

**On screens.** How many entries of each kind the API is asked for depends on the room the panel has (`ROOM` in `search-form.tsx`, the one place for these numbers):

| Screen | Products (`limit`) | `terms` | `categories` | `brands` | Layout |
| --- | --- | --- | --- | --- | --- |
| Phone, below `md` (48 rem) | 5 | 3 | 2 | 2 | One column: suggestions, products, categories, brands |
| Tablet, `md` to `lg` | 6 | 4 | 3 | 3 | Two columns: suggestions, categories and brands on the left, products on the right |
| Desktop, from `lg` (64 rem) | 8 | 6 | 4 | 5 | The same two columns |

They are upper limits. The chips of the empty field and of "Try:" are at least 44 px high on a phone, the rows everywhere.

Where an entry of the empty field or of "Browse a category" leads: a product to its page, a category to its page.

The dropdown closes on Escape, on Tab, on a press on the dimmed page, when the focus leaves the form, and when an entry is followed or the form is sent. Following an entry or sending the form also takes the focus off the field, so a phone puts its keyboard away and the next visit to the field opens the dropdown again.

### The results page

The product list ([Catalogue](catalogue.md)) with the heading "Results for “{query}”" (the typed words) in place of "All products" and without the intro line. Under the heading, from `search` of the list's answer:

| `search` says | The page shows |
| --- | --- |
| `correction.applied: true` | "Showing results for **{correction.query}**" |
| `correction.applied: false` | "Did you mean **{correction.query}**?"; the marked words are a link to the same list with `q=<correction.query>` (filters and sorting kept) |
| No product, `alternatives` not empty | In the empty box: "No products match “{query}”." and "Try:" with one button per alternative, "{query} ({total})", each searching for its `query` |
| No product, no alternative | "Nothing found", "We found nothing for “{query}”. Check the spelling or try a shorter word." and "Show all products" |

**Sorting.** No `sort` is sent unless the customer chose one: the API then puts the best answer first. While there is a search the first entry of the sort menu is "Relevance" (German: "Relevanz"), and it is the chosen one; without a search that entry is "Recommended", as before. Both are the list without a sorting of the customer's, so "Relevance" never has to be sent; `sort=relevance` typed into the address reads as that default. Filters, pages and the cards work as on every list and keep the words. A product that offers the pack size of the search shows only the card of that size: that is the API's answer.

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| What a search finds | Every word must be found in the product; slips, sounds, other names, parts of words and pack sizes are understood ([search.md](../reference/backend/search.md), sections 3 and 4) | The API |
| The order of results | The best answer first unless the customer chose a sorting (section 5 there) | The API |
| The search terms of the dropdown | `terms` of the answer, in its order | The API |
| The categories of the dropdown | `categories` of the answer, in its order | The API |
| The brands of the dropdown | `brands` of the answer, in its order; a placeholder is never among them | The API |
| The products of the dropdown, and how many there are in all | `products.items` and `products.total` of the answer | The API |
| Which parts of a text are marked | `highlight` of each entry | The API |
| A correction, "Did you mean?", other searches to try | `search` of the answer | The API |
| The pack size an entry or a card shows | The entry of the answer | The API |
| How many entries of a kind are asked for | The room of the panel on the screen (`ROOM`) | The browser |
| The row "Search for “{q}”" | Shown when the API offers no term and found products | The browser |
| Whether "View all results" shows | Whenever the API finds a product | The browser |
| The icon of a category entry | The icon of the category in the shop's tree ([header](header-navigation-footer.md#rules)), looked up by `id`; a sub-category whose own name gives none takes that of its parent; a category the tree does not hold takes the tag | The browser |
| "Popular categories" and "Browse a category" | The first 8 and the first 4 parent categories, in the order the API answers them | The API orders, the browser cuts |
| What a product entry says about its stock | `ordering` of the entry, worded by `orderingReason` and `fewLeft` | The API decides, the browser words |
| The cards of the results page | One card per pack size, the sizes of a product together (`view=variants_by_product`) | The API; the shop asks for that view |
| How many products the results hold | `total` of the facets call, which takes the same `q`. Said to a screen reader, not on the screen ([Catalogue](catalogue.md#sorting-pages-and-counts)) | The API |
| Fewer than 2 characters | No request; the dropdown of the empty field. The field refuses to submit (`minlength`); typed into the address by hand, `q` is ignored and the plain list shows | The browser (`parseListingState`) |
| More than 80 characters | The field takes no more (`maxlength`); a longer `q` in the address is cut to 80 | The browser |
| What is sent | The text of the field without blanks around it and with one blank between two words. The field itself is never trimmed or cut | The browser (`tidy`) |
| When the API is asked | Once, 200 ms after the last change, from 2 characters on; not while an input method composes a character | The browser |
| Which answer shows | Only the answer for the words in the field counts as the answer. While it is on its way the last one stays, dimmed; a request for outdated words is cancelled | The browser |
| How tall the dropdown is | As tall as its content, at most the room under the field and never more than 46 rem; see "Sizes" | The browser (`useRoomBelow`) |
| Search engines | A results page says `noindex, follow` | The browser ([SEO](../architecture/seo.md)) |

### The text of the field

Customers reported that letters they typed disappeared. **The cause** (found on 2026-12-14, and shown on the live shop that day): the field was a controlled input whose state began empty. On a slow connection a customer can type before the script of the page has taken over. React keeps such text in the field when it takes over, but the state still said "empty", and the next render wrote the state into the field: the letters were gone with the next tap in the field or the next arrow key. Typing "bas" early and tapping the field left it empty.

Since then the text has one owner, the customer:

- The field is **not controlled**: it has no `value` from React, so nothing that renders, arrives or fails can write into it. The component reads it (`read`) when the customer types, pastes, clears or enters the field, and keeps a tidied copy for sending.
- Text that is in the field when the script takes over is taken note of and kept, and the dropdown opens for it when the customer is still in the field.
- Text is written into the field in two cases only: the customer clears it (the cross, or the second Escape), and **a navigation finished while the focus was elsewhere**: the field then takes `q` of the results page from the address, or nothing on any other page (`AddressWords`). It never happens while the customer is in the field.
- The field is never mounted anew while typing: it has no `key`, and the header that holds it stays across pages of the shop.
- Moving through the entries with the arrow keys does not change the text.

**Worked example.** The customer types "basm" fast, pauses, and adds "ti".

1. Four key presses within 200 ms: nothing is asked.
2. 200 ms after the "m": `GET /v1/store/search/suggest?q=basm&limit=8&terms=6&categories=4&brands=5` (a desktop). The panel says "Searching …", since there is nothing to keep.
3. The answer arrives: suggestions "**basm**ati" and "**basm**ati rice", the category "**Basm**ati Rice in Rice", one product. A screen reader hears "1 product, 3 suggestions".
4. "t", "i": the entries stay, dimmed. 200 ms later one request for "basmati"; had the one for "basm" still been running, it would have been cancelled.
5. The answer for "basmati" takes the place of the entries without the panel emptying in between.

Had the customer typed "Basmti": the API answers `correction { query: "basmati", applied: true }` and the products of "basmati"; the panel says "Showing results for **basmati**" above them and marks "**Basmati**" whole in each name. Enter leads to `/en/products?q=Basmti`, whose heading is "Results for “Basmti”" with the same line under it.

## Data and API

The dropdown talks to the API from the browser; the results page is rendered on the server.

| Call | When | Kept fresh for | On failure |
| --- | --- | --- | --- |
| `GET /v1/store/products?featured=true&limit=6&view=product` | The dropdown opens | 300 s | The group is left out |
| `GET /v1/store/products?limit=12&view=product` | The dropdown opens | 300 s | The group is left out |
| `GET /v1/store/search/suggest?q=…&locale=…&limit=…&terms=…&categories=…&brands=…` | 200 ms after the last change of the text, 2 to 80 characters | 60 s | The error line |
| `GET /v1/store/products?q=…&view=variants_by_product&limit=24` and the facets | The results page, on the server | 300 s, tag `catalogue` | The error page |

The answer of the suggest call is keyed by the words sent, the language and the four limits. No request is repeated by itself: not after a failure, not after `429`, not when the window gets the focus back. The `signal` of the query goes to `fetch`, so the request for older words is aborted when the words change; an aborted request is not an error.

### The API of the day it was built

On the morning of 2026-12-14 the shop's API answered `404` to `GET /v1/store/search/suggest`; by the time the shop was released that afternoon it had the route. For the hours between, the dropdown could put the same answer together from the two calls of before, with the browser's own matching. That went the same day: the shop has no matching, ranking or correcting of its own, and without the route the dropdown shows the error line.

## Behaviour

**Keyboard.**

| Key | Effect |
| --- | --- |
| Arrow down, arrow up | Opens the dropdown when closed; else moves through all entries of all kinds in reading order, wrapping round; arrow up from the field goes to the last entry. The text of the field stays |
| Home, End | Once the keys stand on an entry: the first and the last entry. Otherwise they move the caret in the text, as in every field |
| Enter | With an entry chosen: opens it. Otherwise: submits the field and leads to the results. While an input method composes a character Enter is the input method's |
| Escape | Closes the dropdown and keeps the text; a second Escape clears the field |
| Tab | Leaves the field and closes the dropdown |

The reading order: with an empty field the popular products, the recommended products, the category chips; with results "Did you mean?" when it is there, then on a phone the suggestions, the products, the categories, the brands, on wider screens the suggestions, the categories, the brands, the products, and last "View all results"; when nothing is found, the searches to try, or the categories to browse.

**Screen reader.** The field is a combobox (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-autocomplete="list"`, `aria-activedescendant`) that controls a listbox named "Suggestions"; the focus stays in the field. Every entry is an option with an id; every kind is a group named by its heading. A marked text is given once and whole, not piece by piece: the marks are hidden from a screen reader and the full text stands beside them. A polite status region says what arrived, once it is the answer for the words in the field: "8 products, 3 suggestions", "Showing results for basmati. 8 products, 3 suggestions", "… Did you mean flour?", "No products match “…”. Try: basmati, chips.", or the error. While an answer is on its way the list is `aria-busy`.

**Motion.** The dropdown unfolds in 320 ms and glides to the height of its content, a change of kind (results, nothing, the empty field) fades over 150 ms, and the entries appear one beat after another (`reveal-stagger` in `src/app/globals.css`); folded up, it leaves the page after 220 ms. A new answer of the same kind takes the place of the old one without a fade and brings its entries at once. The reduced-motion preference stills all of it ([motion](../design-system/motion.md)).

**Sizes.** The field is 48 px high; from `lg` 54 px, and 48 px once the page is scrolled. The dropdown is as tall as its content, never taller than the room under the field and never more than 46 rem; more scrolls inside it, under a thin scrollbar, while "View all results" stays at its foot. The room is measured, not guessed (`useRoomBelow`): from the foot of the field down to the foot of what the customer sees, less 12 px of air above and below. What the customer sees ends at the foot of the window, on a phone at the top of the tab bar, and with the on-screen keyboard open at the keyboard (the visual viewport). It is measured again whenever the window, the keyboard or the page moves, once per painted frame; with very little room the panel keeps 192 px. Only an entry chosen with the arrow keys is scrolled into view. Nothing scrolls sideways at 320 px.

**Pictures.** A product without a picture shows the Radhe mark without a caption.

## Not built

- Blog posts or help pages among the suggestions. The blog has a search of its own ([Blog](blog.md)).
- A key that leads to the field from anywhere on the page, and a line that names the keys of the dropdown (removed on 2026-12-07 at the owner's word).
- The price per unit in the suggestions (removed on 2026-12-07).
- A list of recent searches: the shop keeps nothing in the browser that it does not need.
- "Recommended" beside "Relevance" in the sort menu of a search: with a search both are the same order of the API, so the menu shows one entry.
- A brand page: a brand suggestion leads to the product list filtered by that brand ([Catalogue](catalogue.md)).
- Adding to the cart from the dropdown: an entry leads to the product page.
- The page of the admin panel for synonym groups: it is the panel's ([search.md](../reference/backend/search.md), section 11).

## Code map

| File | What it is |
| --- | --- |
| `src/components/shell/search-form.tsx` | `SearchForm`: the field, the call (`api.suggestSearch`), the content of the dropdown, keyboard and motion; `ROOM` (how many entries are asked for), `AddressWords` (the words of the address), `Marked` (a text with its marks), `entriesOf`, `useRoomBelow` |
| `src/lib/format/highlight.ts` | `markedPieces`: a text and its ranges as plain and marked pieces; `carryRanges`: the ranges of a product name as the shop writes it ("Guava / Jamfal") |
| `src/lib/api/store-api.ts`, `src/lib/api/types.ts` | `suggestSearch`; `SearchSuggestions`, `SearchInfo`, `SuggestLimits`, `HighlightRange` |
| `src/components/shell/tab-bar.tsx` | Carries `data-tab-bar`, by which the dropdown finds the bar it must end above |
| `src/features/catalogue/category-icon.ts`, `src/components/catalogue/category-icon.tsx` | The icon of a category entry |
| `src/features/catalogue/availability.ts` | `orderingReason`, `fewLeft`: what an entry says about its stock |
| `src/components/shell/header.tsx` | Places the field (`id="header-search"`) and hands it the category tree |
| `src/app/[locale]/(shop)/products/page.tsx` | The results page: heading, title and `robots` for a search |
| `src/components/catalogue/product-listing.tsx` | The list, the lines from `search`, and its empty state with the searches to try |
| `src/components/catalogue/filters/listing-controls.tsx` | The sort menu: "Relevance" while there is a search |
| `src/features/catalogue/listing-state.ts` | `parseListingState` reads and checks `q` and `sort`; `listingView` chooses the view |
| `src/components/catalogue/product-image.tsx` | The pictures of the entries |
| `src/lib/format/product-name.ts` | The names of the entries; `brandOf` |
| `mocks/search.ts` | The search of the mock API: a small stand-in with the answers of the real one |
| `src/lib/seo/json-ld.tsx` | `websiteJsonLd`: the search address a search engine may offer |

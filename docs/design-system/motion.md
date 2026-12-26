# Motion

Motion in the shop is short and says something: a control that changed, a panel that arrived, a product on its way into the cart. Almost all of it is `transform` and `opacity`. One easing serves everything that moves, and one rule in the base layer stills it all for visitors who asked for less motion. The tokens and keyframes are in `src/app/globals.css`; the scripted pieces are the flight into the cart, the carousel of the home page, the cover of the sign-in pages and the way back to the top of the footer.

## The easing

| Token | Value | Written as |
| --- | --- | --- |
| `--ease-glass` | `cubic-bezier(0.2, 0.8, 0.2, 1)`: quick to start, soft to settle | `ease-glass`, or `ease-[var(--ease-glass)]` in the base components |

## Animations

The `--animate-*` tokens of `@theme` become `animate-*` classes. All run once with `both` as fill mode, in the glass easing unless the table says otherwise.

| Class | Duration | What moves | Used by |
| --- | --- | --- | --- |
| `animate-stepper-in` | 220 ms | `opacity` 0 to 1, `scaleX(0.6)` to 1 | The stepper that takes the place of the add button, only when it follows a tap (`src/components/catalogue/add-to-cart.tsx`); it grows from the right on a card, from the left elsewhere |
| `animate-count-pop` | 220 ms | `scale(1)`, `1.3` at 40%, back to 1 | The number of `QuantityStepper` (mounted afresh by `key` on every change); the heart of `WishlistButton` when it fills; the content of the pill of "Notify me" on a card when its answer changes (`NotifyMeBell`), and the bell of the product page's block when it fills |
| `animate-tooltip-in` | 150 ms | `opacity`, `translateY(-4px) scale(0.96)` to rest | `Tooltip` |
| `animate-dropdown-in` | 180 ms | `opacity`, `translateY(-6px) scale(0.98)` to rest | The panel of a filter pill, `ProblemToast`, `SuccessToast` |
| `animate-menu-in` | 300 ms | `opacity`, `translateY(-10px)` to rest | A menu of the category bar: a sheet that drops out of the header |
| `animate-pop-in` | 260 ms | `opacity`, `translateY(-8px) scale(0.97)` to rest, from the top right corner (`origin-top-right`) | The panel of the account in the header |
| `animate-wiggle` | 500 ms, no fill mode | `rotate(0)`, `-14deg` at 25%, `10deg` at 60%, back to 0 | The cart icon of the header and the bell of the pill of "Notify me" on a card, under the pointer |
| `animate-trolley-roll` | 550 ms, no fill mode | `translateX(4px) rotate(-7deg)` at 35%, `translateX(-1px)` at 70%, back to rest | The trolley of a card's add button, once when the pointer arrives (`group-hover/add`; owner, 2026-12-07, "Trolley Roll") |
| `animate-shake` | 400 ms, no fill mode | `translateX`: 0, `-6px` at 20%, `5px` at 40%, `-3px` at 60%, `2px` at 80%, back to 0 | The row of boxes of `CodeField` when an error appears: a code that is too short or wrong |
| `animate-caret` | 1.1 s, `steps(1)`, endless, no fill mode | `opacity` 0 for the second half of each turn | The caret in the box of `CodeField` that waits for its digit, while the field has the focus |
| `animate-sheet-up` | 320 ms | `opacity`, `translateY(2rem)` to rest | `Sheet` on phones |
| `animate-sheet-in` | 320 ms | `opacity`, `translateX(2rem)` to rest | `Sheet` from `sm` |
| `animate-overlay-in` | 220 ms, `ease-out` | `opacity` 0 to 1 | The dim behind a `Sheet`, behind an open menu of the category bar and behind a panel of the header (`PageDim`) |
| `animate-dot-fill` | 6 s, `linear` (the carousel sets the duration inline to its own pace) | `scaleX(0)` to 1 | The dot of the shown slide of `HeroCarousel` |
| `animate-tick` | 360 ms | `opacity`, `translateY(-6px)` to rest | An amount that changed: the total of a cart line, the total of the bill (`BillTotals`), the count beside the cart's title; the price of the product page when another pack size is chosen (`PackSizePrice`) |
| `animate-rise` | 420 ms | `opacity`, `translateY(10px)` to rest | The panels of cart and checkout as they arrive: the summary of the cart after the list by `[animation-delay:60ms]`, the summary of the checkout after its panels by `[animation-delay:120ms]`; the title and the form of a sign-in page (`AuthPage`, after 120 ms); the field of a discount code as it opens; on the product page the pill "In your cart" when it takes the button's place; a topic of the FAQ that the customer chose (not the one the page opens with) |

Five more are utilities with keyframes of their own, outside `@theme`:

| Utility | Timing | What moves | Used by |
| --- | --- | --- | --- |
| `nav-progress` | 8 s, `cubic-bezier(0.1, 0.8, 0.2, 1)`, after a delay of 150 ms | `scaleX(0)` to `0.92` from the left: it grows quickly and ever more slowly and never claims to be finished | The 3 px leaf line at the top of the window while the next page loads (`src/components/shell/navigation-progress.tsx`); removed when the address changed, or after 10 s |
| `reveal-stagger` | 260 ms, glass easing, delayed by `calc(var(--i, 0) * 28ms)` | `opacity`, `translateY(6px)` to rest | The entries of the search dropdown, one beat after another |
| `deal-shimmer` | `deal-sheen`: 3.4 s, glass easing, endless | A band of light 30 % of the pill wide (`::after`): it waits outside the pill for 65 % of the time, then crosses it, slanted (`translateX(-140%)` to `420%`, `skewX(-18deg)`). Only a transform moves | `DealBadge`, the badge of a reduced price (owner, 2026-12-07, "Shimmer Deal") |
| `shimmer` | 1.8 s, `ease-in-out`, endless | A band of light (`background-position` 200% to -200%) over a `cloud` block | `Skeleton` |
| `animate-spin` | Tailwind's own | A turning ring | `Spinner` |

## Transitions that are utilities

| Utility | What it sets | Used by |
| --- | --- | --- |
| `disclosure-fold` | Where the browser supports `interpolate-size: allow-keywords`: `::details-content` runs from `block-size: 0` and `opacity: 0` to its own size in 260 ms (glass easing; opacity 200 ms `ease`). Elsewhere the content appears at once | `Disclosure` |

## The leaves of the tap

`leafBurst` in `src/features/cart/leaf-burst.ts` runs on the tap that adds a pack size, on a card, on the product page and in the bar of a phone (owner, 2026-12-07: "Leaf Burst", design M06 of the Product Card Lab). It is plain DOM and the Web Animations API, nothing in React state: the count of the cart has already changed by then. From 2026-10-16 until that day the picture of the tile flew into the cart (`flyToCart`).

```text
tap  →  one layer at the middle of the button (fixed, 0 by 0, z-index 50,
        pointer-events none, aria-hidden, data-leaf-burst) with nine leaves:
        10 px squares with two round and two pointed corners, in leaf-500,
        leaf-300 and wheat-500 by turns
     →  780 ms, cubic-bezier(0.2, 0.7, 0.3, 1): each leaf flies out on its own
        line of a fan over the upper half of the button (36, 49 or 62 px far),
        turns, grows from 0.4 to 1, then falls 26 px, shrinks to 0.7 and fades
     →  after 220 ms the cart bobs: scale 1 → 1.12 → 1 in 360 ms (glass easing)
     →  after 840 ms the layer is removed
```

| Case | What happens |
| --- | --- |
| The button is replaced by the stepper at once | The leaves stay where the tap found the button: the layer is fixed to the window |
| No cart control is shown | The leaves burst; nothing bobs |
| `prefers-reduced-motion: reduce` | Nothing bursts and nothing bobs; the function returns at once |

Only transforms and opacity move, so the leaves cost no layout. The cart controls carry `data-cart-target` (the link of `CartLink` in the header; the icon pill of the cart tab on phones); the first one that is shown bobs. `leafPath` gives the line of each leaf and has a unit test.

## The carousel

`src/components/home/hero-carousel.tsx` moves its slides on one track by a transform.

| Value | Constant | Meaning |
| --- | --- | --- |
| 700 ms, `cubic-bezier(0.22, 1, 0.36, 1)` | `GLIDE_MS`, `GLIDE_EASING` | A change of slide glides |
| 6000 ms | `AUTOPLAY_MS` | It moves on by itself; the dot of the shown slide fills meanwhile |
| 6 px | `DRAG_PX` | A pointer that moved this far is dragging, not clicking |
| a fifth of the width, or 0.5 px per ms | `TURN_SHARE`, `FLICK_PX_PER_MS` | A drag this long or this quick turns the slide |

Autoplay waits while the keyboard's focus is in the carousel (`:focus-visible`), during a drag and while the tab is hidden. A pointer that rests on it does not make it wait, and neither does the focus a click leaves behind (owner, 2026-12-25; until then it waited under the pointer, so a banner under a resting mouse never moved on). The timer is not started afresh when the pointer comes or goes. After the visitor turned a slide themselves (a swipe or a dot) it goes on, with six seconds that begin anew (owner, 2026-12-26; until then it stopped for good). With reduced motion there is no autoplay and every change jumps.

A glide can be cut short at any moment by a hand that takes the track: the track is read where it stands (the transform it has at that instant), brought back among the slides and carried on from there, so it never jumps under the hand and never leaves its pictures (`src/features/catalogue/carousel-track.ts`).

## Other timed behaviour

| Where | Timing | What |
| --- | --- | --- |
| Search dropdown (`src/components/shell/search-form.tsx`) | Height, opacity and transform 320 ms in the glass easing; a change of the kind of content fades 150 ms (`FADE_MS`), a new answer of the same kind takes its place without one, the answer of before dimmed while it is awaited; folded up, it leaves the page after 220 ms (`EXIT_MS`); the dim fades 200 ms | The dropdown unfolds under the field and glides to the height of its content |
| The light on the search dropdown | Follows the pointer without a transition: the dropdown sets `--lx` and `--ly` on every move of the pointer (`glass-light`) | A light under the pointer |
| Category bar (`src/components/shell/category-nav.tsx`) | Opens 90 ms after the pointer came to rest (`OPEN_AFTER_MS`), closes 220 ms after it left (`CLOSE_AFTER_MS`) | Crossing the bar opens nothing; a slanted way into the menu does not lose it |
| Header (`src/components/shell/header-bar.tsx`, `src/components/shell/header.tsx`) | The glass changes its background in 300 ms (`glass-bar`); from `lg` the first row and the search field change their height in 300 ms, in the glass easing | The bar turns milkier and draws together once the page is scrolled past 48 px, and opens again under 8 px |
| Announcement band (`src/components/shell/announcement-bar.tsx`) | `grid-template-rows` from `1fr` to `0fr` and `opacity` to 0 in 300 ms, glass easing | The band folds away under its cross |
| Phone menu (`src/components/shell/mobile-menu-panel.tsx`) | `grid-template-rows` from `0fr` to `1fr` in 200 ms, then the group scrolls into view | A group folds open |
| `SuccessToast` | Visible 4000 ms (`VISIBLE_MS`); 250 ms before the end (`LEAVE_MS`) it fades and rises 4 px in 200 ms | Goes by itself |
| Free-delivery bar (`FreeDeliveryProgress`) | `width` in 700 ms, glass easing | The bar follows the bill |
| The boxes of an order (`BoxShipping`) | `width` in 500 ms, glass easing | The line along the foot of a pill and the meter towards the next free box follow the bill |
| The pack sizes of the product page (`PackSizePicker` in `src/components/catalogue/product-purchase.tsx`) | `transform` in 420 ms, glass easing | The white thumb slides to the chosen capsule |
| The zoom of the product page's picture (`ProductGallery`) | `transform` in 300 ms, glass easing, around the pointer (`transform-origin` from `--zx` and `--zy`); while enlarged the origin follows the pointer without a transition | The picture doubles in place and shrinks back |
| The cover of the sign-in pages (`AuthCover` in `src/components/auth/auth-cover.tsx`) | 720 ms, glass easing, by the Web Animations API: `translateX(100%)` or `translateX(-100%)` to rest | On the way from a page of one side to a page of the other the cover comes over from the half it lay on before. Only when the other side was left less than 1.5 s ago (`DIRECT_MS`) and only from `lg` |
| `CodeField` (`src/components/ui/code-field.tsx`) | `box-shadow`, `transform` and `background-color` in 200 ms, glass easing | The box that takes the next digit rises 2 px and takes the focus mark |
| The way back to the top (`BackToTop` in `src/components/shell/back-to-top.tsx`) | `window.scrollTo` with `behavior: "smooth"` | The page glides to its top |
| Rows (`ProductRow`) | `scroll-smooth`, `scrollBy` with `behavior: "smooth"`, `snap-x snap-mandatory` | The arrows turn one page; the row snaps card by card |

## Hover and press

| Element | Under the pointer | Pressed |
| --- | --- | --- |
| `ProductCard`, `CategoryCard`, `BrandCard`, a card of the blog, a card of the page of all categories, a tile of the "not found" page | Rises 4 px (`hover:-translate-y-1`) with `shadow-lift`, 300 ms in the glass easing, and holds the pointer (`hold-pointer`, below); the picture grows to 105% in 500 ms (`motion-safe:` only) | – |
| `Button` | Deeper glow or tint, 200 ms | `scale(0.98)` |
| The tools of the header (wishlist, account, cart) | A breath of grey (`ink` at 7 %), 200 ms; the heart turns red and fills faintly, the cart nods (`animate-wiggle`) | `scale(0.94)` |
| Arrows of a row | Frosted white, leaf word, 200 ms | `scale(0.95)` |
| Page numbers and the arrows beside them | A breath of grey (`ink` at 7 %) on a control without a ground, 200 ms; the current page keeps its leaf | `scale(0.95)` |
| An item of the category bar | A breath of grey; a leaf wash while its menu is open | – |
| A line of a menu of the category bar | A leaf wash, and the line leans 4 px to the right, 200 ms | – |
| Stepper buttons, hearts, the bin of a cart line | A tint, 150 to 200 ms | `scale(0.9)` |
| The basket of a card | Opens (above), deeper glow | `scale(0.96)` |
| The pill of "Notify me" on a card | A pale leaf fill, 200 ms; its bell rings (`animate-wiggle`) | `scale(0.96)` |
| The arrows on the picture of the product page | Grow to 108%, 200 ms | `scale(0.95)` |
| A thumbnail of the product page that is not chosen | Full strength (from 75%), and it rises 2 px, 200 ms | `scale(0.95)` |
| The title of a drawer of the product page (a `Disclosure` row) | The circle of the chevron darkens a little (`ink` at 6 % to 10 %), 200 ms; open, the chevron stands turned by half a turn | – |
| The pill "In your cart" of the product page | Deeper leaf tint, 200 ms | `scale(0.98)` |
| The link at the foot of "Delivery and payment" | Deeper leaf; its round arrow moves 3 px to the right, 200 ms | – |
| An arrow beside a link ("Checkout", "All categories", "Choose in your profile", the link on the cover of the sign-in pages) | Slides right by 2 to 4 px | – |
| The button of the footer's band | Deeper leaf, 200 ms | `scale(0.97)` |
| The way back to the top of the footer | Whiter; its arrow lifts 3 px, 200 ms | `scale(0.95)` |
| A link of the footer | Ink, and an underline fades in, 200 ms | – |
| A copy button of the footer's contact details | A white disc under it, its icon ink, 200 ms; after a copy a leaf-green tick for two seconds | `scale(0.9)` |
| A button of a profile in the footer | Whiter, its mark leaf, and it rises 3 px, 200 ms | – |
| The link on the cover of the sign-in pages | Whiter, and it rises 1 px, 200 ms | – |
| A figure of the account's overview, a row of the account that is a link (an order, a report) | A breath of grey (`ink` at 5 %), 200 ms; nothing rises (since 2026-12-25, design A01) | – |
| An entry of the account's navigation | A breath of grey (`ink` at 5 %), the word in ink, 200 ms | – |
| The chevron of a `details`, of a menu item, of a group | Turns 180° while open, 150 to 300 ms | – |

A row's scroll box keeps vertical padding (taken back by a negative margin) so that a card that lifts is never cut.

### A lift that glides and holds the pointer

Two faults made a product card shake under the pointer until 2026-12-20 (owner: "the card continuously vibrates or shakes slightly instead of remaining stable"); both are closed for every element that lifts.

| Fault | Cause | Cure |
| --- | --- | --- |
| The lift jumped instead of gliding | Tailwind 4 moves and sizes with the properties `translate` and `scale`; a transition that lists its properties by hand and named only `transform` (`transition-[box-shadow,transform]`) animated neither. Forty such lists in the shop, so every lift, every press and the entrance of the search dropdown were instant | Every hand-written list names `transform,translate,scale`. `src/components/motion.test.ts` reads the source and fails on a list that names `transform` alone |
| A pointer resting on the lowest 4 px of a card flipped the hover with every frame | The lifted card no longer covered that strip, so the pointer was off the card, the card fell back under it, was hovered again, and so on | `hold-pointer` (`src/app/globals.css`): while the card is hovered, a strip as high as the lift (`--lift`, 4 px unless told) under its foot belongs to it (`::after`). The card must be positioned and must not clip what stands outside it, so the card of the blog rounds its picture itself instead of clipping the whole card |

`hold-pointer` is on the product card, the category and brand card, the card of the blog, the buttons of the profiles in the footer (`--lift: 3px`) and the tiles of the "not found" page. A thumbnail of the product page (2 px) clips its picture and has no such strip.

**Worked example.** A card of 411 px stands with its foot at 600 px. The pointer rests at 598 px. Hovered, the card rises 4 px, its foot is at 596 px, and the strip from 596 to 600 px is the card's: the pointer is still on it, and the card rests. Moved to 601 px, the pointer is off the card and the strip, and the card comes down once.

### The shadow of a card in a row

A row of cards scrolls sideways, and a box that scrolls in one direction clips in the other: whatever a card draws beyond the row's own box is cut off in a straight line. The row leaves 16 px above and below its cards for that (`py-4` in `src/components/home/product-row.tsx`). Until 2026-12-25 `shadow-lift` reached 44 px below the card (22 + 44 − 22), so more than half of it was cut, and what was left showed as a dark band with a straight lower edge under the card: the owner's "excessively prominent and box-like" shadow. In a grid, where nothing clips, the same shadow was whole but heavy.

| Token | Its farthest reach below the card | Room in a row |
| --- | --- | --- |
| `shadow-card` (at rest) | 8 + 22 − 14 = 16 px | 16 px |
| `shadow-lift` (lifted 4 px) | 14 + 22 − 16 = 20 px, less the 4 px of the lift: 16 px under where the card stood | 16 px |

The reach of a layer is its offset plus its blur plus its spread. `src/components/motion.test.ts` computes it from `src/app/globals.css` and fails when `shadow-card` reaches beyond 16 px or `shadow-lift` beyond 20 px, and when the row loses its `py-4`. Only the shadow and the transform change between the two states, so nothing around a card moves.

## Reduced motion

The base layer holds one rule for `prefers-reduced-motion: reduce`, on `*`, `::before` and `::after`:

| Property | Value |
| --- | --- |
| `animation-duration` | `0.01ms !important` |
| `animation-iteration-count` | `1 !important` |
| `transition-duration` | `0.01ms !important` |
| `scroll-behavior` | `auto !important` |

So every CSS animation and transition ends at once in its final state, the shimmer of a skeleton stops, and smooth scrolling jumps. What CSS cannot reach checks the preference itself:

| Piece | Behaviour with reduced motion |
| --- | --- |
| `leafBurst` | Does nothing |
| `HeroCarousel` | No autoplay; changes jump |
| `reveal-stagger` | The delay per entry is `0ms`, so nothing waits |
| `deal-shimmer` | The band of light is not drawn at all (`display: none` on `::after`) |
| The caret of `CodeField` | The global rule ends its blinking at once; the caret stands |
| The picture of a card | Does not grow (`motion-safe:group-hover:scale-[1.05]`) |
| The phone menu | Scrolls a group into view with `behavior: "auto"` |
| `AuthCover` | Does not slide |
| `BackToTop` | Jumps to the top (`behavior: "auto"`) |

`e2e/accessibility.spec.ts` opens a page with reduced motion and fails when any animation runs endlessly or longer than 50 ms.

## Rules for adding motion

1. Motion answers something the customer did or reports something that changed. Nothing moves to decorate.
2. Animate `transform` and `opacity`; in a hand-written list of transition properties that means `transform,translate,scale` (and `rotate` where something turns), since the utilities that move and size an element set those properties. A size is animated only where the code already does (the height of the search dropdown, of the header's first row and of the search field, the fold of a `details` and of the announcement band, the width of a bar).
3. Use `ease-glass` and a duration from the tables: 150 to 220 ms for a control, 260 to 420 ms for a panel. Longer only for a journey across the page.
4. An animation that should repeat on a change is mounted afresh by `key` (`<span key={value} className="animate-count-pop">`), not restarted by script.
5. An animation of an entrance runs when it follows an action, not when a page opens with the state already there (`unfolds` in `AddToCart`).
6. CSS motion is stilled by the global rule; scripted motion checks `prefers-reduced-motion` itself, and anything that moves on its own offers a way to stop it.
7. A keyframe is added as an `--animate-*` token in `@theme` and to the table above. A different character of motion is a change of the look: ask the owner first ([README.md](README.md)).

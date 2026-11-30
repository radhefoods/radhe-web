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
| `animate-pop-in` | 260 ms | `opacity`, `translateY(-8px) scale(0.97)` to rest, from the top right corner (`origin-top-right`) | The panels of the account and of the cart in the header |
| `animate-wiggle` | 500 ms, no fill mode | `rotate(0)`, `-14deg` at 25%, `10deg` at 60%, back to 0 | The cart icon of the header and the bell of the pill of "Notify me" on a card, under the pointer |
| `animate-shake` | 400 ms, no fill mode | `translateX`: 0, `-6px` at 20%, `5px` at 40%, `-3px` at 60%, `2px` at 80%, back to 0 | The row of boxes of `CodeField` when an error appears: a code that is too short or wrong |
| `animate-caret` | 1.1 s, `steps(1)`, endless, no fill mode | `opacity` 0 for the second half of each turn | The caret in the box of `CodeField` that waits for its digit, while the field has the focus |
| `animate-sheet-up` | 320 ms | `opacity`, `translateY(2rem)` to rest | `Sheet` on phones |
| `animate-sheet-in` | 320 ms | `opacity`, `translateX(2rem)` to rest | `Sheet` from `sm` |
| `animate-overlay-in` | 220 ms, `ease-out` | `opacity` 0 to 1 | The dim behind a `Sheet`, behind an open menu of the category bar and behind a panel of the header (`PageDim`) |
| `animate-dot-fill` | 6 s, `linear` (the carousel sets the duration inline to its own pace) | `scaleX(0)` to 1 | The dot of the shown slide of `HeroCarousel` |
| `animate-tick` | 360 ms | `opacity`, `translateY(-6px)` to rest | An amount that changed: the total of a cart line, the total of the bill (`BillTotals`), the count beside the cart's title; the price of the product page when another pack size is chosen (`PackSizePrice`) |
| `animate-rise` | 420 ms | `opacity`, `translateY(10px)` to rest | The panels of cart and checkout as they arrive: the summary of the cart after the list by `[animation-delay:60ms]`, the summary of the checkout after its panels by `[animation-delay:120ms]`; the title and the form of a sign-in page (`AuthPage`, after 120 ms); the field of a discount code as it opens; on the product page the pane of a tab as it appears (`ProductTabs`) and the pill "In your cart" when it takes the button's place |

Five more are utilities with keyframes of their own, outside `@theme`:

| Utility | Timing | What moves | Used by |
| --- | --- | --- | --- |
| `nav-progress` | 8 s, `cubic-bezier(0.1, 0.8, 0.2, 1)`, after a delay of 150 ms | `scaleX(0)` to `0.92` from the left: it grows quickly and ever more slowly and never claims to be finished | The 3 px leaf line at the top of the window while the next page loads (`src/components/shell/navigation-progress.tsx`); removed when the address changed, or after 10 s |
| `reveal-stagger` | 260 ms, glass easing, delayed by `calc(var(--i, 0) * 28ms)` | `opacity`, `translateY(6px)` to rest | The entries of the search dropdown, one beat after another |
| `prism-rim` | `prism-flow`: 3.2 s, `linear`, endless, only while the focus is inside; the band's `opacity` changes in 300 ms | The band of colour along the rim (`background-position` 0 to -200%) | The search field ([liquid-glass.md](liquid-glass.md)) |
| `shimmer` | 1.8 s, `ease-in-out`, endless | A band of light (`background-position` 200% to -200%) over a `cloud` block | `Skeleton` |
| `animate-spin` | Tailwind's own | A turning ring | `Spinner` |

## Transitions that are utilities

| Utility | What it sets | Used by |
| --- | --- | --- |
| `disclosure-fold` | Where the browser supports `interpolate-size: allow-keywords`: `::details-content` runs from `block-size: 0` and `opacity: 0` to its own size in 260 ms (glass easing; opacity 200 ms `ease`). Elsewhere the content appears at once | `Disclosure` |
| `basket-orb` | The label inside the basket of a card: `max-width: 0`, `opacity: 0` at rest; open, `max-width: 6rem` with margins of 7 px and 3 px. `max-width` and `margin` take 300 ms in the glass easing, `opacity` 200 ms | The round basket of `ProductCard` |

### The expanding basket

The basket of a card is a 40 px circle at rest. Under the pointer or the keyboard's focus it opens to the left and says "Add".

| Condition | Result |
| --- | --- |
| `data-roomy="true"` and `:focus-visible` | Opens |
| `data-roomy="true"` and `:hover`, inside `@media (hover: hover)` | Opens |
| A touch screen | Stays a circle: there is no pointer to rest on it |
| `data-roomy="false"` | Stays a circle |

`data-roomy` is measured by `measureRoom` in `src/components/catalogue/add-to-cart.tsx` when the pointer or the focus arrives: the circle and the label's margins (50 px) plus the label's width must fit the slot the card keeps free beside the price, so the label is neither cut nor laid over the price (the German label is longer than the English one). Opening moves nothing else on the card.

## The flight into the cart

`flyToCart` in `src/features/cart/fly-to-cart.ts` runs on the tap that adds a pack size. It is plain DOM and the Web Animations API, nothing in React state: the count of the cart has already changed by then.

| Part | Markup | Where |
| --- | --- | --- |
| Scope | `data-fly-scope`, the nearest one above the button | The `article` of a card; the grid of the product page |
| Source | `data-fly-source`, the tile whose first child is the picture | The picture link of `ProductCard`; the large tile of `ProductGallery` |
| Target | `data-cart-target`; the first one that is shown | The button of `CartMenu` in the header; the icon pill of the cart tab on phones |

```text
tap  →  a ghost of the tile (an outer box at the tile's place, inside it the tile's
        frame with a copy of the picture; fixed, z-index 50, --shadow-float, aria-hidden)
     →  720 ms: the frame moves across and shrinks to about 28 px
                (cubic-bezier(0.45, 0.05, 0.55, 0.95));
                the outer box moves up or down with another easing, so the path bends:
                cubic-bezier(0.2, 1.3, 0.4, 1) towards a cart above,
                cubic-bezier(0.5, -0.6, 0.6, 1) towards the cart tab below;
                opacity stays 1 until 75%, then fades to 0
     →  the ghost is removed; the target bobs: scale 1 → 1.12 → 1 in 360 ms (glass easing)
```

| Case | What happens |
| --- | --- |
| The tile is not on screen (the phone bar of the product page) | The flight starts at the button itself, as a round leaf dot |
| No target is shown | No flight |
| `prefers-reduced-motion: reduce` | No flight; the function returns at once |

The three attributes are the whole contract between the markup and the flight: a redesign of a card, of the gallery or of the header keeps them.

## The carousel

`src/components/home/hero-carousel.tsx` moves its slides on one track by a transform.

| Value | Constant | Meaning |
| --- | --- | --- |
| 700 ms, `cubic-bezier(0.22, 1, 0.36, 1)` | `GLIDE_MS`, `GLIDE_EASING` | A change of slide glides |
| 6000 ms | `AUTOPLAY_MS` | It moves on by itself; the dot of the shown slide fills meanwhile |
| 6 px | `DRAG_PX` | A pointer that moved this far is dragging, not clicking |
| a fifth of the width, or 0.5 px per ms | `TURN_SHARE`, `FLICK_PX_PER_MS` | A drag this long or this quick turns the slide |

Autoplay waits while the pointer rests on the carousel, while something in it has the focus, during a drag and while the tab is hidden. Once the visitor turned a slide themselves (a swipe or a dot) it stops for good. With reduced motion there is no autoplay and every change jumps.

## Other timed behaviour

| Where | Timing | What |
| --- | --- | --- |
| Search dropdown (`src/components/shell/search-form.tsx`) | Height, opacity and transform 320 ms in the glass easing; a change of content fades 150 ms (`FADE_MS`); folded up, it leaves the page after 220 ms (`EXIT_MS`); the dim fades 200 ms | The dropdown unfolds under the field and glides to the height of its content |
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
| `ProductCard`, `CategoryCard` | Rises 4 px (`hover:-translate-y-1`) with `shadow-lift`, 300 ms in the glass easing; the picture grows to 105% in 500 ms (`motion-safe:` only) | – |
| `Button` | Deeper glow or tint, 200 ms | `scale(0.98)` |
| The tools of the header (wishlist, account, cart) | A breath of grey (`ink` at 7 %), 200 ms; the heart turns red and fills faintly, the cart nods (`animate-wiggle`) | `scale(0.94)` |
| Arrows of a row, page numbers | Frosted white, leaf word, 200 ms | `scale(0.95)` |
| An item of the category bar | A breath of grey; a leaf wash while its menu is open | – |
| A line of a menu of the category bar | A leaf wash, and the line leans 4 px to the right, 200 ms | – |
| Stepper buttons, hearts, the bin of a cart line | A tint, 150 to 200 ms | `scale(0.9)` |
| The basket of a card | Opens (above), deeper glow | `scale(0.96)` |
| The pill of "Notify me" on a card | A pale leaf fill, 200 ms; its bell rings (`animate-wiggle`) | `scale(0.96)` |
| The arrows on the picture of the product page | Grow to 108%, 200 ms | `scale(0.95)` |
| A thumbnail of the product page that is not chosen | Full strength (from 75%), and it rises 2 px, 200 ms | `scale(0.95)` |
| A tab of the product page that is not chosen | A breath of grey, the word in ink, 200 ms | `scale(0.97)` |
| The pill "In your cart" of the product page | Deeper leaf tint, 200 ms | `scale(0.98)` |
| The link at the foot of "Delivery and payment" | Deeper leaf; its round arrow moves 3 px to the right, 200 ms | – |
| An arrow beside a link ("Checkout", "All categories", "Choose in your profile", the link on the cover of the sign-in pages) | Slides right by 2 to 4 px | – |
| The button of the footer's band | Deeper leaf, 200 ms | `scale(0.97)` |
| The way back to the top of the footer | Whiter; its arrow lifts 3 px, 200 ms | `scale(0.95)` |
| A link of the footer | Ink, and an underline fades in, 200 ms | – |
| The link on the cover of the sign-in pages | Whiter, and it rises 1 px, 200 ms | – |
| A figure of the account's overview | Whiter, and it rises 2 px, 200 ms | – |
| An entry of the account's navigation | A breath of white, the word in ink, 200 ms | – |
| The chevron of a `details`, of a menu item, of a group | Turns 180° while open, 150 to 300 ms | – |

A row's scroll box keeps vertical padding (taken back by a negative margin) so that a card that lifts is never cut.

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
| `flyToCart` | Does nothing |
| `HeroCarousel` | No autoplay; changes jump |
| `reveal-stagger` | The delay per entry is `0ms`, so nothing waits |
| `prism-rim` | The global rule ends the flow of the rim at once; the rim stays lit while the focus is inside |
| The caret of `CodeField` | The global rule ends its blinking at once; the caret stands |
| The picture of a card | Does not grow (`motion-safe:group-hover:scale-[1.05]`) |
| The phone menu | Scrolls a group into view with `behavior: "auto"` |
| `AuthCover` | Does not slide |
| `BackToTop` | Jumps to the top (`behavior: "auto"`) |

`e2e/accessibility.spec.ts` opens a page with reduced motion and fails when any animation runs endlessly or longer than 50 ms.

## Rules for adding motion

1. Motion answers something the customer did or reports something that changed. Nothing moves to decorate.
2. Animate `transform` and `opacity`. A size is animated only where the code already does (the height of the search dropdown, of the header's first row and of the search field, the fold of a `details` and of the announcement band, the width of a bar).
3. Use `ease-glass` and a duration from the tables: 150 to 220 ms for a control, 260 to 420 ms for a panel. Longer only for a journey across the page.
4. An animation that should repeat on a change is mounted afresh by `key` (`<span key={value} className="animate-count-pop">`), not restarted by script.
5. An animation of an entrance runs when it follows an action, not when a page opens with the state already there (`unfolds` in `AddToCart`).
6. CSS motion is stilled by the global rule; scripted motion checks `prefers-reduced-motion` itself, and anything that moves on its own offers a way to stop it.
7. A keyframe is added as an `--animate-*` token in `@theme` and to the table above. A different character of motion is a change of the look: ask the owner first ([README.md](README.md)).

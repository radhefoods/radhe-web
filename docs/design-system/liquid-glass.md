# Liquid glass

The chrome of the shop floats on the page as frosted glass: translucent white, blurred, lit by a hairline of white along the top edge and parted from the page by a faint shadow. Products stay on solid white, so pictures, names and prices never lose clarity to the glass. Everything here is defined in `src/app/globals.css`; the reasons are in the [decision log](../decisions/decision-log.md), section "Liquid glass (2026-10-31)". The colours behind the utilities are in [README.md](README.md).

## The page behind the glass

| Layer | What it is |
| --- | --- |
| `html` | `background: var(--color-canvas)` (`#f1f6f1`). The canvas sits on the root so that the gradients of the body paint above it and under everything else |
| `body::before` | `position: fixed`, `inset: 0`, `z-index: -1`, `pointer-events: none`: four radial gradients, fixed to the window so that the frosted panels have something to blur. Gradients only, no filters: cheap to paint |

| Gradient | Size and place | Colour |
| --- | --- | --- |
| Leaf, top left | `62rem 44rem at 8% -12%` | `rgb(201 232 213 / 0.7)` to transparent at 62% |
| Cream, top right | `54rem 40rem at 104% 6%` | `rgb(247 240 224 / 0.85)` to transparent at 60% |
| Peach, right | `40rem 30rem at 86% 70%` | `rgb(251 226 212 / 0.4)` to transparent at 60% |
| Leaf, foot | `56rem 36rem at 30% 112%` | `rgb(228 243 234 / 0.9)` to transparent at 62% |

## The glass utilities

Each is a background, a blur of what is behind (`backdrop-filter` and `-webkit-backdrop-filter`), a shadow and `corner-shape: squircle` (squircle corners where the browser draws them, plain round elsewhere). A browser without `backdrop-filter` gets a nearly opaque background through `@supports not`, so the text stays readable.

| Utility | Background | Blur | Shadow | Without `backdrop-filter` |
| --- | --- | --- | --- | --- |
| `glass` | `rgb(255 255 255 / 0.58)` | `blur(20px) saturate(1.5)` | `--shadow-glass` | `rgb(255 255 255 / 0.94)` |
| `glass-strong` | `rgb(255 255 255 / 0.78)` | `blur(24px) saturate(1.5)` | `--shadow-glass` | `rgb(255 255 255 / 0.97)` |
| `glass-soft` | `rgb(255 255 255 / 0.42)` | `blur(16px) saturate(1.4)` | `inset 0 1px 0 rgb(255 255 255 / 0.7)`, `0 0 0 1px rgb(23 33 27 / 0.06)`, `0 4px 14px -8px rgb(23 33 27 / 0.12)` | `rgb(255 255 255 / 0.92)` |
| `glass-dark` | `rgb(23 33 27 / 0.72)` | `blur(16px) saturate(1.4)` | `inset 0 1px 0 rgb(255 255 255 / 0.18)`, `0 8px 24px -12px rgb(23 33 27 / 0.5)` | `rgb(23 33 27 / 0.92)` |
| `glass-leaf` | `rgb(228 243 234 / 0.75)` | `blur(16px) saturate(1.4)` | `inset 0 1px 0 rgb(255 255 255 / 0.8)`, `0 0 0 1px rgb(21 122 75 / 0.12)`, `0 8px 24px -14px rgb(21 122 75 / 0.25)` | `rgb(228 243 234 / 0.96)` |

`--shadow-glass` is the white hairline along the top edge, a faint inner edge, a faint outline and a soft fall; its layers are in [README.md](README.md). The shadow is part of the utility and not a border, so `rounded-*` and `border-*` stay free. A hover class such as `hover:bg-white/85` wins over the utility's background.

Three more are the glass of the header and of what hangs out of it. They are whiter than the five above, because menus and panels full of links lie over the page:

| Utility | Background | Blur | Shadow | Without `backdrop-filter` |
| --- | --- | --- | --- | --- |
| `glass-bar` | `rgb(255 255 255 / 0.6)`, with a 300 ms transition of the background | `blur(26px) saturate(1.5)` | `--shadow-header` | `rgb(255 255 255 / 0.96)` |
| `glass-menu` | `rgb(255 255 255 / 0.93)` | `blur(30px) saturate(1.6)` | `--shadow-menu` | `rgb(255 255 255 / 0.98)` |
| `glass-pop` | `rgb(255 255 255 / 0.9)` | `blur(28px) saturate(1.6)` | `--shadow-pop` | `rgb(255 255 255 / 0.98)` |

Of the three only `glass-pop` sets `corner-shape: squircle`. Four utilities add light to a pane without being a surface themselves; each draws on a pseudo-element that takes no click:

| Utility | What it draws | For |
| --- | --- | --- |
| `glass-sheen` | A reflection across the pane: white at 60 % from the upper left, clear in the middle, a return of 24 % at the lower right (`::before`, under the content) | The head of the page "About us", the card of the "not found" page (until 2026-12-25 also the pane of the footer) |
| `glass-light` | A round light of 340 px that follows the pointer: the pane sets `--lx` and `--ly` in pixels from its top left corner; until then the light rests near the upper left (`::before`, under the content) | The dropdown of the search |
| `prism-edge` | A quieter rim of 1.5 px that catches two of the colours: white, mint, sky, white (`::after`, over the content). The rim takes the corners of its pane whole, the radius and the shape (`border-radius: inherit`, `corner-shape: inherit`): a pane of glass has squircle corners where the browser draws them, and a rim with round corners inside it showed as a second border at the corners (owner, 2026-12-20) | The dropdown of the search |

The prism colours are in [README.md](README.md#prism-the-search-only).

The footer is not glass. Since 2026-12-25 it has no pane: it stands on a ground of leaf as wide as the window (`footer-horizon`: `linear-gradient(180deg, …)` from `leaf-50` without its strength at the footer's upper edge to `leaf-50` after `--horizon` (150 px; the footer sets 104 px below `md`) to `rgb(214 235 221)` at the foot of the page), so the canvas runs into it without an edge. Its round controls are clear white with a hairline of ink (`0 0 0 1px rgb(23 33 27 / 0.06)`), since a rim of white does not show on leaf. It is design F01 of the Footer lab, "Soft Horizon" ([Header, navigation and footer](../features/header-navigation-footer.md#footer)).

### Where each is used

| Utility | Meant for | Used by |
| --- | --- | --- |
| `glass` | The default panel | The slab of the sign-in pages (`AuthPage` in `src/components/auth/auth-page.tsx`), in the account only the summary beside the problem report (the account stands on the page without glass since 2026-12-25, design A01), the cart list and the empty cart (`src/components/cart/cart-view.tsx`), the empty checkout (`src/components/checkout/checkout-view.tsx`; "Who orders" and "Delivery address" stand on the page itself, without glass, since 2026-12-24), the card look of `Disclosure`, the empty product list, the `secondary` and `danger` buttons |
| `glass-strong` | Panels full of text and numbers, and everything that floats | The summaries of cart and checkout, the tab bar, `Sheet`, both toasts, the cookie notice, the phone bars of cart, checkout and product page, the panel of a filter pill, the panels of the account, the legal pages, review cards |
| `glass-soft` | Small controls that sit on the page | The outline `QuantityStepper`, the arrows and the pill link of `ProductRow`, filter pills, the menu button, the heart on a card, the pill of a size that cannot be ordered, chips, the row of pills of the account's navigation below `lg` |
| `glass-dark` | White text on dark | `Tooltip`, the dots of `HeroCarousel` |
| `glass-leaf` | A leaf tint: a reached goal, a chosen tile | The styleguide only; no page of the shop uses it |
| `glass-bar` | The bar of a header | The plate behind the header of the shop (`HeaderBar` in `src/components/shell/header-bar.tsx`), which turns to `bg-white/82` once the page is scrolled; the header of the plain frame (`src/app/[locale]/(plain)/layout.tsx`) |
| `glass-menu` | What opens over the page and is full of links | The menus of the category bar (`src/components/shell/category-nav.tsx`) |
| `glass-pop` | A panel that hangs from one control | The panel of the account (`src/components/shell/account-menu.tsx`), the dropdown of the search (`src/components/shell/search-form.tsx`) |

### Glass written without the utilities

A few surfaces are frosted by hand, because their values differ from the strengths above:

| Surface | Classes | File |
| --- | --- | --- |
| The search field | `bg-white/80`, `bg-white/90` under the pointer and white with the focus, a hairline around it (`ink` at 12 %) that becomes one leaf line of 2 px with the focus, and a soft fall. No rim of colours since 2026-12-07 (`prism-rim` is gone) | `src/components/shell/search-form.tsx` |
| The announcement band above the header | No glass: a gradient from `leaf-300` at 32 % through `wheat-400` at 60 % and back | `src/components/shell/announcement-bar.tsx` |
| "Delivery and payment" on the product page | `bg-white/72` without a blur, a white hairline along the top, a hairline around and a soft fall; its foot `bg-white/50` | `src/components/catalogue/purchase-info.tsx` |
| The track of the pack sizes on the product page | No glass: recessed, `ink` at 6 % with a shadow inside; the thumb is solid white with a shadow of its own | `PackSizePicker` in `src/components/catalogue/product-purchase.tsx` |
| "Zoom" on the picture of the product page | `bg-white/86 backdrop-blur-sm`, a hairline around | `src/components/catalogue/product-gallery.tsx` |
| The `ghost` button on the dark band | `bg-white/10 backdrop-blur-md`, a white border at 40% | `src/components/ui/button.tsx` |
| The dimmed page behind a sheet | `bg-ink/35 backdrop-blur-sm` | `src/components/ui/sheet.tsx` |
| The dimmed page behind the search | `bg-ink/30`, no blur | `src/components/shell/search-form.tsx` |
| The dimmed page behind a menu of the category bar and behind a panel of the header | `bg-ink/24`, no blur | `src/components/shell/category-nav.tsx`, `PageDim` in `src/components/shell/page-dim.tsx` |

Inside a glass panel, quiet tiles are translucent white without a blur of their own: `bg-white/55` to `bg-white/70` with a one-pixel outline as a shadow (the account row of the checkout, the address tiles, the free-delivery tile, the figures of the account's overview and its pill of the order on its way, the round buttons of the footer (the way back to the top, the copy buttons of the contact details, the profiles), the pills of the boxes of an order in the summaries of cart and checkout).

## What stays solid white

| Surface | How | Why |
| --- | --- | --- |
| Product cards, category cards, post cards | `surface`: `background: var(--color-white)`, `--shadow-card`, squircle corners | No blur, so the picture, the name and the price stay crisp; the same edge and fall as the glass, so the two sit well together |
| The pictures of the product page (`ProductGallery`) | `surface`, one card for the large picture and its thumbnails; a hairline on the thumbnails only | Packshots are shot on white, and a white tile inside a glass box framed the picture twice (owner, 2026-12-20) |
| The picture tile inside a card | `bg-white` | The same |
| Pictures inside glass panels (cart line, checkout line, search entry, a line of the header's cart) | A small `bg-white` tile with a hairline | A picture never lies directly on glass |
| Fields | `bg-white/90`, white with the focus | Typed text needs a still ground |
| The thumb of a segmented control (the `pill` look of the language switch, the chosen pack size of the product page) | `bg-white` with a small shadow | The chosen item stands on the frosted track |
| The open page of the account's navigation, the chosen list of a customer's wishlist | `bg-leaf-50` with the word in `leaf-700`; the list also inside one leaf line of 1.5 px | The account has no frosted track: the chosen entry is a tint on the page |

Glass is for the chrome only. Too much of it is slow on phones and hard to read, which is why a list of cards is never a list of blurred panels.

## Fills that are not glass

| Utility | What it sets | Used for |
| --- | --- | --- |
| `leaf-gradient` | `background-image: linear-gradient(180deg, var(--color-leaf-500) 0%, var(--color-leaf-600) 100%)` | The one action: the `primary` button, the basket of a card, the solid stepper, the current page of `Pagination`, the `green` chip, the button of the blog's search field, the cart bar of phones, count badges of the filters |
| `leaf-gradient-deep` | The same from `leaf-600` to `leaf-700` | The `pay` button: paying is good news, the deeper leaf |
| `hero-band` | `position: relative`, `overflow: hidden`, `linear-gradient(118deg, leaf-900 0%, moss 52%, olive 100%)`; `::before` weaves two `repeating-linear-gradient`s of white at 4.5% (1 px every 6 px, both directions); `::after` is a 40 rem circle at `top: -16rem`, `right: -14rem` glowing `rgb(235 217 180 / 0.3)`; children sit above (`position: relative`) | The dark band of the home page while no banner is live (`src/app/[locale]/(shop)/page.tsx`), and the styleguide |
| `leaf-cover` | `position: relative`, `isolation: isolate`, `overflow: hidden`, white text; `linear-gradient(155deg, …)` from `leaf-600` mixed with `leaf-900` (70 to 30) to `leaf-900`; a white hairline inside its top and its edge; `::before` lays a reflection across it (118deg: white at 20 %, clear from 34 % to 70 %, white at 10 %), under the children | The cover of the sign-in pages (`src/components/auth/auth-page.tsx`) |

On `hero-band` the text is white, the eyebrow and the highlighted phrase are `wheat-400`, and the two buttons are `wheat` and `ghost`. The logo files are drawn for light grounds and are not placed on it.

On `leaf-cover` the text is white, the logo stands on a white plate, the link is a pill of translucent white with a white ring, and its focus outline is white.

## Layering

| Fact | Consequence |
| --- | --- |
| An element with `backdrop-filter` holds its `position: fixed` children | `SuccessToast` renders on `document.body` through a portal, so a frosted ancestor cannot pin it; the dims of the search, of the category bar and of the header's panels (`PageDim`) do the same |
| A blurred element is all that a blur inside it can work on | The glass of the header is a plate behind its content (a `span` with `glass-bar` in `HeaderBar`), not the `header` itself: the menus, the panels and the dropdown that hang out of the header blur the page, each with its own utility |
| Glass needs something behind it | Panels sit on the page with its gradients, not on other opaque panels; glass on glass is kept to small controls (`glass-soft` chips inside a `glass` card) |
| The shadows already draw the edge | A glass panel carries no border; hairlines inside it are `border-ink/8` or `divide-white/70` |

## Rules for a surface

1. A surface that shows products in a list is `surface`. A surface of the chrome is one of the glass utilities; choose by content, not by taste: `glass-strong` for text and numbers and for whatever floats over the page, `glass` for a panel at rest, `glass-soft` for a small control; in the header `glass-menu` for a menu as wide as the bar and `glass-pop` for a panel that hangs from one control.
2. Do not write `backdrop-blur-*` by hand for a panel; the utilities carry the fallback for browsers without `backdrop-filter`.
3. A floating surface (fixed or absolute over content) adds `shadow-float`; a card that rises under the pointer uses `hover:shadow-lift`. `glass-bar`, `glass-menu` and `glass-pop` carry their shadow themselves.
4. Corners come from the radius scale: `rounded-2xl` for a panel, `rounded-3xl` for a sheet or a page-wide panel, `rounded-full` for a pill. The parts built after a chosen design keep the radii of that design ([README.md](README.md#spacing-radii-shadows)).
5. Pictures stand on a white tile, also inside glass.
6. Text on glass is `ink`, `ink-muted` or `ink-subtle`; white text only on `glass-dark`, `leaf-gradient`, `leaf-cover` or `hero-band`.
7. A strength, a tint or a blur that the table above does not hold is a change of the look: ask the owner first ([README.md](README.md)).

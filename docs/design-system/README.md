# Design system

The look of the shop is one system: a very light green page with slow ambient gradients, frosted glass for the chrome (header, menus, summaries, dialogs, the tab bar), solid white for everything that shows a product, leaf green as the one action colour, wheat as the highlight, coral red for reduced prices and errors, and Inter for every text. The tokens live in `src/app/globals.css`, the base components in `src/components/ui`. The shop is light-only (`color-scheme: light`). This document holds the foundations (colour, type, radii, shadows, widths, how styles are written); the six documents below hold the rest.

## The owner's rule

The theme, the colours, the fonts (Inter only), the typography and the brand identity are preserved. A change of the look is asked for first: it is proposed to the owner and built after their choice, never as a side effect of a feature.

| In practice | |
| --- | --- |
| A feature needs a surface, a control or a status | It is built from the tokens, the utilities and the components of these documents |
| A feature seems to need a colour, a font, a radius or a shadow of its own | Stop and ask the owner; nothing is added to `@theme` without their decision |
| A contract of the backend offers something that would change the look | It is the owner's call, recorded in the [decision log](../decisions/decision-log.md) |

The reasons for the system as it stands are in the decision log, sections "Liquid glass (2026-10-31)" and "Design (redesign approved by the owner on 2026-10-14)".

## The documents

| Document | Holds |
| --- | --- |
| [liquid-glass.md](liquid-glass.md) | The page background, every glass utility, what is glass and what stays white, the rules for a surface |
| [components.md](components.md) | Every component of `src/components/ui` and the shared building blocks of the features |
| [motion.md](motion.md) | Every animation and transition, the leaves of the add button, the reduced-motion rule |
| [icons-and-images.md](icons-and-images.md) | The icon set, the logo and the brand icon, payment marks, product pictures and their placeholders |
| [responsive-layout.md](responsive-layout.md) | Breakpoints in use, grids, the container queries of the card and of the product page's buying row, phones, sticky and fixed elements |
| [accessibility.md](accessibility.md) | Focus, landmarks, labels, live regions, keyboard patterns, target sizes, what the tests cover |

## Colour

The default Tailwind palette is switched off (`--color-*: initial` in `@theme`): only the tokens below exist, so `bg-leaf-600` works and `bg-green-600` produces nothing. Every token is a Tailwind colour (`bg-`, `text-`, `border-`, `ring-`, with an opacity such as `border-ink/8`).

### Neutrals

| Token | Value | Used for |
| --- | --- | --- |
| `white` | `#ffffff` | Product cards and picture tiles (`surface`), fields, the thumb of a segmented control |
| `canvas` | `#f1f6f1` | The page (the background of `html`); also the browser's theme colour (`src/app/[locale]/layout.tsx`), the manifest (`src/app/manifest.ts`) and the ground of the brand icons |
| `mist` | `#e8efe7` | Quiet tiles: the picture of a category, a post without a picture, the ground of a banner |
| `cloud` | `#dae4d9` | Disabled buttons and fields, the grey of a skeleton |
| `line` | `#dfe8de` | Cell borders of the tables in `LegalText` |
| `line-strong` | `#c6d4c5` | The outline of outlined buttons and steppers, the thumb of the thin scrollbar, table heads and quotes in `LegalText`. No longer the border of a field: it stands at 1.54 : 1 on white |
| `field-line` | `#7f8b81` | The border of every field that takes text, of selects and textareas (since 2026-12-27, accessibility audit of 2026-12-26): 3.55 : 1 on white and 3.25 : 1 on the page's ground, where 3 : 1 is asked of the edge of a control |
| `ink` | `#17211b` | Text; as `ink/6` to `ink/10` the hairlines and quiet fills inside a panel |
| `ink-muted` | `#475149` | Secondary text |
| `ink-subtle` | `#5c665e` | Small print, placeholders, struck-through prices; 4.5:1 on white, canvas and mist |

### Glass

| Token | Value | Used for |
| --- | --- | --- |
| `glass` | `rgb(255 255 255 / 0.58)` | Background of the `glass` utility |
| `glass-strong` | `rgb(255 255 255 / 0.78)` | Background of `glass-strong` |
| `glass-soft` | `rgb(255 255 255 / 0.42)` | Background of `glass-soft` |
| `glass-dark` | `rgb(23 33 27 / 0.72)` | Background of `glass-dark` |
| `glass-edge` | `rgb(255 255 255 / 0.7)` | Defined; no rule and no class reads it |

These are read by the utilities of [liquid-glass.md](liquid-glass.md), not written as classes.

### Leaf, the brand and the action colour

| Token | Value | Used for |
| --- | --- | --- |
| `leaf-50` | `#e4f3ea` | Tints: a chosen row, the `good` alert, the `leaf` chip, icon tiles |
| `leaf-100` | `#c9e8d5` | Styleguide only |
| `leaf-200` | `#9fd6b6` | Styleguide only |
| `leaf-300` | `#6fbd93` | The start of the free-delivery bar (`FreeDeliveryProgress`); as a wash (22 to 35 %) the open item of the category bar, a line of its menus under the pointer and the two ends of the announcement band |
| `leaf-400` | `#419f6f` | The top of the badge with a customer's initials (`Avatar`) |
| `leaf-500` | `#218a59` | The top of `leaf-gradient` |
| `leaf-600` | `#157a4b` | The action colour: the focus outline, the foot of `leaf-gradient`, checked boxes and radios (`accent-leaf-600`), the count badges of the header and the tab bar (`countBadge`), the button of the search field, the button of the footer's band, the icons in the menus of the header, the icon of a field while it has the focus, the mark and the caret of the code box that waits for its digit, the signed-in dot, the line of `NavigationProgress`; mixed with `leaf-900`, the start of `leaf-cover` |
| `leaf-700` | `#0f5c38` | Text on a tint, links, the hover of a link and of the button of the footer's band, the foot of `leaf-gradient-deep` and of `Avatar` |
| `leaf-800` | `#0d5234` | The hover of leaf links and of the `secondary` button's word; the word of an open item of the category bar |
| `leaf-900` | `#0b4a31` | The start of `hero-band`, the deep end of `leaf-cover`, the skip link, the `forest` chip, the text of the announcement band |
| `moss` | `#1f5a30` | The middle of `hero-band`; nowhere else |
| `olive` | `#4a5e24` | The warm edge of `hero-band`; nowhere else |

### Wheat, the highlight

Fills and big numerals only; `wheat-800` is the only wheat for text.

| Token | Value | Used for |
| --- | --- | --- |
| `wheat-50` | `#fbf8f1` | Styleguide only |
| `wheat-100` | `#f7f0e0` | The `warn` alert, the `wheat` chip, the "only N left" badge, applied-filter chips, the text selection (`::selection`) |
| `wheat-200` | `#f2e6cc` | The hover of an applied-filter chip |
| `wheat-400` | `#ebd9b4` | The `wheat` button, the eyebrow and the highlighted phrase on the dark band, the middle of the announcement band, the coins card of the header's account panel |
| `wheat-500` | `#e2cca0` | The hover of the `wheat` button |
| `wheat-800` | `#6e5630` | Text on white or on a wheat tint: warnings, "only N left", the stars of a rating |

### Red, reduced prices and errors

| Token | Value | Used for |
| --- | --- | --- |
| `red-50` | `#fdece7` | The `bad` alert, the `red` chip, the saving badge of a cart line, the hover of a remove button and of "Sign out" in the account's navigation |
| `red-100` | `#fbd8ce` | The hover of the close button of `ProblemToast` |
| `red-200` | `#f3bbab` | Styleguide only |
| `red-600` | `#bf3c1d` | A reduced price, the discount badge of a card, the saved heart, the word of the `danger` button, the border of a refused field and of the boxes of a refused code; 4.7:1 on its tint, carries white text at 5.4:1 |
| `red-800` | `#9a2f14` | Error text: field errors, the `bad` alert, the `red` chip; "Sign out" in the account's navigation |

### Prism, the search only

The band of colour of the search ([features/search.md](../features/search.md)). No other part of the shop uses these tokens: everything else stays leaf, wheat and red.

| Token | Value | Used for |
| --- | --- | --- |
| `prism-mint` | `#7ed6c4` | The start of the wash under a chosen entry |
| `prism-lilac` | `#b0baf4` | The mark under the letters typed (60 %); the end of the wash under a chosen entry; the circle behind the sign of "nothing found" |
| `prism-teal` | `#1f9a80` | The magnifier of a search term |
| `prism-blue` | `#3f84c8` | The icon of a category entry |
| `prism-violet` | `#7d6bd6` | The tag of a brand in the dropdown; the outline of a chosen chip |

### Spark, the chat button only

The four colours of the spark on the button "Ask Radhe" ([features/chatbot.md](../features/chatbot.md#the-button)), asked for by the owner on 2027-01-01: "a smooth gradient of emerald green, turquoise, blue and subtle purple". They are light tints because the spark stands on the leaf gradient of the button (`leaf-500` to `leaf-600`); the two figures are the contrast against its lighter and its darker end. No other part of the shop uses these tokens.

| Token | Value | Against the button |
| --- | --- | --- |
| `spark-emerald` | `#7ff5bd` | 3.2:1 to 4.0:1 |
| `spark-turquoise` | `#5ff0e2` | 3.1:1 to 3.8:1 |
| `spark-blue` | `#b4ddff` | 3.0:1 to 3.8:1 |
| `spark-purple` | `#ddd1ff` | 3.0:1 to 3.7:1 |

The colours of the payment marks are those of the brands' own files and the only colours outside the tokens, see [icons-and-images.md](icons-and-images.md).

## Typography

One family for everything: Inter, loaded by `next/font/google` in `src/app/fonts.ts` (`subsets: ["latin"]`, the optical-size axis `opsz`, `display: "swap"`, the variable `--font-inter`). The font files are downloaded at build time and served from the shop's own address. `src/app/[locale]/layout.tsx` puts the variable on `html`; `--font-sans` and `--font-display` both name it, followed by `"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif`.

| Rule | Value | Where |
| --- | --- | --- |
| Body | `line-height: 1.5`, `font-optical-sizing: auto`, `font-feature-settings: "cv11" 1` (the single-storey "a"), antialiased | `body` in the base layer |
| `font-display` | weight 700, `letter-spacing: -0.028em`, `hyphens: auto`, `text-wrap: balance`, `overflow-wrap: break-word` (since 2027-01-02: a word the browser cannot hyphenate breaks before it runs out of its box at 320 px) | Headlines, prices, big numbers |
| `bill-total` | weight 700, the ink of a headline, `tabular-nums`; it sets no size, so a total is as large as the amounts beside it | The final amount of a bill and the word "Total": the summary of the cart and of an order, the pill of the cart on phones, the card of an order, a row of the invoices, the amount of a waiting payment |
| `headline-no-hyphens` | `hyphens: manual` (a plain class outside the layers, so it wins over `font-display`) | The headline of the dark band on the home page |

Sizes and weights in real use:

| Element | Classes | Example |
| --- | --- | --- |
| Page title (`h1`) | `font-display text-3xl sm:text-4xl` | Most pages, e.g. `src/app/[locale]/(shop)/cart/page.tsx` |
| Title of an account page (`h1`) | `font-display`: `text-[1.625rem]` (26 px) in `AccountHeading` and `text-[2rem]` (32 px) once the page's column is 45 rem wide; the greeting of the overview `text-[1.75rem]` (28 px) and `text-[2.125rem]` (34 px) | `src/components/account/account-heading.tsx`, `src/components/account/overview.tsx` |
| Headline of a section and of a block of an account page (`h2`) | `sectionTitle`: 18 px, bold, `tracking-[-0.015em]`; `blockTitle`: 16 px, bold | `src/components/account/account-ui.tsx` |
| Title of a sign-in page (`h1`) | `font-display`, one size on every screen: `text-[1.8125rem]` (29 px) in `AuthPage` | `src/components/auth/auth-page.tsx` |
| Product headline | `font-display text-[1.375rem] sm:text-2xl lg:text-[1.75rem] xl:text-[1.875rem]` (22, 24, 28 and 30 px), `leading-[1.2]` and from `lg` `leading-[1.15]`; smaller than the price under it (34 px) since 2026-12-25, when the owner found the 44 px it had too large; the pack size after the name in `text-ink-subtle font-medium` | `src/app/[locale]/(shop)/products/[slug]/page.tsx` |
| Row heading (`h2`) | `font-display text-[1.625rem] sm:text-3xl`, on the home page and on the product page alike | `ProductRow` |
| Panel title | `font-display text-xl` (20 px) | Cart summary, the title of a `Sheet` |
| Body | 16 px (`text-base`); 16 px in every field so that iOS does not zoom. A field that is drawn smaller from `sm` is 16 px below it (`text-base sm:text-sm`): the search of the blog, "Move to" and "Copy to" of a wishlist, the invitation link (since 2027-01-02), the compact field of a discount code | `TextField` |
| Product name, controls | `text-[0.9375rem]` (15 px), `font-semibold` | `ProductCard`, `Button` |
| Secondary text | `text-sm` (14 px), `text-ink-muted` | Hints, notes |
| Small print | `text-xs` (12 px) or `text-[0.8125rem]`, `text-ink-subtle` or `text-ink-muted` | Price per unit, notes under a button |
| Label in capitals | `text-xs` (12 px), `font-bold`, `tracking-[0.1em]`, `uppercase` (`Eyebrow`: `tracking-[0.14em]`) | The brand line of a card, group captions |
| Price | `font-display`, `tabular-nums`, `leading-none`: `text-xl` on a card, `text-[2.125rem]` (34 px) on the product page; red when reduced | `Price`; `PackSizePrice` in `src/components/catalogue/product-purchase.tsx` |
| Total of the bill | `bill-total`: 16 px like the rows above it, bold (owner, 2026-12-25; `font-display text-[1.75rem]` until then). No total of the shop is set larger than the other amounts | `BillTotals`, `OrderRow`, `PaymentPanel` |
| Badge | `text-xs` (12 px; written `text-[0.75rem]`), `font-bold`, `tabular-nums`. No type of the shop is smaller than 12 px (since 2026-12-27; brand lines and badges were 11 px and 11.5 px until then) | Count badges, the discount badge |

Weights in use: 500 (`font-medium`) for quiet text, 600 (`font-semibold`) for names and controls, 700 (`font-bold` and `font-display`) for headlines, labels and badges. Every amount and every count carries `tabular-nums`.

## Spacing, radii, shadows

The Tailwind scale applies (one step is 4 px, so `size-11` is the 44 px of an icon control), with arbitrary values where a design asked for them (`gap-[1.125rem]`). `globals.css` adds one spacing token:

| Token | Value | Used for |
| --- | --- | --- |
| `--spacing-header` | `8.25rem` (132 px): the header of wide screens once the page is scrolled (115 px) and a breath of air | `top-header`: where something that stays in view under the header stops (the sidebar of the account, the summary of the cart, the side column of the problem report, the box of the pictures and the bar of the tabs on the product page). Also `scroll-padding-top` of `html` ([responsive-layout.md](responsive-layout.md#sticky-and-fixed-elements)) |

| Radius | Value | Used for |
| --- | --- | --- |
| `rounded-xs` | 10 px | The focus box of a text link, small marks |
| `rounded-sm` | 12 px | Skeleton blocks, the message of a cart line |
| `rounded-md` | 16 px | Fields, the picture of a cart line, address tiles |
| `rounded-lg` | 22 px | Alerts, the picture tile inside a card |
| `rounded-xl` | 28 px | Product and category cards, the card `Disclosure` |
| `rounded-2xl` | 32 px | Panels: the cart list, the summaries, toasts, popovers |
| `rounded-3xl` | 40 px | Sheets, the tab bar, the search dropdown, the panels of the legal pages, the empty state of a list |
| `rounded-full` | pill | Buttons, chips, steppers, pills, icon controls |

Five parts of the shop write radii by hand, as their designs set them (the footer has none since 2026-12-25, when its pane of 36 px went):

| Part | Radii |
| --- | --- |
| The header | 20 px for the search field and 14 px for the button inside it, which stands 6 px from the field's edge (20 − 6: the two corners run together), 26 px for the panels of account and cart, 32 px at the foot of a menu of the category bar |
| The sign-in pages | 32 px for the slab, 38 px from `lg`; 15 px for a box of the emailed code |
| The account | 12 px (`rounded-sm`) for an entry of the navigation, a row that is a link, a figure of the overview and a field; 16 px (`rounded-md`) for the note of what waits for its payment; 10 px (`rounded-xs`) for a small product picture; 22 px (`rounded-lg`) for the one pane of glass, the summary beside the problem report. Sections and lists have no box and so no corners |
| The product page | The card of the pictures 26 px, 28 px from `md`, 34 px from `lg` (the large picture has no corners of its own); a thumbnail 14 px; the card "Delivery and payment" 28 px; the drawers of the texts have no corners: they are rows between hairlines; the tinted rows of their tables 10 px |
| The boxes of an order | 14 px for a pill of `BoxShipping` |

| Shadow | Layers | Used for |
| --- | --- | --- |
| `shadow-card` | `0 0 0 1px rgb(23 33 27 / 0.05)`, `0 1px 2px rgb(23 33 27 / 0.03)`, `0 8px 22px -14px rgb(23 33 27 / 0.12)` | `surface` |
| `shadow-header` | `inset 0 1px 0 rgb(255 255 255 / 0.85)`, `0 0 0 1px rgb(255 255 255 / 0.6)`, `0 1px 0 rgb(23 33 27 / 0.06)`, `0 22px 44px -34px rgb(23 33 27 / 0.45)` | Inside `glass-bar`: the header of the shop and of the plain frame |
| `shadow-menu` | `inset 0 1px 0 rgb(255 255 255 / 0.9)`, `0 0 0 1px rgb(255 255 255 / 0.6)`, `0 40px 70px -30px rgb(23 33 27 / 0.5)` | Inside `glass-menu`: a menu that drops out of the header |
| `shadow-pop` | `inset 0 1px 0 rgb(255 255 255 / 0.95)`, `0 0 0 1px rgb(255 255 255 / 0.7)`, `0 32px 60px -24px rgb(23 33 27 / 0.5)` | Inside `glass-pop`: a panel that hangs from one control (the account, the cart, the search) |
| `shadow-lift` | `0 0 0 1px rgb(23 33 27 / 0.06)`, `0 2px 4px rgb(23 33 27 / 0.04)`, `0 14px 22px -16px rgb(23 33 27 / 0.22)` | A card under the pointer or with the keyboard's focus in it, a hovered glass control. Softer and shorter since 2026-12-25: it must end within the 16 px a row of cards leaves under them ([motion](motion.md#the-shadow-of-a-card-in-a-row)) |
| `shadow-float` | `inset 0 1px 0 rgb(255 255 255 / 0.8)`, `0 0 0 1px rgb(23 33 27 / 0.06)`, `0 2px 8px rgb(23 33 27 / 0.05)`, `0 24px 60px -24px rgb(23 33 27 / 0.32)` | What floats over the page: sheets, toasts, dropdowns, the tab bar, the phone bars; the slab of the sign-in pages |
| `shadow-glass` | `inset 0 1px 0 rgb(255 255 255 / 0.85)`, `inset 0 0 0 1px rgb(255 255 255 / 0.4)`, `0 0 0 1px rgb(23 33 27 / 0.05)`, `0 12px 32px -16px rgb(23 33 27 / 0.16)` | Inside `glass` and `glass-strong` |
| `shadow-leaf` | `inset 0 1px 0 rgb(255 255 255 / 0.25)`, `0 6px 16px -6px rgb(21 122 75 / 0.55)` | The leaf glow under the one action: primary button, basket, stepper |
| `shadow-leaf-lg` | `inset 0 1px 0 rgb(255 255 255 / 0.25)`, `0 10px 22px -6px rgb(21 122 75 / 0.6)` | The same, under the pointer |

## Widths and breakpoints

| Token or utility | Value |
| --- | --- |
| `container-page` | `width: 100%`, `max-width: 84rem`, centred; side gutter `1rem`, `1.5rem` from 40 rem, `2rem` from 64 rem |
| `--breakpoint-xs` | `26rem`; defined, no class uses `xs:` |
| `sm`, `md`, `lg`, `xl`, `2xl` | Tailwind's own: 40, 48, 64, 80 and 96 rem |

Which breakpoint changes what is in [responsive-layout.md](responsive-layout.md).

## How styles are written

| Rule | Detail |
| --- | --- |
| Tailwind CSS v4 utilities in `className` | Loaded by `@import "tailwindcss"` in `src/app/globals.css` through `@tailwindcss/postcss`; there is no Tailwind config file, the theme is the `@theme` block |
| One style sheet | `src/app/globals.css` is the only CSS file: no CSS modules, no styled components |
| `cn` for conditions | `src/lib/cn.ts`: `clsx` joined by `tailwind-merge`, so a later class wins over an earlier one of the same kind; every component takes a `className` and passes it last |
| Custom `@utility` classes for what repeats | The glass surfaces, `font-display`, `container-page`, `leaf-gradient`, `leaf-cover`, `hero-band`, `footer-horizon` (the ground of the footer), the scrollbars and the animated helpers; they take variants like any utility (`lg:glass`, `group-hover:leaf-gradient`) |
| Class strings as constants | Where links or other elements share a look: `buttonStyles`, `controlStyles`, `fieldIcon`, `iconControl`, `countBadge`, `pill` / `pillIdle` / `pillActive`, `authLink` |
| Inline `style` | Only for values computed at run time: the transform of the carousel, the width of a bar, an animation delay, the beat `--i` of a search entry, the place of the light on the search dropdown (`--lx`, `--ly`) |
| Plain classes outside the layers | Two: `.headline-no-hyphens`, and the rule that hides `.cookie-consent` once a choice is kept |
| The hand over what can be pressed | One rule in the base layer of `src/app/globals.css`, not a class on every control (owner, 2026-12-26): `cursor: pointer` for links, buttons, the heads of folding sections (`summary`), selects, tick boxes and radio buttons with the labels around them, the buttons among the `input` types, and whatever plays such a part by its `role` (`button`, `link`, `tab`, `menuitem`, `option`, `switch`, `checkbox`, `radio`). A control that is switched off (`:disabled`, `aria-disabled="true"`) keeps the arrow, a field that takes text the text cursor. The rules are wrapped in `:where()`, so a class still wins: `cursor-not-allowed` on a dead filter, `cursor-grab` on the carousel, `cursor-text` on the code field. A new control needs no cursor class |
| Class order | Sorted by `prettier-plugin-tailwindcss` |

## The styleguide page

`/en/styleguide` (`src/app/[locale]/styleguide/page.tsx`) shows the system as it is in the code. It is written in English only, is not linked from the shop and tells search engines to stay away (`robots: { index: false, follow: false }`). The accessibility tests check it like any other page.

| Section | Shows |
| --- | --- |
| Colour | Every swatch of the four families (leaf with moss and olive, neutrals, wheat, red) |
| Type | Display sizes, the product title, body, small, label, a reduced price |
| Glass | `glass`, `glass-strong`, `glass-soft`, `glass-leaf`, `surface` and `glass-dark` |
| Buttons | The seven variants, the three sizes, disabled and loading; `wheat` and `ghost` on a `hero-band` |
| Status chips | The tones with the statuses of orders and payments |
| Messages | The four tones of `Alert` |
| Forms | `TextField` with hint, with error and disabled; the `QuantityStepper` (`src/app/[locale]/styleguide/stepper-demo.tsx`) |
| Loading | `Skeleton` |
| Product card and its states | Up to four real cards from the catalogue: on sale, sold out, without a picture, few left; left out when the API does not answer |

The styleguide does not show `Sheet`, `Tooltip`, `Disclosure`, `Pagination`, `PasswordField`, `CodeField`, `Eyebrow`, the floating look of `TextField` or a field with an icon, nor the prism colours, the colours of the spark, the glass of the header (`glass-bar`, `glass-menu`, `glass-pop`), `glass-sheen` and `leaf-cover`.

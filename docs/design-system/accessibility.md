# Accessibility

The shop holds itself to WCAG 2.2, levels A and AA: every kind of page is checked by axe against those rules and its best-practice rules, on a wide screen and on a phone, and a few keyboard and motion tests cover what a scanner cannot see. The patterns below are what the code does today; each names one file where it can be read. An automatic check finds roughly the mechanical half of all barriers (names, roles, contrast, structure), so the last section says plainly what is not tested.

## Focus

One visible focus style everywhere, for keyboard users, set in the base layer of `src/app/globals.css`:

```css
:focus-visible {
  outline: 3px solid var(--color-leaf-600);
  outline-offset: 2px;
}
```

A component never removes it. Where the standard outline would be cut or lost, it is moved, not dropped.

**Fields.** A field that takes text, a textarea and a select show the focus as the search field of the header does (owner, 2026-12-24): one leaf line of 2 px along the edge of the field, in the place of its border, and nothing around it, neither a ring nor a glow. A second rule of the base layer in `globals.css` does it for every such field of the shop, also one that is added later: the outline is 2 px wide and stands 2 px inside the edge (`outline-offset: -2px`), so it lies over the border instead of around it, takes no room (nothing moves when a field gets or loses the focus), follows the corners, and is drawn on a screen that sets its own colours. A refused field (`aria-invalid`) has the line in `red-600`. At rest the outline is there and transparent, so that its colour fades in over 200 ms where the field names `outline-color` in its transition (`controlStyles`, `compactInput`); not under forced colours, where a transparent outline is drawn. Checkboxes, radio buttons, file inputs and buttons keep the outline above. Before that day a field had its leaf border and the standard outline around it, which read as two borders.

| Case | What is done | File |
| --- | --- | --- |
| A field that takes text, a textarea, a select | The line of the rule above, on the field itself | `src/app/globals.css`, `src/components/ui/field.tsx` |
| The eye button inside a password field | The outline is drawn inside the button (`outline-offset-[-3px]`) | `src/components/ui/password-field.tsx` |
| A linked banner in a clipped, rounded box | Inside the picture (`outline-offset-[-4px]`) | `src/components/home/hero-carousel.tsx` |
| The search field of the header | One leaf line of 2 px along the edge of the field, in the place of its hairline, with a white fill (`leaf-600` on white, 5.3 : 1 by the values of the tokens). The outline itself is transparent, so a screen that draws no shadows (forced colours) still shows it. Until 2026-12-07 the mark was a violet outline around a band of colours | `src/components/shell/search-form.tsx` |
| The newsletter field of the footer | The pill around the envelope, the input and the round button draws the mark of the field, since the input has no edge of its own: a leaf line of 2 px inside the pill, on white, and nothing around it (a soft ring of 4 px until 2026-12-24); red in the place of leaf while the address is refused. The outline of the input is transparent, so a screen that draws no shadows (forced colours) still shows it. The button inside the pill shows the page's own outline when the keyboard is on it | `src/components/shell/newsletter-band.tsx` |
| The boxes of an emailed code | The input lies unseen over the boxes and has no outline of its own; the box that takes the next digit draws the mark: a leaf line of 2 px inside it, on white (with a soft ring of 4 px around it until 2026-12-24) | `src/components/ui/code-field.tsx` |
| The link on the green cover of the sign-in pages | The outline is white (`focus-visible:outline-white`) | `src/components/auth/auth-page.tsx` |
| The search field of the blog | The line of every field; it takes the place of the hairline around the pill, which is a shadow and goes while the field has the focus. Until 2026-12-24 a quieter outline (`leaf-600` at 40%) with a deeper shadow | `src/components/blog/blog-listing.tsx` |
| An input that is invisible over its drawing (a star, a switch) | The label draws the outline: `has-focus-visible:outline-*` | `src/components/account/star-picker.tsx` |
| A panel that takes focus only to keep itself open | `outline-none` with `tabIndex={-1}`; it is not a tab stop | `src/components/shell/category-nav.tsx` |

Text links get a small radius (`rounded-xs`, `rounded-sm`) so the outline follows them softly.

## Skip link and landmarks

| Pattern | How | File |
| --- | --- | --- |
| Skip link | The first element of `body`: `sr-only` until focused, then fixed at the top left; it leads to `#main` | `src/app/[locale]/layout.tsx` |
| `main` | Every frame renders one `<main id="main">` | `src/app/[locale]/(shop)/layout.tsx` |
| Header and footer | `header` and `footer` elements | `src/components/shell/header-bar.tsx` |
| The announcement band above the header | A `section` with a name ("Good to know"): every part of the page belongs to a landmark. Folded away, it is `inert` | `src/components/shell/announcement-bar.tsx` |
| Navigations | Each `nav` has its own name: categories, tab bar, language, breadcrumb, pages, each link column of the footer, the account, the trail of an account page ("You are here") | `src/components/shell/footer.tsx` |
| A control a page shows twice | One is the landmark: a second language switch would be a `div role="group"` named like the header's `nav` (`landmark={false}`), so that a page has one navigation "Switch language". No page shows a second one since 2027-01-02, when the footer's went | `src/components/shell/locale-switcher.tsx` |
| A block inside a landmark that needs no region of its own | No landmark: the band of the newsletter in the footer is a plain block with a heading ("Subscribe to Radhe emails"); it lies in the footer's landmark, and the profile page has a section about the same news | `src/components/shell/newsletter-band.tsx` |
| Search | `role="search"` with a name, since a page can hold a second search (the blog's) | `src/components/shell/search-form.tsx` |
| Complementary regions | `aside` with a name: the summary of the cart, the cookie banner, the cart bar of phones | `src/components/cart/cart-view.tsx` |
| Sections | `aria-labelledby` pointing at their heading, or `aria-label` | `src/components/home/product-row.tsx` |

## Headings

| Rule | How | File |
| --- | --- | --- |
| One `h1` per page | Visible on nearly every page; `sr-only` where a picture or the layout is the headline (the home page with banners) | `src/app/[locale]/(shop)/page.tsx` |
| Cards follow the page | `ProductCard` takes `headingLevel`: `h3` by default (under the `h2` of a row), `h2` in the product lists, whose cards follow the page's `h1` | `src/components/catalogue/product-card.tsx` |
| A folding section is a heading | `Disclosure` takes `headingLevel` (`h2` or `h3`) | `src/components/ui/disclosure.tsx` |
| Texts written by the admin | `LegalText` can step every heading down one level (`demoteHeadings`), so a `#` in a text never becomes a second `h1`. A legal page renders its text with `noFirstLevel` (a `#` becomes an `h2`), and a text that begins with a title of its own gives the page its `h1` instead of adding one (`ownTitle`; until 2026-12-27 the terms and the privacy policy had two) | `src/components/legal/legal-text.tsx`, `src/components/legal/legal-document-page.tsx` |
| The account | Every page of the account has its `h1` in the head of the page; while the frame still asks who is here (the HTML of the server), an `sr-only` `h1` "My account" stands in its place | `src/components/account/account-shell.tsx` |
| HTML written by the admin | The long description of a category starts at `h2` (the API turns an `h1` into one); its section adds no heading and is named by `aria-label` instead | `src/components/catalogue/category-description.tsx` |
| A part whose title is not shown | An `sr-only` heading that names its region: the boxes of an order ("Your boxes"), "Delivery and payment" on the product page | `src/components/cart/box-shipping.tsx`, `src/components/catalogue/purchase-info.tsx` |
| The product headline | One `h1`: the name, and the pack size after it in a quieter tone, as part of the same heading | `PackSizeHeadline` in `src/components/catalogue/product-purchase.tsx` |

## Names and labels

| Pattern | How | File |
| --- | --- | --- |
| Fields | A real `label` bound by `htmlFor`, also in the floating look; hint and error bound by `aria-describedby`; `aria-invalid` on a refused field; an icon at the start of a field is `aria-hidden` | `src/components/ui/field.tsx` |
| A field drawn as several boxes | One input with one label ("Code"); the boxes are a drawing and `aria-hidden` | `src/components/ui/code-field.tsx` |
| Icon-only controls | `aria-label` on the control, the icon `aria-hidden` | `src/components/shell/cart-link.tsx` |
| A control that shows initials | The badge is `aria-hidden`; the button is named "Your account, {first name}" | `src/components/shell/account-menu.tsx` |
| Controls repeated per product | The label names the product: "Add to cart: Chakki Atta (5kg)", "Quantity of …", "Save to wishlist: …" | `src/components/catalogue/add-to-cart.tsx` |
| Counts on icons | The badge is `aria-hidden`; the link's label carries the count | `src/components/shell/wishlist-link.tsx` |
| A link whose visible text is short | `aria-label` naming the list: "See all Rice"; for a section of the admin's homepage its title, "Angebote: alle ansehen" | `src/components/home/product-row.tsx` |
| A second link to the same page | The picture of a card is `aria-hidden` and out of the tab order (`tabIndex={-1}`); the name is the one link. What the picture's badge says is repeated as `sr-only` text | `src/components/catalogue/product-card.tsx` |
| Meaning carried by colour or a strike | `sr-only` words: "Current price:", "Regular price:" | `src/components/catalogue/price.tsx`; `PackSizePrice` on the product page |
| A control whose words change with the room it has | The spoken name stays whole: the button of the product page's buying row is "Add to cart: {name}" whether it shows the short word, an icon or an amount, and the amount is `aria-hidden` | `src/components/catalogue/product-purchase.tsx` |
| A control that shows words, or an icon alone where it is narrow | An `aria-label` that begins with the words on it, so that it can be spoken to: the pill of "Notify me" on a card is "Notify me when {name} is back", and "We'll email you. Cancel the notification for {name}" while the customer waits | `src/components/catalogue/notify-me.tsx` |
| A meter that repeats a text | `aria-hidden`: the line along a pill of the boxes and the meter towards the next free box; the counter "01 / 03" on the product page's picture, which the pressed thumbnail says too | `src/components/cart/box-shipping.tsx`, `src/components/catalogue/product-gallery.tsx` |
| Drawings | `role="img"` with a label that carries the whole meaning: "4.6 out of 5, 12 reviews" | `src/components/reviews/rating-stars.tsx` |
| A tip under an icon | Radix `Tooltip`: read as the control's description, never its only name | `src/components/ui/tooltip.tsx` |
| The current item | `aria-current="page"` on links of navigations, breadcrumbs and pages; `aria-current="true"` on the chosen language and the shown slide | `src/components/ui/pagination.tsx` |
| Decoration | `aria-hidden="true"`: icons, skeletons, the leaves of the add button, grab handles, dims | `src/components/ui/skeleton.tsx` |

## Messages that are announced

| Pattern | How | File |
| --- | --- | --- |
| A message on the page | `Alert`: `role="alert"` for `bad` and `warn`, `role="status"` for `info` and `good` | `src/components/ui/alert.tsx` |
| A refused field | The error is a `role="alert"`: a form that refuses on "submit" leaves the focus on the button | `src/components/ui/field.tsx` |
| An action whose control disappears | A `role="status"` that is always in the tree and whose text changes: "Added" for 1.5 s after the tap, since the button the reader was on is gone | `src/components/catalogue/add-to-cart.tsx`; `BuyControls` in `src/components/catalogue/product-purchase.tsx` |
| A toggle | The same for "Saved" and "Removed", beside `aria-pressed`; the pill of "Notify me" on a card says "You will not be notified about this product." after a request was taken back, and is `aria-busy` while its call is on its way | `src/components/catalogue/wishlist-button.tsx`, `src/components/catalogue/notify-me.tsx` |
| A number that changes | `aria-live="polite"` on the number of the stepper | `src/components/ui/quantity-stepper.tsx` |
| A region that is being recalculated | `aria-busy` on the totals, with an `sr-only` `role="status"` saying "updating" | `src/components/cart/cart-view.tsx` |
| A result count | `role="status"` on "N products" of a list | `src/components/catalogue/filters/listing-controls.tsx` |
| Words a listbox cannot hold | "No products match" as a `role="status"` outside the list of options; what a search brought ("8 products, 3 suggestions", "Showing results for basmati") in a polite status region of the form | `src/components/shell/search-form.tsx` |
| Toasts | A failure is a `role="alert"`, a saved change a `role="status"` | `src/components/shell/problem-toast.tsx` |
| A result that takes a form's place | `Announced`: a box that takes the focus around a `role="status"` message (the receipt of a withdrawal, the confirmed newsletter sign-up). A declaration that was **not** received is a `role="alert"` box that is always in the tree, so it is said at once | `src/components/ui/announced.tsx`, `src/components/legal/withdraw-form.tsx` |
| A busy button | `aria-busy` and `disabled` while `loading` | `src/components/ui/button.tsx` |
| Content on its way | The first placeholder card of a row is a `role="status"` with `sr-only` text; the other skeletons are hidden | `src/components/home/category-row.tsx` |

## Keyboard patterns

| Component | Keys and behaviour | File |
| --- | --- | --- |
| The topics of the FAQ | A navigation named "Topics" with one link per topic to its section; the topic that is being read has `aria-current="location"`. Each link is a Tab stop; Enter moves the page to the topic and puts the focus on its name (an `h2` with `tabindex="-1"` and no outline), so the next Tab goes into its questions. Every topic is a region named by its heading, and every question a heading of the third level under it | `src/components/faq/faq-nav.tsx`, `src/app/[locale]/(shop)/faq/page.tsx` |
| Category bar | Enter or Space on an item opens its menu (`aria-expanded`, `aria-controls`); Left, Right, Home and End move along the bar; Down goes into the menu; Tab walks its links; Escape closes and returns the focus to the item; leaving the item closes. Closed menus are `hidden` but in the HTML | `src/components/shell/category-nav.tsx` |
| The account and the cart of the header | A button with `aria-haspopup` and `aria-expanded` (and `aria-controls` while its panel is there); Enter or Space opens the panel, a `group` with a name, which follows the button in the page, so Tab walks into it; Escape closes and returns the focus to the button; the focus leaving the button and its panel closes | `src/components/shell/use-popover.ts` |
| Search | A `combobox` with a `listbox`: Down and Up walk the entries of every kind and wrap round, Home and End go to the first and the last once the keys stand on an entry (`aria-activedescendant`, the focus stays in the field, the text is left alone), Enter opens the chosen one or sends the form, Escape folds the list and a second Escape clears the field, Tab and leaving the form close it. Each kind of entry is a `group` named by its heading; a marked name is read once and whole. Without scripts it is a plain form | `src/components/shell/search-form.tsx` |
| `Sheet` | A modal dialog (Radix): the focus moves in and stays in, Escape closes, and the focus returns to the control that opened it, also when that is not its `trigger` | `src/components/ui/sheet.tsx` |
| Menu button | `aria-haspopup="dialog"`, `aria-expanded`; the groups inside are buttons with `aria-expanded` and `aria-controls`, and a folded group is `inert` | `src/components/shell/mobile-menu-panel.tsx` |
| Filter pill | A native `details`: the `summary` is the button; Escape closes and returns the focus to it; one panel is open at a time; boxes and radios are native inputs | `src/components/catalogue/filters/facet-popover.tsx` |
| `Disclosure` | A native `details`: Enter or Space; works without scripts | `src/components/ui/disclosure.tsx` |
| `QuantityStepper` | A named `group` of two buttons around the number; a button at its limit is `disabled`; at the minimum, minus is renamed "Remove", or is `disabled` where nothing is to be removed (`removeAtMin={false}`: the number of the product page before the size is in the cart) | `src/components/ui/quantity-stepper.tsx` |
| The drawers of the product page | A region named "Product information" (`aria-labelledby` a heading for screen readers) holding one native `details` per text; the title of each is an `h3` inside its `summary`. Tab reaches every title, Enter or Space opens and shuts it. The tables inside name themselves (`aria-label`, or a `caption`) and their rows (`th scope="row"`) | `src/components/catalogue/product-information.tsx` |
| The gallery of the product page | The thumbnails are buttons "Picture 2 of 3" with `aria-pressed`; the arrows are buttons "Previous picture" and "Next picture" and go around the ends; "Zoom" is a button with `aria-pressed`, shown only where a pointer hovers, and Escape lets go of the enlarged picture | `src/components/catalogue/product-gallery.tsx` |
| Star rating | Five native radios drawn as stars in a `fieldset` with a `legend`: the arrow keys move between them | `src/components/account/star-picker.tsx` |
| The code of the sign-up | One native input under six drawn boxes: typing, Backspace, pasting and the suggestion of a phone (`autocomplete="one-time-code"`) work as in any field | `src/components/ui/code-field.tsx` |
| The account's navigation | Links, with "Sign out" as a button at their end (`disabled` and `aria-busy` while it runs); the open page carries `aria-current="page"` | `src/components/account/account-shell.tsx` |
| Toggles | `aria-pressed` on the heart, the eye of a password field, the thumbnails and "Zoom" of the gallery, and the pill of "Notify me" on a card | `src/components/catalogue/product-gallery.tsx` |
| Carousel | `aria-roledescription="carousel"` with slides as named groups; only the shown slide can be tabbed into (`inert` on the others); the dots are buttons; autoplay waits while the focus is inside and stands still under reduced motion; since 2026-12-26 it goes on after the visitor turned a slide (owner), so a pointer has no way to stop it | `src/components/home/hero-carousel.tsx` |
| Pack sizes | Links with `aria-current="page"`, so a size opens in a new tab like any link | `src/components/catalogue/product-purchase.tsx` |
| A box that scrolls | `tabIndex={0}` and a name, so it can be scrolled without a mouse: the pills of the boxes of an order once there are more than three, wide tables of a legal text | `src/components/cart/box-shipping.tsx` |
| What stops the way to the payment page | An alert in the summary of the cart, above the buttons, in the API's or the shop's words; the buttons are switched off while the cart cannot be ordered | `src/components/cart/cart-checkout.tsx` |

## Target sizes

| Control | Size |
| --- | --- |
| `Button` | 44, 48 or 52 px high (`sm`, `md`, `lg`) |
| The buying row of the product page: the button, the pill "In your cart", the heart | 54 px high; the heart 54 px wide |
| A capsule of the pack sizes on the product page; the link at the foot of its "Delivery and payment" | 56 px high, at least 88 px wide; 60 px high, as wide as the card |
| Fields | 48 px high; 56 px in the floating look; the row of boxes of a code 56 px (62 px from `sm`) |
| The button of the footer's band; the link on the cover of the sign-in pages | 50 px; 48 px (52 px from `lg`) |
| The tools of the header (wishlist, account, cart), the menu button, an entry of the account's navigation, a row of the account that is a link (at least 56 px), page numbers, arrows of a row, filter pills, a star of the picker, minus and plus of the product page's buying row (44 px high, 38 to 44 px wide) | 44 px |
| A tab of the tab bar | 56 px high, a quarter of the width |
| A topic of the FAQ | At least 44 px high, as wide as its column (240 px or more in the rail, half or a third of the page below `lg`) |
| The way back to the top of the footer, a button of a profile in the footer | 42 px |
| The arrows on the picture of the product page | 42 px |
| The basket of a card, the pill of "Notify me" on a card (40 px high; a circle of 40 px where it is the bell alone), the close button of a sheet, an item of the category bar | 40 px |
| The heart of a card, the heart and the bin of a cart line, the close button of a toast, the cross and the button of the search field (the button 40 px from `lg`), a line of a menu of the category bar, a link of the footer, a copy button of its contact details | 36 px |
| Buttons of the stepper | 36 px (`md`), 32 px (`sm`, the cart line), 28 px (`xs`, and `card` on a product card) |
| An item of the language switch | 36 px in the header (`toggle`); 32 px high and at least 36 px wide as a segmented control (`pill`, on no page since 2027-01-02) |
| A thumbnail of the product page's gallery | 58 px in the row under the picture, about 72 px in the strip beside it |
| The close button of the panel of the header's cart | 34 px |
| "Zoom" on the picture of the product page | 32 px high; a click on the picture does the same |
| The cross of the announcement band, the bin of a line in the panel of the header's cart | 30 px |
| A dot of the carousel | 24 px |
| A text link that stands by itself: a breadcrumb, "Forgot password?" and the other links under a sign-in form, "Keep shopping" and the name of a product in the cart, the contact lines and "Cookie settings" of the footer, the legal links of an order, the text links of the account (`textLink`), "Tax included." beside the price of a product | Its line of type and 4 px above and below (`tap-pad` in `src/app/globals.css`, since 2027-01-02), 24 px or more. The padding is taken back by a margin of the same size, so no row is higher for it. They measured 16 to 23 px before |

The controls a customer uses most are 44 px or more; the smallest in this table is 24 px. A box or a radio is smaller by itself and stands inside its `label`, which is the target (a row of at least 40 px in the filters).

## Colour and contrast

| Rule | Source |
| --- | --- |
| `ink-subtle` is dark enough for small text on white, canvas and mist (4.5:1) | The token's comment in `src/app/globals.css` |
| On the ground of the footer the texts keep 4.5:1 where it is deepest, at the foot of the page: `ink-subtle` 4.77:1, `ink-muted` 6.61:1, `leaf-700` 6.44:1, `ink` 13.22:1. `leaf-600`, the focus outline and the icons, stands at 4.29:1 there (3:1 is asked of it) | `src/components/shell/footer-ground.test.ts`, which computes them from the style sheet |
| `red-600` reads at 4.7:1 on its tint and carries white text at 5.4:1 | The same |
| Wheat is for fills and big numerals; `wheat-800` is the only wheat for text | The same |
| A browser without `backdrop-filter` gets a nearly opaque panel, so text on glass stays readable | The `@supports not` block of every glass utility |
| Products, names and prices stand on solid white, not on glass | [liquid-glass.md](liquid-glass.md) |
| A reduced price is red and is also named ("Current price", "Regular price"); a status chip carries words, not only a colour | `src/components/catalogue/price.tsx` |

| The edge of a field stands at 3 : 1 at least: `field-line` (`#7f8b81`) at 3.55 : 1 on white and 3.25 : 1 on the page's ground | The token in `src/app/globals.css`, used by `controlStyles` in `src/components/ui/field.tsx` |
| Small grey text is the full `ink-subtle`, never a lighter share of it (the counts of the filters were `ink-subtle/70`) | `src/components/catalogue/filters/facet-options.tsx` |
| No type below 12 px | The brand lines and badges were 11 px and 11.5 px until 2026-12-27 |

Contrast is part of the axe rules, so a colour that fails on a tested page fails the test.

## The audit of 2026-12-26

The backend's audit of that day ([reference/backend/accessibility.md](../reference/backend/accessibility.md)) named eight points for the shop. What was done on 2026-12-27, and what stays open:

| Point | State |
| --- | --- |
| Text alternatives in the carousel; a slide that is in the page twice | Done: `alt` is the admin's `image.alt`, and "Radhe banner 1 of 3" without one (since 2026-12-28); the two copies of the loop are `aria-hidden` and `inert` (they were already) |
| A way to stop the carousel | Done: a "Pause" · "Play" button with a changing name; the slide controls say which slide of how many ([home](../features/home.md#behaviour)). Open: the brief says "Keep the pause on hover"; there is none since the owner had it taken out on 2026-12-25, and none was added |
| The border of fields at 3 : 1 | Done for inputs, selects and textareas by one token (`field-line`). Checkboxes and radios are the browser's own, tinted by `accent-color`, and keep the browser's edge. **Open:** the search field of the header and the pill of the newsletter field keep their hairlines (designs the owner chose), which are below 3 : 1; the unchosen pills of "What is wrong?" on the problem report and the outlined buttons keep `line-strong` |
| One `h1` per page | Done for the legal pages and the account (the table of headings above) |
| Small text | Done: the full `ink-subtle`; nothing below 12 px |
| The new pages and boxes | Built to the rules of this document: labels bound to their fields, errors as text with `aria-describedby` and `aria-invalid`, results as a `role="status"` message in a box that takes the focus, buttons of 44 px and more (the pause button of the carousel 24 px), a status always in words |
| Tests by hand | **Not done by a person yet.** No screen reader was used (NVDA, VoiceOver), nothing was checked at 200 % zoom (the widths of 320, 360, 390 and 768 px were measured by a script on 2027-01-02, see [the phone audit](../decisions/decision-log.md)), and the whole purchase was not walked with the keyboard alone after these changes. The automatic checks that ran are in [development/testing.md](../development/testing.md) |
| `/legal/accessibility` from the API | Done: the page reads the statement like every legal page and shows the shop's file only while the API answers `404 LEGAL_DOCUMENT_NOT_FOUND` |

## Motion and language

Everything that moves is stilled for `prefers-reduced-motion: reduce`, and what moves by itself can be stopped; the rule and its exceptions are in [motion.md](motion.md).

| Pattern | How | File |
| --- | --- | --- |
| The language of the page | `<html lang={locale}>` | `src/app/[locale]/layout.tsx` |
| The language switch | Each link carries `lang`, `hrefLang` and a spoken name (the texts `language.en` and `language.de`) | `src/components/shell/locale-switcher.tsx` |
| A text in another language than its page | The block names it with `lang`: a legal text that exists in German only, a review, an article | `src/components/legal/legal-document-page.tsx` |
| The last-resort error page | Both languages on one page, each paragraph with its `lang` | `src/app/global-error.tsx` |

Texts and addresses per language are in [architecture/internationalization.md](../architecture/internationalization.md).

## Without scripts

The search is a plain form that leads to the list; the filters are a form of native inputs with an "Apply" button in `noscript`; the pages of a list are links; folding sections are native `details`; every link of the category bar is in the HTML the server sends. The texts of every drawer of the product page are in that HTML too, each a native `details`; the pack sizes are links and lead to their own pages. The FAQ shows one topic at a time by a script; without scripts a style in a `noscript` lists every topic under its name.

## What the tests cover

`e2e/accessibility.spec.ts` runs in both Playwright projects (`desktop`: 1280 by 800; `phone`: Pixel 7). `expectNoBarriers` runs axe with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` and `best-practice` and fails on any violation. It scrolls to the top of the page first: further down, the header that stays at the top of the window lies over whatever has scrolled under it, and axe counts a button under one of the header's controls as a target that is too small.

| Group | What is scanned |
| --- | --- |
| Public pages | 42 addresses: the home page in both languages; product lists (plain, searched, sorted, filtered, empty); a category; a product in both languages; the empty cart and wishlist; sign-in, sign-up, forgot and reset password; "How it works"; all categories; FAQ; the blog, an article, a blog category and a tag; delivery and payment; legal pages (among them a German text on an English page and an earlier version with its note); "About us"; the withdrawal form; the page of the newsletter confirmation link and the status page of a withdrawal (the three added on 2026-12-27 were not run yet); a page that does not exist; the styleguide |
| First visit | The home page with the cookie banner shown, and with the cookie settings open |
| Buying, signed in | A list with a stepper open on a card; the wishlist with a saved product; the cart with a product |
| Account, signed in | Overview, orders, four order pages in different states, the return request, invoices, addresses, profile |
| Open panels | The brand filter open on a wide screen; the filter sheet open on a phone |

| Other test | What it proves |
| --- | --- |
| The skip link | The first Tab stop is "Skip to content", it is in view, and Enter leads to `#main` |
| Add to cart by keyboard | Enter on the button of a product page adds it; the number beside it, now the cart's own, can be reached and used |
| Visible focus | Each of the first twelve Tab stops of the home page has an outline |
| Reduced motion | On the orders page no animation runs endlessly or longer than 50 ms |

The three keyboard tests run on the wide screen only.

## What the tests do not cover

| Gap | Detail |
| --- | --- |
| Screen readers | No test listens; whether an announcement is heard, and heard once, is checked by hand |
| What axe cannot decide | The test asserts `violations` only; findings axe returns as needing review are not looked at |
| Most open states | The menus of the category bar, the panels of the account and of the cart in the header, the search dropdown, the phone menu, tooltips, toasts and the sheets of the account are not scanned while open |
| The cover of the sign-in pages | Its ground is a gradient with a reflection across it, which axe returns as needing review. By the values of the tokens white stands at 6.5 : 1 on the lightest green of the gradient and at 10.3 : 1 on `leaf-900`; the reflection lightens the upper left corner further |
| The steps of a form | The code step of the sign-up and its note "Your account is ready." are not scanned; the sign-up page is scanned as it opens |
| The way to the payment page and back | The cart is scanned with a product; a visitor's two choices, the cancelled notice and the page after the payment are not |
| Error and loading states | Refused forms, failed requests and skeletons are not scanned |
| Some pages | The account's pages for reviews, reports, referrals and coins, the public reviews page, the order page of a guest and the unsubscribe page are not in the lists |
| Keyboard paths | Only the three above; the arrow keys of the category bar and of the search, the focus trap of a sheet and the return of the focus are not tested here |
| Zoom, reflow and text spacing | Not tested |
| Target sizes | Not measured by a test |

A change to a component of this document is checked by hand with the keyboard and, where it speaks, with a screen reader; a page that is added joins the list in the test ([development/testing.md](../development/testing.md)).

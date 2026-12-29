# Components

The base components live in `src/components/ui`: fifteen files that know nothing about products, carts or orders, and that every feature builds on. Each takes a `className` that is merged last (`cn`, `src/lib/cn.ts`). The second part of this document lists the building blocks outside that folder that several features share. Colours, radii and shadows are in [README.md](README.md), the glass utilities in [liquid-glass.md](liquid-glass.md), the animations in [motion.md](motion.md).

## Button

`src/components/ui/button.tsx`: `Button`, and `buttonStyles()` for a link that should look like one (`<Link className={buttonStyles({ size: "lg", block: true })}>`).

| Prop | Values | Default |
| --- | --- | --- |
| `variant` | `primary`, `secondary`, `outline`, `outline-danger`, `quiet`, `wheat`, `ghost`, `pay`, `danger` | `primary` |
| `size` | `sm` (`min-h-11`, 44 px), `md` (`min-h-12`, 48 px), `lg` (`min-h-13`, 52 px) | `md` |
| `block` | Full width of its container | `false` |
| `loading` | Shows a `Spinner`, disables the button, sets `aria-busy` | `false` |
| `type` | As the HTML attribute | `button` |

| Variant | Look | Used for |
| --- | --- | --- |
| `primary` | `leaf-gradient`, white word, `shadow-leaf`, deeper glow and 4% brighter under the pointer | The one action of a view |
| `secondary` | `glass`, the word in `leaf-700` | The second action; "Try again" of `ErrorAlert` |
| `outline` | No glass: a hairline in `line-strong` around the word in `leaf-700`, a faint ground under the pointer | The second action inside a list or a section of the account, which stands on the page without a box ("PDF", "View order", "Add an address") |
| `outline-danger` | The same with a red hairline and the word in `red-800` | Cancelling and taking back inside the account |
| `quiet` | Text alone in `leaf-700`, a `leaf-50` tint under the pointer | Actions that must not compete |
| `wheat` | `bg-wheat-400`, ink word | The one action on the dark band |
| `ghost` | Translucent white with a white border and a blur | The second action on the dark band |
| `pay` | `leaf-gradient-deep`, white word | Paying an order |
| `danger` | `glass`, the word in `red-600` | Cancelling, deleting |

Every button is a pill (`rounded-full`), `font-semibold`, 15 px text (`lg`: 16 px), with a 200 ms transition in the glass easing and `active:scale-[0.98]`. Disabled (`disabled` or `aria-disabled`): `bg-cloud`, `text-ink-subtle`, no gradient, no shadow, `cursor-not-allowed`. Used throughout the shop.

## Alert

`src/components/ui/alert.tsx`: a message that needs attention, with an optional `title` and `icon`.

| `tone` | Look | Role |
| --- | --- | --- |
| `info` (default) | `bg-white/70`, ink | `status` (announced politely) |
| `good` | `bg-leaf-50/85`, `leaf-700` | `status` |
| `warn` | `bg-wheat-100/90`, `wheat-800` | `alert` (announced at once) |
| `bad` | `bg-red-50/90`, `red-800` | `alert` |

`rounded-lg`, 15 px text, a one-pixel ring of its own colour and a white hairline along the top, so it sits on glass and on the canvas alike. The title is bold.

## ErrorAlert

`src/components/ui/error-alert.tsx`: an error of the API in the customer's language, as a `bad` `Alert`.

| Prop | Meaning |
| --- | --- |
| `error` | Anything that was thrown; the text comes from `useErrorText` |
| `title` | Optional bold line |
| `onRetry` | Shows "Try again" (`secondary`, `sm`) |
| `children` | Shown under the text |

When the fault is not the customer's (`isUnexpectedError`) and the error carries a request id, the id is shown so that support can find it. How errors become texts is in [api/error-handling.md](../api/error-handling.md).

## Chip

`src/components/ui/chip.tsx`: a status in a few words (an order, a payment, a return). `rounded-full`, 13 px, `font-semibold`, `whitespace-nowrap`, with a 6 px dot in front unless `dot={false}`.

| `tone` | Look | Means |
| --- | --- | --- |
| `leaf` | `bg-leaf-50`, `leaf-700` | Confirmed, in progress |
| `forest` | `bg-leaf-900`, white, wheat dot | On its way |
| `wheat` | `bg-wheat-100`, `wheat-800` | Needs attention (waiting for payment) |
| `green` | `leaf-gradient`, white | A good outcome (delivered, paid); solid so it stands apart from `leaf` |
| `red` | `bg-red-50`, `red-800` | A payment that failed |
| `mute` (default) | `bg-ink/6`, `ink-muted` | Over |

Which status takes which tone is decided in the features (`ChipTone` is imported by the modules of orders, issues and reviews), see [features/orders.md](../features/orders.md).

## Eyebrow

`src/components/ui/eyebrow.tsx`: a short line above a headline: 12 px bold capitals, `tracking-[0.14em]`, behind a short rule drawn with `::before`. `tone`: `wheat` (default, on the dark band) or `leaf` (on light grounds). Used on the home page's band, the account overview and the report page.

## TextField

`src/components/ui/field.tsx`: `TextField`, and `controlStyles`, the look of a text input that selects and textareas share.

| Prop | Meaning |
| --- | --- |
| `id` | Required; also the base of the ids of hint and error |
| `label` | Always a real `label` of the input |
| `hint` | Muted line under the field |
| `error` | Shown instead of the hint; marks the field invalid |
| `inputRef` | The input itself, to focus it |
| `look` | `plain` (default): the label above the field. `float`: the label rests inside the field and rises to its top edge with the focus or a value (no page uses it since the checkout page went on 2026-12-28) |
| `icon` | A small icon at the start of a `plain` field, for the eye only (`aria-hidden`); the field makes room for it (`pl-11`). The floating look shows none |

The control is `min-h-12` (`float`: `min-h-14`), `rounded-md`, 16 px text, a 1.5 px border in `field-line` (`#7f8b81`, 3.55 : 1 on white; `line-strong` at 1.54 : 1 until 2026-12-27) on `bg-white/90`. Hover darkens the border; with the focus one leaf line of 2 px lies along the edge, over the border, and nothing around it (the rule of every field, see [accessibility](accessibility.md)); `aria-invalid` turns it red on `red-50`, the line too; disabled is `bg-cloud/70`. The `red-50` of a refused field is an inset shadow that fills the field (its spread is `100vmax`), not a background, for the reason of the next paragraph. With an error the input carries `aria-invalid` and `aria-describedby`, and the message is a `role="alert"` in `red-800`. The floating look works on `:placeholder-shown`, which is why it sets a blank placeholder itself.

The icon is 18 px, `ink-subtle`, and turns `leaf-600` while its field has the focus (`fieldIcon`, the class string `PasswordField` shares). The forms of the sign-in pages use it.

**A value the browser fills in.** A browser that fills a saved address or sign-in into a field paints its own background on it (light blue in Chrome) and its own text colour, both `!important` in its style sheet. One rule of `src/app/globals.css`, outside the layers, holds that for every `input`, `textarea` and `select` of the shop: while a field is `:autofill` (the rule names `:-webkit-autofill` beside it; the production build keeps `:autofill` alone, which the browsers of its targets know), the change of `background-color` and `color` waits (`transition: … 0s 100000000s`), and a transition outranks the browser's colours. So a filled-in field looks as it did: a field in a pill with its icon (the newsletter field of the footer, "Notify me") stays see-through, a `TextField` stays white, the text stays `ink`, and the hidden input of `CodeField` stays hidden. It is a delay and not a duration, because reduced motion shortens every duration. Autofill itself is not touched, and no field sets a colour for this state. The price: while the browser's value stands in a field, the background of that field does not change at all, so a state that must show on a filled-in field is drawn with something else. The border, the outline and the shadow are free, and that is why the red of a refused field is a shadow. The standing background is the one of the moment of filling: the field that had the focus then stays `white` where the others are `white/90`. Typing over the value ends the state. The shop is light only (`color-scheme: light`), so the browser never uses its dark colours here.

## MarketingConsentBox and Announced

`src/components/ui/marketing-consent-box.tsx`: the one box for news by email, used at the sign-up, in the cart and in the profile. A native `<input type="checkbox">` (24 px, `accent-leaf-600`) inside its `<label>`, so the words are the name of the box and a press on them ticks it. It takes `text` (the admin's sentence, never the shop's own), `checked`, `onChange`, `disabled` and an `id`; it is never required and its caller never starts it ticked ([where the yes to news is given](../features/email-unsubscribe.md#where-the-yes-to-news-is-given)).

`src/components/ui/announced.tsx`: `Announced` wraps a result that replaces a form (a receipt, a confirmation). It is a box that takes the keyboard's focus when it appears (`tabIndex={-1}`) around a message that is a `role="status"` (a good `Alert`), so a screen reader says the result and the next Tab goes on from it. Used by the page of the newsletter confirmation, the withdrawal form and the withdrawal of an order.

## PasswordField

`src/components/ui/password-field.tsx`: a `TextField` for passwords with an eye button inside the field that shows the characters. The button is a toggle (`aria-pressed`) with the texts `common.showPassword` and `common.hidePassword`; `autoComplete` comes from the form (`current-password` or `new-password`). Props as `TextField` (`icon` among them), without `look` and `type`. Used by the sign-in, sign-up and reset forms and by the deletion of an account.

## CodeField

`src/components/ui/code-field.tsx`: the digits of an emailed code as a row of boxes. It is one input, not one per box: the input lies over the row and shows nothing itself (transparent text and caret, no outline), and the boxes under it, hidden from screen readers, draw what it holds. So a code can be pasted, a phone offers it from its message, a screen reader announces one field with one label, and Backspace does what it does in any field.

| Prop | Meaning |
| --- | --- |
| `id` | Required; also the base of the ids of hint and error |
| `label` | A real `label` of the input, above the boxes |
| `value`, `onChange` | The digits and their setter; whatever is not a digit is dropped, and no more than `length` are kept |
| `length` | The number of boxes; `6` by default |
| `hint`, `error` | As `TextField`: the error stands in the hint's place as a `role="alert"` and marks the input `aria-invalid` |
| `autoFocus` | Puts the focus into the field when it appears |

The input is named `code` and carries `inputMode="numeric"`, `autoComplete="one-time-code"`, `pattern="[0-9]*"` and `maxLength`; its text is 16 px, so iOS does not zoom.

| State | The boxes |
| --- | --- |
| At rest | 56 px high (62 px from `sm`), `bg-white/78`, a hairline inside, the digit in 26 px semibold numerals |
| The field has the focus | The box that takes the next digit (the last one when the code is whole) turns white, rises 2 px and carries the focus mark: a leaf line of 2 px inside it. While a digit is still missing, a leaf caret blinks in it (`animate-caret`) |
| With an error | Every box has a red line of 2 px, and the row shakes once when the error appears (`animate-shake`) |

Used by the code step of the sign-up ([features/authentication.md](../features/authentication.md)).

## QuantityStepper

`src/components/ui/quantity-stepper.tsx`: minus, the number, plus, as one pill.

| Prop | Values | Default |
| --- | --- | --- |
| `value`, `onChange` | The quantity and its setter | – |
| `min`, `max` | Plus is disabled at `max`; `max: null` is no limit | `1`, `null` |
| `removeAtMin` | At the minimum, minus becomes a bin that calls `onChange(0)`. Off where a separate remove button exists: minus then stops | `true` |
| `size` | `xs` (28 px buttons), `sm` (32 px), `md` (36 px), `lg` (44 px buttons in a pill 54 px high, for the buying row of the product page; the buttons narrow to 38 px where that row is narrow), `card` (28 px buttons and a narrow number, for the price row of a product card) | `md` |
| `look` | `solid`: the leaf pill that takes the place of "Add to cart". `outline`: a `glass-soft` pill for a line of the cart. `field`: a white pill with the outline of a field, beside the button of the product page | `solid` |
| `labels` | `quantity` (the name of the group), `increase`, `decrease`, `remove` | – |

It fills the width its parent gives (`w-full`); the caller sets the width. The group is a `role="group"` named by `labels.quantity`; the number is an `aria-live="polite"` region and pops on every change. Used by `AddToCart`, the buying row of the product page (`BuyControls`), the cart line, the return request and the report of a problem.

## Sheet

`src/components/ui/sheet.tsx`: a panel that slides over the page, built on the Radix `Dialog`: from the bottom on phones (`max-h-[88dvh]`, `rounded-t-3xl`, a grab handle), from the right from `sm` (`w-[26rem]`, 8 px from the edges, `rounded-3xl`). `glass-strong` with `shadow-float` over a dimmed, softly blurred page.

| Prop | Meaning |
| --- | --- |
| `open`, `onOpenChange` | Controlled state |
| `trigger` | The control that opens it; Radix returns the focus to it |
| `returnFocusTo` | Without a `trigger`: the control that gets the focus back; else whatever had the focus when the sheet opened |
| `title`, `closeLabel` | The dialog's title and the spoken name of the close button (40 px) |
| `footer` | Stays in view under the scrolling body: the buttons of a form |

Focus stays inside and Escape closes it. Body and footer add `env(safe-area-inset-bottom)`. Used by the phone menu, the filters on phones, the order page and the wishlist lists.

## Tooltip

`src/components/ui/tooltip.tsx`: a small `glass-dark` pill under a control (Radix `Tooltip`, `side="bottom"`, 8 px away, opens after 350 ms), on hover and on keyboard focus, never on touch. The control keeps its own spoken label; the tip is its description. `children` must take a ref. Used by the wishlist heart of the header and by the buttons of the profiles in the footer (`SocialLinks`).

## Disclosure

`src/components/ui/disclosure.tsx`: a section that folds open, as a native `details`: it works without scripts, the summary is a button to assistive technology, and the content is in the HTML whether open or not.

| Prop | Values | Default |
| --- | --- | --- |
| `id`, `title` | Required | – |
| `defaultOpen` | Open when the page loads | `false` |
| `look` | `card` (a `glass` card, `rounded-xl`) or `row` (a flat row between hairlines that stacks with its neighbours) | `card` |
| `headingLevel` | `h2` or `h3`: the title is a heading of the page | `h2` |
| `icon` | A small picture before the title | none |

The chevron sits in a 32 px circle and turns when open; the content glides where the browser can animate `details` (`disclosure-fold`). Each one opens and shuts by itself. Used with `look="row"` by the FAQ (the questions of each topic, under the row of topics of `FaqNav`) and by the drawers of the product page (`ProductInformation`, below), which give each title an icon.

## Pagination

`src/components/ui/pagination.tsx`: the pages of a list as plain numbers with an arrow at either end, each 44 px wide and high: the first, the last and those around the current one, the gaps as dots. Every number is a link, so the pages work without scripts and can be shared. Renders nothing for one page.

| Prop | Meaning |
| --- | --- |
| `page`, `totalPages` | Where the list is |
| `hrefOf` | The address of a page |
| `labels` | `pagination` (the name of the `nav`), `previous`, `next`, `pageOf(page, total)` |

Only the current page has a ground (owner, 2026-12-25: "Only the currently selected page number should have a rounded, green highlighted background"): a circle of leaf, 44 px wide and high, with its number in the middle (`leaf-gradient`, white numeral, `aria-current="page"`), without a shadow. It is a circle in every browser since the late evening of that day (owner: "Change the currently selected page number from a rounded-square button to a perfect circular button"); before, it had the squircle of the glass, which a browser that draws `corner-shape` showed as a rounded square. The other numbers and both arrows stand on the page in ink with no box, no edge, no shadow and no ground; until that day each was a tile of `glass-soft`. Under the pointer such a control takes a breath of grey (`ink` at 7 %), pressed it shrinks to 95 %, and the keyboard's focus shows as the shop's outline. The hit area stays 44 px. The breath of grey under the pointer keeps the squircle of the glass (`corner-shape: squircle` on a full radius: a rounded square in a browser that draws it, a circle elsewhere), named on the class of the controls without a ground (`quiet`); the owner asked for the shape of the current page alone. The controls stand 4 px apart. An arrow with nowhere to go is a dimmed, hidden `span`. Which pages are shown is unchanged (`pageWindow`). Used by the product lists, the blog and the reviews page. `src/components/ui/pagination.test.tsx` keeps the shapes.

## Text action

`src/components/ui/text-action.ts`: two strings of classes for an action that is its words and its icon, with no pill, border or shadow around them (owner, 2026-12-25). `textAction` goes on the link or the button: the words in `leaf-700` and semibold, `leaf-800` under the pointer, at least 44 px high, as wide as its content, the shop's outline as the focus. `textActionLabel` goes on the words inside it and underlines them while the pointer is on the action. The caller sets the size of the type and the icon.

Made for "Back to the cart" and "Add an address" of the checkout page, which went on 2026-12-28. The contact link of the chat window uses it today (`src/components/chat/chat-window.tsx`). The account has its own way back, `BackLink`, and its "Add an address" is an `outline` button.

## Skeleton and Spinner

| Component | File | What it is |
| --- | --- | --- |
| `Skeleton` | `src/components/ui/skeleton.tsx` | A `shimmer` block (`rounded-sm`) standing in for content; the caller sets its size by `className`. Hidden from screen readers |
| `Spinner` | `src/components/ui/spinner.tsx` | A turning ring in the current colour, 20 px unless `className` says otherwise. Decorative: the text beside it says what is happening |

A view that loads draws its own skeleton in the shape of what will come (`CartSkeleton`), wrapped in `aria-hidden`.

## Shared building blocks outside `ui`

| Building block | File | What it is | Used by |
| --- | --- | --- | --- |
| `Logo` | `src/components/shell/logo.tsx` | The wordmark, see [icons-and-images.md](icons-and-images.md) | Header, footer, the plain frame, the cover of the sign-in pages |
| `iconControl`, `countBadge` | `src/components/shell/icon-control.ts` | The classes of a tool of the header: a round hit area 44 px high that takes a breath of grey under the pointer and while its panel is open. The classes of the count at its corner: white numerals on leaf behind a ring of white | The wishlist, the account and the cart of the header; the count also on the cart tab of phones |
| `usePopover`, `PageDim` | `src/components/shell/use-popover.ts`, `src/components/shell/page-dim.tsx` | When a panel that hangs from a tool opens and closes; the dimmed page behind it | The panels of the account and of the cart in the header, see [features/header-navigation-footer.md](../features/header-navigation-footer.md#how-a-panel-opens-and-closes) |
| `Avatar` | `src/components/shell/account-menu.tsx` | The round leaf badge with a customer's initials; `size`: `sm` (32 px, the header), `lg` (46 px, a panel or the sidebar), `xl` (56 px, beside a greeting) | The account of the header and its panel; the sidebar and the overview of the account |
| `CategoryIcon` | `src/components/catalogue/category-icon.tsx` | The icon the shop gives a category or a group, see [icons-and-images.md](icons-and-images.md#the-icon-of-a-category) | The menus of the category bar, the dropdown of the search |
| `LocaleSwitcher` | `src/components/shell/locale-switcher.tsx` | EN and DE; `look`: `toggle` (two words, the current one on grey) or `pill` (a segmented control, the default); `landmark`: a `nav` (the default), or with `false` a `div role="group"` of the same name, for the second switch of a page | The header (`toggle`), the footer (`pill`, as a group) |
| `ProblemToast`, `SuccessToast` | `src/components/shell/problem-toast.tsx`, `src/components/shell/success-toast.tsx` | A frosted message at the top of the window: a failure (stays until closed, `role="alert"`), or a saved change (gone after 4 s, `role="status"`) | Cart and wishlist problems; the profile |
| `PageError` | `src/components/shell/page-error.tsx` | The page that could not be loaded, with "Try again" | The `error.tsx` of the three frames |
| `ProductCard` | `src/components/catalogue/product-card.tsx` | A product in a list, see [features/product-card.md](../features/product-card.md) | Lists, the rows of the home page and of the product page, the wishlist, the notifications of the account |
| `ProductGrid` | `src/components/catalogue/product-grid.tsx` | Cards in a grid; `wide` adds a fifth column | Product lists, the wishlist, the styleguide |
| `ProductRow`, `ProductRowItem` | `src/components/home/product-row.tsx` | A heading, a link and a row of cards that scrolls sideways with arrows; an arrow moves the row by one card, wherever the row stands. The heading is of one size wherever the row stands; `linkLook`: `text` (the default) or `pill`. The link can be missing (`href: null`), a plain path or an address of another site, which opens in a new tab: the "See all" of a section of the admin's homepage | Home page, product page, `CategoryTiles` |
| `CategoryCard`, `CategoryTiles` | `src/components/catalogue/category-card.tsx`, `src/components/catalogue/category-tiles.tsx` | A category as one card; the row of them, with `href` for where its link leads (all products unless told, no link with `null`) and `eager` for how many first pictures load at once | Home page, product page |
| `BrandCard` | `src/components/catalogue/brand-card.tsx` | A brand as the same card: the tile with its arrow, the name under it, one link to the product list of the brand. It shares `tileCardStyles`, `TileArrow` and `PictureTile` with the category card | Home page, in a brands section of the admin |
| `CategoryDirectory`, `CategoryPicture` | `src/components/catalogue/category-directory.tsx`, `src/components/catalogue/category-picture.tsx` | The parent categories as one grid of picture cards (two, three, four, five to a line), each with its name and tagline and no count of its products, without its sub-categories; the picture tile of a category (`fallback`: the mark, or the icon in a medallion of glass), drawn by `PictureTile` of the same file (a picture cropped on mist or whole on white, or a placeholder) | The page of all categories; the tile also in `CategoryCard`, `PictureTile` also in `BrandCard` |
| `Price` | `src/components/catalogue/price.tsx` | The price of a card: the price, the struck regular price, and under them the price per unit. One size, no options | Cards. The product page sets its own price line (`PackSizePrice`) |
| `ProductImage` | `src/components/catalogue/product-image.tsx` | A product picture with its fallback | Cards, gallery, cart, search |
| `ProductGallery` | `src/components/catalogue/product-gallery.tsx` | The pictures of one pack size on one white card (`surface`): the large picture, thumbnails, arrows, a counter, and a zoom in place for a pointer that hovers | The product page ([features/product-page.md](../features/product-page.md#the-gallery)) |
| `ProductInformation`, `Facts`, `Texts`, `Nutrition` | `src/components/catalogue/product-information.tsx` | Texts as drawers that fold open, one `Disclosure` row each, all shut when the page opens. `sections`: a `key` (`about`, `ingredients`, `nutrition`, `details`, which picks the icon), a `title` and a `body` each; `label` names the region. `Facts` is a table of names and values, `Nutrition` the nutrition text as a table (or as written, when it is no list), both with rows by turns tinted and plain; `Texts` sets labelled texts under small headings. Everything is rendered on the server | The product page ([features/product-page.md](../features/product-page.md#the-drawers)) |
| `AddToCart` | `src/components/catalogue/add-to-cart.tsx` | Button, then stepper; the pill of a size that cannot be ordered; `look`: `button` or `card` | Cards, the phone bar of the product page, the pill of the product page's buying row |
| `WishlistButton` | `src/components/catalogue/wishlist-button.tsx` | The heart; `look`: `tile` (36 px on glass, the default), `row` (54 px, white with the outline of a field, pale red once saved), `plain` (36 px, quiet) | Cards (`tile`), the buying row of the product page (`row`), cart lines (`plain`) |
| `NotifyMeBell` | `src/components/catalogue/notify-me.tsx` | The pill of "Notify me" on a card: a bell and the words, a check and "We'll email you" once the customer waits; the bell alone on the narrowest cards | Cards of a size that cannot be ordered ([features/back-in-stock.md](../features/back-in-stock.md#on-a-product-card)) |
| `IntentLink` | `src/components/catalogue/intent-link.tsx` | A link prefetched on hover, touch or focus, not when it scrolls into view | Product and category cards |
| `Breadcrumbs` | `src/components/catalogue/breadcrumbs.tsx` | Home, the categories, the page itself | Category pages, the product page |
| `PaymentMarks` | `src/components/catalogue/payment-marks.tsx` | The marks of the ways of paying of `ways` (the API's answer), in its order, in the language `locale`; nothing without a mark to show. `look`: `chip` (white chips 32 px high and at least 48 px wide in a row that wraps, the default) or `pill` (white pills 34 px high and all 70 px wide, in a grid of two, three or six to a line by the room of the nearest `@container`) | The footer (`chip`), "Delivery and payment" on the product page (`pill`) |
| `PurchaseInfo` | `src/components/catalogue/purchase-info.tsx` | "Delivery and payment" as one white glass card: two rows with round leaf medallions, and a link on a tinted foot | The product page |
| `pill`, `pillIdle`, `pillActive`, `FacetPopover` | `src/components/catalogue/filters/facet-popover.tsx` | The filter pill and its panel | The filter row and its phone buttons |
| `BillTotals` | `src/components/cart/bill-summary.tsx` | The rows of a bill, every amount a field of the API's totals; the total and its word in `bill-total`, as large as the rows above them | Cart, the order page |
| `DiscountTag` | `src/components/cart/discount-tag.tsx` | The discount code of a product row: a pill with a green tint (`leaf-50`), the code in bold capitals and beside it what it took off that row | A line of an order; not the cart (owner, 2026-12-27) |
| `BestsellerTag` | `src/components/catalogue/bestseller-tag.tsx` | The tag of a bestseller: a pill of deep leaf green (`leaf-700` to `leaf-900`) with a line of light along its upper edge and "Bestseller" in white, without an icon (owner, 2026-12-28); of the height and weight of `DealBadge`, and still. A little smaller on a card whose inside is at most 8.25 rem wide, so that it keeps a gap to the heart | The top left corner of the picture of a product card, first of the badges there (the deal badge and "Only N left" under it); only on the cards of a section of the admin's homepage that the API answers with `bestsellerTag: true` |
| `FreeDeliveryProgress` | `src/components/cart/free-delivery-progress.tsx` | The bar towards free delivery | The cart page, the panel of the header's cart |
| `BoxShipping` | `src/components/cart/box-shipping.tsx` | The boxes of an order as pills (one to a line in a summary beside the list), with one sentence and a thin meter under them; it has no surface of its own and stands inside a summary ([features/shipping.md](../features/shipping.md#delivery-by-the-box-the-pills)) | The summary of the cart |
| `AddressForm` | `src/components/account/address-form.tsx` | The fields of an address; `look` as `TextField` | The address book |
| `RatingStars` | `src/components/reviews/rating-stars.tsx` | Five stars filled to the decimal, `role="img"` with a spoken label | Review cards and summary, the home page, the account |
| `OrderStatusChips`, `OrderRow`, `DocumentRow` | `src/components/account/order-bits.tsx` | The repeated parts of the account's lists: the chips of an order, an order as one row that is a link, a document with its PDF | Orders, invoices, the overview |
| `AddressBlock`, `OrderAddresses` | `src/components/account/order-addresses.tsx` | An address as lines; the two addresses of an order under "Shipping address" and "Billing address", side by side with room, with "Same as shipping address" for an order that has one | Orders, addresses, the overview |
| `Section`, `Block`, `Thumb`, `Thumbs`, `EmptyNote`, `RowsSkeleton`; the classes `rows`, `row`, `rowLink`, `textLink`, `smallCaps`, `sectionTitle`, `blockTitle`, `quietDanger` | `src/components/account/account-ui.tsx` | What every page of the account is drawn with (design A01): a headline with what belongs to it, a list as rows between hairlines, a row that is one link, small product pictures on white, an empty list as a line between hairlines, rows that shimmer while a list loads | Every page of the account; a customer's wishlist |
| `FaqNav` | `src/components/faq/faq-nav.tsx` | The topics of the FAQ as one row of links, each a picture (`TopicIcon`) and a name with no box around it; the one that is being read in leaf with a line of leaf of 2 px under it. The row stays in view under the header on a pane of frosted white that shows only then, marks the topic the page stands at, and glides the page to a topic that is pressed; wider than the screen, it moves sideways ([features/faq.md](../features/faq.md)) | The FAQ |
| `LegalText` | `src/components/legal/legal-text.tsx` | A Markdown text in the type of the shop, HTML not rendered | Legal pages, FAQ answers, blog articles |
| `CategoryDescription` | `src/components/catalogue/category-description.tsx` | The admin's long description of a category: cleaned HTML of the API on a pane of `glass-strong`, its elements styled by the utility `rich-text` (`src/app/globals.css`), a table in a box that scrolls sideways | The category page |
| `AccountHeading`, `BackLink` | `src/components/account/account-heading.tsx` | The head of an account page, without a box: the trail or the page's way back (`BackLink`), the `h1`, something beside it and a line under it | Every page of the account but the overview; a customer's wishlist; the order page of a guest |
| `AuthPage`, `AuthCover` | `src/components/auth/auth-page.tsx`, `src/components/auth/auth-cover.tsx` | The slab of the sign-in pages: the page with its form on one half, the green cover with the way to the other page on the other; `side` says which half holds the form | Sign-in, sign-up, forgot and reset |
| `authLink` | `src/components/auth/auth-link.ts` | The look of a link inside a form of the sign-in pages | The sign-in, sign-up and forgot forms |

Before a feature writes a control of its own, look here: a second pill, heart, stepper or price would be a second look.

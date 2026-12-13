# Header, navigation and footer

The frame of every shop page: the band with the promises of the shop, the header with the search and the tools (language, wishlist, account, cart), the category bar with its menus, the menu and the tab bar of phones, the footer, and the small helpers that belong to every page (skip link, loading line, cookie notice). Every visitor sees it. The checkout stands under the same header and leaves out the footer and the tab bar ([Checkout](checkout.md#the-frame)); the pages behind the links of emails have a frame of their own ([Email unsubscribe](email-unsubscribe.md)).

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | The original plan, before 2026-10-11 (the log gives no day); the category groups since 2026-11-11; the header (the band, the frosted bar, the panel of the account, the menu of all categories) and the footer as it is since 2026-11-30; the category bar in the middle with "All categories" first and menus without counts, and the cart as a link to its page, since 2026-12-07 |
| **Pages** | Every page under `src/app/[locale]/(shop)`; the header also on `/en/checkout` · `/de/kasse` |
| **Code** | `src/app/[locale]/layout.tsx`, `src/app/[locale]/(shop)/layout.tsx`, `src/components/shell`, `src/components/catalogue/category-icon.tsx`, `src/components/catalogue/payment-marks.tsx`, `src/features/catalogue/navigation.ts`, `src/features/catalogue/category-icon.ts`, `src/features/session/sign-out.ts`, `src/lib/format/initials.ts`, `src/lib/legal/pages.ts`, `src/lib/navigation` |
| **API** | [Catalogue](../api/endpoints.md#catalogue) (categories), [Settings and legal texts](../api/endpoints.md#settings-and-legal-texts), [Account](../api/endpoints.md#account) (the overview, in the account's panel) |
| **State** | `localStorage` `rf.cookie-notice.v1` (cookie notice read); the folded band, the scrolled look, the open menu, panel and group in component state; the session and the counts of the cart and the wishlist from their stores |
| **Texts** | `nav`, `common`, `home` (the promises; the heading of the footer's categories), `product` (the name of the footer's payment marks), `footer`, `cookieNotice`, `language`, `site` |
| **Tests** | `e2e/catalogue.spec.ts` ("the category navigation"), `e2e/public.spec.ts` ("every link of the footer leads to a page"), `e2e/polish.spec.ts`, `e2e/accessibility.spec.ts`, `src/features/catalogue/navigation.test.ts`, `src/features/catalogue/category-search.test.ts` (the icon of a category), `src/lib/format/initials.test.ts`, `src/features/catalogue/delivery-promise.test.ts` |
| **Backend reference** | [store-api.md](../reference/backend/store-api.md) (sections 6 and 7), [legal-pages.md](../reference/backend/legal-pages.md) |

## What the customer sees

From the top of the page to its foot:

| Part | Component | Screens |
| --- | --- | --- |
| Skip link "Skip to content" | `src/app/[locale]/layout.tsx` | All; visible on keyboard focus only |
| Loading line | `NavigationProgress` in `src/components/shell/navigation-progress.tsx` | All |
| Announcement band | `AnnouncementBar` in `src/components/shell/announcement-bar.tsx` | From `lg` |
| Header bar: logo, search, language, wishlist, account, cart, menu button | `Header` in `src/components/shell/header.tsx`, on the glass of `HeaderBar` in `src/components/shell/header-bar.tsx` | All (account and cart from `md`, menu button below `lg`) |
| Category bar with its menus | `CategoryNav` in `src/components/shell/category-nav.tsx` | From `lg` |
| Invitation line | `InvitationNotice` in `src/components/shell/invitation-notice.tsx` | All; see [Referrals](referrals.md) |
| The page (`main`, the target of the skip link) | – | – |
| Footer | `Footer` in `src/components/shell/footer.tsx` | All |
| Messages about a failed change | `CartProblem`, `WishlistProblem` (both use `ProblemToast`) | All; see [Cart](cart.md), [Wishlist](wishlist.md) |
| Cart bar of phones | `CartSummaryBar` | See [Cart](cart.md) |
| Tab bar | `TabBar` in `src/components/shell/tab-bar.tsx` | Below `md` |
| Cookie notice | `CookieNotice` in `src/components/shell/cookie-notice.tsx` | All, until "OK" |

`Header` is one server component for the band, the bar and the category bar. The layout of the shop and the layout of the checkout both render it, with the same categories and the same delivery promise.

### Announcement band

A band above the header, from `lg`: a gradient from leaf through wheat and back to leaf, the promises of the shop side by side with a small dot between them.

| Order | Promise | Shown |
| --- | --- | --- |
| 1 | "Free delivery from {amount}"; where delivery is priced by the box "Free delivery from {amount} per box (up to {weight})" | Only when the settings name an amount (`deliveryFee.freeFrom`) |
| 2 | "Delivery across Germany" | Always |
| 3 | "Secure payment at checkout" | Always |

A cross at its right end ("Hide this line") folds the band away. The fold is kept in the component alone: nothing is stored in the browser, and a page that is loaded anew shows the band again. The band is not part of the sticky header and scrolls away.

### Header bar

One bar of frosted glass. From `lg` the logo, the search and the tools stand in one row; below, the logo and the tools share the first line and the search takes a line of its own under them.

| Element | Component | Behaviour |
| --- | --- | --- |
| Logo | `Logo` in `src/components/shell/logo.tsx` | 44 px high; links to the home page; spoken "Radhe Foods, to the home page" |
| Search field | `SearchForm` | See [Search](search.md). Centred between the logo and the tools from `lg`, as wide as the row lets it be and at most 54 rem (owner, 2026-12-13; 42.5 rem before); a full row under the logo below |
| Language switch | `LocaleSwitcher` in `src/components/shell/locale-switcher.tsx`, `look="toggle"` | EN and DE as two words, the current one on grey; leads to the same page in the other language. `look="pill"`, the default, draws the two as a segmented control: [the footer's](#footer) |
| Wishlist | `WishlistLink` in `src/components/shell/wishlist-link.tsx` | A heart for everyone, to `/en/wishlist` · `/de/merkliste`, with the count of saved products at its corner; the tooltip says "Wishlist"; under the pointer the heart turns red |
| Account | `AccountMenu` in `src/components/shell/account-menu.tsx` | A button that opens [the account's panel](#the-accounts-panel). A visitor sees the icon of a person, a customer their initials on a round leaf badge (`Avatar`) |
| Cart | `CartLink` in `src/components/shell/cart-link.tsx` | A link to the cart page in the language of the page (`/en/cart` · `/de/warenkorb`), with the count of units at its corner. A press leads straight there: no panel, no dimmed page (owner, 2026-12-07; see [the rules](#rules)). The icon bobs when a product is added (`data-cart-target`) |
| Menu button | `MobileMenu` in `src/components/shell/mobile-menu.tsx` | Opens the category sheet |

The counts are white numerals on leaf (`countBadge` in `src/components/shell/icon-control.ts`), "99+" above 99. The cart counts units, not lines. A count shows nothing while its store is still loading or the count is 0; the spoken label always carries it ("Cart, 3 items", "Cart, empty", "Wishlist, 1 product").

From `md` the header (bar and category bar) sticks to the top of the window; on phones it scrolls away and the tab bar takes over. Once the page is scrolled the glass turns milkier, and from `lg` the first row and the search field draw together ([Rules](#rules)).

### The account's panel

A press on the account opens a panel under it (`AccountMenuPanel` in `src/components/shell/account-menu-panel.tsx`), 320 px wide.

| Who | Content |
| --- | --- |
| A visitor | "Welcome to Radhe Foods", "Sign in to see your orders, addresses and wishlists.", the buttons "Sign in" (to `/en/sign-in` · `/de/anmelden`) and "Create an account" (to `/en/sign-up` · `/de/registrieren`), and three lines on what an account is for: "Your orders and invoices in one place", "Your wishlists on every device", "Your addresses ready at checkout" |
| A customer | The initials, the name and the email address; the coins as a card ("{n} coins" from `rewards.available`, "Redeem at the checkout") while the overview says `rewards.enabled`; the entries below; "Sign out" |

The entries of a customer:

| Entry | Leads to | Figure beside it |
| --- | --- | --- |
| Overview | `/account` | – |
| Orders | `/account/orders` | "{n} open", from `counts.openOrders` of the overview, above zero |
| Addresses | `/account/addresses` | – |
| Wishlist | `/wishlist` | The count of saved products, from the wishlist's store, above zero |
| Invite friends | `/account/referrals` | – |
| Profile | `/account/profile` | – |

The coins card leads to `/account/coins`. "Sign out" signs out on this device and loads the home page afresh ([Authentication](authentication.md#signing-out)). While it runs the entry shows a spinner; a failure shows under it and the customer stays signed in. The pages behind the entries are described in [Account](account.md).

### How a panel opens and closes

The panel of the account is the one panel of the header (`usePopover` in `src/components/shell/use-popover.ts`). The cart had one too, from 2026-11-30 to 2026-12-07.

| Way | Opens | Closes |
| --- | --- | --- |
| Press or tap | On the tool | The same press again; a press anywhere outside the tool and its panel |
| Keyboard | Enter or Space on the tool | Escape (the focus returns to the tool when it was in the panel); the focus leaving the tool and its panel |
| Following a link of the panel | – | Always; every change of page closes it too |

A panel hangs 12 px under its tool, flush with the tool's right edge, and the page behind dims while it is open (`PageDim` in `src/components/shell/page-dim.tsx`). Its code is fetched when the tool is first pointed at, focused or pressed, not with every page; a download that failed closes the panel and is tried again with the next press. A panel does not open under a resting pointer.

### Category bar and its menus

One row under a hairline, its items in the middle of the page (owner, 2026-12-07; from the left before): "All categories" first, then the items `navItems` builds from the parent categories of the API. Nothing else stands in the bar: the free-delivery promise that stood at its right end from 90 rem is the first promise of the band above.

| Item | Is | Opens |
| --- | --- | --- |
| A group ("Rice, Flour & Dal") | A button with a chevron | A menu with the group's categories |
| A category that stands alone | A link to its page, with a chevron button beside it when it has sub-categories | A menu with that category |
| "More" | A button | What no group knows; below `xl` also the groups the bar has no room for, each under its group's name |
| "All categories" | A button with a grid icon, the first item of the bar (owner, 2026-12-07; the last one before) | The menu of all categories |

When no group knows any category, the one item of the bar is a group named "All categories" that holds them all, and the bar has no second item of that name.

A menu is a sheet of frosted glass as wide as the header, flush under its foot; its content keeps to the width of the page. The page behind dims while a menu is open.

| Menu | Content | Foot |
| --- | --- | --- |
| Of a group or a category | Each category as a block: its icon and its name as the link to its page, over a hairline, and under it its sub-categories (and theirs). The blocks stand side by side in the middle of the menu, each 11.5 to 15 rem wide | "All categories", a link to the page of all categories, in the middle |
| Of "All categories" | One column per group, headed by the group's icon and name, with its parent categories; what no group knows stands under "More categories"; a catalogue shown without groups is one list without a head. Sub-categories are not listed here. The columns stand in the middle of the menu | "All products", a link to `/en/products` · `/de/produkte`, in the middle |

No menu counts anything (owner, 2026-12-07): until then every category carried its number of products, and the foot of a menu said "{n} categories, {m} products".

| Way | Opens | Closes |
| --- | --- | --- |
| Mouse | Resting on an item for 90 ms | 220 ms after the pointer left the item and its menu |
| Press or tap | On the group button or the chevron | The same press again; a press anywhere outside the bar. A press on an item the pointer had opened keeps it open |
| Keyboard | Enter or Space on the button; arrow down opens and moves into the menu | Escape (focus returns to the item); focus leaving the item |
| Following a link | – | Always |

Keyboard along the bar: arrow left and right, Home and End move between the items shown at this width; Tab walks the bar and the links of an open menu. The item that holds the page's category carries `aria-current` and is set in leaf.

### Phone menu

Below `lg` the menu button opens a sheet titled "Categories" (`MobileMenuPanel` in `src/components/shell/mobile-menu-panel.tsx`) with the groups and categories of the bar (`navItems`) and nothing else; the bar's first item, "All categories", is not in it:

- A group is a row with its label and, under it, the names of its categories joined by " · ". A tap folds it open, one group at a time, and scrolls it into view: each category as a link with its count, its sub-categories as chips.
- A category that stands alone is a row that leads to its page, with a chevron that folds out its sub-categories.
- Opened on a category page, the group of that category is open.

The panel's code is fetched when the button is first touched, hovered or focused, not with every page.

### Tab bar

Four tabs on a floating glass bar, below `md`:

| Tab | Leads to | Active on |
| --- | --- | --- |
| Shop | Home page | The home page, a category page, a product page |
| Search | `/en/products` · `/de/produkte` | The product list |
| Cart | The cart page, with the count of units as on the header's cart | The cart |
| Account | The account, with a green dot while a customer is signed in | Every account page |

The tabs are links: on phones the account has no panel, and the cart is a link at every width.

### Footer

One pane of frosted glass with a reflection across it (`Footer` in `src/components/shell/footer.tsx`, a server component), in three parts between hairlines: a band about the news of the shop, the columns, and a foot with the small print, the payment marks, the language and the way back to the top.

The band at its head:

| Element | Content |
| --- | --- |
| Title | "News from Radhe Foods" (`footer.newsTitle`) |
| Line | "New products and offers by email. You switch them on and off in your profile." (`footer.newsText`) |
| Button | "Choose in your profile" (`footer.newsCta`), a leaf pill with an arrow, to `/en/account/profile` · `/de/konto/profil` |
| Hint | "You can switch them off at any time, there or with the link in every such email." (`footer.newsHint`) |

The band has no field and collects nothing: the news are a switch of the profile ([Account](account.md#profile), [Email unsubscribe](email-unsubscribe.md#other-email-choices-in-the-shop)).

The columns:

| Column | Content |
| --- | --- |
| Brand | The logo and `footer.about` |
| "Shop" | "All products", "All categories" (to `/en/categories` · `/de/kategorien`), "Blog" |
| "Help" | "How it works", "Delivery and payment", "FAQ", "Your account" |
| "Legal" | The legal pages, see the rules |
| "Popular categories" | The first twelve parent categories that hold a product, in the order the API answers them; left out when there is none |

The foot:

| Element | Content |
| --- | --- |
| Small print | "© {year} Radhe Foods" and "All prices include tax." |
| Payment marks | Visa, Mastercard, American Express and PayPal (`PaymentMarks`, see [Payments](payments.md#the-payment-marks)) |
| Language | `LocaleSwitcher` as a segmented control: EN and DE on a frosted track, the current one on a white thumb |
| Back to the top | A round button with an arrow, "Back to the top" (`BackToTop` in `src/components/shell/back-to-top.tsx`) |

### Cookie notice, skip link, loading line

- **Cookie notice.** A small panel (bottom left from `sm`, above the tab bar on phones) with the text `cookieNotice.text`, the button "OK" and the link "Details" to `/en/legal/cookies` · `/de/rechtliches/cookies`. It is a notice, not a consent banner: the shop uses no analytics.
- **Skip link.** The first focusable element of every page; it jumps to `#main`.
- **Loading line.** A 3 px leaf line at the top of the window after a click on a link of the shop, until the address has changed.

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| Names, order, pages and counts of categories | Shown as answered | The API |
| Which group a parent category belongs to | The first group of `NAV_GROUPS` that knows a word of the category's English slug; none: "More" | The browser (`src/features/catalogue/navigation.ts`) |
| Six parent categories or fewer | No groups: every category is an item | The browser (`MAX_UNGROUPED`) |
| A group with one category | Shown as that category | The browser |
| Below `xl` (80 rem), more than five items | The first four stay, the others share "More" (`collapseTail`, `NARROW_VISIBLE`); "All categories" stands before them at every width. Done in CSS, both versions are in the HTML | The browser |
| The columns of the menu of all categories | The parent categories of the bar's items, group by group in the order of the bar; a category that stands alone in the bar is listed under its group | The browser (`sectionsOf`) |
| Which icon a category gets | The first rule that knows a word of the category's English slug; none: a tag (table below) | The browser (`categoryIconKey` in `src/features/catalogue/category-icon.ts`) |
| The icon of a group in the menu of all categories | `GROUP_ICON`: grain for "Rice, Flour & Dal", spices for "Spices & Pantry", snacks for "Snacks & Drinks", fresh for "Fresh & Frozen", world for "World Foods", household for "Home & Care"; a tag for "More categories" | The browser |
| Empty categories | Listed in the menus of the bar (without a count) and in the phone menu with their count; left out of the footer | The browser |
| A press on the cart of the header | Follows a link to the cart page; nothing opens. The count at its corner comes from the cart's store and changes as the cart does | The browser (`CartLink`) |
| The categories of the footer | The parent categories with `productCount > 0`, in the order the API answers them, and of those the first twelve (`stocked` and `CATEGORIES` in `src/components/shell/footer.tsx`). A category without a product is left out, as in the row of the same name on the home page; the others are one link away, behind "All categories" | The API orders and counts, the browser leaves out and cuts |
| A visitor follows "Choose in your profile" of the footer | The frame of the account sends them to the sign-in, which leads back to the profile | The browser ([Authentication](authentication.md#a-signed-out-visitor-on-an-account-page)) |
| The scrolled look of the header | `data-scrolled` is set once the page is scrolled past 48 px and taken off under 8 px; between the two nothing changes, so the bar does not flicker when its own change of height moves the page | The browser (`HeaderBar`) |
| The letters on the account's badge | The first letters of the first and the last name, in capitals; without a name the first letter of the email address | The browser (`initialsOf` in `src/lib/format/initials.ts`) |
| The spoken name of the account | "Your account, {first name}" for a customer with a first name; "Account" otherwise | The browser |
| The figures of the account's panel | `counts.openOrders` and `rewards` of the overview, as answered; the count of the wishlist's store | The API; the browser prints |
| Legal links of the footer | The pages the API lists as published, plus imprint, right of withdrawal and cookies, in a fixed order (`footerLegalPages` in `src/lib/legal/pages.ts`); when the API did not answer: terms and privacy with those three | The API publishes, the shop orders; see [Legal pages](legal-pages.md) |
| Language switch on a product or category page | Uses the address of the other language the page hands over (`LocaleAlternates`); elsewhere the same address pattern | The browser |
| Cookie notice read before | Never drawn: a script in the page marks `html` before the first paint and a style rule hides the notice | The browser |
| Storage blocked | The notice is not shown at all | The browser |
| Loading line | Starts only for a plain left click on a same-origin link to another path or query; appears after 150 ms; gives up after 10 s | The browser |

The API gives a category a picture, not an icon. The shop chooses the icon by the words of the English slug, as it finds the group, so a category the admin adds or renames gets one without a release. The rules are tried in this order; `CategoryIcon` in `src/components/catalogue/category-icon.tsx` draws the icon.

| Icon | Words of the slug | Drawn as |
| --- | --- | --- |
| `frozen` | frozen | `Snowflake` |
| `fresh` | fresh, vegetables, fruit, fruits, herbs | `LeafyGreen` |
| `dairy` | dairy, milk, paneer, chilled | `Milk` |
| `grain` | rice, atta, flour, flours, grains, millets, rava | `Wheat` |
| `pulses` | dal, dals, pulses, lentils, beans | `Soup` |
| `spices` | spices, spice, masala, masalas | `Flame` |
| `oil` | oil, oils, ghee | `Droplets` |
| `pickles` | pickles, pickle, chutneys, sauces, pastes | `Salad` |
| `ready` | instant, ready, noodles, meals | `CookingPot` |
| `papad` | papad, khakhra, fryums | `Cookie` |
| `snacks` | snacks, namkeen, chips | `Utensils` |
| `sweets` | sweets, biscuits, chocolate, mithai | `Gift` |
| `drinks` | beverages, drinks, tea, coffee, juices | `Coffee` |
| `pantry` | pantry, baking, nuts, dry, sugar, salt | `Nut` |
| `sun` | african, caribbean | `Sun` |
| `world` | asian, world, international | `Globe` |
| `care` | care, beauty, hair, skin | `Sparkles` |
| `festival` | pooja, puja, festival, incense | `Sparkle` |
| `household` | household, kitchen, utensils, home | `Store` |
| `tag` | None of them | `Tag` |

**Worked example, the groups.** The API answers nineteen parent categories (the live catalogue of 2026-11-11). The slug `spices-masalas` splits into "spices" and "masalas"; the group `cooking` knows "spices", so the category stands under "Spices & Pantry". A slug such as `oils-ghee` would go to `staples` ("Rice, Flour & Dal") through "oils". A slug none of whose words is listed goes to "More". With categories in all six groups the bar shows six groups and "All categories" from `xl`; below, four groups, "More", whose menu holds the remaining two under their names, and "All categories".

**Worked example, the icons.** `rice` is "rice": the rule `grain` knows it, a `Wheat`. `spices-masalas` gets `spices` (a `Flame`), `dals-pulses` gets `pulses`, `sweets-biscuits` gets `sweets`. `new-arrivals` is "new" and "arrivals", which no rule knows: a `Tag`. The order decides for a slug two rules know: `frozen-vegetables` would get `frozen`, which is asked before `fresh` and its "vegetables".

**Worked example, the scrolled look.** At 0 px the first row is 76 px high (from `lg`). Scrolled to 49 px the header carries `data-scrolled`: the row is 64 px, the search field 48 px instead of 54 px, the glass 82 % white instead of 60 %. Scrolled back to 30 px nothing changes; under 8 px the mark is taken off.

**Worked example, the legal column.** The API lists `terms`, `privacy` and `shipping` as published. The footer links, in this order: Terms and Conditions, Right of withdrawal, Shipping information, Privacy, Cookies, Legal notice. "Refund policy" is missing because its page would answer 404.

**Worked example, the categories of the footer.** Say the API answers nineteen parent categories and two of them hold no product. Seventeen are left; the column "Popular categories" names the first twelve of them, in two columns from `lg`; the other five are reached through "All categories" in the column "Shop".

## Data and API

| Call | Where | Cached | On failure |
| --- | --- | --- | --- |
| `GET /v1/store/categories` | `src/app/[locale]/(shop)/layout.tsx` and `src/app/[locale]/(checkout)/layout.tsx`, on the server | 300 s, tag `catalogue` | Empty list: no category bar, an empty menu, a footer without its column "Popular categories" |
| `GET /v1/store/settings` | The same two | 300 s, tag `settings` | The free-delivery promise is left out |
| `GET /v1/store/legal` | `src/app/[locale]/(shop)/layout.tsx`, on the server | See [Legal pages](legal-pages.md) | The fallback of the rules |
| `GET /v1/store/me/overview` | The account's panel, in the browser, while a customer has it open (`useOverview`) | 30 s, the entry of the account pages | No coins card and no "open" figure; the entries stay |
| `POST /v1/store/auth/logout` | "Sign out" of the account's panel (`useSignOut`) | – | The error under the entry |

The frame never takes a page down: the three readers of the server answer a fallback instead of throwing. The session and the counts of the cart and the wishlist come from the browser's stores ([State management](../architecture/state-management.md)).

Every category link of the bar is in the HTML the server sends, in menus that are `hidden` until opened, so a crawler reads the whole tree.

## Behaviour

- **Layers.** The header is above the page (`z-40`); its menus, its panels and the search dropdown above that (`z-50`); the dimmed page below both (`z-30`); the loading line on top of everything.
- **The glass.** The frosted glass of the bar is a plate behind its content (`glass-bar`, a `span` of `HeaderBar`), not the `header` itself: a blurred ancestor would switch off the blur of the menus and panels that hang out of it ([Liquid glass](../design-system/liquid-glass.md)).
- **Heights.** From `lg` the first row is 76 px high (64 px once scrolled) and the category bar 50 px under its hairline; the band above is 38 px.
- **The footer's layout.** From `lg` five columns (1.3fr 0.8fr 1fr 1.05fr 1.75fr): the logo's, "Shop", "Help", "Legal" and, widest, "Popular categories", whose links run in two columns. Below `lg` the logo stands across the pane and the four link lists in two columns; the button of the band stands under its text, and the foot wraps.
- **Motion.** A menu drops out of the bar, the account's panel grows out of the corner it hangs from, the cart nods under the pointer and bobs when a product is added, the band folds away in 300 ms; the reduced-motion preference stills them ([motion](../design-system/motion.md)). "Back to the top" lets the page glide to its top, and jump for a customer who asked for less motion.
- **Screen reader.** The band is a region named "Good to know"; the bar is a navigation "Categories", the tab bar "Quick navigation", the language switch of the header "Switch language". The footer's switch is a group of the same name (`landmark={false}`), so a page has one navigation called "Switch language". Each link column of the footer is a navigation named by its heading; its band about the news is a plain block with a heading, not a landmark, because the profile page has a section of the same name; the payment marks are a list named "Accepted payment methods". Group buttons carry `aria-expanded` and `aria-controls`; a section of the "More" menu and a column of the menu of all categories are groups named by their caption; product counts in the menus are hidden from speech. The account and the cart are buttons with `aria-expanded`, and their panels are groups named "Account" and "Your cart". Closing the phone menu returns the focus to the menu button.
- **Phones.** The footer keeps room at its foot for the tab bar and the bars above it.

## Not built

- A WhatsApp button. The flag `whatsapp` of `src/config/env.ts` only shows the WhatsApp preference in the profile ([Account](account.md)).
- Contact details in the footer (an email address, a phone number, opening hours, a postal address) and links to social profiles: the shop publishes none ([Help and support](help-and-support.md#ways-to-reach-radhe-foods)).
- A newsletter field in the footer: the shop has no sign-up for visitors; the band leads to the switch of the profile ([Email unsubscribe](email-unsubscribe.md)).
- A notification bell in the header: the shop has no notification centre, and the API offers none.
- Pictures of categories or of products in the menus, and a featured product in each menu: a menu is drawn from the category tree alone, and no product is read for it.
- The panel of the account on phones: below `md` the account is a tab of the tab bar, which leads to its page.
- A panel under the cart of the header (the "mini cart"). It was there from 2026-11-30 to 2026-12-07: a press on the cart opened it over a dimmed page, with the lines, the total and the ways to the cart and the checkout. The owner asked for the press to lead straight to the cart page; the panel and its code are gone.
- Counts of products or categories in the menus of the category bar (removed on 2026-12-07).
- The free-delivery promise at the right end of the category bar (removed on 2026-12-07, when the bar moved to the middle; the band above says it).
- A panel that opens under a resting pointer: the account opens on a press; only the menus of the category bar open on hover.
- A memory of the folded band: a page loaded anew shows it again.
- A choice in the cookie notice: nothing needs consent.
- Groups or icons set by the admin: the grouping and the icons are the shop's files.

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/layout.tsx` | The document: skip link, cookie script, `NavigationProgress`, `ReferralCapture`, providers, `CookieNotice` |
| `src/app/[locale]/(shop)/layout.tsx` | The frame of a shop page: header, invitation line, `main`, footer, messages, bars |
| `src/components/shell/header.tsx` | `Header`: the promises of the band, the first row, the category bar with the promise at its end |
| `src/components/shell/announcement-bar.tsx` | `AnnouncementBar`: the band and its fold |
| `src/components/shell/header-bar.tsx` | `HeaderBar`: the sticky `header`, its plate of glass, `data-scrolled` |
| `src/components/shell/logo.tsx` | The wordmark from `public/brand` |
| `src/components/shell/search-form.tsx` | The search field and its dropdown |
| `src/components/shell/locale-switcher.tsx` | `LocaleSwitcher` with its two looks, as a navigation or as a group (`landmark`); `LocaleAlternates`, `LocaleAlternatesProvider` |
| `src/components/shell/wishlist-link.tsx` | The heart with `WishlistBadge` |
| `src/components/shell/account-menu.tsx` | `AccountMenu`, `Avatar`, and `AccountDot` of the tab bar |
| `src/components/shell/account-menu-panel.tsx` | `AccountMenuPanel`: the panel of a visitor and of a customer |
| `src/components/shell/cart-link.tsx` | `CartLink` with `CartBadge` |
| `src/components/shell/use-popover.ts` | `usePopover`: when a panel opens and closes |
| `src/components/shell/page-dim.tsx` | `PageDim`: the dimmed page behind a panel |
| `src/components/shell/icon-control.ts` | `iconControl` and `countBadge`: the shared look of the tools and of their counts |
| `src/components/shell/category-nav.tsx` | The category bar: items, menus, hover, press, keyboard |
| `src/components/catalogue/category-icon.tsx` | `CategoryIcon`: draws the icon of a category or a group |
| `src/components/shell/mobile-menu.tsx` | The menu button; loads the panel on demand |
| `src/components/shell/mobile-menu-panel.tsx` | The category sheet of phones |
| `src/components/shell/tab-bar.tsx` | The tab bar |
| `src/components/shell/footer.tsx` | `Footer`: the band about the news, the five columns, the foot |
| `src/components/shell/back-to-top.tsx` | `BackToTop`: the way back to the top of the page |
| `src/components/catalogue/payment-marks.tsx` | `PaymentMarks`: the four marks at the foot of the footer |
| `src/lib/legal/pages.ts` | `footerLegalPages`: which legal pages get a link |
| `src/components/shell/cookie-notice.tsx` | The notice and the script that hides it before the first paint |
| `src/components/shell/navigation-progress.tsx` | The loading line |
| `src/components/shell/invitation-notice.tsx` | The line about a kept referral code |
| `src/components/shell/referral-capture.tsx` | Reads `?ref=` from any address |
| `src/components/shell/problem-toast.tsx` | The red message at the top of the window |
| `src/components/shell/success-toast.tsx` | The green message at the top of the window |
| `src/components/shell/page-error.tsx` | The body of the error page, see [Error pages](error-pages.md) |
| `src/features/catalogue/navigation.ts` | `NAV_GROUPS`, `navItems`, `collapseTail`, `sectionsOf`, `holdsSlug` |
| `src/features/catalogue/category-icon.ts` | `categoryIconKey`, `GROUP_ICON` |
| `src/features/session/sign-out.ts` | `useSignOut`, see [Authentication](authentication.md) |
| `src/lib/format/initials.ts` | `initialsOf` |
| `src/lib/navigation/shop-link.ts` | A path of the API as a link of the shop (banners) |
| `src/lib/navigation/return-to.ts` | The checked address to return to after signing in, see [Authentication](authentication.md) |

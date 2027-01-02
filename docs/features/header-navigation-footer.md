# Header, navigation and footer

The frame of every shop page: the band with the promises of the shop, the header with the search and the tools (language, wishlist, account, cart), the category bar with its menus, the menu and the tab bar of phones, the footer, and the small helpers that belong to every page (skip link, loading line, cookie banner). Every visitor sees it. Until the checkout page went (2026-12-28) it stood under the same header without the footer and the tab bar; the page after the payment is a page of the shop frame like any other ([Checkout](checkout.md)). The pages behind the links of emails have a frame of their own ([Email unsubscribe](email-unsubscribe.md)).

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | The original plan, before 2026-10-11 (the log gives no day); the category groups since 2026-11-11; the header (the band, the frosted bar, the panel of the account, the menu of all categories) and the footer since 2026-11-30, with a contact column in the place of its categories and the newsletter field at its head since 2026-12-18, and the buttons of the shop's profiles and the newsletter call of the signed-in customer since 2026-12-20, the contact details and the profiles read from the API's settings since the evening of that day; the columns "About us" and "Support", three more legal links, YouTube among the profiles and the newsletter field with its button inside it since 2026-12-24, the column "About us & FAQ" with its five links and "Support" with the two details alone since the evening of that day; the category bar in the middle with "All categories" first and menus without counts, and the cart as a link to its page, since 2026-12-07; the footer without a pane, on a ground of leaf ("Soft Horizon", design F01 of the Footer lab), since 2026-12-25 |
| **Pages** | Every page under `src/app/[locale]/(shop)` |
| **Code** | `src/app/[locale]/layout.tsx`, `src/app/[locale]/(shop)/layout.tsx`, `src/components/shell`, `src/components/catalogue/category-icon.tsx`, `src/components/catalogue/payment-marks.tsx`, `src/features/catalogue/navigation.ts`, `src/features/catalogue/category-icon.ts`, `src/features/footer`, `src/features/newsletter`, `src/features/session/sign-out.ts`, `src/lib/format/initials.ts`, `src/lib/legal/pages.ts`, `src/lib/navigation` |
| **API** | [Catalogue](../api/endpoints.md#catalogue) (categories), [Settings and legal texts](../api/endpoints.md#settings-and-legal-texts), [Account](../api/endpoints.md#account) (the overview, in the account's panel), [Newsletter and unsubscribe](../api/endpoints.md#newsletter-and-unsubscribe) (the sign-up of the footer) |
| **State** | `localStorage` `rf.cookie-consent.v1` (the cookie choice, see [cookie consent](cookie-consent.md)); the folded band, the scrolled look, the open menu, panel and group, and the address and the answer of the newsletter field, in component state; the session and the counts of the cart and the wishlist from their stores |
| **Texts** | `nav`, `common`, `home` (the promises), `product` (the name of the footer's payment marks), `footer`, `newsletter`, `cookieConsent`, `language`, `site` |
| **Tests** | `e2e/catalogue.spec.ts` ("the category navigation"), `e2e/public.spec.ts` ("every link of the footer leads to a page", "the footer says how to reach Radhe, and copies it", "the footer leads to the profiles of the shop on other sites"), `e2e/footer.spec.ts`, `src/features/footer/contact.test.ts`, `mocks/footer.test.ts`, `e2e/newsletter.spec.ts`, `src/components/shell/newsletter-band.test.tsx`, `src/components/shell/footer-ground.test.ts` (the ground of the footer and the contrast of its texts), `src/features/newsletter/sign-up.test.ts`, `mocks/newsletter.test.ts`, `e2e/polish.spec.ts`, `e2e/accessibility.spec.ts`, `src/features/catalogue/navigation.test.ts`, `src/features/catalogue/category-icon.test.ts` (the icon of a category), `src/lib/format/initials.test.ts`, `src/features/catalogue/delivery-promise.test.ts` |
| **Backend reference** | [store-api.md](../reference/backend/store-api.md) (sections 6, 7 and 29), [footer.md](../reference/backend/footer.md), [legal-pages.md](../reference/backend/legal-pages.md) |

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
| Cookie banner | `CookieConsent` in `src/components/shell/cookie-consent.tsx` | All, until a choice is made ([cookie consent](cookie-consent.md)) |

`Header` is one server component for the band, the bar and the category bar. The layout of the shop renders it.

### Announcement band

A band above the header, from `lg`: a gradient from leaf through wheat and back to leaf, the promises of the shop side by side with a small dot between them.

| Order | Promise | Shown |
| --- | --- | --- |
| 1 | "Free delivery from {amount}", the same line where delivery is priced by the box (owner, 2026-12-20: without "per box (up to {weight})") | Only when the settings name an amount (`deliveryFee.freeFrom`) |
| 2 | "Delivery across Germany" | Always |
| 3 | "Secure payment at checkout" | Always |

A cross at its right end ("Hide this line") folds the band away. The fold is kept in the component alone: nothing is stored in the browser, and a page that is loaded anew shows the band again. The band is not part of the sticky header and scrolls away.

### Header bar

One bar of frosted glass. From `lg` the logo, the search and the tools stand in one row; below, the logo and the tools share the first line and the search takes a line of its own under them.

| Element | Component | Behaviour |
| --- | --- | --- |
| Logo | `Logo` in `src/components/shell/logo.tsx` | 44 px high; links to the home page; spoken "Radhe, to the home page" |
| Search field | `SearchForm` | See [Search](search.md). Centred between the logo and the tools from `lg`, as wide as the row lets it be and at most 54 rem (owner, 2026-12-13; 42.5 rem before); a full row under the logo below |
| Language switch | `LocaleSwitcher` in `src/components/shell/locale-switcher.tsx`, `look="toggle"` | EN and DE as two words, the current one on grey; leads to the same page in the other language. The header is the one place the language is chosen in (owner, 2027-01-02). `look="pill"`, the default, draws the two as a segmented control; no page uses it since the footer's switch went that day |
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
| A visitor | "Welcome to Radhe", "Sign in to see your orders, addresses and wishlists.", the buttons "Sign in" (to `/en/sign-in` · `/de/anmelden`) and "Create an account" (to `/en/sign-up` · `/de/registrieren`), and three lines on what an account is for: "Your orders and invoices in one place", "Your wishlists on every device", "Your addresses ready at checkout" |
| A customer | The initials, the name and the email address; the coins as a card ("{n} coins" from `rewards.available`, "Redeem in the cart") while the overview says `rewards.enabled`; the entries below; "Sign out" |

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
| Of a group or a category | Each category as a block: its icon and its name as the link to its page, over a hairline, and under it its sub-categories (and theirs). The blocks stand side by side in the middle of the menu, each 11.5 to 15 rem wide | "All categories", a link to the page of all categories, in the middle (`FootLink`: an icon, the name, an arrow, on a quiet leaf pill) |
| Of "All categories" | One column per group, headed by the group's icon and name, with its parent categories; what no group knows stands under "More categories"; a catalogue shown without groups is one list without a head. Sub-categories are not listed here. The columns stand in the middle of the menu | Two links side by side in the middle, parted by a short hairline: "All products" (a basket; to `/en/products` · `/de/produkte`) and "All categories" (a grid; to `/en/categories` · `/de/kategorien`). Both are `FootLink`, so they have one size of type, one height (40 px) and one arrow (owner, 2026-12-25: only "All products" stood here until then) |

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

- A group is a row with its label and, under it, the names of its categories joined by " · ". A tap folds it open, one group at a time, and scrolls it into view: each category as a link with its name alone (its count of products stood beside it until 2026-12-25), its sub-categories as chips.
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

No pane and no box (`Footer` in `src/components/shell/footer.tsx`, a server component): the footer stands on a ground of leaf that is as wide as the window (`footer-horizon` in `src/app/globals.css`), and its content is as wide as the content of the page. The ground is clear at the footer's upper edge, the lightest leaf (`leaf-50`) after 150 px (104 px below `md`) and one shade deeper (`rgb(214 235 221)`) at the foot of the page, so the canvas of the page runs into it without an edge. The footer begins 56 px under the content of the page (40 px below `md`) and keeps 104 px of that ground (72 px) above its first line. It has three parts, 36 px apart: a band about the news of the shop, the columns, and, over the one hairline of the footer, a foot with the small print, the payment marks and the way back to the top (and the language switch until 2027-01-02). It is design F01 of the Footer lab, "Soft Horizon", which the owner chose on 2026-12-25. Until then it was one pane of frosted glass (design 01 of the Glass System Lab, "Frosted Columns", 2026-11-30), which the owner did not want: "I do not like the existing large outer box surrounding the footer." Its columns and the band at its head are as the owner set them on 2026-12-24: "Shop", "About us & FAQ", "Legal" and "Support".

The band at its head (`NewsletterBand` in `src/components/shell/newsletter-band.tsx`, a client component). It stands in the footer of every page, unless the API says that it takes no sign-ups (`newsletter.enabled: false` of the settings); then the footer begins with its columns:

| Element | Content |
| --- | --- |
| Title | "Subscribe to Radhe emails" · "Radhe E-Mails abonnieren" (`newsletter.title`) |
| Line | "Explore Indian flavours with exclusive offers and inspiring recipes." · "Entdecken Sie die Geschmacksvielfalt Indiens mit exklusiven Angeboten und inspirierenden Rezepten." (`newsletter.text`). With the title it says what the emails are; the field is described by it for a screen reader |
| Small print | Small (12 px), under the field, one line: **the owner's line**, "You can unsubscribe anytime, but we think you'll love staying with us!" · "Sie können sich jederzeit abmelden, aber wir sind sicher, dass Sie gerne bei uns bleiben!" (`newsletter.anytime`; owner, 2026-12-25), and **nothing after it**. Until 2026-12-28 the link "Privacy Policy" · "Datenschutzerklärung" stood at its end; the owner had it removed ("Keep only" the line), and the privacy policy keeps its link in the column "Legal" of the footer. The band holds no link. It is the same line for a visitor and for a signed-in customer (owner, 2026-12-28). From 2026-12-27 until that day the words of the API's box for news (`marketingConsent.text` of the settings, version 2, which names reminders of a cart) stood here in its place, on a reading of the backend's brief the owner had not confirmed; the owner took their line back, and the band takes no words from the settings. **The words a yes is recorded with are therefore not shown in the footer**, and neither is the heading the API gives the box since 2026-12-28 (`marketingConsent.label`): the band has no box. Since 2026-12-28 a visitor is subscribed at once, without a confirmation email, so nobody who subscribes here reads those words before the yes counts; the owner was told that day, and closing that would be the owner's choice (their line stands here by their word) or the API's to do. No sentence of the shop's own about what is agreed to stands here (until 2026-12-25, afternoon, "By subscribing you agree to receive emails from Radhe Foods with offers, recipes and news about our products."). The field is described by the line beside it and by the small print for a screen reader (`aria-describedby="newsletter-about newsletter-consent"`) |
| Field | One white pill, 52 px high, that holds the envelope at its left, the field and the button at its right. The field: `type="email"`, `autocomplete="email"`, the placeholder "Email address" · "E-Mail-Adresse" and the name "Email address for the newsletter" for a screen reader. The pill carries the mark of the focus and of a refused address ([accessibility](../design-system/accessibility.md#focus)). An address the browser fills in leaves the pill as it is: no background of the browser inside it ([components](../design-system/components.md#textfield)) |
| Button | A round leaf button of 40 px inside the pill, at its right end, that shows an arrow alone. Its name is "Subscribe" · "Abonnieren" (`aria-label`, `newsletter.subscribe`), also shown as a tip under the pointer and on keyboard focus; a turning ring in the place of the arrow while the answer is on its way |
| Answer | Between the pill and the small print, in leaf, in a region that is announced (`role="status"`). Every visitor, and a customer who typed another address: "You are subscribed." · "Sie sind angemeldet." (`newsletter.subscribed`; since 2026-12-28, at once and whatever the address). Signed in with the address of the account: the same, or "You are already subscribed." · "Sie sind bereits angemeldet." The message "Almost done. We sent you an email: please confirm your address with the link in it." of 2026-12-27 is deleted (`newsletter.confirm`). In red: "Please enter a valid email address.", "Please try again in a moment.", or the sentence of an error code |

**Subscribed at once (since 2026-12-28, the owner's decision).** The API subscribes the address the moment the button is pressed and sends no email to confirm; it answers every visitor the same (`subscribed: true, alreadySubscribed: false, confirmationRequired: false`), whatever the address, and the band says "You are subscribed." This is the owner's direct sign-up of 2026-12-18 again. From 2026-12-27 to 2026-12-28 the band said "Almost done. We sent you an email …", because the API of 2026-12-26 subscribed nobody before the link of an email was used; [the page of that link](email-unsubscribe.md#the-page-of-the-confirmation-link) stays for the emails sent in those days. Until 2026-12-18 the band led to the profile ("Choose in your profile"); the small line the owner had taken out of it ("You can switch them off at any time…") came back on 2026-12-24 in another form, when the owner asked for the consent, the notice about unsubscribing and the link to the privacy policy in one compact place: one small paragraph under the field. What is agreed to and how it is recorded did not change that day: pressing the button is still the yes. On 2026-12-25 the owner set the notice about unsubscribing in their own words; it stood first, as a line of its own, and the sentence about what is agreed to stayed under it with the link, because the same brief asks that "the necessary subscription consent information and Privacy Policy link remain available". On the afternoon of the same day the owner had that sentence taken out ("Completely remove the highlighted paragraph"): what the emails are is said by the title and the line of the band, that they can be stopped by the owner's line, and the link to the privacy policy stands at the end of that line.

The columns:

| Column | Content |
| --- | --- |
| Brand | The logo, the line about the shop (`footer.about`: "Shop authentic Indian groceries online at Radhe Foods, with delivery across Germany." · "Authentische indische Lebensmittel online bei Radhe Foods kaufen – mit deutschlandweiter Lieferung.") and one round button of clear white, drawn round by a hairline of ink, per profile of the shop that the settings answer (Instagram, Facebook, X, Reddit and YouTube are the sites the shop has a mark for), each with the mark of its network (`SocialLinks`, see the rules). Without a profile there is no row of buttons |
| "Shop" | "All products", "All categories" (to `/en/categories` · `/de/kategorien`) |
| "About Us & FAQ" · "Über uns & FAQ" (`footer.aboutUs`) | Five links, in the owner's order (2026-12-24, evening): "About Radhe" · "Über Radhe" (to `/en/about-us` · `/de/ueber-uns`, see [Help and support](help-and-support.md)), "FAQ", "Reviews" · "Bewertungen" (to `/en/reviews` · `/de/bewertungen`), "Blog", and "Your account" · "Mein Konto" |
| "Legal" | The legal pages, see the rules |
| "Support" (`footer.support`) | How to reach Radhe Foods (the table below): the blocks the settings state. Without one the column is left out, heading included |

Until 2026-12-24 the third column was "Help" with "How it works", "Delivery and payment", "FAQ" and "Your account". The two pages are still there and are linked where they are needed (the home page and "About us"; the product page, the 404 page and "About us"). The FAQ and the account stood under "Support" for some hours and the blog under "Shop"; since the evening of that day the three stand in "About us & FAQ", so that each page has one link in the footer.

"Support" shows up to two blocks. Each has a small label, under it a leaf-green icon with the detail in bold and, right behind it, a button that copies the detail (the icon alone; a white disc shows under the pointer), and under that one or two lines about it. Since 2026-12-20 every detail is the admin's: it is kept in the admin panel and read with the settings (`footer` of `GET /v1/store/settings`, [footer.md](../reference/backend/footer.md)). No detail is written into the shop, so a change in the panel shows without a release.

| Block | Detail | From the settings | A press on it | Copy button | Under it | No block when |
| --- | --- | --- | --- | --- | --- | --- |
| "Email" · "E-Mail" | The email address | `footer.company.email` | Opens the device's mail program (`mailto:`) | "Copy the email address" | "The fastest way to reach us." · "Der schnellste Weg, uns zu erreichen." (`footer.emailNote`) | `null` or empty |
| "Phone" · "Telefon" | The number as it is printed | `footer.company.phone` | Dials on a device that can: a `tel:` link of the number's digits and the `+` it begins with (`dialNumber`). A text without a digit stands plain | "Copy the phone number" | "Customer service hotline" · "Kundenservice-Hotline" (`footer.phoneNote`), then the opening days and hours in the page's language, joined by ", " (`footer.openingDays`, `footer.openingHours`), as the admin worded them; one of the two alone stands alone, and without either the line is left out | `null` or empty |

The opening hours as a row of their own and the postal address left the footer on 2026-12-24. The hours stand under the phone number, as the times of the hotline, so without a phone number they are not shown. The address (the company's name, its address lines and the country of the page's language) is on the page "About us", and the imprint states it as before (until 2027-01-01 the shop's own legal files filled it in too).

With the values of the mock API the blocks read `info@radhefoods.de` and `+49 155 12345678` (dialled as `tel:+4915512345678`), with "Monday to Friday, 9:00 to 17:00" · "Montag bis Freitag, 9:00 bis 17:00 Uhr" under the number. The shop prints the times as they are typed in the panel: "9:00–17:00" shows when the admin writes it so.

| State of the settings | The footer shows |
| --- | --- |
| Both details and at least one profile | Two blocks and the buttons |
| A detail is `null` or empty | The other block |
| No email address and no phone number | No column "Support" |
| `socialLinks` is empty | No row of buttons |
| The settings could not be read, or carry no `footer` (an API older than 2026-12-20) | No column "Support" and no buttons. No value of an earlier day stands in: the panel is the only place they come from |

The foot:

| Element | Content |
| --- | --- |
| Small print | "© {year} Radhe Foods" "All prices include tax." and, while the API offers the cookie banner, "Cookie settings" · "Cookie-Einstellungen", a button that looks like the text beside it and opens the cookie settings ([cookie consent](cookie-consent.md#cookie-settings-in-the-footer)) The copyright line keeps the full name of the business (owner, 2026-12-25: "Radhe" everywhere else, nothing legal changes) |
| Payment marks | One mark per way of paying the API names now (`GET /v1/store/payment-methods`), in its order: for cards Visa, Mastercard and American Express, then Apple Pay, Klarna, Google Pay, PayPal, Link as far as they are offered. No row when the API could not be asked (`PaymentMarks`, see [Payments](payments.md#the-ways-of-paying)) |
| Back to the top | A round button with an arrow, "Back to the top" (`BackToTop` in `src/components/shell/back-to-top.tsx`) |

### Cookie banner, skip link, loading line

- **Cookie banner.** A small panel (bottom left from `sm`, above the tab bar on phones) that asks which kinds of cookies the visitor allows: "Accept", "Decline" and "Customise" (since 2027-01-01), with the link "Details" to `/en/legal/cookies` · `/de/rechtliches/cookies`. Since 2026-12-26 it is a consent banner on the API; what it asks, records and switches is in [cookie consent](cookie-consent.md).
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
| Empty categories | Listed in the menus of the bar and in the phone menu, without a count | The browser |
| A press on the cart of the header | Follows a link to the cart page; nothing opens. The count at its corner comes from the cart's store and changes as the cart does | The browser (`CartLink`) |
| The contact details of the footer | What `footer` of `GET /v1/store/settings` holds, read by the layout with the settings it reads anyway (no further call) and turned into the details of the footer by `footerContact` in `src/features/footer/contact.ts`. Texts are shown without the spaces around them; a value that is `null`, empty or missing has no block. The opening times are the texts of the page's language (English stands in for a missing German one). The shop holds no value of its own and no fallback | The admin, in the panel; the shop only reads |
| The `tel:` link of the phone number | Everything but the digits is dropped, and a `+` is kept when the number begins with it: "+49 155 12345678" dials `+4915512345678`, "(0631) 123-45" dials `063112345`. The block shows the number as it is printed, and the copy button copies it that way | The shop (`dialNumber`) |
| How soon a change in the panel shows | The server keeps the settings for 300 seconds (`REVALIDATE.settings`), so the home page shows a change within five minutes. A page that is made ahead and kept (the FAQ, the legal pages, a product page and others, 300 seconds each) shows it from the visit after its first visit past that time, as with the newsletter field below. Nothing has to be released or restarted | The shop (`getSettings` in `src/features/catalogue/data.ts`) |
| A press on a copy button of the footer | The detail goes to the clipboard as it is printed; the button shows a tick for two seconds and "Copied" · "Kopiert" is said to a screen reader. Where the browser gives no clipboard (an address without `https`), the detail is selected instead, ready for a copy by hand | The browser (`CopyButton` in `src/components/shell/copy-button.tsx`) |
| The profiles of the footer | `footer.socialLinks` of the settings: the links the admin switched on, in the admin's order (`footerContact`). One round button per entry (42 px, the mark at 17 to 21 px, the same for each network), each a link that opens in a new tab (`target="_blank"`, `rel="noopener noreferrer"`). An entry is left out when the shop has no mark for its `network` (it has five: `instagram`, `facebook`, `x`, `reddit`, `youtube`), when its address is no `https://` address (the API answers no other; a second guard), or when its network stood in the list before. An empty list shows no row. YouTube shows as soon as the settings answer a link of the network `youtube`, and not before: no address of a profile is written into the shop (until 2026-12-20 four were) | The admin, in the panel; the marks and the guards are the shop's |
| The name and the tip of a profile | Spoken: "Radhe on Instagram, opens in a new tab" · "Radhe auf Instagram, öffnet in einem neuen Tab" (`footer.socialProfile`). Under the pointer and on keyboard focus a tip names the network: "Instagram", "Facebook", "X (Twitter)", "Reddit", "YouTube" (`Tooltip`); a touch opens none | The browser (`SocialLinks` in `src/components/shell/social-links.tsx`) |
| A profile under the pointer | The button rises 3 px, its glass turns white and its mark leaf green, in 200 ms; with the keyboard it gets the shop's focus ring | The browser |
| Whether the footer has the newsletter field | Always, unless `GET /v1/store/settings` says `newsletter.enabled: false` (`newsletterOffered`). Settings without the field (an API older than 2026-12-18) and settings that could not be read leave the band in the footer; until the evening of 2026-12-18 they left it out. The server keeps the settings for 300 seconds, and a page that is made ahead (`revalidate = 300`: the FAQ, the legal pages, a product page and others) keeps the footer it was made with until its first visit after that time, and shows the new one from the visit after it. So a switch of the API shows on the home page within five minutes and on such a page later | The API; the shop (`newsletterOffered` in `src/features/newsletter/sign-up.ts`, `src/app/[locale]/(shop)/layout.tsx`) |
| A press on the arrow of the field ("Subscribe"), or Enter in the field | The address is checked first, by the rule of the shop's other forms (`checkEmail`); one that fails is not sent, the field turns red and gets the focus. A valid one is sent with `consent: true` by one of two calls (the next row). Pressing the button is the yes: nothing is ticked for the visitor, and nothing else sends `consent` | The browser (`signUp` in `src/features/newsletter/sign-up.ts`) |
| Which call goes | **Signed in, and the address typed is the one of the account** (compared trimmed and in lower case, `isAccountAddress`): `POST /v1/store/me/newsletter` with `{ consent: true }` and nothing else; the address is the one of the account and the emails come in its language. **Signed in with any other address, or not signed in:** `POST /v1/store/newsletter` with `{ email, consent: true, locale }`, the address trimmed and in lower case, the language of the page. Who is signed in, and with which address, is what the shop holds at the press (the answer of `GET /v1/store/me` kept under `["session"]`); nothing is asked anew for it, and while it is not known yet the public call goes. The reason for two calls: the API keeps with every yes whether it was given signed in (the admin sees "Signed in" or "Guest"), the access cookie lives 15 minutes, and the public call cannot renew a session. The call of the account needs the session, so the browser's client answers its `401 AUTH_TOKEN_INVALID` with a renewal and repeats it | The browser (`signUp`; `NewsletterBand` hands it the customer) |
| The session is over | When the renewal is refused, the call of the account ends with `AUTH_TOKEN_INVALID`: the visitor is a guest then, and the public call follows at once with the address typed. The visitor reads the answer of that call and nothing about the session; the header shows a visitor from then on, as after any refused renewal. The public call follows too when the API does not know the call of the account (`404 NOT_FOUND`, an API older than 2026-12-20), so the field works against such an API as it did before. Nothing else the call of the account answers leads to the public call | The browser (`signUp`) |
| The answer `200` | Every `200` is a subscription (since 2026-12-28): "You are subscribed.", or with `alreadySubscribed: true` (only with the session of the account of the address) "You are already subscribed." `confirmationRequired` is not read. The field is emptied in every case, and the customer is read again, so that the box of the profile shows the news of the account | The API; the browser (`signUp` answers `subscribed` or `already`) |
| What the API refuses | The same for both calls. `400 VALIDATION_FAILED`: "Please enter a valid email address.", the field red. `429 RATE_LIMITED` (more than 5 sign-ups a minute from one connection): "Please try again in a moment." `409 NEWSLETTER_DISABLED` (switched off after the page was made): the band leaves the footer. Anything else: the sentence of its code (`errors`). The address stays in the field after a refusal | The browser |
| While the answer is on its way | The button is disabled and shows a turning ring; a second press sends nothing | The browser |
| A signed-in customer | The same field, empty like a visitor's. With the address of the account the API switches the news of that account on at once (`communication.marketingOptIn`); the shop reads the customer again after every `200`, so the box of the profile shows it, also while the profile is the open page. With any other address the customer is a visitor for that address, which is subscribed at once | The API; the browser (`SESSION_QUERY_KEY` is invalidated) |
| Unsubscribing | By the link in every news email, on the page that serves customers too ([Email unsubscribe](email-unsubscribe.md)); a customer also by the switch of the profile. The footer has no way to unsubscribe | The API |
| The scrolled look of the header | `data-scrolled` is set once the page is scrolled past 48 px and taken off under 8 px; between the two nothing changes, so the bar does not flicker when its own change of height moves the page | The browser (`HeaderBar`) |
| The letters on the account's badge | The first letters of the first and the last name, in capitals; without a name the first letter of the email address | The browser (`initialsOf` in `src/lib/format/initials.ts`) |
| The spoken name of the account | "Your account, {first name}" for a customer with a first name; "Account" otherwise | The browser |
| The figures of the account's panel | `counts.openOrders` and `rewards` of the overview, as answered; the count of the wishlist's store | The API; the browser prints |
| Legal links of the footer | The pages the API lists as published, plus "Withdraw from a contract", the one page that is the shop's own and so always there. Since 2027-01-01 that holds for all seven legal texts: the shop has no file that stands in for one, so a text that is not published has no link (until then the imprint, the right of withdrawal, the legal guarantee, the cookie page and the accessibility statement were always linked). The order is fixed (`FOOTER_ORDER`, `footerLegalPages` in `src/lib/legal/pages.ts`): terms, right of withdrawal, withdraw from a contract, legal guarantee, privacy, cookies, accessibility, imprint. When the API did not answer: all eight, so that one failed call takes no link down. The link "Withdraw from contract" · "Vertrag widerrufen" (`footer.withdraw`; owner, 2026-12-28: "Withdraw from a contract" in English until then) leads to a page of its own (`/en/withdraw-from-contract` · `/de/vertrag-widerrufen`), apart from the text of the right of withdrawal; the heading of that page keeps its words | The API publishes, the shop orders; see [Legal pages](legal-pages.md) |
| Language switch on a product or category page | Uses the address of the other language the page hands over (`LocaleAlternates`); elsewhere the same address pattern | The browser |
| Cookie choice kept | Never drawn: a script in the page marks `html` before the first paint and a style rule hides the banner | The browser |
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

**Worked example, the legal column.** The API lists all seven texts as published, as the live shop does. The footer links, in this order: Terms and Conditions, Right of withdrawal, Withdraw from contract, Legal Guarantee, Privacy, Cookies, Accessibility, Imprint: eight links, which is all the column can hold since the shipping information and the refund policy were removed on 2027-01-01. Were the privacy policy not published, "Privacy" would be missing, because its page would answer 404; were only `terms` and `privacy` published, the column would hold three links (Terms and Conditions, Withdraw from contract, Privacy).

**Worked example, a copy.** On `/de` a customer presses the round button beside the phone number. The clipboard holds the number as it is printed, "+49 155 67735485"; the button shows a tick for two seconds, and a screen reader says "Kopiert".

## Data and API

| Call | Where | Cached | On failure |
| --- | --- | --- | --- |
| `GET /v1/store/categories` | `src/app/[locale]/(shop)/layout.tsx`, on the server | 300 s, tag `catalogue` | Empty list: no category bar and an empty menu |
| `GET /v1/store/settings` | The same | 300 s, tag `settings` | The free-delivery promise is left out |
| `GET /v1/store/legal` | `src/app/[locale]/(shop)/layout.tsx`, on the server | See [Legal pages](legal-pages.md) | The fallback of the rules |
| `GET /v1/store/me/overview` | The account's panel, in the browser, while a customer has it open (`useOverview`) | 30 s, the entry of the account pages | No coins card and no "open" figure; the entries stay |
| `POST /v1/store/auth/logout` | "Sign out" of the account's panel (`useSignOut`) | – | The error under the entry |
| `POST /v1/store/newsletter` | "Subscribe" in the band of the footer, in the browser: a visitor, and a signed-in customer who typed another address than the one of the account | – | The answer under the field ([rules](#rules)) |
| `POST /v1/store/me/newsletter` | The same button, for a signed-in customer who typed the address of the account | – | The same answers. A session that is over, or an API without this call: the public call follows |

The frame never takes a page down: the three readers of the server answer a fallback instead of throwing. The session and the counts of the cart and the wishlist come from the browser's stores ([State management](../architecture/state-management.md)).

Every category link of the bar is in the HTML the server sends, in menus that are `hidden` until opened, so a crawler reads the whole tree.

## Behaviour

- **Layers.** The header is above the page (`z-40`); its menus, its panels and the search dropdown above that (`z-50`); the dimmed page below both (`z-30`); the loading line on top of everything. Below `md`, where the header is not sticky, it is one step higher (`z-41`, since 2027-01-02): the dropdown of the search lives inside the header's own layer, and at the level of the chat button (`z-40`) the button, which comes later in the page, lay on the last rows of the results.
- **The glass.** The frosted glass of the bar is a plate behind its content (`glass-bar`, a `span` of `HeaderBar`), not the `header` itself: a blurred ancestor would switch off the blur of the menus and panels that hang out of it ([Liquid glass](../design-system/liquid-glass.md)).
- **Heights.** From `lg` the first row is 76 px high (64 px once scrolled) and the category bar 50 px under its hairline; the band above is 38 px.
- **The footer's layout.** From `xl` five columns (1.4fr 0.65fr 0.8fr 1.9fr 1.5fr): the logo's, "Shop", "About us & FAQ", "Legal" and "Support"; "Legal" is the widest, since its links stand in two columns there too (since 2026-12-25, as F01 draws them: the footer is five links tall, not ten; four since 2027-01-01, when two of the ten links went). From `md` to `xl` the logo's block stands across the footer, then "Shop", "About us & FAQ" and "Legal" side by side (0.7fr 0.9fr 2fr), and "Support" across the footer under them with its two blocks side by side. Below `md` "Shop" and "About us & FAQ" stand side by side, "Legal" across the footer, and the blocks of "Support" one under the other. At every width the links of "Legal" run in two columns, each as wide as its longest link: one column of ten links would make the footer as tall as the list and leave the room beside it empty, and two equal columns are too narrow for "Gesetzliche Gewährleistung", which fits in one line on a screen of 360 px too since the pane and its padding are gone (measured in a browser, 2026-12-25). The buttons of the profiles: from `xl` under the line about the shop, in room the taller columns beside it leave; from `sm` to `xl` at the right end of the logo's line; below `sm` under the line about the shop, since five buttons (242 px) do not fit beside the logo on a phone. From `lg` the band is two columns (1fr and 1.1fr): the heading with its line at the left, the field with its small print at the right; below `lg` the field stands under the texts. The answer stands between the field and the small print. The content of the footer is one column that is as wide as itself and no wider, and so is the band (`grid-cols-[minmax(0,1fr)]`): a row that is too long for a phone wraps or shrinks inside it and cannot widen the page. The foot wraps.
- **Motion.** A menu drops out of the bar, the account's panel grows out of the corner it hangs from, the cart nods under the pointer and bobs when a product is added, the band folds away in 300 ms; the reduced-motion preference stills them ([motion](../design-system/motion.md)). "Back to the top" lets the page glide to its top, and jump for a customer who asked for less motion.
- **Screen reader.** The band is a region named "Good to know"; the bar is a navigation "Categories", the tab bar "Quick navigation", the language switch of the header "Switch language". The footer has no switch of its own since 2027-01-02, so a page has one navigation called "Switch language" (until then the footer's was a group of the same name, `landmark={false}`). Each link column of the footer is a navigation named by its heading; its band about the news is a plain block with a heading, not a landmark, because the profile page has a section of the same name; the field is named "Email address for the newsletter" and described by the line about what the emails bring and by the small print under the field (and by the answer while its address is refused, with `aria-invalid`), the answer is said by a `role="status"` that is on the page from the start, and a refused address gets the focus back; the payment marks are a list named "Accepted payment methods". "Help and contact" is a heading over a list; a copy button is named by what it copies ("Copy the email address"), and "Copied" is said by a `role="status"` beside it; the profiles are a list named "Radhe Foods on social media" whose links say where they lead and that a new tab opens ("Radhe on Instagram, opens in a new tab"); the mark is hidden from speech and the tip is the link's description. Group buttons carry `aria-expanded` and `aria-controls`; a section of the "More" menu and a column of the menu of all categories are groups named by their caption; product counts in the menus are hidden from speech. The account and the cart are buttons with `aria-expanded`, and their panels are groups named "Account" and "Your cart". Closing the phone menu returns the focus to the menu button.
- **Phones.** The footer keeps room at its foot for the tab bar and the bars above it.

## Not built

- A WhatsApp button. The flag `whatsapp` of `src/config/env.ts` only shows the WhatsApp preference in the profile ([Account](account.md)).
- For the profiles: a count of followers, posts of a profile shown in the shop, buttons that share a product, and profiles on further sites such as WhatsApp or TikTok (a further one needs its name in the API and its name and its mark in `SocialLinks`, and is left out until then). The shop knows YouTube since 2026-12-24; the API's list of networks did not hold `youtube` that day, so the button waits for the API and the panel.
- For the contact details: opening times as a timetable or "open now" (the API sends two texts), a map or a link to one, a second phone number, the postal address or the opening hours as rows of the footer (taken out on 2026-12-24), and the other texts of the footer from the panel (the line about the shop, the lines under the details, the columns of links and the payment marks stay the shop's).
- A footer that changes at the moment of a save in the panel: the shop asks the API again after five minutes at most; nothing notifies it. The marks keep the colour of the footer's text and do not take the colours of their brands.
- A language switch in the footer. EN and DE stood in its last row as a segmented control until 2027-01-02, when the owner asked for it to go ("Remove the EN/DE language selector from the webshop footer. Keep the language selector in the main website header unchanged."). The header's switch shows at every width, phones included.
- The categories in the footer: its column "Popular categories" gave way to the contact details on 2026-12-18, as design 01 has it. The categories are one link away, behind "All categories" in the column "Shop".
- For the newsletter field: a button with the word "Subscribe" on it (an arrow alone since 2026-12-24), an email that confirms a sign-up (the owner chose the direct sign-up on 2026-12-18), a tick box, a name or topics to choose, the address of a signed-in customer filled in for them, and a way to unsubscribe in the footer. The page behind the unsubscribe link cannot tell an address without an account from a customer, and offers both the way to the profile.
- A notification bell in the header: the shop has no notification centre, and the API offers none.
- Pictures of categories or of products in the menus, and a featured product in each menu: a menu is drawn from the category tree alone, and no product is read for it.
- The panel of the account on phones: below `md` the account is a tab of the tab bar, which leads to its page.
- A panel under the cart of the header (the "mini cart"). It was there from 2026-11-30 to 2026-12-07: a press on the cart opened it over a dimmed page, with the lines, the total and the ways to the cart and the checkout. The owner asked for the press to lead straight to the cart page; the panel and its code are gone.
- Counts of products or categories in the menus of the category bar (removed on 2026-12-07).
- The free-delivery promise at the right end of the category bar (removed on 2026-12-07, when the bar moved to the middle; the band above says it).
- A panel that opens under a resting pointer: the account opens on a press; only the menus of the category bar open on hover.
- A memory of the folded band: a page loaded anew shows it again.
- Groups or icons set by the admin: the grouping and the icons are the shop's files.

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/layout.tsx` | The document: skip link, cookie script, `NavigationProgress`, `ReferralCapture`, providers, `CookieConsent` |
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
| `src/components/shell/footer.tsx` | `Footer`: the ground (`footer-horizon`), the band of the news while the API takes sign-ups, the five columns (`Column`, `ContactBlock`), the foot |
| `src/components/shell/social-links.tsx` | `SocialLinks`: the buttons of the profiles, with the name and the mark of each network |
| `src/components/shell/newsletter-band.tsx` | `NewsletterBand`: the heading and its line, the field, the button, the answer and the small print; at a press it hands `signUp` the customer the shop holds |
| `src/features/newsletter/sign-up.ts` | `newsletterOffered`: whether the footer has the band. `signUp`: checks the address, chooses the call (the one of the account for a signed-in customer who typed its address, `isAccountAddress`; the public one otherwise, and after a session that turned out to be over), sends the yes, and sorts the answer into what the band shows (`NewsletterOutcome`) |
| `src/components/shell/copy-button.tsx` | `CopyButton`: copies one contact detail and says so |
| `src/features/footer/contact.ts` | `footerContact`: the contact details and the profiles from the settings, with what is left out (also read by the page "About us", the home page for its structured data and the chat). `dialNumber`: what a `tel:` link dials. `hasContactRows`: whether "Support" has a block (an email address or a phone number). `SOCIAL_NETWORKS`: the sites the shop has a mark for |
| `src/components/shell/back-to-top.tsx` | `BackToTop`: the way back to the top of the page |
| `src/components/catalogue/payment-marks.tsx` | `PaymentMarks`: the marks of the ways of paying at the foot of the footer, from the list the layout reads (`getPaymentWays`) |
| `src/lib/legal/pages.ts` | `footerLegalPages`: which legal pages get a link. `FOOTER_LEGAL_HREF`: where each leads (`SHOP_LEGAL_HREF` for the shop's own page, "Withdraw from a contract") |
| `src/components/shell/cookie-consent.tsx` | The cookie banner and the cookie settings |
| `src/components/shell/cookie-settings-link.tsx` | "Cookie settings" in the footer's small print: opens the cookie settings |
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
| `src/lib/navigation/shop-link.ts` | A path of the API as a link of the shop (banners, and "See all" of a homepage section) |
| `src/lib/navigation/return-to.ts` | The checked address to return to after signing in, see [Authentication](authentication.md) |

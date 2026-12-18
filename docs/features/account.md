# Account

The pages of a signed-in customer: an overview of everything, the profile, and the saved delivery addresses, inside one frame with the account's navigation. Orders, returns, reports, reviews, coins and referrals have their pages in the same frame, under the same head, and their own documents.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | 2026-11-01 (the overview with its figures, labels on addresses, closing the account); the sidebar, the head of every page and the overview as it is 2026-11-30. The account area with orders, addresses and profile is older; the day is not recorded |
| **Pages** | `/en/account` · `/de/konto`, `/en/account/profile` · `/de/konto/profil`, `/en/account/addresses` · `/de/konto/adressen` |
| **Code** | `src/app/[locale]/(shop)/account`, `src/components/account`, `src/features/account`, `src/features/session/sign-out.ts`, `src/components/checkout/address-form.tsx`, `src/features/checkout/address-schema.ts` |
| **API** | [Account](../api/endpoints.md#account), [Addresses](../api/endpoints.md#addresses) |
| **State** | The API. TanStack Query entries `["session"]`, `["account", "overview"]` (fresh for 30 seconds), `["addresses"]`, `["orders", locale]` |
| **Texts** | `account`, `profile`, `addressBook`, `address`, `language` |
| **Tests** | `e2e/account.spec.ts`, `e2e/accessibility.spec.ts`, `mocks/overview.test.ts`, `mocks/account.test.ts`, `src/features/checkout/address-schema.test.ts`, `src/lib/format/initials.test.ts` |
| **Backend reference** | [reference/backend/customer-accounts.md](../reference/backend/customer-accounts.md) (sections 3 and 4), [reference/backend/store-api.md](../reference/backend/store-api.md) (sections 2 and 3) |

Who may open these pages and what a visitor without a session sees is in [authentication.md](authentication.md).

## What the customer sees

### The frame and its navigation

`AccountShell` (`src/components/account/account-shell.tsx`) frames every page of the account. Nothing of the account is indexed.

| Screen | The frame |
| --- | --- |
| From `lg` | A sidebar of frosted glass, 18.25 rem (292 px) wide, beside the page. From top to bottom: who is signed in (the initials on the leaf badge, the name, the email address), the navigation in three groups with an icon before each entry, and "Sign out" under a hairline |
| Below `lg` | One row of pills above the page that scrolls sideways: the same entries with "Sign out" as the last, without the icons, the names of the groups and the customer's name |

The entry of the open page lies on white; in the sidebar its icon is leaf.

| Group | Entry | Leads to | Number beside it |
| --- | --- | --- | --- |
| "Shopping" | Overview | `/account` | – |
| | Orders | `/account/orders` ([orders.md](orders.md)) | `counts.orders` |
| | Invoices | `/account/invoices` ([orders.md](orders.md)) | `counts.invoices` |
| | Reviews | `/account/reviews` ([reviews.md](reviews.md)) | – |
| | Reports | `/account/reports` ([returns-and-reports.md](returns-and-reports.md)) | `counts.openIssues` |
| | Addresses | `/account/addresses` | `counts.addresses` |
| | Wishlist | `/wishlist`, outside the frame ([wishlist.md](wishlist.md)) | `counts.wishlistItems` |
| "Rewards" | Coins | `/account/coins` ([rewards.md](rewards.md)) | – |
| | Referrals | `/account/referrals` ([referrals.md](referrals.md)) | – |
| "Your details" | Profile | `/account/profile` | – |
| | Notifications | `/account/notifications` ([back-in-stock.md](back-in-stock.md)) | – |

The numbers come from `GET /v1/store/me/overview` and show as a small pill only above zero. "Coins" is listed while the overview says the program is on or the customer still has coins (`rewards.enabled` or `rewards.available > 0`); an API that sends no `rewards` never lists it. "Notifications" is listed while the shop offers "Notify me" (`stockAlerts.enabled` of the settings). An entry is current when the address starts with its own; "Overview" only on `/account` itself.

"Sign out", in red, ends the session on this device and loads the home page afresh ([Authentication](authentication.md#signing-out)). While it runs it is switched off and, in the sidebar, shows a spinner; a failure shows under the navigation and the customer stays signed in.

While the frame does not yet know who is here it shows the navigation without the customer's name and without "Sign out", and grey blocks in place of the page.

From `md` the account of the header opens a panel with six of these ways in and "Sign out" on every page of the shop; it reads the same overview ([Header, navigation and footer](header-navigation-footer.md#the-accounts-panel)).

### The head of a page

Every page of the account but the overview begins with `AccountHeading` (`src/components/account/account-heading.tsx`), a pane of frosted glass:

| Part | Content |
| --- | --- |
| The way the customer came | The trail "Account / Orders": "Account" is a link to the overview, the second word names the entry of the navigation. A page one step below an entry shows its own way back in the trail's place |
| Title | The `h1` of the page; beside it what the page puts there (the status of an order, the status of a report, the days left to report a problem) |
| Line | One sentence about the page, where it has one |

| Page | Above the title |
| --- | --- |
| Orders, Invoices, Reviews, Reports, Addresses, Coins, Referrals, Profile, Notifications | The trail |
| An order | "All orders" |
| A report | "All reports" |
| The return form, the problem report | "Back to the order" |
| The order of a guest, outside the frame ([orders.md](orders.md#a-guests-order)) | "Back to the shop" |

### Overview

`AccountOverview` in `src/components/account/overview.tsx`, top to bottom:

1. **The greeting**, a pane of frosted glass with a reflection across it: the initials on a round leaf badge (`initialsOf` in `src/lib/format/initials.ts`: the first letters of first and last name; the first letter of the email address without a name), "Namaste", "Hello Anna" ("Hello" without a first name), the email address and the phone number, "Member since November 2026".
2. **The order on its way**, beside the greeting and under it where the pane is narrow: a pill "Order RF-1087 is on its way" with the button "View order", which leads to that order. Only while the first page of orders holds one with the status `dispatched`.
3. **The figures**, in the same pane, each a link with an icon, a title, a number and a line:

| Figure | Number | Line | Leads to |
| --- | --- | --- | --- |
| Orders | `counts.orders` | "2 on the way" from `counts.openOrders`; "Nothing on the way" at zero | `/account/orders` |
| Invoices | `counts.invoices` | "Download any time" | `/account/invoices` |
| Wishlist | `counts.wishlistItems` | "2 lists" from `counts.wishlists` | `/wishlist` |
| Addresses | `counts.addresses` | "For your deliveries" | `/account/addresses` |
| Coins | `rewards.available` | "Redeem at the checkout" | `/account/coins` |

   The coins figure exists only while `rewards.enabled`.
4. **"Waiting for your payment"**, a wheat-coloured box with one link per unpaid order ("Order RF-1084: €23.45"), only when the first page of orders holds one with the status `pending_payment`.
5. **"Your latest orders"**: the three newest as cards (see [orders.md](orders.md)) with the link "All orders". Without any order: "No orders yet", "Your orders appear here as soon as you place one." and the button "Browse the range" to `/products`.
6. **Beside the orders** from `xl`, below them otherwise: "Invite friends" (the code, the link with "Copy link", "3 signed up · 1 ordered", "All invitations"; see [referrals.md](referrals.md)) and "Standard address" (its label, the address, or "No address saved yet.", and "Manage addresses").

The way to the profile and "Sign out" are entries of the navigation; the greeting holds no buttons.

| State | What shows |
| --- | --- |
| Loading | The greeting from the session at once; four grey figures; two grey order cards |
| The API has no overview (`404 NOT_FOUND`) | The greeting and the orders; no figures, no "Member since", no side column, no error |
| The overview fails otherwise | "We could not load this page." with "Try again", between the greeting and the orders |
| The orders fail | The same alert in place of the orders |

### Profile

`ProfileView` in `src/components/account/profile-view.tsx`, a column of four panels:

| Panel | Content |
| --- | --- |
| "Your details" | "Email address" (read only, "You sign in with this address. It cannot be changed here."), "First name", "Last name", "Phone (optional)", "Language of our emails" (English or Deutsch), "Save" |
| "News from Radhe Foods" | One checkbox, "Yes, send me news about new products and offers by email.", with "You can switch this off at any time, here or with the link in every such email. Emails about your own orders always come." The checkbox follows the customer as the API last answered it: a sign-up in the footer with the address of the account ticks it, also while this page is open. With `NEXT_PUBLIC_FEATURE_WHATSAPP` on, also "WhatsApp": a number with "Save" and the checkbox "Yes, tell me by WhatsApp when my order is on its way." |
| "Sign-in" | "Sign out", "Sign out on all devices", and "To change your password, request a link by email and choose a new one." with a link to `/forgot-password` |
| "Delete account" | The warning, "Your password", the checkbox "I understand that my account is deleted for good.", the red button "Delete my account" |

A saved profile and a saved preference are confirmed by a toast that stays four seconds: "Your profile has been saved successfully." and "Your preferences have been saved."

The band at the head of the footer, on every page of the shop, leads to this page for the news ([footer](header-navigation-footer.md#footer)).

### Addresses

`AddressBook` in `src/components/account/address-book.tsx`: "Delivery addresses" with "Up to 10 addresses in Germany. The standard address is suggested at checkout.", then the addresses as cards, two beside each other from `md`.

| Part of a card | Content |
| --- | --- |
| Label | The customer's own word ("Home"), small capitals, when there is one |
| Address | Name in bold, company, street and house number, second line, postcode and city, phone |
| Chip | "Standard" on the standard address |
| Buttons | "Edit"; "Make standard" (not on the standard address); "Delete" |

"Edit" turns the card into the form, across both columns. "Add an address" opens an empty form under the list. The form (`AddressForm`, its plain look): "Label (optional)", first and last name, "Company (optional)", street and house number, "Address line 2 (optional)", postcode and city, "Country" fixed to "Germany", "Phone (optional)", the checkbox "Use as my standard address", "Save address" and "Cancel".

| State | What shows |
| --- | --- |
| Loading | One grey block |
| No address | "You have no address yet." and "Add an address" |
| Ten addresses | "You have saved 10 addresses, the maximum. Delete one to add another." in place of the button |
| The list fails | "We could not load this page." with "Try again" |
| "Make standard" or "Delete" fails | The error above the list |

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| Which numbers the figures of the overview and the pills of the navigation show | As sent in `counts` | The API |
| Which order the overview shows as on its way | The first order of the list, which is newest first, whose `status` is `dispatched`; only the first page of orders is looked at | The API sets the status; the browser picks |
| Whose name the greeting shows | The session's customer first, the overview's second: the profile changes the session at once, the overview is kept for a while | The browser |
| What can be changed in the profile | First name, last name, phone, the language of the emails. The email address cannot | The API ([customer-accounts.md](../reference/backend/customer-accounts.md)) |
| An empty phone field | Left out of the request, so a stored number stays | The browser (`DetailsForm`) |
| A switch of the news panel | Moves at once and is stored at once; it moves back when the API refuses | The browser, then the API |
| An empty WhatsApp number | Sent as `null`: the phone of the profile is used | The browser |
| Closing the account | Needs the password and the ticked box; the browser sends nothing without both | The browser, then the API |
| An order, a return or a report is still open | The API refuses with `CUSTOMER_HAS_OPEN_ORDERS`; the panel lists what is open | The API |
| What stays after closing | Orders and invoices without the name; the rest is deleted | The API |
| How many addresses | Ten. The browser hides "Add an address" at ten (`ADDRESS_LIMIT`); the API refuses the eleventh with `ADDRESS_LIMIT_REACHED` | Both |
| "Use as my standard address" | Offered when adding to an existing list and when editing an address that is not the standard one | The browser |
| Which address is the standard after a delete | As the answered list says | The API |
| Deleting an address | At once, without a second question | The browser |
| Two changes at a time | Not possible: while one is on its way the buttons of every card are disabled, because every answer is the whole list | The browser |
| The fields of the profile and of an address | [forms-and-validation.md](../business-logic/forms-and-validation.md) | The browser, then the API |

Texts of the delete panel:

| Case | Text |
| --- | --- |
| The warning | "Your orders and invoices stay with us for the books, without your name. Everything else is deleted: your addresses, your wishlist, your reviews. This cannot be undone." |
| No password typed | "Please enter your password." |
| The box not ticked | "Please tick the box to go on." |
| `CUSTOMER_CREDENTIALS_INVALID` | "The password is not right." (the field is emptied) |
| `CUSTOMER_HAS_OPEN_ORDERS` | "Your account cannot be deleted yet", "These orders are still open: RF-1084, RF-1085.", "1 open return · 2 open reports", "Please wait until they are done, or contact Radhe Foods." |

## Data and API

```
every page   GET    /v1/store/me                        who is signed in (["session"], five minutes)
             GET    /v1/store/me/overview               counts, standard address, referral, coins (30 seconds)
overview     GET    /v1/store/orders?limit=25           the first page; read again at every visit
profile      PATCH  /v1/store/me                        { firstName, lastName, phone?, locale }
             PATCH  /v1/store/me/communication          { marketingOptIn } | { whatsappOptIn } | { whatsappNumber }
             POST   /v1/store/me/delete                 { password, confirm: true } -> 204, cookies cleared
addresses    GET    /v1/store/me/addresses
             POST   /v1/store/me/addresses              every address call answers the whole list
             PATCH  /v1/store/me/addresses/{id}
             POST   /v1/store/me/addresses/{id}/default
             DELETE /v1/store/me/addresses/{id}
```

- The overview is invalidated when an address is saved, made standard or deleted, when an order is cancelled, and when a report is made or taken back; the counts follow.
- A saved profile replaces the customer under `["session"]` (`signedIn`), so the greeting and the header follow without a request.
- After the account is deleted the session hint is removed and the home page is loaded in full, so nothing of the account stays in memory.
- Field errors of the API (`VALIDATION_FAILED`) land at the field as "Please check this field."; any other error shows as an alert in the panel.

## Behaviour

- **The sidebar.** It stays in view while the page scrolls and stops under the header (`top-header`, see [responsive layout](../design-system/responsive-layout.md#sticky-and-fixed-elements)); when it is taller than the window it scrolls inside itself.
- **The overview's layout.** The figures stand one to a row on phones, two from `sm` and four in a row from `xl`. With the coins there are five: the fifth takes a row of its own from `sm`, they stand three and two from `xl`, and five in a row from `2xl` (96 rem). The two columns under the greeting are side by side from `xl`.
- **Screen reader.** The navigation is a `nav` named "Account"; the current entry carries `aria-current="page"`, and "Sign out" is a button among its links. The trail of a page is a `nav` named "You are here" (`account.trail`). A figure of the overview is read number first ("6 Orders, 2 on the way") and drawn with its title above the number.
- **Motion.** A figure of the overview rises 2 px under the pointer; an entry of the navigation changes its ground in 200 ms.
- The edit, standard and delete buttons of a card are named with the person ("Edit the address of Anna Example") for screen readers.
- In the checkout the same address form is used with floating labels; see [checkout.md](checkout.md).

## Not built

- Changing the email address, and a page to change the password or to see the devices that are signed in: a password is changed by the emailed link (the profile links to "Forgot password?"), and "Sign out on all devices" is in the profile.
- A profile picture: the badge shows initials.
- A list of notifications on the overview: "Notifications" is the page of the back-in-stock requests ([back-in-stock.md](back-in-stock.md)).
- The coins as a ring or a bar of progress: the figure shows the balance and leads to the coins page.
- A question before an address is deleted, and a way to undo it.
- A billing address apart from the delivery address, and addresses outside Germany.
- Downloading one's own data.
- Subscriptions (the owner's reference showed them; the API has none).

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/account/layout.tsx` | The frame of every account page, with the account's texts and `noindex` |
| `src/app/[locale]/(shop)/account/page.tsx`, `src/app/[locale]/(shop)/account/profile/page.tsx`, `src/app/[locale]/(shop)/account/addresses/page.tsx` | The three pages |
| `src/components/account/account-shell.tsx` | `AccountShell`: the sidebar and the row of pills, the groups with their counts, "Sign out"; sends a visitor to the sign-in |
| `src/components/account/account-heading.tsx` | `AccountHeading`: the head of a page, with the trail or the page's way back |
| `src/components/account/overview.tsx` | `AccountOverview`: the greeting with the order on its way and the figures, the unpaid orders, the latest orders, the side column |
| `src/components/shell/account-menu.tsx` | `Avatar`: the badge with the initials, in the sidebar and beside the greeting |
| `src/features/session/sign-out.ts` | `useSignOut`, see [Authentication](authentication.md#signing-out) |
| `src/components/account/profile-view.tsx` | The details form, the news and WhatsApp switches, the sign-in panel |
| `src/components/account/delete-account.tsx` | Closing the account |
| `src/components/account/address-book.tsx` | The list of addresses and its actions |
| `src/components/checkout/address-form.tsx` | The address form, shared with the checkout |
| `src/components/shell/success-toast.tsx` | The toast after a save |
| `src/features/account/overview.ts` | `useOverview` and its cache key |
| `src/lib/format/initials.ts` | `initialsOf`: the letters of the badge, here and in the header |
| `src/features/checkout/address-schema.ts` | The schema of an address and its conversion for the API |

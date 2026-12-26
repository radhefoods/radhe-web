# Cookie consent and the record of a visitor's cart

A visitor chooses which kinds of cookies the shop may use: a banner asks on the first visit, the cookie settings can be opened at any time from the footer, and every choice is recorded by the API. Which kinds there are, their order, their names and their descriptions are the admin's and come from the API. The one optional thing the shop itself does today hangs on that choice: while "Analytics" is allowed and nobody is signed in, the shop sends the visitor's cart to the API after every change, so that the admin can see carts that were filled and not ordered.

| | |
| --- | --- |
| **Status** | Implemented; offered by the live API since 2026-12-26 |
| **Since** | 2026-12-26. Until then a notice with "OK": the shop stored only what it needs to work |
| **Pages** | Every page: the banner, the cookie settings (a sheet), the link "Cookie settings" in the footer |
| **Code** | `src/features/consent`, `src/components/shell/cookie-consent.tsx`, `src/components/shell/cookie-settings-link.tsx`, `src/features/cart/cart-tracker.tsx`, `src/features/cart/cart-key-share.ts`, `src/lib/cart/cart-key.ts` |
| **API** | [Cookie consent and the record of carts](../api/endpoints.md#cookie-consent-and-the-record-of-carts) |
| **State** | `localStorage` `rf.cookie-consent.v1` (the choice) and `rf.cart-key.v1` (the key of the cart's record, only while analytics are allowed); the banner's settings in the TanStack Query cache under `["cookie-consent"]`; the open sheet in the context of `ConsentProvider` |
| **Texts** | `cookieConsent` (with every page), `footer.cookieSettings`. The names and descriptions of the kinds are the API's |
| **Tests** | `src/features/consent/consent.test.ts`, `src/lib/cart/cart-key.test.ts`, `mocks/cookie-consent.test.ts`, `e2e/cookie-consent.spec.ts`, `e2e/public.spec.ts` ("the cookie banner"), `e2e/polish.spec.ts`, `e2e/accessibility.spec.ts` |
| **Backend reference** | [reference/backend/cookie-consent.md](../reference/backend/cookie-consent.md), [reference/backend/shopping-carts.md](../reference/backend/shopping-carts.md); sections 33 and 34 of the backend's `api/store-api.md` |

**Nothing shows unless the API offers it.** While `GET /v1/store/cookie-consent` fails, or its answer is not the banner's settings, or it says `enabled: false`, the shop shows no banner and no "Cookie settings" link, sets nothing optional and sends no cart. The live API answered `404` for the call on the morning of 2026-12-26 and the settings with all four kinds that afternoon (`enabled: true`, `version: 1`, `renewAfterDays: 180`); the admin can switch the banner off there at any time, without a release of the shop.

## What the customer sees

### The banner

A small panel of glass (`glass-strong`), bottom left from `sm` and above the tab bar on phones, titled "Your cookie choice" · "Ihre Cookie-Auswahl", with one paragraph and the link "Details" to the cookie page (`/en/legal/cookies` · `/de/rechtliches/cookies`). Under the text three buttons:

| Button | Look | Does |
| --- | --- | --- |
| "Accept all" · "Alle akzeptieren" | The shop's primary button | Allows every kind the API offers |
| "Decline all" · "Alle ablehnen" | The same primary button, as large, beside it | Allows no optional kind |
| "Manage preferences" · "Einstellungen verwalten" | An outline button under both, as wide as both | Opens the cookie settings |

To refuse is as easy as to accept: both answers stand on one level, look alike and are as large. The banner does not hold the page: the shop can be used around it, and until a button is pressed no optional kind is on.

The banner shows while this browser has no choice, or a choice made for another `version` of the settings, or one whose `expiresAt` has passed. After a button it goes at once.

### The cookie settings

A `Sheet` (from the right from `sm`, from below on phones) titled "Cookie settings" · "Cookie-Einstellungen". It lists the kinds of the API's answer in its order, each with the title and the description the admin wrote, in the language of the page; a text without a German version shows in English.

| Kind | Shown as |
| --- | --- |
| A required kind (`required: true`) | "Always on" · "Immer aktiv", without a switch |
| Every other kind | A switch (Radix `Switch`, 48 × 28 px, leaf green when on), named by the kind's title; off until the visitor allows it |

Nothing is ticked beforehand: opened from the banner, every switch is off. Opened later, the switches show the choice that is kept. A kind the admin switched off is not in the answer and is not shown. Under the list, once the API has given one, "Your consent ID" with the id of this browser on a line of its own and the note to name it when asking about the choice. At the foot three buttons: "Accept all", "Decline all" (as in the banner) and "Save my choice" · "Auswahl speichern" (outline), which keeps what the switches show. Closing the sheet with the cross, Escape or a tap beside it decides nothing; what was switched is forgotten.

### "Cookie settings" in the footer

A button that looks like the text beside it, in the small-print row of the footer (`CookieSettingsLink`), opens the cookie settings at any time. It is not shown while the API offers no banner.

## Rules

| Rule | Where |
| --- | --- |
| The banner asks when there is no choice, when `version` of the settings differs from the kept one, or when `expiresAt` has passed | `mustAsk` in `src/features/consent/consent.ts` |
| Until a valid choice, and while the banner is switched off, nothing optional is allowed | `allowedKinds` |
| A kind is allowed only when it was chosen **and** the API still offers it | `allowedKinds` |
| "Accept all" allows every offered kind, "Decline all" none, "Save my choice" what is ticked; a kind left out counts as refused | `choicesOf` |
| A choice is kept and applied at once, then recorded by the API; the API's answer (`consentId`, `version`, `choices`, `expiresAt`) replaces what was kept | `decide` and `record` in `src/features/consent/consent-provider.tsx` |
| Until the API has answered, the shop keeps the choice for the version of the settings and `renewAfterDays` days | `decisionOf` |
| Decisions are recorded one after the other, in the order of the presses; from the second one on they name the `consentId` | `record` |
| A call that fails (network, 5xx) leaves the choice in force and is sent again at the next page load | `unsent` of the kept choice |
| A call the API refuses for good (`409 COOKIE_CONSENT_DISABLED`, `400`) is not sent again; the settings are read anew | `record` |
| While the API cannot be asked at all, a kept choice that has not expired is behaved by; no banner is shown | `allowedKinds(null, …)`, `mustAsk(null, …)` |
| "Decline all" keeps everything the shop needs: the session, the cart, the checkout and the cookie choice itself | Nothing of those reads the choice |

What is recorded with each button: `action` (`accept_all`, `decline_all`, `custom`), `choices` only for `custom`, `source` (`banner` or `preferences`, where the button stood), `locale` (the language of the page) and `consentId` once there is one.

## The record of a visitor's cart

`CartTracker` (`src/features/cart/cart-tracker.tsx`) stands beside the cart in `Providers` and draws nothing.

| Case | What happens |
| --- | --- |
| Nobody is signed in, "Analytics" is allowed, the API has given a `consentId`, and the cart changed | One second after the last change the whole cart goes to `POST /v1/store/cart/track` with `cartKey`, `consentId` and `items`; an emptied cart goes as an empty list |
| The first cart of a browser | A key is made with `crypto.randomUUID()` and kept beside the cart (`rf.cart-key.v1`), together with what was sent last |
| The cart did not change since it was sent (a new page, a reload) | Nothing is sent |
| A cart that was filled before the visitor allowed analytics | Sent once, when analytics become allowed |
| An empty cart that was never recorded | No key is made and nothing is sent |
| Analytics are refused, or taken back in the cookie settings | Nothing is sent, and the key is removed from the browser. The cart itself stays |
| Not decided yet, or the banner is switched off | Nothing is sent and no key is made |
| A customer is signed in | Nothing is sent: the server keeps that cart itself |
| The call fails or answers `tracked: false` | Ignored. The cart is not slowed down and shows no error; the same cart is tried again with the next change or page |
| Sign-in | `POST /v1/store/cart/merge` carries `cartKey`, so the record becomes the customer's; then the browser drops the key |
| Guest checkout | `POST /v1/store/guest/checkout` carries `cartKey`, so the record follows the order; the key is dropped with the cart once the order is paid. The key is not part of the fingerprint of the idempotency key |

The key is sent with the merge and the guest checkout only while analytics are allowed at that moment (`cartKeyToShare` in `src/features/cart/cart-key-share.ts`).

## Data and API

| Call | When | Answer used |
| --- | --- | --- |
| `GET /v1/store/cookie-consent` | On the server with every page (kept 300 seconds, tag `consent`), and again in the browser at every page load | `enabled`, `version`, `renewAfterDays`, `categories[]` (`id`, `required`, `title`, `description`). The `consent` of the answer is not used: the shop compares `version` and `expiresAt` itself, as section 4 of the backend's document allows |
| `POST /v1/store/cookie-consent` | With every button | `consent`: `consentId`, `version`, `choices`, `expiresAt` |
| `POST /v1/store/cart/track` | See above | Ignored |

`consentSettingsOf` reads the answer and keeps only what the shop can show: the four kinds the API knows (`required`, `personalization`, `marketing`, `analytics`), each once, each with an English title. Anything else in its place (an error page, an older API) counts as no answer.

What the browser keeps under `rf.cookie-consent.v1`: `{ consentId, version, choices, expiresAt }`, and `unsent { action, source }` while the API has not recorded the last button. Keeping the choice needs no consent. With storage blocked the choice counts for the page that is open.

## Behaviour

- **First paint.** The banner is part of the HTML the server sends, so a first visit paints it with everything else. For a visitor with a kept choice, a short script at the head of the body (`consentScript` in `src/features/consent/store.ts`) marks `<html data-cookie-consent="kept">` before the first paint when the choice is for the version the page was built with and has not expired; a rule of `src/app/globals.css` hides the banner, and React removes it. Nothing appears and disappears.
- **A page built before the settings changed.** The server keeps the settings 300 seconds, and a prerendered page can be older. The browser reads them again at every page load, and its answer counts: when it carries a newer `version`, the mark goes and the banner shows.
- **Blocked storage.** The script marks the page as decided: a banner that could keep no answer would come back on every page. Nothing optional is on.
- **Focus.** The sheet takes the focus and gives it back to the button that opened it; Escape closes it.
- **Another tab.** A choice made in another tab of the same browser counts here at once (`storage` event).

## Not built

- **Scripts of the optional kinds.** The shop loads no analytics, advertising or personalization script. Apart from the record of the cart, the switches "Personalization" and "Marketing" switch nothing in the shop today. A script added later must ask `useConsent().allowed` (or `allowsNow` outside React) and remove what it set when its kind is refused.
- **The code of a referral link** (`rf.referral.v1`) is kept without asking, as before. Whether it belongs to a kind is the owner's to decide.
- **The texts of the cookie page and the privacy policy** still describe a shop without optional storage and without the record of carts; they are legal texts and the owner's to change ([legal pages](legal-pages.md#the-cookie-page-and-the-cookie-banner)).

## Code map

| File | What |
| --- | --- |
| `src/features/consent/consent.ts` | The rules, as pure functions: reading the settings and the kept choice, `mustAsk`, `allowedKinds`, `choicesOf`, `decisionOf`, `consentText` |
| `src/features/consent/store.ts` | The choice in the browser, the script before the first paint, `allowsNow` and `consentIdNow` for code outside React |
| `src/features/consent/data.ts` | `getCookieConsent`: the settings on the server, `null` when the API does not answer |
| `src/features/consent/consent-provider.tsx` | `ConsentProvider` and `useConsent`: the settings, the choice, what is allowed, `decide`, the open sheet |
| `src/components/shell/cookie-consent.tsx` | `CookieConsent`: the banner and the cookie settings |
| `src/components/shell/cookie-settings-link.tsx` | The footer's "Cookie settings" |
| `src/lib/cart/cart-key.ts` | The key of the cart's record and what was sent last |
| `src/features/cart/cart-tracker.tsx` | `CartTracker`: sends the cart |
| `src/features/cart/cart-key-share.ts` | `cartKeyToShare`: the key for the merge and the guest checkout |
| `mocks/cookie-consent.ts` | The mock's side: the settings, the decisions, the recorded carts, and the switches of `POST /__mock/cookie-consent` |

# Cookie consent and the record of a visitor's cart

A visitor chooses which kinds of cookies the shop may use: a banner asks on the first visit, the cookie settings can be opened at any time from the footer, and every choice is recorded by the API. Which kinds there are, their order, their names and their descriptions are the admin's and come from the API. The one optional thing the shop itself does today hangs on that choice: while "Analytics" is allowed and nobody is signed in, the shop sends the visitor's cart to the API after every change, so that the admin can see carts that were filled and not ordered. Since 2026-12-27 the shop also says, without anything a customer sees, where such a visit came from (only with a yes to "Analytics"). That the checkout was reached is no longer said by the shop since the checkout page went (2026-12-28): the call that starts the checkout on Stripe's page records it.

| | |
| --- | --- |
| **Status** | Implemented; offered by the live API since 2026-12-26 |
| **Since** | 2026-12-26. Until then a notice with "OK": the shop stored only what it needs to work. The banner's look and words of today since 2027-01-01 |
| **Pages** | Every page: the banner, the cookie settings (a sheet), the link "Cookie settings" in the footer |
| **Code** | `src/features/consent`, `src/components/shell/cookie-consent.tsx`, `src/components/shell/cookie-settings-link.tsx`, `src/features/cart/cart-tracker.tsx`, `src/features/cart/cart-key-share.ts`, `src/lib/cart/cart-key.ts`, `src/features/cart/cart-visit.tsx`, `src/features/cart/cart-visit-share.ts`, `src/lib/cart/visit-source.ts` |
| **API** | [Cookie consent and the record of carts](../api/endpoints.md#cookie-consent-and-the-record-of-carts) |
| **State** | `localStorage` `rf.cookie-consent.v1` (the choice) and `rf.cart-key.v1` (the key of the cart's record, only while analytics are allowed); `sessionStorage` `rf.visit.v1` (where the visit came from, only while analytics are allowed); the banner's settings in the TanStack Query cache under `["cookie-consent"]`; the open sheet in the context of `ConsentProvider` |
| **Texts** | `cookieConsent` (with every page), `footer.cookieSettings`. The names and descriptions of the kinds are the API's |
| **Tests** | `src/features/consent/consent.test.ts`, `src/lib/cart/cart-key.test.ts`, `src/lib/cart/visit-source.test.ts`, `src/features/cart/cart-visit-share.test.ts`, `mocks/cookie-consent.test.ts`, `e2e/cookie-consent.spec.ts` (run whole on 2027-01-01, in `desktop` and `phone`), `e2e/public.spec.ts` ("the cookie banner"), `e2e/polish.spec.ts`, `e2e/accessibility.spec.ts` |
| **Backend reference** | [reference/backend/cookie-consent.md](../reference/backend/cookie-consent.md), [reference/backend/shopping-carts.md](../reference/backend/shopping-carts.md); sections 33 and 34 of the backend's `api/store-api.md` |

**Nothing shows unless the API offers it.** While `GET /v1/store/cookie-consent` fails, or its answer is not the banner's settings, or it says `enabled: false`, the shop shows no banner and no "Cookie settings" link, sets nothing optional and sends no cart. The live API answered `404` for the call on the morning of 2026-12-26 and the settings with all four kinds that afternoon (`enabled: true`, `version: 1`, `renewAfterDays: 180`); the admin can switch the banner off there at any time, without a release of the shop.

## What the customer sees

### The banner

A small panel of glass (`glass-strong`), bottom left from `sm` and above the tab bar on phones. From `sm` it is at most 720 px wide and keeps 20 px from both edges of the screen (448 px, then 544 px, until the owner's words of 2027-01-01), so its text takes three lines in English and in German; on a phone it is as wide as the screen less 12 px at each side, as before. On a screen narrower than 940 px the banner reaches under the chat button, which stands above it until the banner is answered ([chatbot](chatbot.md)). Its look and its words are the owner's design of 2027-01-01 (until then it was titled "Your cookie choice" and had three buttons, "Accept all", "Decline all" and "Manage preferences").

| Part | What |
| --- | --- |
| Title | A small cookie (the icon `Cookie` of `lucide-react`, 20 px, `leaf-700`) and "Your privacy matters to us" · "Ihre Privatsphäre ist uns wichtig" in the display face |
| Text | "We use cookies and similar technologies to keep our website running smoothly, improve your shopping experience, analyse website usage and personalise content and offers with your consent. You can manage your preferences at any time." and its German version, in `ink-muted` at 14 px, followed by the link "Details" to the cookie page (`/en/legal/cookies` · `/de/rechtliches/cookies`) |

Under the text the three actions:

| Action | Look | Does |
| --- | --- | --- |
| "Accept" · "Akzeptieren" | The shop's primary button, filled with the leaf gradient | Allows every kind the API offers |
| "Decline" · "Ablehnen" | An outline button beside it, as wide and as high | Allows no optional kind |
| "Customise" · "Anpassen" | A word in `leaf-700` with an underline: a button that reads as a link, 44 px high | Opens the cookie settings |

The two answers share the width that is there, each as wide as the other. "Customise" stands beside them on the same line where it fits (from `sm`), and under them in the middle where it does not (phones). To refuse takes one press, on the same line as to accept and on a button of the same size; only "Accept" is filled. The banner does not hold the page: the shop can be used around it, and until a button is pressed no optional kind is on.

The shop has one look, the light one: the banner is its own panel of light glass with dark words, and shows the same on a system set to dark.

The banner shows while this browser has no choice, or a choice made for another `version` of the settings, or one whose `expiresAt` has passed. After a button it goes at once.

### The cookie settings

A `Sheet` (from the right from `sm`, from below on phones) titled "Cookie settings" · "Cookie-Einstellungen". It lists the kinds of the API's answer in its order, each with the title and the description the admin wrote, in the language of the page; a text without a German version shows in English.

| Kind | Shown as |
| --- | --- |
| A required kind (`required: true`) | "Always on" · "Immer aktiv", without a switch |
| Every other kind | A switch (Radix `Switch`, 48 × 28 px, leaf green when on), named by the kind's title; off until the visitor allows it |

Nothing is ticked beforehand: opened from the banner, every switch is off. Opened later, the switches show the choice that is kept. A kind the admin switched off is not in the answer and is not shown. Under the list, once the API has given one, "Your consent ID" with the id of this browser on a line of its own and the note to name it when asking about the choice. At the foot three buttons: "Accept all" · "Alle akzeptieren" and "Decline all" · "Alle ablehnen" (two primary buttons that look alike; they do what "Accept" and "Decline" of the banner do) and "Save my choice" · "Auswahl speichern" (outline), which keeps what the switches show. Closing the sheet with the cross, Escape or a tap beside it decides nothing; what was switched is forgotten.

### "Cookie settings" in the footer

A button that looks like the text beside it, in the small-print row of the footer (`CookieSettingsLink`), opens the cookie settings at any time. It is not shown while the API offers no banner.

## Rules

| Rule | Where |
| --- | --- |
| The banner asks when there is no choice, when `version` of the settings differs from the kept one, or when `expiresAt` has passed | `mustAsk` in `src/features/consent/consent.ts` |
| Until a valid choice, and while the banner is switched off, nothing optional is allowed | `allowedKinds` |
| A kind is allowed only when it was chosen **and** the API still offers it | `allowedKinds` |
| "Accept" and "Accept all" allow every offered kind, "Decline" and "Decline all" none, "Save my choice" what is ticked; a kind left out counts as refused | `choicesOf` |
| A choice is kept and applied at once, then recorded by the API; the API's answer (`consentId`, `version`, `choices`, `expiresAt`) replaces what was kept | `decide` and `record` in `src/features/consent/consent-provider.tsx` |
| Until the API has answered, the shop keeps the choice for the version of the settings and `renewAfterDays` days | `decisionOf` |
| Decisions are recorded one after the other, in the order of the presses; from the second one on they name the `consentId` | `record` |
| A call that fails (network, 5xx) leaves the choice in force and is sent again at the next page load | `unsent` of the kept choice |
| A call the API refuses for good (`409 COOKIE_CONSENT_DISABLED`, `400`) is not sent again; the settings are read anew | `record` |
| While the API cannot be asked at all, a kept choice that has not expired is behaved by; no banner is shown | `allowedKinds(null, …)`, `mustAsk(null, …)` |
| "Decline" keeps everything the shop needs: the session, the cart, the checkout and the cookie choice itself | Nothing of those reads the choice |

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
| Guest checkout | `POST /v1/store/guest/checkout/sessions`, the call that starts the checkout from the cart, carries `cartKey`, so the record follows the order; the key is dropped with the cart once the order is paid (the page after the payment, [checkout](checkout.md#the-page-after-the-payment)). The key is not part of the fingerprint of the idempotency key |

The key is sent with the merge, the start of a guest's checkout and (since 2026-12-27) the preview of a visitor's cart only while analytics are allowed at that moment (`cartKeyToShare` in `src/features/cart/cart-key-share.ts`).

## What the shop says of the visit

Since 2026-12-27 (points 5 to 8 of section 6 of the backend's `shopping-carts.md`). The API reads the kind of device, system and browser from the request and the language from `?locale=`; the shop sends nothing for those: no user agent, no screen size. What the shop adds are a few silent calls. A customer sees nothing of them.

### Where the visit came from: only with a yes to analytics

`VisitSourceKeeper` (`src/features/cart/cart-visit.tsx`) stands beside `CartTracker` in `Providers` and draws nothing. The entry is `rf.visit.v1` in `sessionStorage` (`src/lib/cart/visit-source.ts`), so it ends with the browser tab.

| Case | What happens |
| --- | --- |
| The first page of a visit, and "Analytics" is allowed | One entry is kept: `referrer`, the **origin** of `document.referrer` (`https://www.google.de`), or an empty text when there is none, when it is the shop itself or when it has no origin (an app); and `utmSource`, `utmMedium`, `utmCampaign`, the `utm_source`, `utm_medium`, `utm_campaign` of the address, each when present and cut at 200 characters |
| A later page of the visit | Nothing: the first values stay |
| Not decided, refused, or the banner is switched off | **Nothing is kept**, and no `referrer` and no `utm…` is sent |
| The yes is given later in the visit | The entry begins then, with the page that is open |
| The yes is taken back | The entry is deleted at once |
| Storage is blocked | No entry, and nothing is sent of the source |

Never kept and never sent: the full address of the page the visitor came from, a search term, a click id (`gclid`, `fbclid` and the like), or any other part of the address. What is read back from storage is checked: a `referrer` that is more than an origin is no entry.

### The calls

| Who and when | Call | Sends |
| --- | --- | --- |
| A visitor, with every cart that is sent (see above) | `POST /v1/store/cart/track` | `visit: { referrer, utmSource?, utmMedium?, utmCampaign? }` beside `cartKey`, `consentId` and `items`, whenever the entry exists. The API keeps the first source it is told |
| A visitor, with every pricing of the cart, while analytics are allowed and the browser holds a key | `POST /v1/store/cart/preview` | `cartKey` beside what it sent before. The answer is the same |
| A signed-in customer, once per visit, after the answer of the first cart call that put a product in (a quantity above 0, or the hand-over of the visitor's cart at a sign-in) | `POST /v1/store/cart/visit` | `{ referrer, utmSource?, utmMedium?, utmCampaign?, consentId }`, only when the entry exists and the API has given a `consentId`. That it was said is noted in the entry (`told`) |

- **Fire and forget.** Every one of these calls starts after the page did its work (in an effect, or after the cart's answer is on the screen), is awaited by nothing, shows no message and is not sent again. A failure, `{ "tracked": false }` and `{ "recorded": false }` are swallowed. No call stands between the customer and the payment.
- **The step "checkout"** is not said by the shop any more. From 2026-12-27 the checkout page said once per opening that it was opened (`visit.step: "checkout"` with the unchanged cart for a visitor who allows analytics, `{ step: "checkout" }` for a customer; `useCheckoutOpened`). That page and those calls went on 2026-12-28: the start of the checkout (`POST /v1/store/checkout/sessions`, `POST /v1/store/guest/checkout/sessions`) records the step in the API, and a visitor's call carries `cartKey` only while analytics are allowed ([checkout](checkout.md#the-start-call)).

## Data and API

| Call | When | Answer used |
| --- | --- | --- |
| `GET /v1/store/cookie-consent` | On the server with every page (kept 300 seconds, tag `consent`), and again in the browser at every page load. The browser's call names the language of the page as `Accept-Language` and not as `?locale=` (since 2027-01-02): the route lists `consentId` alone, and the website's API answered `400` to the field, on every page a browser loaded. The banner was not harmed by it (the server's call sends no language and was answered), the settings were merely not read a second time | `enabled`, `version`, `renewAfterDays`, `categories[]` (`id`, `required`, `title`, `description`). The `consent` of the answer is not used: the shop compares `version` and `expiresAt` itself, as section 4 of the backend's document allows |
| `POST /v1/store/cookie-consent` | With every button | `consent`: `consentId`, `version`, `choices`, `expiresAt` |
| `POST /v1/store/cart/track` | See above; since 2026-12-27 with `visit` | Ignored |
| `POST /v1/store/cart/visit` | A signed-in customer: once after the first product of the visit | Ignored |
| `POST /v1/store/cart/preview` | As before; since 2026-12-27 with `cartKey` while analytics are allowed | The bill, unchanged |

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
- **The texts of the cookie page and the privacy policy** are the owner's, published in the admin panel: since 2027-01-01 the cookie page is the API's cookie policy (type `cookies`) and no file of the shop, so what it says about optional storage and the record of carts is kept in the panel ([legal pages](legal-pages.md#the-cookie-page-and-the-cookie-banner)).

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
| `src/features/cart/cart-key-share.ts` | `cartKeyToShare`: the key for the merge, the preview and the start of a guest's checkout |
| `mocks/cookie-consent.ts` | The mock's side: the settings, the decisions, the recorded carts, and the switches of `POST /__mock/cookie-consent` |

# Authentication

Creating an account, signing in, choosing a new password and signing out. A visitor needs none of it to browse or to order as a guest; an account keeps the cart, the addresses, the orders and the invoices in one place. Sign-up asks for a name, an email address and a password and is confirmed by a six-digit code sent to the address. There is no social sign-in and no sign-in by emailed code.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | 2026-10-18 (email and password); the emailed code of the sign-up 2026-11-01; the referral code field 2026-11-02; the pages in two halves, the form and a cover, 2026-11-30 |
| **Pages** | `/en/sign-in` · `/de/anmelden`, `/en/sign-up` · `/de/registrieren`, `/en/forgot-password` · `/de/passwort-vergessen`, `/en/reset-password?token=…` · `/de/reset-password?token=…` |
| **Code** | `src/components/auth`, `src/features/auth`, `src/features/session`, `src/components/ui/code-field.tsx`, `src/components/account/sign-out.tsx`, `src/lib/navigation/return-to.ts` |
| **API** | [Authentication](../api/endpoints.md#authentication) |
| **State** | The session in httpOnly cookies set by the API; `localStorage` `rf.session.v1` (the hint that this browser signed in before); the TanStack Query entry `["session"]`; `returnTo`, `email`, `ref` and `token` in the address bar |
| **Texts** | `auth`, `errors`, `common`, `nav` (the two lines of the cover), `profile` and `account` (sign-out) |
| **Tests** | `e2e/checkout.spec.ts` ("signing in and the password": sign-in, sign-up, password reset, return addresses; the file was rewritten on 2026-12-28 for the checkout on Stripe's page and not run since), `e2e/referral.spec.ts`, `e2e/account.spec.ts`, `src/features/auth/validation.test.ts`, `src/lib/navigation/return-to.test.ts`, `mocks/signup.test.ts` |
| **Backend reference** | [reference/backend/customer-auth.md](../reference/backend/customer-auth.md), [reference/backend/customer-accounts.md](../reference/backend/customer-accounts.md) (section 1) |

How the session works (cookies, the silent refresh, the hint, what is cleared when a session ends) is in [architecture/authentication-and-security.md](../architecture/authentication-and-security.md). The rules of the fields are in [business-logic/forms-and-validation.md](../business-logic/forms-and-validation.md).

## What the customer sees

The four pages share one frame, `AuthPage` in `src/components/auth/auth-page.tsx`. None of them is indexed.

### The frame

One slab of frosted glass, at most 65.625 rem (1050 px) wide, in two halves from `lg`.

| Half | Content |
| --- | --- |
| The page | Its title (the `h1`), one line of introduction, and the form |
| The cover | A green panel (`AuthCover` in `src/components/auth/auth-cover.tsx`): the logo on a white plate, a title, a line, two lines on what an account is for, and the link to the other page |

| Page | The form | The cover | The cover says | Its link |
| --- | --- | --- | --- | --- |
| Sign-in, forgot password, new password (`side="in"`) | Left | Right | "New to Radhe?", "Create an account in a minute: your name, your email address and a password.", "Your orders and invoices in one place", "Your addresses ready at checkout" | "Create an account", to the sign-up |
| Sign-up, with its code step (`side="up"`) | Right | Left | "Already with us?", "Sign in to see your orders, your addresses and your wishlist.", "Your orders and invoices in one place", "Your wishlists on every device" | "Sign in", to the sign-in |

The link on the cover is the way from signing in to creating an account and back: the forms end without a link to the other page (the sign-up offers "Sign in" only at an address that has an account already). Between the sign-in and the sign-up the link keeps `returnTo`. On the way from a page of one side to a page of the other the cover slides across to its half ([Behaviour](#behaviour)).

Below `lg` the form stands above the cover, which is a short card there: its title, its line and its link, without the logo and the two lines.

### Sign in

"Sign in" with "Welcome back. Sign in with your email address and your password."; with `returnTo=/cart` (the cart's "Sign in" on the way to the payment page; `returnTo=/checkout` of an older link counts as the cart) the introduction reads "Sign in to pay for your order. Your cart comes with you." The form holds "Email address", "Password" (with a button that shows or hides the characters), the button "Sign in" and, under it, "Forgot password?".

`?email=` fills the address in. Nothing in the shop sends it since the checkout page went (2026-12-28): the guest checkout of that page sent it when the address turned out to have an account. A value without `@` or longer than 254 characters is ignored.

### Create an account

"Create your account" with "Your name, your email address and a password: that is all. We send a code to your address to confirm it, then you can order."; with `returnTo=/cart`, "Create your account to pay for your order. Your cart comes with you." The form's half has three states, kept in `SignUpForm` (`src/components/auth/sign-up-form.tsx`).

| State | Content |
| --- | --- |
| The form | "First name" and "Last name", "Email address", "Password" with the hint "At least 8 characters. Spaces are fine.", directly under it the box for marketing emails (`MarketingConsentBox`, `id="sign-up-news"`: beside it the sentence `marketingConsent.text` of the settings, exactly as the API sends it; never ticked by default, never required, left out while the settings carry no sentence. **No heading above it (owner, 2026-12-28):** the API's heading "Marketing emails" · „Marketing-E-Mails“ stood here for some hours of that day and was removed at the owner's word; the profile keeps it, the cart lost it on 2026-12-30), the referral code, the notice of account creation and the button "Create account". **The notice (owner, 2026-12-28)** stands directly above the button, as small quiet text and not as a box: "By creating an account, you agree to our Terms of Service and acknowledge our Privacy Policy." · „Mit der Erstellung eines Kontos stimmen Sie unseren Allgemeinen Geschäftsbedingungen zu und nehmen unsere Datenschutzerklärung zur Kenntnis.“, word for word, with links to `/legal/terms` and `/legal/privacy` (`auth.accountNotice`). Nothing is ticked and nothing is sent for it. It replaces the line "How we handle your data is explained in our privacy policy." that stood there until that day. The terms of an order are accepted on Stripe's payment page ([checkout](checkout.md)) |
| The code | "We sent a 6-digit code to anna@example.com. It is valid for 15 minutes." (address and minutes from the API's answer), the field "Code" as six boxes with "The six digits from the email." under it, the button "Confirm", "Resend code" and "Start again" |
| Done | Only when there is something to say: the note "Your account is ready." with "You received 100 coins. Redeem them in your cart." and, when a referral code was sent, "Your invitation counted. Thank you!" or the reason it did not count; then "Continue" |

"Resend code" is disabled and reads "Resend code (42 s)" until the seconds the API named (`resendAfterSeconds`) have passed since the last email; a resend shows "We have sent a new code." and starts the countdown again. "Start again" goes back to the form with its values kept. A sign-up whose code expired or whose attempts are used up goes back to the form with "This code has expired or was used up. Please start again."

The referral code is a link "Have a referral code?" that opens the field "Referral code (optional)"; with a code from an invitation link the field is there from the start, filled in. How the code is remembered, looked up and answered is in [referrals.md](referrals.md).

### Forgot password

"Forgot your password?" with "Enter your email address and we send you a link to choose a new password.", one field, "Send link" and "Back to sign in". Afterwards the form's half shows "Check your inbox" with "If an account exists for this address, we have sent an email with a link. The link is valid for 60 minutes.", "Send again" (which adds "We have sent the email again.") and "Back to sign in". The page reads the same for every address. A signed-in customer may use it too: the account has no page to change a password, and the profile links here.

### Choose a new password

The page behind the link of the email, `/reset-password?token=…`. The address is the same in both languages; the proxy (`src/proxy.ts`) adds the language and keeps the query. The page sends no referrer, never looks at the session and never redirects: a customer may reset the password while signed in elsewhere.

| State | Content |
| --- | --- |
| With a token | "Afterwards you are signed out on every device and sign in with the new password.", "New password", "Repeat the new password", "Save password" |
| Saved | "Your password has been changed" with "Please sign in with your new password." and the button "Sign in" |
| No token, or the API refuses it | "This link is no longer valid" with "A link works once and for 60 minutes, and a newer link replaces it. Request a new one and use the latest email." and "Request a new link" |

### Signing out

A customer signs out in three places:

| Place | Control |
| --- | --- |
| The account's panel of the header | "Sign out" ([Header, navigation and footer](header-navigation-footer.md#the-accounts-panel)) |
| The navigation of the account, on every page of it | "Sign out", its last entry ([Account](account.md#the-frame-and-its-navigation)) |
| The "Sign-in" panel of the profile | "Sign out", and beside it "Sign out on all devices" with "Ends every session of your account, also on other phones and computers." (`SignOutButton` in `src/components/account/sign-out.tsx`) |

All of them use `useSignOut` in `src/features/session/sign-out.ts`: the API ends the session (on this device, or on all), the hint of the browser is removed, and the home page is loaded afresh in the current language. A failure shows under the control and the customer stays signed in.

### A signed-out visitor on an account page

`AccountShell` (`src/components/account/account-shell.tsx`) asks the API who is there, whatever the hint says. While it asks, the visitor sees the navigation of the account and grey placeholders in place of the page. When the API says "not signed in", the sign-in page follows, with `returnTo` set to the page they asked for. When the API gives no answer (network, server), the page says "We could not load this page." with "Try again", and nobody is sent to the sign-in.

## Rules

### Where a customer lands afterwards

`returnTo` travels in the address, so anyone can write anything into it. `parseReturnTo` in `src/lib/navigation/return-to.ts` accepts only the shop's own list and falls back to `/account`.

| `returnTo` | Accepted |
| --- | --- |
| `/`, `/cart`, `/wishlist`, `/account` and its pages `orders`, `invoices`, `addresses`, `profile`, `referrals`, `reviews`, `reports`, `coins`, `notifications` | Yes |
| `/account/orders/RF-1084` (`RF-` and 1 to 10 digits, any case; made upper case) | Yes |
| `/checkout` (a link from before 2026-12-28, when the shop had a checkout page) | As `/cart` |
| Anything else, also an address of another site | No: `/account` |

| Case | Where the customer lands |
| --- | --- |
| Sign-in succeeds | The accepted `returnTo` |
| A visitor follows "Sign in" or "Create an account" of the header's account panel | The links carry no `returnTo`, so `/account` follows the sign-in or the sign-up |
| A visitor follows the link of the cover from the sign-in to the sign-up, or back | The link carries the `returnTo` of the page it stands on; none when that is `/account`. From the forgot and the reset page the cover leads to the sign-up without one |
| The code of the sign-up is right | `returnTo`; with welcome coins or a referral code sent, the "Done" note first |
| A signed-in customer opens the sign-in or the sign-up page | `returnTo`, at once |
| A visitor opens an account page | Sign-in with `returnTo` of that page. The return and report pages of an order lead back to the order; a single report leads back to `/account` |
| A visitor presses "Sign in" in the cart, on the way to the payment page | Sign-in with `returnTo=/cart`; the cart of the browser is handed to the account, and the customer goes on from the cart ([checkout](checkout.md#in-the-cart)) |
| Password saved on the reset page | "Sign in" leads to the sign-in page without a `returnTo` |
| Signed out, or the account deleted | The home page, loaded in full |

The cart and the wishlist of the visit are handed to the account by their own providers once the session exists ([cart.md](cart.md), [wishlist.md](wishlist.md)).

The API decides whether an address has an account, whether a password is right or too easy to guess, whether an account is blocked, how long a code and a link are valid, how many attempts a code has and how often an email is sent ([customer-auth.md](../reference/backend/customer-auth.md)). The sign-in and the forgot page never say whether an address has an account: the API answers alike, and the shop shows one message.

### Every error text

Under a field:

| Page | Case | Text |
| --- | --- | --- |
| All | Not an email address | "Please enter a valid email address." |
| Sign-in | No password | "Please enter your password." |
| Sign-up, reset | Password empty, under 8, over 128 characters | "Please enter your password." · "Please use at least 8 characters." · "Please use at most 128 characters." |
| Sign-up, reset | `PASSWORD_TOO_WEAK` | "This password is too easy to guess. Please choose another one." |
| Sign-up | A name empty or over 80 characters | "Please fill in this field." · "Please use at most 80 characters." |
| Sign-up | `CUSTOMER_EMAIL_TAKEN` | "An account with this email address already exists." with the links "Sign in" and "Forgot password?" |
| Sign-up | The referral code has the wrong shape | "A referral code has 6 to 12 letters or digits." |
| Sign-up | The referral code is not known | "This referral code is not known. Please check it or leave the field empty." |
| Sign-up, reset | The API names a field without a code of its own | "Please check this field." |
| Code | Not six digits | "Please enter the six digits." |
| Code | `SIGNUP_CODE_INVALID` | "Wrong code. 4 attempts left." (the count from the API) |
| Reset | The repetition differs | "The passwords do not match." |

In the form:

| Case | Text |
| --- | --- |
| Sign-in: wrong password or unknown address (`CUSTOMER_CREDENTIALS_INVALID`) | "The email address or the password is incorrect." The address stays; the password is emptied and focused |
| Sign-in: `CUSTOMER_BLOCKED` | "This account is blocked. Please contact Radhe." |
| Any: `RATE_LIMITED` | "That was a lot of requests in a short time. Please wait a moment and try again." |
| Any: no network | "We could not reach the shop. Check your internet connection and try again." |
| Sign-up: `SIGNUP_NOT_FOUND` | "This code has expired or was used up. Please start again." |
| Done: `unknown_code` | "The referral code K7Q3XM9P is not known, so it was not applied. Your account works all the same." |
| Done: `own_code` | "You cannot use your own referral code, so it was not applied." |
| Done: `already_customer` | "You have ordered from us before, so the referral code K7Q3XM9P does not apply." |
| Done: `already_referred` | "You were invited before, so the referral code K7Q3XM9P was not applied." |
| Done: no reason given | "The referral code K7Q3XM9P could not be applied. Your account works all the same." |

Every other error is the sentence of its code from the `errors` texts, shown by `ErrorAlert` ([api/error-handling.md](../api/error-handling.md)).

## Data and API

```
sign-up     GET  /v1/store/referral-codes/{code}      (only with a referral code)
            POST /v1/store/auth/signup                -> 202 { email, validMinutes, resendAfterSeconds }
            POST /v1/store/auth/signup/resend         (on "Resend code")
            POST /v1/store/auth/signup/verify         -> 201 customer, referral, rewards.welcomeCoins + cookies
sign-in     POST /v1/store/auth/login                 -> customer + cookies
forgot      POST /v1/store/auth/password/forgot       -> 204 for every address
reset       POST /v1/store/auth/password/reset        -> 204; every session of the customer ends
sign-out    POST /v1/store/auth/logout | /logout-all  -> then a full load of the home page
who is it   GET  /v1/store/me                         -> cached as ["session"] for five minutes
```

- The sign-up sends `firstName`, `lastName`, `email` (trimmed, lower case), `password`, `locale` and, when given, `referralCode`; with the box for marketing emails ticked also `marketingOptIn: true` (since 2026-12-27; the notice of account creation sends nothing). The account then starts with the news on and no extra email follows: the code proved the address ([where the yes to news is given](email-unsubscribe.md#where-the-yes-to-news-is-given)). The reset sends the token in the body and nowhere else.
- An answer of the sign-up that already carries `customer` (an API without the code step) signs in at once.
- After a sign-in `signedIn` in `src/features/session/session.ts` stores the customer under `["session"]` and sets the hint. `GET /v1/store/me` is asked only with the hint, or on pages that need an account (`useSession({ force: true })`); the rest is in [authentication-and-security.md](../architecture/authentication-and-security.md).

## Behaviour

- **Layout.** From `lg` the two halves stand side by side in a slab at least 38.75 rem (620 px) high; below `lg` the form stands above the cover. The fields carry a small icon at their start (an envelope, a lock, a person, a gift for the referral code) that turns leaf while the field has the focus and is hidden from screen readers.
- **The cover's slide.** `AuthCover` keeps, in the memory of the page, which side was left last and when. A page of the other side that opens within 1.5 seconds lets its cover come over from the half it lay on before, in 720 ms. Nothing slides on a first visit or after a reload, below `lg`, or for a customer who asked for less motion. The form arrives with a short rise (`animate-rise`); see [motion](../design-system/motion.md).
- **The code.** `CodeField` (`src/components/ui/code-field.tsx`) is one input drawn as six boxes: a customer types or pastes the digits, a phone offers the code from its message (`autocomplete="one-time-code"`, the numeric keyboard), and a screen reader hears one field named "Code". Anything but a digit is dropped, and six are kept at most. The box that takes the next digit carries the focus mark and a blinking caret; a code that is refused (too short, or wrong) turns the boxes red and shakes the row once ([components](../design-system/components.md#codefield)).
- **Focus.** After a refused sign-in the focus is in the empty password field, after a wrong code in the emptied code field, after a refused referral code in that field. The link on the cover has a white focus outline, since the leaf one would not show on green. In the page the form always comes before the cover: on the sign-up page, where the cover stands on the left from `lg`, the Tab key and a screen reader still reach the form first.
- **`autocomplete`.** `email`, `given-name`, `family-name`, `current-password` on the sign-in, `new-password` on the sign-up and the reset, `one-time-code` on the code.
- **The show-password button** is a toggle (`aria-pressed`) labelled "Show password" or "Hide password".

## Not built

- Sign-in with Google, Apple or any other provider; sign-in by an emailed code or link; passkeys; two-factor sign-in.
- A page to change the password while signed in, and changing the email address of an account.
- "Remember me" and a list of the devices that are signed in.
- A `returnTo` on the forgot and reset pages.
- A meter for the strength of a password: the form checks its length, and whether it is too easy to guess is the API's judgement (`PASSWORD_TOO_WEAK`).
- A "done" state after signing in: the customer is sent on at once. Only the sign-up has a note, and only when there is something to say.

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/sign-in/page.tsx`, `src/app/[locale]/(shop)/sign-up/page.tsx` | The two pages; they read `returnTo`, `email` and `ref` |
| `src/app/[locale]/(shop)/forgot-password/page.tsx`, `src/app/[locale]/(shop)/reset-password/page.tsx` | The two password pages; the second reads `token` |
| `src/components/auth/auth-page.tsx` | `AuthPage`: the shared frame, a server component: the two halves, the texts of the cover and its link (`side`, `switchHref`) |
| `src/components/auth/auth-cover.tsx` | `AuthCover`: the cover, and its slide from one half to the other |
| `src/components/auth/auth-link.ts` | `authLink`: the look of a link inside the forms |
| `src/components/auth/sign-in-form.tsx` | The sign-in form |
| `src/components/auth/sign-up-form.tsx` | The sign-up form, the code step, the referral lookup, the "Done" note |
| `src/components/ui/code-field.tsx` | `CodeField`: the six boxes of the emailed code |
| `src/components/auth/forgot-password-form.tsx` | The address, and the confirmation that reads the same for everyone |
| `src/components/auth/reset-password-form.tsx` | The password twice, the saved and the invalid state |
| `src/components/account/sign-out.tsx` | `SignOutButton`: the two sign-out buttons of the profile |
| `src/components/account/account-shell.tsx` | The guard of the account pages, and "Sign out" in their navigation |
| `src/features/session/sign-out.ts` | `useSignOut`: signing out, on this device or on all |
| `src/features/auth/validation.ts` | The checks of email, password and names |
| `src/features/session/session.ts` | `useSession`, `useSessionActions`, the hint, clearing the cache |
| `src/lib/navigation/return-to.ts` | The accepted return addresses |

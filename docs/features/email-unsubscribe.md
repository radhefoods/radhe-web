# Email unsubscribe

The page behind the unsubscribe link of a news email. One tap switches off the news about products and offers for the customer the link belongs to, or for an address that signed up without an account, without a sign-in. Emails about the customer's own orders are not affected. Since 2026-12-27 this document also holds the page behind the link that confirms a newsletter sign-up, and it names every place where the shop asks for or shows the yes to news by email.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | 2026-10 |
| **Pages** | `/en/unsubscribe/[token]` · `/de/unsubscribe/[token]`; `/en/newsletter/confirm` · `/de/newsletter/confirm` |
| **Code** | `src/app/[locale]/(plain)`, `src/components/public`, `src/proxy.ts` |
| **API** | [Newsletter and unsubscribe](../api/endpoints.md#newsletter-and-unsubscribe) |
| **State** | The token in the address. Nothing is stored in the browser |
| **Texts** | `unsubscribe`, `newsletterConfirm`, `newsletter`; the label of the box for news is `marketingConsent.text` of the API's settings; the error sentences of `errors` |
| **Tests** | `e2e/public.spec.ts` ("the unsubscribe link of an email"), `e2e/newsletter.spec.ts`, `mocks/public-links.test.ts`, `mocks/newsletter.test.ts`, `mocks/signup.test.ts` ("the box for news at the sign-up"), `src/features/newsletter/sign-up.test.ts`, `src/features/newsletter/marketing-consent.test.ts` |
| **Backend reference** | Sections 4 and 29 of [reference/backend/store-api.md](../reference/backend/store-api.md) |

## What the customer sees

The emails are written and sent by the API. Their link is `/unsubscribe/<token>` on the address of the shop, without a language.

The page stands in its own frame, the `(plain)` layout (`src/app/[locale]/(plain)/layout.tsx`): a header with nothing but the logo, which leads to the home page, and the page. No navigation, no search, no cart, no language switch and no footer. The cookie banner of the shop still appears on a first visit.

| State | What shows |
| --- | --- |
| The page opens | The heading "Unsubscribe from news", the text "After this you get no more news about products and offers from Radhe. Emails about your own orders keep coming." and the button "Unsubscribe" |
| The call is on its way | The button shows that it is busy |
| Done | The green message "You are unsubscribed": "anna@example.com gets no more news from us. Emails about your own orders keep coming." Under it "Changed your mind? You can switch news on again in your profile." and the button "To my profile" |
| The link is not valid | The message "This link is not valid": "Please use the link from our latest email, or switch news off in your profile." and the button "To my profile" |
| Any other failure (no connection, too many requests, the API is away) | The error in the customer's language above the button; the button stays, so the tap can be repeated |

"To my profile" leads to the profile of the account, which asks for a sign-in when nobody is signed in.

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| Whom the token stands for and whether it is valid | A tampered or unknown token answers `404 CUSTOMER_NOT_FOUND` | The API |
| What is switched off | News about products and offers only (`marketingOptIn: false`) | The API |
| When the call is made | Only on the tap of "Unsubscribe", never when the page opens: mail programs and security scanners open the links of an email on their own | `UnsubscribeView` in `src/components/public/unsubscribe-view.tsx` |
| The language of the page | The link carries none: the proxy sends it to the language the visitor chose before, then the browser's, then English, and keeps the token | `src/proxy.ts` |
| The dot in the token | A customer's token has the form `<id>.<signature>`; the token of an address without an account begins with `n.` and can be about 400 characters long. The page checks neither shape nor length. The proxy leaves addresses with a dot alone as files, so `/unsubscribe/:token*` is named in its matcher | `src/proxy.ts` |
| The token on its way to the API | Passed through exactly as it came, encoded as one path segment | `src/lib/api/store-api.ts` |
| Search engines and referrers | `noindex, nofollow`, `referrer: no-referrer`, and `robots.txt` closes `/unsubscribe/`: the address carries a personal token | The page, `src/app/robots.ts` |
| A second tap on the same link | Answers the same result; nothing changes | The API |
| A link in an email to an address without an account | The API answers it like a customer's (`{ email, marketingOptIn: false }`), so the page is the same; a link of an old email keeps working after the address got an account, and then switches the news of that account off | The API |

## Data and API

```
email link  /unsubscribe/<token>
   → proxy  /en/unsubscribe/<token>            (or /de/…)
   → tap    POST /v1/unsubscribe/{token}       (browser, no session needed)
   → 200    { "email": "anna@example.com", "marketingOptIn": false }  → "You are unsubscribed"
   → 404    CUSTOMER_NOT_FOUND                                        → "This link is not valid"
   → other  the sentence of the error code, the button stays
```

The call is made by the browser (`api.unsubscribe` of `src/lib/api/browser.ts`); the server renders the frame and the heading only. Nothing is cached. The page does not read or change the session. Errors are shown by `ErrorAlert`; see [Error handling](../api/error-handling.md).

The texts of the page travel to the browser with this area only (`emailLinks` in `src/i18n/client-messages.ts`).

## The page of the confirmation link

Since 2026-12-26 the API subscribes nobody who is not signed in to the account of the address: it sends an email with a link, and the yes counts when the link is used (double opt-in). The link is `/newsletter/confirm?token=…` on the address of the shop, without a language; the page (`src/app/[locale]/(plain)/newsletter/confirm/page.tsx`, `NewsletterConfirmView`) stands in the plain frame, says `noindex` and sends no referrer, and `robots.txt` closes `/newsletter/` to crawlers.

| State | What shows |
| --- | --- |
| The page opens | "Confirm your newsletter subscription", the text "Please confirm that you want to get news and offers from Radhe by email. Without this confirmation we send you nothing." and the button "Confirm subscription" · "Anmeldung bestätigen". **Nothing is called**: programs that check the links of an email open them, and opening must not subscribe |
| The button is pressed | `POST /v1/store/newsletter/confirm` with the token; the button is busy |
| `200` | The green message "Thank you." with "gi\*\*\*@example.com is subscribed to our news." (the API hides most of the address). The message takes the focus and is announced |
| `404 NEWSLETTER_TOKEN_INVALID`, a token cut short (`400`), or no token in the address | "This link is not valid any more." with "Please sign up again." and the link "To the homepage" |
| Any other failure | The error's sentence above the button; the button stays, so the tap can be repeated |

Using the link twice says the same. A request waits seven days and is deleted by a no (the unsubscribe link) or when the address gets an account.

## Where the yes to news is given

One box, three places, and the footer. The label of the box is the admin's sentence, `marketingConsent.text` of `GET /v1/store/settings` in the language of the page ("Send me news and offers from Radhe Foods by email. I can unsubscribe at any time." on 2026-12-27); the shop writes no words of its own for it, and shows no box where the settings carry none. `MarketingConsentBox` (`src/components/ui/marketing-consent-box.tsx`) is a real `<input type="checkbox">` with its `<label>`, never ticked by default and never required, apart from the acknowledgement of the terms, the privacy notice and the cookie banner.

| Where | What | Call |
| --- | --- | --- |
| Create your account, under the password field and above the button | Ticked: `marketingOptIn: true` goes with the sign-up; the account starts with the news on, and no extra email follows (the code of the sign-up proved the address) | `POST /v1/store/auth/signup` |
| Checkout, under the acknowledgement of the terms and above "Buy now", for customers and guests | Ticked: `marketingOptIn: true` goes with the order. Hidden for a signed-in customer whose news are on already, and while `newsletter.enabled` is `false`. The order goes through either way; the box is no part of the idempotency key. A guest's yes waits for the link of an email: the guest order page then says "We sent you an email to confirm your newsletter subscription." (`newsletter.confirmationRequired` of the answer, remembered for the order in the tab) | `POST /v1/store/checkout`, `POST /v1/store/guest/checkout` |
| Profile of the account | The same box with the same words shows `communication.marketingOptIn` of `GET /v1/store/me` and writes it the moment it is toggled. It is the one truth: a yes from the footer, the sign-up or the checkout and a no from an unsubscribe link show here after a reload. Switching off asks nothing | `PATCH /v1/store/me/communication` |
| The band of the footer | A visitor: "Almost done. We sent you an email: please confirm your address with the link in it." Signed in with the address of the account: "You are subscribed." · "You are already subscribed." ([footer](header-navigation-footer.md#footer)) | `POST /v1/store/newsletter`; `POST /v1/store/me/newsletter` |

## Other email choices in the shop

| Where | What | Call |
| --- | --- | --- |
| Profile of the account (`/en/account/profile` · `/de/konto/profil`), section "Subscribe to Radhe emails" · "Radhe E-Mails abonnieren" | The box for news, see above. While the settings carry no sentence for it, the owner's own of 2026-12-25 stands there ("I would like to explore South Asian flavours, enjoy exclusive offers, and discover inspiring recipes." with "You can unsubscribe anytime, but we think you'll love staying with us!") ([account](account.md#profile)) | `PATCH /v1/store/me/communication` |
| Profile, "Your details" | "Language of our emails": English or German, saved with the details | `PATCH /v1/store/me` |
| Profile, "WhatsApp" (only with `NEXT_PUBLIC_FEATURE_WHATSAPP=true`) | A WhatsApp number and the consent to be told when an order is on its way | `PATCH /v1/store/me/communication` |
| The band "Subscribe to Radhe emails" at the head of the footer, on every page of the shop, unless the API has switched sign-ups off | A field for an email address with the button "Subscribe" inside it (an arrow), see above ([footer](header-navigation-footer.md#footer)) | `POST /v1/store/newsletter`; `POST /v1/store/me/newsletter` for a signed-in customer who types the address of the account |

The news box of the profile is off or on as the API stores it. See [Account](account.md).

## Behaviour

- The page is one column of `max-w-xl` and works the same on every screen.
- The result replaces the text and the button; the messages are the shared `Alert` and `ErrorAlert`.

## Not built

Confirmed by a search of `src` for "newsletter", "marketing", "unsubscribe" and "optIn":

- A newsletter field on the home page: the field of the footer is the one place for an address.
- A text of its own for an address without an account: after the tap the page offers "To my profile" to everyone, because the API answers both kinds of link the same. Such a visitor subscribes again in the footer.
- Sending the confirmation email again from the page, and a page that says which addresses wait: the visitor signs up again in the footer.
- A page to subscribe again from an email, a list of topics to choose from, or a frequency setting: the profile has the one switch.
- Unsubscribing from the emails about orders: the API always sends them.
- An address of the shop that unsubscribes without the page (a one-click unsubscribe a mail program could call): the only route handler of the shop is the health route (`src/app/api/health/route.ts`), and the page always asks for the tap.

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(plain)/newsletter/confirm/page.tsx`, `src/components/public/newsletter-confirm-view.tsx` | The page of the confirmation link and its button |
| `src/components/ui/marketing-consent-box.tsx` | `MarketingConsentBox`: the one box for news |
| `src/features/newsletter/marketing-consent.ts` | `marketingConsentText` (the admin's sentence in the page's language, or none), and what the guest order page remembers of a checkout |
| `src/components/ui/announced.tsx` | `Announced`: a result that takes the focus, around its `role="status"` message |
| `src/app/[locale]/(plain)/layout.tsx` | The frame with the logo only; sends the texts of the email links to the browser. The two link pages of ["Notify me"](back-in-stock.md) stand in the same frame |
| `src/app/[locale]/(plain)/unsubscribe/[token]/page.tsx` | The heading and the metadata that keep the page out of search engines |
| `src/app/[locale]/(plain)/error.tsx` | The error page of this frame |
| `src/components/public/unsubscribe-view.tsx` | The button, the call and the three results |
| `src/proxy.ts` | Sends the link of the email to a language, the dot in the token included |
| `src/app/robots.ts` | Closes the address to search engines |
| `src/components/account/profile-view.tsx` | The news switch, the language of the emails and the WhatsApp consent in the account |

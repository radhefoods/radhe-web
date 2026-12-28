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
| **Tests** | `e2e/public.spec.ts` ("the unsubscribe link of an email"), `e2e/newsletter.spec.ts`, `mocks/public-links.test.ts`, `mocks/newsletter.test.ts`, `mocks/signup.test.ts` ("the box for news at the sign-up"), `mocks/cart-recovery.test.ts` (the words in version 2, the yes of before), `src/features/newsletter/sign-up.test.ts`, `src/features/newsletter/marketing-consent.test.ts`, `src/components/account/profile-view.test.tsx`, `src/components/shell/newsletter-band.test.tsx` |
| **Backend reference** | Sections 2, 4, 29 and 35 of [reference/backend/store-api.md](../reference/backend/store-api.md) |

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
| The page opens | "Confirm your newsletter subscription", the text "Please confirm that you want to get our emails. Without this confirmation we send you nothing." · "Bitte bestätigen Sie, dass Sie unsere E-Mails erhalten möchten. Ohne diese Bestätigung senden wir Ihnen nichts.", under it, beside a leaf line and under the small label "What you agree to" · "Dem stimmen Sie zu", **the words of the API's box for news** (`marketingConsent.text` of the settings; left out while the settings give none), and the button "Confirm subscription" · "Anmeldung bestätigen". Until 2026-12-27 the text itself said "news and offers": the shop names what the emails are in no sentence of its own any more, so the page cannot fall behind the words the yes is recorded with. **Nothing is called**: programs that check the links of an email open them, and opening must not subscribe |
| The button is pressed | `POST /v1/store/newsletter/confirm` with the token; the button is busy |
| `200` | The green message "Thank you." with "gi\*\*\*@example.com is subscribed to our news." (the API hides most of the address). The message takes the focus and is announced |
| `404 NEWSLETTER_TOKEN_INVALID`, a token cut short (`400`), or no token in the address | "This link is not valid any more." with "Please sign up again." and the link "To the homepage" |
| Any other failure | The error's sentence above the button; the button stays, so the tap can be repeated |

Using the link twice says the same. A request waits seven days and is deleted by a no (the unsubscribe link) or when the address gets an account.

## Where the yes to news is given

One box, three places, and the footer. The words are the admin's sentence, `marketingConsent.text` of `GET /v1/store/settings` in the language of the page. Since 2026-12-27 they are version 2 and name reminders of a cart ([cart](cart.md#the-link-of-a-reminder-email)): "Send me news, offers and reminders of products left in my cart from Radhe Foods by email. I can unsubscribe at any time." · „Ich möchte Neuigkeiten, Angebote und Erinnerungen an Produkte in meinem Warenkorb von Radhe Foods per E-Mail erhalten. Die Abmeldung ist jederzeit möglich.“ **The shop writes no words of its own for the box, in none of its three places** (owner's brief of 2026-12-27: "Remove any copy typed into the website"): where the settings carry none, the boxes are not shown. The footer has no box, and under its field stands the owner's line about leaving, not these words (owner, 2026-12-28; from 2026-12-27 until that day the words stood there). `MarketingConsentBox` (`src/components/ui/marketing-consent-box.tsx`) is a real `<input type="checkbox">` with its `<label>`, never ticked by default and never required, apart from the acknowledgement of the terms, the privacy notice and the cookie banner.

| Where | What | Call |
| --- | --- | --- |
| Create your account, under the password field and above the button | Ticked: `marketingOptIn: true` goes with the sign-up; the account starts with the news on, and no extra email follows (the code of the sign-up proved the address) | `POST /v1/store/auth/signup` |
| The cart, in the summary above the way to the payment page, for customers and visitors (built 2026-12-28, not released; until then on the checkout page, above "Buy now") | Ticked: `marketingOptIn: true` goes with the call that starts the checkout on Stripe's page. Hidden for a signed-in customer whose news are on already, and while `newsletter.enabled` is `false`. The order goes through either way. The tick is kept for the tab with the cart (`rf.cart-extras.v1`) and forgotten once the order is paid. A customer's yes counts from the start call. A guest's yes waits for the link of an email, which the API sends after the payment: the page after the payment remembers the order for the tab when the box was ticked, and the guest order page then says "We sent you an email to confirm your newsletter subscription." ([checkout](checkout.md#the-page-after-the-payment)) | `POST /v1/store/checkout/sessions`, `POST /v1/store/guest/checkout/sessions` |
| Profile of the account | The same box with the same words shows `communication.marketingOptIn` of `GET /v1/store/me` and writes it the moment it is toggled. It is the one truth: a yes from the footer, the sign-up or the cart and a no from an unsubscribe link show here after a reload. Switching off asks nothing. A customer whose yes is one to the words of before is shown the words of today with an unticked box, see [below](#a-yes-of-before) | `PATCH /v1/store/me/communication` |
| The band of the footer | No box: the press of the button is the yes. The small print under the field is the owner's line about leaving and not the words of the box (owner, 2026-12-28): a visitor reads the words in the confirmation email and on the page behind its link, a signed-in customer who subscribes here does not see them. A visitor: "Almost done. We sent you an email: please confirm your address with the link in it." Signed in with the address of the account: "You are subscribed." · "You are already subscribed." ([footer](header-navigation-footer.md#footer)) | `POST /v1/store/newsletter`; `POST /v1/store/me/newsletter` |

### A yes of before

The API says for an account whether its yes names reminders of a cart: `communication.marketingCoversCartReminders` (`GET /v1/store/me` and the answer of the `PATCH`). It is `false` while the news are off, and for a customer who agreed before 2026-12-27, when the words said "news and offers" only. Such a customer keeps getting the news and gets no reminder until they agree to the words of today.

In the profile, while `marketingOptIn` is `true` and `marketingCoversCartReminders` is `false`:

| What shows | What it does |
| --- | --- |
| "You already get our emails. Our emails can now also remind you of products left in your cart. Tick the box if you want these reminders. Without the tick you keep getting our news as before." · "Sie erhalten unsere E-Mails bereits. Unsere E-Mails können Sie jetzt auch an Produkte erinnern, die Sie im Warenkorb gelassen haben. Setzen Sie das Häkchen, wenn Sie diese Erinnerungen möchten. Ohne das Häkchen erhalten Sie unsere Neuigkeiten wie bisher." | Says why the box is there; the box is described by it for a screen reader |
| The box with the words of today, **not ticked** | The tick sends `{ "marketingOptIn": true, "marketingWordingVersion": <version> }`, with the `version` of the same read of the settings the words came from. The answer says `marketingCoversCartReminders: true`: the box stays ticked and is the switch of the account from then on, "Your preferences have been saved." |
| "Unsubscribe from our emails" · "E-Mails abbestellen", a text button | Sends `{ "marketingOptIn": false }`, as unticking the switch does: stopping must not need a yes first |

- **`marketingWordingVersion` is sent by that tick and by nothing else.** Saving the details, the WhatsApp choices, switching the news off and switching them on again send no version: saving the account is no new yes. A new yes from "off" needs none, the API records the words in force.
- **An API that does not say** (`marketingCoversCartReminders` absent, older than 2026-12-27) is not guessed at: the box is the plain switch.
- **Words that changed since the page was made.** The settings are kept for five minutes. If the API answers the tick with `marketingCoversCartReminders: false`, the version sent was not the one in force: the box is unticked again and a line says "The wording has changed in the meantime. Please reload the page and tick the box again."
- **No words, no box.** While the settings give no words, the profile shows "This setting cannot be shown at the moment. Please try again later." in the place of the box, also to a customer whose news are on; the unsubscribe link of every email keeps working.
- An address without an account renews by signing up again in the footer and confirming the link; the page of that link shows the words of today.

## Other email choices in the shop

| Where | What | Call |
| --- | --- | --- |
| Profile of the account (`/en/account/profile` · `/de/konto/profil`), section "Subscribe to Radhe emails" · "Radhe E-Mails abonnieren" | The box for news, see above. The owner's own checkbox sentence of 2026-12-25 ("I would like to explore South Asian flavours, enjoy exclusive offers, and discover inspiring recipes."), which stood there while the settings carried no words, is gone since 2026-12-27 ([account](account.md#profile)) | `PATCH /v1/store/me/communication` |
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
| `src/features/newsletter/marketing-consent.ts` | `marketingConsentText` (the admin's sentence in the page's language, or none), `marketingConsentWords` (the sentence with its version, for the profile), and what the guest order page remembers of a checkout |
| `src/components/ui/announced.tsx` | `Announced`: a result that takes the focus, around its `role="status"` message |
| `src/app/[locale]/(plain)/layout.tsx` | The frame with the logo only; sends the texts of the email links to the browser. The two link pages of ["Notify me"](back-in-stock.md) stand in the same frame |
| `src/app/[locale]/(plain)/unsubscribe/[token]/page.tsx` | The heading and the metadata that keep the page out of search engines |
| `src/app/[locale]/(plain)/error.tsx` | The error page of this frame |
| `src/components/public/unsubscribe-view.tsx` | The button, the call and the three results |
| `src/proxy.ts` | Sends the link of the email to a language, the dot in the token included |
| `src/app/robots.ts` | Closes the address to search engines |
| `src/components/account/profile-view.tsx` | The news switch with the renewal of a yes of before, the language of the emails and the WhatsApp consent in the account |

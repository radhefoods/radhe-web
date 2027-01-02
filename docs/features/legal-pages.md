# Legal pages

The pages of legal text every visitor can reach from the footer: terms, privacy policy, right of withdrawal, imprint (Impressum), the cookie policy, the legal guarantee and the accessibility statement, and the page "Withdraw from a contract". All seven texts are written, versioned and published by Radhe Foods in the admin panel and come from the API. Since 2027-01-01 the shop holds no legal text of its own ([below](#no-legal-text-of-the-shop-since-2027-01-01)): a page without a published text answers "not found". "Withdraw from a contract" is a page of the shop with a form that the API receives. An order links to each text in the version it was placed under. The shipping information and the refund policy were two more pages of the API until 2027-01-01 ([below](#the-two-pages-that-were-removed-on-2027-01-01)).

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | 2026-10 (terms and privacy from the API, three pages from files); six from the API since 2026-11-11; the legal guarantee, the accessibility statement and "Withdraw from a contract" since 2026-12-24; since 2026-12-27 eight from the API, earlier versions by `?version=N`, the withdrawal sent to the API and the page of its status; six from the API since 2027-01-01, when the shipping information and the refund policy were removed; seven from the API since the second change of that day, with the cookie policy, and no text from a file of the shop |
| **Pages** | See the table of addresses below |
| **Code** | `src/app/[locale]/(shop)/legal`, `src/app/[locale]/(shop)/withdraw-from-contract`, `src/components/legal`, `src/features/legal`, `src/lib/legal` |
| **API** | [Settings and legal texts](../api/endpoints.md#settings-and-legal-texts) |
| **State** | None for the pages. The cookie choice is kept in `localStorage` `rf.cookie-consent.v1` ([cookie consent](cookie-consent.md)) |
| **Texts** | `legal`, `withdraw`, `withdrawalStatus`, `cookieConsent`, the legal labels of `footer` |
| **Tests** | `e2e/public.spec.ts` ("help and legal pages", "the cookie banner", "the pages the footer got on 2026-12-24"), `e2e/footer.spec.ts`, `e2e/polish.spec.ts`, `e2e/accessibility.spec.ts`, `src/lib/legal/pages.test.ts`, `src/components/legal/legal-document-page.test.tsx`, `src/lib/seo/sitemap.test.ts`, `mocks/legal.test.ts` |
| **Backend reference** | [reference/backend/legal-pages.md](../reference/backend/legal-pages.md), section 6 of [reference/backend/store-api.md](../reference/backend/store-api.md) |

## The addresses

| Page | Address | Type in the API | Text comes from | Without a published text |
| --- | --- | --- | --- | --- |
| Terms and Conditions | `/en/legal/terms` · `/de/rechtliches/agb` | `terms` | The API | 404 |
| Privacy policy | `/en/legal/privacy` · `/de/rechtliches/datenschutz` | `privacy` | The API | 404 |
| Imprint (Impressum) | `/en/legal/imprint` · `/de/rechtliches/impressum` | `imprint` | The API | 404 (a file of the shop until 2027-01-01) |
| Right of withdrawal | `/en/legal/withdrawal` · `/de/rechtliches/widerruf` | `withdrawal` | The API | 404 (a file of the shop until 2027-01-01) |
| Cookie policy | `/en/legal/cookies` · `/de/rechtliches/cookies` | `cookies` | The API, since 2027-01-01 (always a file of the shop until then) | 404 |
| Legal Guarantee | `/en/legal/guarantee` · `/de/rechtliches/gewaehrleistung` | `guarantee` | The API, since 2026-12-26 | 404 (a file of the shop until 2027-01-01) |
| Accessibility statement | `/en/legal/accessibility` · `/de/rechtliches/barrierefreiheit` | `accessibility` | The API, since 2026-12-26 | 404 (a file of the shop until 2027-01-01) |
| Withdraw from a contract | `/en/withdraw-from-contract` · `/de/vertrag-widerrufen` | – | The page itself (`withdraw` of the texts) | – |

The shop reads seven types of legal text from the API (the legal guarantee and the accessibility statement since 2026-12-26, the cookie policy since 2027-01-01; `shipping` and `refund` were two more until 2027-01-01). The API has the type `cookies` since 2026-12-31 and answers it last in every list. For the legal guarantee and the accessibility statement the API's default addresses are `garantie` and `barrierefreiheit`; the shop keeps its own addresses of 2026-12-24 for them, which the footer has linked since. The addresses of the cookie page are the ones it always had.

The addresses are fixed in `src/i18n/routing.ts` and are the API's default ones. The admin can change an address in the panel; the shop asks the API by type (`LEGAL_HREF` in `src/lib/legal/pages.ts`), so its pages keep answering under the addresses above and do not follow a changed one.

Seven old addresses redirect permanently (`next.config.ts`): `/legal/preorder-terms` and `/en/legal/preorder-terms` to `/en/legal/terms`, `/de/rechtliches/vorbestellbedingungen` to `/de/rechtliches/agb`, and the four of the two pages that were removed on 2027-01-01 (next section).

## The two pages that were removed on 2027-01-01

The shop had pages for the shipping information (`shipping`; `/en/legal/shipping` · `/de/rechtliches/versand`) and the refund policy (`refund`; `/en/legal/refund-policy` · `/de/rechtliches/rueckerstattung`). The owner removed both on 2027-01-01 (store-api.md 40 of the backend): German law asks for neither as a page of its own. Delivery is explained on the page on delivery and payment and in the terms; money is given back under the right of withdrawal, the statutory liability for defects and the terms. No text was ever published for either, so both addresses answered 404 and the footer never linked them on the live shop.

| What | Since 2027-01-01 |
| --- | --- |
| The two routes (the folders "shipping" and "refund-policy" beside the other legal pages in `src/app/[locale]/(shop)/legal`), their addresses in `src/i18n/routing.ts`, the two entries of `LEGAL_HREF` and of `FOOTER_ORDER`, the two values of `LegalType` | Gone |
| The footer's label and the description for search engines of each (`footer.shipping`, `footer.refund`, `legal.descriptions.shipping`, `legal.descriptions.refund`), in both languages | Gone |
| `/en/legal/shipping` | Redirects permanently (308) to `/en/delivery-and-payment` |
| `/de/rechtliches/versand` | Redirects permanently to `/de/lieferung-und-zahlung` |
| `/en/legal/refund-policy` | Redirects permanently to `/en/legal/withdrawal` |
| `/de/rechtliches/rueckerstattung` | Redirects permanently to `/de/rechtliches/widerruf` |
| The footer, the sitemap | Neither links or lists the two, whatever `GET /v1/store/legal` answers: a type the shop has no page for is ignored (`isLegalType`) |
| An order that names `shipping` or `refund` in `acceptedTerms.applicable` | The name as plain text, without a link ([orders](orders.md#the-legal-texts-of-an-order)). The two names of `orders.legalTexts.names` stay in the texts for that |
| The API | `GET /v1/store/legal` never lists the two; `GET /v1/store/legal/{key}` answers `404 LEGAL_DOCUMENT_NOT_FOUND` for `shipping`, `versand`, `refund`, `refund-policy` and `rueckerstattung`. The shop never asks for them |

The redirects are entries of `redirects()` in `next.config.ts`, the mechanism the pre-order terms use since 2026-10-16; they run before the proxy. No other page linked either of the two: the FAQ's word search (`src/features/content/faq-nav.ts`) uses "shipping" and "versand" as words customers type, not as pages.

## What the customer sees

### A text published in the admin panel

`LegalDocumentPage` in `src/components/legal/legal-document-page.tsx`, one glass panel as wide as the content of every other page (`container-page`, at most 84 rem; see "The width of a legal page" below):

1. The title (the `h1`): the title the admin gave the text. A text that begins with a title of its own (`# Terms and Conditions`) brings it: that line is the `h1` and is taken out of the text, so the page has one first-level heading (`ownTitle` in `src/lib/legal/pages.ts`; accessibility audit of 2026-12-26: the terms and the privacy policy had two).
2. The line "Published on 11 November 2026". The number of the version is not shown, here or anywhere else in the shop (owner, 2026-12-28); the page still reads it from the address (`?version=N`).
3. For an earlier version only (`?version=N`, `isCurrent: false`), a notice: "Valid from 11 November 2026 to 3 December 2026. This is not the current version." and the link "Read the current version". Without a `validUntil`: "Valid from … . This is not the current version."
4. The text.

**Earlier versions.** `/en/legal/terms?version=2` shows the terms as they were in version 2: the page passes the number to `GET /v1/store/legal/{type}?version=N` (`legalVersionOf` takes whole numbers from 1 only; anything else shows the current text). The page of an order links there for every text of the order ([orders](orders.md#the-legal-texts-of-an-order)). Such a page says `noindex` (`follow` stays), and its canonical address is the page without the query. A number that was never published answers 404.

A text that exists in one language only is shown on the page of the other language as well. The API says which language it is (`contentLanguage`); the text then carries that `lang`, and there is no visible note.

### No legal text of the shop (since 2027-01-01)

Until 2027-01-01 the shop carried ten Markdown files of legal text: the imprint, the right of withdrawal, the cookie page, the legal guarantee and the accessibility statement, each in English and German, in a folder "legal" under "content" at the root of the repository. The cookie page always showed its file; the other four showed theirs while the admin had published no text. The owner had all ten removed that day (brief "every legal text from the published versions of the API"): the published versions of the API are the only legal texts, and the shop writes or copies none.

| What | Since 2027-01-01 |
| --- | --- |
| The ten files | Gone |
| A legal page without a published text | "Not found" (404), all seven alike, as the terms and the privacy policy always answered. The footer does not link it and the sitemap does not list it |
| The API cannot be asked | The error page, as before; never a local text |
| The cookie page | The API's type `cookies`, read like the other six ([below](#the-cookie-page-and-the-cookie-banner)) |
| The page from a file (a component "StaticLegalPage"), the list of the pages with a file ("FILE_UNTIL_PUBLISHED") and the fall-back of `LegalDocumentPage` to it | Gone |
| The contact details of the settings filled into a file (`{{email}}`, `{{phone}}`, `{{hours}}`, `{{address}}`; a function "fillContact" with its tests) | Gone: nothing else used it. A published text states its own details |
| The warning "This page is not complete yet" · „Diese Seite ist noch nicht vollständig“ with its sentence, and the titles and descriptions of the file pages (the group "staticLegal" of the texts), in both languages | Gone |
| The entry of `next.config.ts` that shipped the files with the build ("outputFileTracingIncludes") | Gone |
| The content check (a script "check-content.mjs" under `scripts`, run as "npm run check:content"): it listed the open placeholders of these files and did nothing else | Gone, with its npm script |

**Marked placeholders.** `LegalText` still shows inline code that holds double square brackets ("[[Phone number]]") as a wheat mark: the renderer is shared with the FAQ and the blog and was left as it was. No page warns about one any more, and a published text should hold none.

### The legal guarantee and the accessibility statement

Two texts of the admin panel since 2026-12-26 (`LegalDocumentPage` with the types `guarantee` and `accessibility`), at the shop's own addresses. Until 2027-01-01 each showed a file of the shop while nothing was published, written on 2026-12-24 when the owner asked for the two links in the footer; since then the published text is the only one. What the statement says about the shop is the owner's to keep; what the shop's own checks found is in [accessibility](../design-system/accessibility.md#the-audit-of-2026-12-26).


### Withdraw from a contract

`src/app/[locale]/(shop)/withdraw-from-contract/page.tsx` (owner, 2026-12-24: the footer's link of that name leads to a page of its own, not to the text of the right of withdrawal). The text says when and how a purchase can be withdrawn from; on this page the customer does it. The page is one column in the middle of the screen, at most 40 rem wide (owner, 2026-12-24, evening); the head is centred over the form.

| Part | Content |
| --- | --- |
| Head | The `h1` "Withdraw from a contract" · "Vertrag widerrufen" (the footer's link to the page reads "Withdraw from contract" in English since 2026-12-28, owner; the page's own words did not change), that no reason is needed, and a link to the right of withdrawal for the period, the exceptions and the refund |
| "Your withdrawal" (`WithdrawForm`, a client component), on a card of strong glass | Four fields: full name and order number side by side from `sm` (hint: "It is in your order confirmation, for example RF-1085."), the email address of the order, and optionally the goods (empty: the whole order; at most 2,000 characters). No field for a reason. The button "Confirm withdrawal" · "Widerruf bestätigen" (as wide as the form on a phone), and under it one line that says what the button does (`withdraw.sendNote`) |
| Under the card | One line: "A letter is a valid withdrawal too. Our postal address is in the imprint.", with the link to the imprint |

| Case | What happens |
| --- | --- |
| The order number field is left, with something in it | `POST /v1/store/withdrawals/check` with the number as typed (and the address, once the email field holds one). `not_found`: under the field, in place of its standing hint, "We could not find an order with this number. Please check it. You can still send your withdrawal." `invalid`: "This does not look like an order number (for example RF-1084). You can still send your withdrawal." `found`: nothing changes |
| The email field is left while an order number stands in its field | The same call with both. `no_match`: under the email field "This email address does not belong to this order. Please use the address you ordered with. You can still send your withdrawal." `match` and `not_checked`: nothing |
| A field with a hint is typed in again | The hints go at once: what was said about the old value holds no more. The next leaving asks again |
| The check fails (`400`, `404`, `429`, no connection) | Nothing shows, and the form goes on |
| A field is missing or the email address is not one | Nothing is sent. Each such field turns red and says what it misses (`aria-invalid`, the sentence tied to the field); the first of them gets the focus |
| "Confirm withdrawal" with valid fields | `POST /v1/store/withdrawals` with the name, the order number, the email address, the goods when given, and the language of the page. While the answer is on its way the button is busy |
| `201` | The form gives way to a green message that takes the focus and is announced: "We received your withdrawal on 24 Dec 2026, 14:05. A confirmation with a link to its status is on its way to your email address." The moment is `receivedAt` of the answer. The answer is the same whether or not an order was found, so the page says the same every time |
| Any failure (`400`, `429`, no connection, the API is away) | A red message above the button, announced at once: "Your withdrawal was not received." (`notReceivedTitle`, `notReceivedText`) and the sentence of the error. Every field keeps what was typed. A field the API names (`400 VALIDATION_FAILED`) is marked and takes the focus |
| The settings state no email address | The form is there all the same: since 2026-12-27 it does not need the shop's address |

**The hints of the check (since 2026-12-28, the owner's decision in the API).** A customer who mistypes the order number or uses another address than the one of the order got no confirmation they could match to an order. The form now asks the API while it is filled in, when a field is left and never on a key (`src/features/withdrawals/check.ts`: what is asked, what an answer says, and that an answer about a value that was changed meanwhile is dropped). The same pair of number and address is not asked twice. The sentences are the owner's, word for word (`withdraw.hints` of the texts; German: „Wir konnten keine Bestellung mit dieser Nummer finden. Bitte prüfen Sie die Nummer. Sie können Ihren Widerruf trotzdem absenden.“, „Das sieht nicht wie eine Bestellnummer aus (zum Beispiel RF-1084). Sie können Ihren Widerruf trotzdem absenden.“, „Diese E-Mail-Adresse gehört nicht zu dieser Bestellung. Bitte verwenden Sie die Adresse, mit der Sie bestellt haben. Sie können Ihren Widerruf trotzdem absenden.“).

- **A hint never stops the form.** It is not an error: the field is not marked invalid, no button is disabled, and the declaration is sent exactly as before, with the values as they stand. The law gives the right to withdraw whatever the shop's records say, so a declaration with a hint on the page is received like any other.
- A hint stands in the place of the field's hint (`data-withdrawal-hint`, in the amber of a notice and semi-bold), tied to the field by `aria-describedby`, and is announced by a `role="status"` region that is in the page from the start.
- The page shows nothing else about an order: the answer carries two words and the form reads no more.
- The button of an own order ([orders](orders.md#withdrawing-from-the-contract)) asks nothing: the order and the address are known there.

Until the evening of 2026-12-24 a column "Other ways to withdraw" stood beside the form, with three cards (the return request of the account, the letter, what happens next), and a quiet button "Copy the text instead" beside the button. The owner had both removed and the form set in the middle. The letter kept its line.

Until 2026-12-27 the form wrote the declaration out and handed it to the customer's email program (a `mailto:` link): the API had no route for it. Since then the declaration arrives at the shop from the page itself and the API confirms its receipt at once by an email with the day and the time, which is what the electronic withdrawal function of German law asks for (§ 356a BGB, since 19 June 2026). A signed-in customer can also withdraw with one button on the page of the order ([orders](orders.md#withdrawing-from-the-contract)).

### The status of a withdrawal

`/withdrawal/status?token=…` (`src/app/[locale]/(plain)/withdrawal/status/page.tsx`, `WithdrawalStatusView`), in the plain frame of the pages behind email links. The confirmation of receipt and the email about the decision link to it; the path is the same in both languages. No sign-in: the signed token is the key. The page says `noindex`, sends no referrer and is closed to crawlers in `robots.txt`. Reading changes nothing, so the page asks `GET /v1/store/withdrawals/status` as it opens.

| State | What shows |
| --- | --- |
| Loading | Grey lines, named for a screen reader |
| `received` | The status in words, "We are checking your withdrawal", the moment it was received, and the declaration: the name, the order number and the goods (the whole order when none were named) |
| `accepted` | "Your withdrawal is accepted", when it was decided, and what happens next by `settlement`: `order_cancelled` the order was cancelled; `return` please send the goods back by `returnDueOn`, with the return number when the API names a return; `manual` we will write to you; then "Refund by" `refundDueOn` |
| `rejected` | "Your withdrawal was rejected" and the reason in words (`period_expired`, `excluded_goods`, `order_not_found`, `not_a_consumer_contract`, `other`) |
| `completed` | "Your withdrawal is completed", when, and what followed the acceptance |
| The shop wrote a note | The `note`, under the status |
| `404 WITHDRAWAL_TOKEN_INVALID`, a token cut short (`400`), or no token | "This link is not valid." and a link to the home page |
| Any other failure | The error's sentence with "Try again" |

Every date, number and note is the API's; the page adds no deadline of its own. A status is always said in words: the colour of its chip only goes with them. The same display (`WithdrawalDetails`) shows the declarations of an order on its page.

### States

| State | What shows |
| --- | --- |
| A text that is not published (any of the seven) | The "not found" page, status 404; the footer does not link it |
| The API cannot be reached | The [error page](error-pages.md) with "Try again", never a text of the shop |

### How a text is rendered

Every legal text goes through `LegalText` in `src/components/legal/legal-text.tsx`: Markdown with tables (`react-markdown`, `remark-gfm`), never HTML (`skipHtml`), so nothing pasted into a text can run in a customer's browser. Plain text is valid Markdown and renders as paragraphs. Headings keep the level the text gives them, with one exception (`noFirstLevel`): a `#` inside a legal text renders as an `h2`, because the page has its `h1` already; the title a text begins with becomes that `h1` (see above). A wide table scrolls inside its own box, which takes keyboard focus and is named "Table". A web address or a word longer than the column breaks inside it (`wrap-break-word` on the text, since 2027-01-02): on the website the address of the withdrawal form ran out of the column at 390 px and made the page scroll sideways at 320 px. Nothing is hyphenated for it; a line breaks where it would otherwise overflow. A headline of the text is 26 px below `sm` (30 px from there), so that "Datenschutzerklärung" and its like fit a phone.

### The width of a legal page

Since 2026-12-20 (owner: "the legal pages have excessive unused space on both sides. Increase the content container width to approximately 90% of the available screen width on desktop") the panel of every legal text is as wide as the content of every other page: the page's container (`container-page`), which is 95 % of a window of 1280 px and stops at 84 rem (1344 px), so the panel lines up with the header and the footer. The column of 48 rem (`max-w-3xl`) is gone. `legalPage` and `legalCard` in `src/components/legal/legal-frame.ts` hold the frame.

| Width of the window | The panel | Inside the panel |
| --- | --- | --- |
| A phone | The window less 16 px on either side | 20 px of padding |
| From `sm` (640 px) | The window less 24 px on either side | 32 px of padding |
| From `lg` (1024 px) | The window less 32 px on either side, at most 1280 px | 48 px of padding; the text 17 px with a line height of 1.75 (16 px and the page's line height below) |

The texts themselves are unchanged. A line of text is long on a wide screen (about 135 letters at 1280 px, where 60 to 90 read most easily); the larger type and the wider line spacing from `lg` are there for that.

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| Which text and which version applies, its title, its publication date | Shown as sent | The API (the admin panel) |
| No published version of a type | `LEGAL_DOCUMENT_NOT_FOUND` counts as "none"; so does `BAD_REQUEST`, which an API that knows only `terms` and `privacy` answers to the other types | `getLegalDocument` in `src/features/legal/data.ts` |
| A type without a published text | The page answers 404, all seven alike; no file of the shop stands in (until 2027-01-01 `imprint`, `withdrawal`, `guarantee` and `accessibility` showed one) | `LegalDocumentPage` in `src/components/legal/legal-document-page.tsx` |
| Which texts are accepted with an order | The API's. The checkout page has no box to tick: the notice above its button names the terms, the privacy policy and the right of withdrawal with a link each (in English "Right of Withdrawal" since 2027-01-01, "Cancellation Policy" until then), and the order is placed with the button. The shop sends no consent | The API; see [Checkout](checkout.md#the-checkout-page) |

### The links of the footer

The legal column is built by `footerLegalPages` from the list of published pages (`GET /v1/store/legal`) and the one page that is the shop's own ("Withdraw from a contract"), always in this order (`FOOTER_ORDER`): terms, right of withdrawal, withdraw from a contract, legal guarantee, privacy, cookies, accessibility, imprint (until 2027-01-01 the shipping information and the refund policy stood between the legal guarantee and the privacy policy). The labels are the shop's own short ones from `footer` ("Terms and Conditions", "Right of withdrawal", "Withdraw from contract", "Legal Guarantee", "Privacy", "Cookies", "Accessibility", "Imprint"; in German "AGB", "Widerrufsbelehrung", "Vertrag widerrufen", "Gesetzliche Gewährleistung", "Datenschutz", "Cookies", "Barrierefreiheit", "Impressum"), not the titles typed in the panel. Where each leads is `FOOTER_LEGAL_HREF`. The English name of the Impressum is "Imprint" since 2027-01-01 (owner; "Legal notice" until then), in the footer and in every other English text of the shop that names the page; the heading of the published page is the title of the admin panel.

| The API answers | Links shown |
| --- | --- |
| All seven published | All eight |
| `terms`, `withdrawal` | Terms, right of withdrawal, withdraw from a contract |
| `terms`, `privacy` and a type the shop has no page for (`shipping`, `refund`) | Terms, withdraw from a contract, privacy; the other type is ignored |
| Nothing published | Withdraw from a contract |
| No answer at all | All eight: one failed call takes no link down |

A legal text is linked only when it is published, so the footer leads to no 404 while the API answers. "Withdraw from a contract" is always linked: it is a page of the shop. Until 2027-01-01 the imprint, the right of withdrawal, the cookie page, the legal guarantee and the accessibility statement were always linked too, because a file of the shop stood in for them; without an answer of the API the footer linked the terms and the privacy policy with those, the same eight links as today.

### Other links to the legal pages

| Where | Links to | Note |
| --- | --- | --- |
| The box of the terms on Stripe's payment page (not a page of the shop; 2026-12-28) | `/{language}/legal/terms`, `/legal/privacy`, `/legal/withdrawal` on the address of the shop, as the API writes them ([stripe-checkout.md](../reference/backend/stripe-checkout.md)) | These paths must keep answering in both languages: in German the proxy sends them on to `/de/rechtliches/agb`, `/datenschutz` and `/widerruf`. Until that day the shop's checkout page had the consent box itself, above "Buy now". See [Checkout](checkout.md) |
| The sign-up form (`src/components/auth/sign-up-form.tsx`) | Privacy | "How we handle your data is explained in our privacy policy." Linked whether or not the page is published |
| "Delivery and payment" | Right of withdrawal | See [Help and support](help-and-support.md) |
| The cookie banner | Cookie page | "Details" |
| "About us" | Legal guarantee | The card "If something is not right" |
| "Withdraw from a contract" | Right of withdrawal, imprint, the orders of the account | See above |

These links are written into pages of the shop and do not ask whether the text is published. Since 2027-01-01 a link to a legal page without a published text leads to "not found"; until then the imprint, the right of withdrawal, the legal guarantee and the accessibility statement showed a file of the shop instead. On the live shop all seven texts are published.

### For search engines

| Page | Title | Description | Index |
| --- | --- | --- | --- |
| From the API | The admin's `seo.title`, else the title of the text; one that names the business stands as written, any other gets " \| Radhe Foods" (`legalTitle`). The title is whole (absolute): the shop's pattern, which appends "Radhe" since 2026-12-25, does not apply to a legal page | The admin's `seo.description`, else one sentence of the shop per page (`legal.descriptions`) | Indexed |
| "Withdraw from a contract" | "Withdraw from a contract" · "Vertrag widerrufen" | `withdraw.metaDescription` | Indexed, with a breadcrumb as structured data |

A page from the API also carries Open Graph data and a `WebPage` block of structured data with the language of the text and the publication date of the version as `dateModified`. Every page names its address in both languages. The sitemap lists a legal text when it is published, with that date, the cookie page among them since 2027-01-01; "Withdraw from a contract" always, without a date. A page without a published text is not listed: it answers 404.

## The cookie page and the cookie banner

The cookie banner (`CookieConsent` in `src/components/shell/cookie-consent.tsx`) is part of every page, the unsubscribe page included. Since 2026-12-26 it is a consent banner: it asks which kinds of cookies the visitor allows ("Accept", "Decline" and "Customise" since 2027-01-01), and "Details" leads to the cookie page. What it asks, what each button records and what a choice switches is in [cookie consent](cookie-consent.md). Until that day it was a notice with "OK", because the shop stored only what it needs to work.

The cookie page is the detail behind the banner. Since 2027-01-01 it is the cookie policy the owner publishes in the admin panel (the API's type `cookies`, which exists since 2026-12-31), shown by `LegalDocumentPage` like the other six texts: the title, the day of the last change, the text, and an earlier version under `?version=N` with its notice. Its addresses did not change (`/en/legal/cookies` · `/de/rechtliches/cookies`), nor did the footer's link "Cookies", the banner's link "Details" or "Cookie settings". An order lists it among the texts in force on its day ("Cookie Policy" · "Cookie-Richtlinie", [orders](orders.md#the-legal-texts-of-an-order)).

Until that day the page was a file of the shop with a table of what is stored, and the file had fallen behind the code: it named neither the cookie choice nor the key of the cart's record nor the entry of where a visit came from. What the shop really stores is listed in [authentication and security](../architecture/authentication-and-security.md); keeping the published policy in step with it is the owner's, in the panel.

## Data and API

| Call | Made by | Kept | When it fails |
| --- | --- | --- | --- |
| `GET /v1/store/legal/{type}` | The server, for a page and its metadata (`getLegalDocument`), with `?version=N` for an earlier version | 300 seconds (`REVALIDATE.legal`, tag `legal`) | Not published: 404. A version that does not exist: 404. Anything else: the error page; during a build the page is left to its first visit |
| `GET /v1/store/legal` | The server, once per request for the footer (`getPublishedLegal`), asked in English for both languages | 300 seconds | `null`: the footer of the last row above |
| `GET /v1/store/legal` | The sitemap | An hour | The sitemap fails as a whole |

The seven pages read `?version=` from their address and are therefore rendered for each request; the answers of the API are kept for 300 seconds (`REVALIDATE.legal`), so a newly published version shows within five minutes. Until 2026-12-27 the pages themselves were kept for that time (`revalidate = 300`). Until 2027-01-01 the cookie page was built ahead per language from its file; it is rendered for each request like the others since.

## Not built

- Following an address the admin changed in the panel.
- A visible note that a text is shown in the other language.
- A list of the earlier versions of a text, or a comparison of versions: an earlier version is reached by the link of an order only.
- A PDF or print version of a text, and the model withdrawal form as a file to download.
- A withdrawal by a guest from the page of a guest order: the API's button needs the session of an account; a guest uses the form of the footer. Taking a declaration back, and uploading a document with it.
- The admin's own addresses of the legal guarantee and the accessibility statement (`garantie`, `barrierefreiheit` by default): the shop keeps its addresses of 2026-12-24.
- An accessibility statement that follows the shop by itself, a form for reporting a barrier, and an examination by an independent body.
- Cookie settings or a consent choice: there is nothing optional to choose.
- A legal page of the API with a type other than the seven: the footer and the sitemap ignore it.
- A legal text of the shop's own, or a copy of one kept for the time the API has none: a page without a published text answers "not found" (2027-01-01).
- A page of the shop for the shipping information or for the refund policy: removed on 2027-01-01, see above.

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/legal` | Seven pages; each calls `LegalDocumentPage` with its type and the `?version=` of the address |
| `src/app/[locale]/(shop)/withdraw-from-contract/page.tsx` | "Withdraw from a contract": the head, the form on its card, the line about the letter |
| `src/app/[locale]/(plain)/withdrawal/status/page.tsx`, `src/components/public/withdrawal-status-view.tsx` | The page behind the status link of the emails about a withdrawal |
| `src/components/public/withdrawal-details.tsx` | `WithdrawalDetails`: one declaration with its status in words, shared with the page of an order |
| `src/components/legal/withdraw-form.tsx` | `WithdrawForm`: the fields, their check, the hints, the call, the receipt and the message of a failure |
| `src/features/withdrawals/check.ts` | The hints of the form: what the check is asked, what its answer says under a field, and that a failed or outdated answer says nothing |
| `src/components/legal/legal-document-page.tsx` | A page of the API, its metadata and structured data, an earlier version with its notice; "not found" without a published text |
| `src/components/legal/legal-frame.ts` | `legalPage` and `legalCard`: the width, the padding and the size of the text of every legal page |
| `src/components/legal/legal-text.tsx` | The Markdown renderer, shared with the FAQ and the blog |
| `src/features/legal/data.ts` | `getLegalDocument`, `getPublishedLegal` |
| `src/lib/legal/pages.ts` | `LEGAL_HREF`, `SHOP_LEGAL_HREF`, `FOOTER_LEGAL_HREF`, `footerLegalPages`, `isLegalType`, `legalTitle`, `legalVersionOf`, `ownTitle` |
| `src/components/shell/footer.tsx` | The legal column |
| `src/components/shell/cookie-consent.tsx` | The cookie banner and the cookie settings ([cookie consent](cookie-consent.md)) |

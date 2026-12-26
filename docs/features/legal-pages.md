# Legal pages

The pages of legal text every visitor can reach from the footer: terms, privacy policy, shipping information, refund policy, right of withdrawal, legal notice (Impressum), the cookie page, the legal guarantee and the accessibility statement, and the page "Withdraw from a contract". Six are written, versioned and published by Radhe Foods in the admin panel and come from the API. The cookie page, the legal guarantee and the accessibility statement are files of the shop, and "Withdraw from a contract" is a page of the shop with a form.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | 2026-10 (terms and privacy from the API, three pages from files); all six from the API since 2026-11-11; the legal guarantee, the accessibility statement and "Withdraw from a contract" since 2026-12-24 |
| **Pages** | See the table of addresses below |
| **Code** | `src/app/[locale]/(shop)/legal`, `src/app/[locale]/(shop)/withdraw-from-contract`, `src/components/legal`, `src/features/legal`, `src/lib/legal`, `content/legal`, `scripts/check-content.mjs` |
| **API** | [Settings and legal texts](../api/endpoints.md#settings-and-legal-texts) |
| **State** | None for the pages. The cookie choice is kept in `localStorage` `rf.cookie-consent.v1` ([cookie consent](cookie-consent.md)) |
| **Texts** | `legal`, `staticLegal`, `withdraw`, `cookieConsent`, the legal labels of `footer` |
| **Tests** | `e2e/public.spec.ts` ("help and legal pages", "the cookie banner", "the pages the footer got on 2026-12-24"), `e2e/footer.spec.ts`, `e2e/polish.spec.ts`, `e2e/accessibility.spec.ts`, `src/lib/legal/pages.test.ts`, `src/features/legal/contact-tokens.test.ts`, `src/lib/seo/sitemap.test.ts`, `mocks/legal.test.ts` |
| **Backend reference** | [reference/backend/legal-pages.md](../reference/backend/legal-pages.md), section 6 of [reference/backend/store-api.md](../reference/backend/store-api.md) |

## The addresses

| Page | Address | Type in the API | Text comes from | Without a published text |
| --- | --- | --- | --- | --- |
| Terms and Conditions | `/en/legal/terms` · `/de/rechtliches/agb` | `terms` | The API | 404 |
| Privacy policy | `/en/legal/privacy` · `/de/rechtliches/datenschutz` | `privacy` | The API | 404 |
| Shipping information | `/en/legal/shipping` · `/de/rechtliches/versand` | `shipping` | The API | 404 |
| Refund policy | `/en/legal/refund-policy` · `/de/rechtliches/rueckerstattung` | `refund` | The API | 404 |
| Legal notice | `/en/legal/imprint` · `/de/rechtliches/impressum` | `imprint` | The API; until a text is published, `content/legal/imprint.en.md` or `content/legal/imprint.de.md` | The file |
| Right of withdrawal | `/en/legal/withdrawal` · `/de/rechtliches/widerruf` | `withdrawal` | The API; until a text is published, `content/legal/withdrawal.en.md` or `content/legal/withdrawal.de.md` | The file |
| Cookies and storage | `/en/legal/cookies` · `/de/rechtliches/cookies` | – | Always `content/legal/cookies.en.md` or `content/legal/cookies.de.md` | – |
| Legal Guarantee | `/en/legal/guarantee` · `/de/rechtliches/gewaehrleistung` | – | Always `content/legal/guarantee.en.md` or `content/legal/guarantee.de.md` | – |
| Accessibility statement | `/en/legal/accessibility` · `/de/rechtliches/barrierefreiheit` | – | Always `content/legal/accessibility.en.md` or `content/legal/accessibility.de.md` | – |
| Withdraw from a contract | `/en/withdraw-from-contract` · `/de/vertrag-widerrufen` | – | The page itself (`withdraw` of the texts) | – |

The API knows six types of legal text. The legal guarantee and the accessibility statement are none of them, so the admin panel cannot hold them: they are files of the shop, like the cookie page, and a change to them is a change to the shop.

The addresses are fixed in `src/i18n/routing.ts` and are the API's default ones. The admin can change an address in the panel; the shop asks the API by type (`LEGAL_HREF` in `src/lib/legal/pages.ts`), so its pages keep answering under the addresses above and do not follow a changed one.

Three old addresses redirect permanently (`next.config.ts`): `/legal/preorder-terms` and `/en/legal/preorder-terms` to `/en/legal/terms`, `/de/rechtliches/vorbestellbedingungen` to `/de/rechtliches/agb`.

## What the customer sees

### A text published in the admin panel

`LegalDocumentPage` in `src/components/legal/legal-document-page.tsx`, one glass panel as wide as the content of every other page (`container-page`, at most 84 rem; see "The width of a legal page" below):

1. The title the admin gave the text (the `h1`).
2. The line "Version 2, published on 11 November 2026".
3. The text.

A text that exists in one language only is shown on the page of the other language as well. The API says which language it is (`contentLanguage`); the text then carries that `lang`, and there is no visible note.

### A file of the shop

`StaticLegalPage` in `src/components/legal/static-legal-page.tsx`, in the same panel:

1. The title of the shop: "Legal notice", "Right of withdrawal", "Cookies and storage", "Legal Guarantee" or "Accessibility statement" (`staticLegal`).
2. While the file holds an open placeholder, the warning "This page is not complete yet": "The marked parts are placeholders that Radhe Foods still has to fill in."
3. The text. A placeholder is written as inline code holding double square brackets and is shown as a wheat mark with its words, for example "[[Phone number]]".

A file page has no version line. The comment at the head of a file is a note for the editor and is not shown.

### The legal guarantee and the accessibility statement

Two files of the shop, written on 2026-12-24 when the owner asked for the two links in the footer. The German text is the binding one; the English one says at its head that it is a translation. Both are drafts of the shop and should be read by a lawyer before they are relied on.

| Page | What it says |
| --- | --- |
| Legal Guarantee · Gesetzliche Gewährleistung | The statutory rights for defective goods: what counts as a defect (for food also goods that arrive spoiled or past their date, and what is not a defect), the remedies in their order, the two years and the presumption of the first year, how to report a defect (in the account by "Report a problem", by email, by phone, by letter), damage in transit, guarantees of manufacturers, and that these rights stand beside the right of withdrawal |
| Accessibility statement · Erklärung zur Barrierefreiheit | What the statement covers, the standard the shop works to (BFSG, EN 301 549, WCAG level AA), what the shop does, how it is checked, where it is not yet fully accessible (product pictures and manufacturers' texts, the payment page of Stripe, PDF documents, texts of customers), how to report a barrier, the market surveillance authority (MLBF, with its postal address and website), and the month the statement was written |

The accessibility statement says only what [the design system's accessibility page](../design-system/accessibility.md) and the tests bear out: it names that enlarging to 200 % and changed text spacing have not been tested, and that no independent body has examined the shop. It has to follow the shop: a change that affects what it says changes the two files.

**The ways to reach the shop in a file.** A file can name them as `{{email}}`, `{{phone}}`, `{{hours}}` and `{{address}}`. `StaticLegalPage` fills them in from the settings of the admin panel, the same ones the footer shows (`fillContact` in `src/features/legal/contact-tokens.ts`, on `footerContact`), so no detail is written into a file and a change in the panel shows here too.

| In the file | Shown |
| --- | --- |
| `- By email: {{email}}` | "By email: info@radhefoods.de", the address as a link (`mailto:`) |
| `- By phone: {{phone}} ({{hours}})` | "By phone: +49 155 12345678 (Monday to Friday, 9:00 to 17:00)"; without opening times the number alone, without its brackets |
| `- By letter: {{address}}` | The company's name, its address lines and the country of the page's language, joined by ", " |
| A line whose detail the settings do not state | Left out whole: the list has one way fewer and no sentence ends in a gap |

### Withdraw from a contract

`src/app/[locale]/(shop)/withdraw-from-contract/page.tsx` (owner, 2026-12-24: the footer's link of that name leads to a page of its own, not to the text of the right of withdrawal). The text says when and how a purchase can be withdrawn from; on this page the customer does it. The page is one column in the middle of the screen, at most 40 rem wide (owner, 2026-12-24, evening); the head is centred over the form.

| Part | Content |
| --- | --- |
| Head | The `h1` "Withdraw from a contract" · "Vertrag widerrufen", that no reason is needed, and a link to the right of withdrawal for the period, the exceptions and the refund |
| "Your withdrawal" (`WithdrawForm`, a client component), on a card of strong glass | Four fields: full name and order number side by side from `sm` (hint: "It is in your order confirmation, for example RF-1085."), the email address of the order, and optionally the goods (empty: "the whole order"). The button "Confirm withdrawal" · "Widerruf bestätigen" (as wide as the form on a phone), and under it, before anything is pressed: "This opens your email program with your withdrawal written out and addressed to {email}. Your withdrawal is declared once you send that email." |
| Under the card | One line: "A letter is a valid withdrawal too. Our postal address is in the legal notice.", with the link to the legal notice |

| Case | What happens |
| --- | --- |
| A field is missing or the email address is not one | Nothing is written out. Each such field turns red and says what it misses; the first of them gets the focus |
| "Confirm withdrawal" with valid fields | The declaration is written out (the sentence of the model withdrawal form, then the order number, the goods, the name, the email address and the day's date in the page's language) and handed to the device's email program as a `mailto:` link to the email address of the settings, with the subject "Withdrawal from contract, order {number}". The page says "Your email program should open now with the text below. If it does not, send this text to {email} from your mailbox. Your withdrawal is declared once that email is sent." and shows the text; one tap marks the whole of it |
| The settings state no email address | No form: "We cannot show our email address right now. You find our contact details in the legal notice." |

Until the evening of 2026-12-24 a column "Other ways to withdraw" stood beside the form, with three cards (the return request of the account, the letter, what happens next), and a quiet button "Copy the text instead" beside the button. The owner had both removed and the form set in the middle. The letter kept its line, since it is a way to withdraw that needs no email program, and the text shown after the button was pressed says what to do where no email program opens.

The shop sends nothing itself. The API has no route that takes a withdrawal, and none is invented here: the email the customer sends is the declaration, and the page says so. That is short of the electronic withdrawal function German law asks of online shops since 19 June 2026 (§ 356a BGB), which needs the declaration to arrive at the shop from the page itself and an immediate confirmation of receipt on a durable medium, usually an automatic email with the day and the time. Both are the API's to do; see "Not built".

### States

| State | What shows |
| --- | --- |
| Terms, privacy, shipping or refund not published | The "not found" page, status 404; the footer does not link it |
| Imprint or withdrawal not published | The file, with the warning while it has placeholders |
| The API cannot be reached | The [error page](error-pages.md) with "Try again". The files of the shop are not affected; the legal guarantee and the accessibility statement then show their texts without the lines of the contact details |

### How a text is rendered

Both kinds go through `LegalText` in `src/components/legal/legal-text.tsx`: Markdown with tables (`react-markdown`, `remark-gfm`), never HTML (`skipHtml`), so nothing pasted into a text can run in a customer's browser. Plain text is valid Markdown and renders as paragraphs. Headings keep the level the text gives them (`demoteHeadings` is not set here): the files of the shop start at `##`, under the `h1` of the page, and a `#` in a text of the admin would be a second `h1`. A wide table scrolls inside its own box, which takes keyboard focus and is named "Table".

### The width of a legal page

Since 2026-12-20 (owner: "the legal pages have excessive unused space on both sides. Increase the content container width to approximately 90% of the available screen width on desktop") the panel of every legal text, those of the API and the files alike, is as wide as the content of every other page: the page's container (`container-page`), which is 95 % of a window of 1280 px and stops at 84 rem (1344 px), so the panel lines up with the header and the footer. The column of 48 rem (`max-w-3xl`) is gone. `legalPage` and `legalCard` in `src/components/legal/legal-frame.ts` hold the frame for both kinds of page.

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
| No published version of a type | `LEGAL_DOCUMENT_NOT_FOUND` counts as "none"; so does `BAD_REQUEST`, which an API that knows only `terms` and `privacy` answers to the other four types | `getLegalDocument` in `src/features/legal/data.ts` |
| Which types fall back to a file | `imprint` and `withdrawal` only (`FILE_UNTIL_PUBLISHED`) | `src/lib/legal/pages.ts` |
| An open placeholder in a file | Warning on the page, `noindex, follow` | `PLACEHOLDER` in `src/components/legal/legal-text.tsx` |
| A contact detail named in a file (`{{email}}`, `{{phone}}`, `{{hours}}`, `{{address}}`) | Filled in from the settings; a line whose detail is not stated is left out | `fillContact` in `src/features/legal/contact-tokens.ts` |
| Which texts are accepted at the checkout | Those the API marks `requiresConsent` | The API; see [Checkout](checkout.md) |

### The links of the footer

The legal column is built by `footerLegalPages` from the list of published pages (`GET /v1/store/legal`) and the pages that are the shop's own, always in this order (`FOOTER_ORDER`): terms, right of withdrawal, withdraw from a contract, legal guarantee, shipping, refund, privacy, cookies, accessibility, legal notice. The labels are the shop's own short ones from `footer` ("Terms and Conditions", "Right of withdrawal", "Withdraw from a contract", "Legal Guarantee", "Shipping information", "Refund policy", "Privacy", "Cookies", "Accessibility", "Legal notice"; in German "AGB", "Widerrufsbelehrung", "Vertrag widerrufen", "Gesetzliche Gewährleistung", "Versandinformationen", "Rückerstattung", "Datenschutz", "Cookies", "Barrierefreiheit", "Impressum"), not the titles typed in the panel. Where each leads is `FOOTER_LEGAL_HREF`.

| The API answers | Links shown |
| --- | --- |
| All six published | All ten |
| `shipping`, `terms`, `privacy` | Terms, right of withdrawal, withdraw from a contract, legal guarantee, shipping, privacy, cookies, accessibility, legal notice |
| Nothing published | Right of withdrawal, withdraw from a contract, legal guarantee, cookies, accessibility, legal notice |
| No answer at all | Terms and privacy with those six |

A page of the API is linked only when it is published, so the footer never leads to a 404. The legal notice, the right of withdrawal, the cookie page, the legal guarantee, the accessibility statement and "Withdraw from a contract" are always linked, because they always have something to show.

### Other links to the legal pages

| Where | Links to | Note |
| --- | --- | --- |
| The consent above the order button (`src/components/checkout/checkout-view.tsx`) | Terms and privacy, each in a new tab | "I have read and accept the Terms and Conditions, and I have read the Privacy Policy." The versions accepted travel with the order; a version republished meanwhile unticks the box. See [Checkout](checkout.md) |
| The sign-up form (`src/components/auth/sign-up-form.tsx`) | Privacy | "How we handle your data is explained in our privacy policy." Linked whether or not the page is published |
| "Delivery and payment" | Right of withdrawal | See [Help and support](help-and-support.md) |
| The cookie banner | Cookie page | "Details" |
| "About us" | Legal guarantee | The card "If something is not right" |
| The legal guarantee | Right of withdrawal, "Withdraw from a contract", legal notice | In its text |
| "Withdraw from a contract" | Right of withdrawal, legal notice, the orders of the account | See above |

### For search engines

| Page | Title | Description | Index |
| --- | --- | --- | --- |
| From the API | The admin's `seo.title`, else the title of the text; one that names the business stands as written, any other gets " \| Radhe Foods" (`legalTitle`). The title is whole (absolute): the shop's pattern, which appends "Radhe" since 2026-12-25, does not apply to a legal page | The admin's `seo.description`, else one sentence of the shop per page (`legal.descriptions`) | Indexed |
| From a file, and "Withdraw from a contract" | The title of the shop with " \| Radhe Foods" (`legalTitle`) | The tagline of the shop; the legal guarantee and the accessibility statement have a sentence of their own (`staticLegal.descriptions`) | `noindex, follow` while a placeholder is open |
| "Withdraw from a contract" | "Withdraw from a contract" · "Vertrag widerrufen" | `withdraw.metaDescription` | Indexed, with a breadcrumb as structured data |

A page from the API also carries Open Graph data and a `WebPage` block of structured data with the language of the text and the publication date of the version as `dateModified`. Every page names its address in both languages. The sitemap lists a page of the API when it is published, with that date; the cookie page, the legal guarantee, the accessibility statement and "Withdraw from a contract" always, without a date; the imprint and the right of withdrawal not while they show the file.

## The cookie page and the cookie banner

The cookie banner (`CookieConsent` in `src/components/shell/cookie-consent.tsx`) is part of every page, the checkout and the unsubscribe page included. Since 2026-12-26 it is a consent banner: it asks which kinds of cookies the visitor allows ("Accept all", "Decline all", "Manage preferences"), and "Details" leads to the cookie page. What it asks, what each button records and what a choice switches is in [cookie consent](cookie-consent.md). Until that day it was a notice with "OK", because the shop stored only what it needs to work.

The cookie page is the detail behind the banner: a table of what is stored (name, kind, purpose, duration), the note that Stripe's own cookies apply on its payment page, and how to clear the storage. It has no placeholders.

The table of the file lists `rf_customer_access`, `rf_customer_refresh`, `NEXT_LOCALE`, `rf.cart.v2`, `rf.session.v1`, `rf.checkout.key.v1` and `rf.cookie-notice.v1`. The code also writes `rf.wishlist.v1` and `rf.referral.v1` to `localStorage`, and `rf.checkout.for.v1` and `rf.referral-notice.v1` to `sessionStorage`; the file does not name these four. The file says of itself that it must follow the code.

**The file is behind the code since 2026-12-26, and the owner has to change it.** It is a legal text, so the change of that day left it as it was. It says that the shop stores only what it needs, with "no tracking"; it names `rf.cookie-notice.v1`, which the shop no longer writes; and it does not name the cookie choice (`rf.cookie-consent.v1`), the key of the cart's record (`rf.cart-key.v1`, only with a yes to "Analytics"), the kinds a visitor can choose, or that a visitor's cart is recorded while analytics are allowed. The privacy policy (the admin's text) needs the same look. The live API offers the banner since 2026-12-26, so the difference shows from the release of that day.

## The content check

`scripts/check-content.mjs`, run as `npm run check:content`, reads every Markdown file under `content`, skips the comments, and prints each open placeholder under its file. It ends with exit code 1 while one is left and prints "No placeholders left in the content files." otherwise. It is run by hand before launch; neither the build nor the checks on GitHub run it. Once the imprint and the right of withdrawal are published in the admin panel, their four files are no longer shown.

## Data and API

| Call | Made by | Kept | When it fails |
| --- | --- | --- | --- |
| `GET /v1/store/legal/{type}` | The server, for a page and its metadata (`getLegalDocument`) | 300 seconds (`REVALIDATE.legal`, tag `legal`) | Not published: 404 or the file. Anything else: the error page; during a build the page is left to its first visit |
| `GET /v1/store/legal` | The server, once per request for the footer (`getPublishedLegal`), asked in English for both languages | 300 seconds | `null`: the footer of the last row above |
| `GET /v1/store/legal` | The browser, at the checkout, fresh | Not kept | See [Checkout](checkout.md) |
| `GET /v1/store/legal` | The sitemap | An hour | The sitemap fails as a whole |

The six pages of the API export `revalidate = 300`, so a newly published version shows within five minutes. The files are read from the disk of the server; `next.config.ts` adds `content/legal` to what a host deploys (`outputFileTracingIncludes`).

## Not built

- Following an address the admin changed in the panel.
- A visible note that a text is shown in the other language.
- Earlier versions of a text, or a comparison of versions: the shop shows the version that applies.
- A PDF or print version of a text, and the model withdrawal form as a file to download.
- A withdrawal that the shop itself sends to Radhe Foods and confirms: the page "Withdraw from a contract" prepares an email in the customer's own program. A declaration that arrives from the page, is stored with the order and is confirmed at once by an automatic email needs a route of the API, which has none.
- The legal guarantee and the accessibility statement as texts of the admin panel: the API has no type for them.
- An accessibility statement that follows the shop by itself, a form for reporting a barrier, and an examination by an independent body.
- Cookie settings or a consent choice: there is nothing optional to choose.
- A legal page of the API with a type other than the six: the footer and the sitemap ignore it.

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/legal` | Nine pages; six call `LegalDocumentPage` with their type, the cookie page, the legal guarantee and the accessibility statement call `StaticLegalPage` |
| `src/app/[locale]/(shop)/withdraw-from-contract/page.tsx` | "Withdraw from a contract": the head, the form on its card, the line about the letter |
| `src/components/legal/withdraw-form.tsx` | `WithdrawForm`: the fields, their check, the text of the declaration and the `mailto:` |
| `src/features/legal/contact-tokens.ts` | `fillContact`: the contact details of the settings inside a file |
| `src/components/legal/legal-document-page.tsx` | A page of the API, its metadata and structured data, the fall-back to a file |
| `src/components/legal/legal-frame.ts` | `legalPage` and `legalCard`: the width, the padding and the size of the text of every legal page |
| `src/components/legal/static-legal-page.tsx` | A page from a file, its metadata, the contact details filled in, the warning about placeholders |
| `src/components/legal/legal-text.tsx` | The Markdown renderer, shared with the FAQ and the blog; `PLACEHOLDER` |
| `src/features/legal/data.ts` | `getLegalDocument`, `getPublishedLegal` |
| `src/lib/legal/pages.ts` | `LEGAL_HREF`, `SHOP_LEGAL_HREF`, `FOOTER_LEGAL_HREF`, `FILE_UNTIL_PUBLISHED`, `footerLegalPages`, `legalTitle` |
| `src/components/shell/footer.tsx` | The legal column |
| `src/components/shell/cookie-consent.tsx` | The cookie banner and the cookie settings ([cookie consent](cookie-consent.md)) |
| `content/legal` | Ten Markdown files: imprint, withdrawal, cookies, guarantee and accessibility, in English and German |
| `scripts/check-content.mjs` | Lists the open placeholders |

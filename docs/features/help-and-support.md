# Help and support

Where a visitor learns how the shop works and what delivery costs, and every way the shop offers to reach Radhe Foods. Two help pages explain ordering, delivery, payment, cancelling and returns; the page "About us" presents the shop; the questions of the admin are on the [FAQ](faq.md) page.

| | |
| --- | --- |
| **Status** | Partially implemented: the two help pages and "About us" are built. The shop shows the email address and the phone number of the admin's settings in the footer and on "About us", and has no form to write to Radhe Foods; what a customer can send from the shop is a problem report or a return request on a delivered order, and the page "Withdraw from a contract" hands a written withdrawal to the customer's email program ([Legal pages](legal-pages.md)) |
| **Since** | 2026-10 (the two help pages); "About us" since 2026-12-24 |
| **Pages** | `/en/how-it-works` · `/de/so-funktionierts`, `/en/delivery-and-payment` · `/de/lieferung-und-zahlung`, `/en/about-us` · `/de/ueber-uns` |
| **Code** | `src/app/[locale]/(shop)/how-it-works/page.tsx`, `src/app/[locale]/(shop)/delivery-and-payment/page.tsx`, `src/app/[locale]/(shop)/about-us/page.tsx`, `src/config/env.ts` |
| **API** | [Settings and legal texts](../api/endpoints.md#settings-and-legal-texts), [Rewards](../api/endpoints.md#rewards) |
| **State** | None |
| **Texts** | `help`; `about`; the three steps from `home`; the coins block from `rewards`; the columns "About us & FAQ" and "Support" from `footer` |
| **Tests** | `e2e/public.spec.ts` ("help and legal pages", "the pages the footer got on 2026-12-24"), `e2e/footer.spec.ts`, `e2e/accessibility.spec.ts` |
| **Backend reference** | Section 6 of [reference/backend/store-api.md](../reference/backend/store-api.md), [reference/backend/box-based-shipping-web-integration.md](../reference/backend/box-based-shipping-web-integration.md), [reference/backend/rewards.md](../reference/backend/rewards.md) |

## What the customer sees

### Where help is linked

| Place | Links |
| --- | --- |
| The footer, column "About us & FAQ" | "About Radhe", "FAQ", "Reviews", "Blog", "Your account" |
| The footer, column "Support" | The email address and the phone number |
| The hero of the home page | "How it works" |
| The product page (`src/components/catalogue/purchase-info.tsx`) | "Delivery and payment" |
| "About us" | "How ordering works" (to "How it works"), "Delivery and payment", "Legal Guarantee", "FAQ" |
| The 404 page | "Delivery and payment", "Questions and answers" |
| The chat window of the [AI chatbot](chatbot.md), while it is switched on | "Contact customer support", to "How to reach us" on "About us"; the contact details themselves under an answer that points to customer support |

Until 2026-12-24 the footer had a column "Help" with "How it works", "Delivery and payment", "FAQ" and "Your account". The owner took the first two out of the footer that day; both pages are still there, in the sitemap, and linked as the table says.

The header has no help link.

### How it works

`src/app/[locale]/(shop)/how-it-works/page.tsx`, in a column of `max-w-4xl`:

1. The heading "How it works" and an intro.
2. Three numbered steps on glass cards, side by side from `md`: "Choose", "Pay", "Delivered". Their texts are the fixed texts `home.step1Title` to `home.step3Text`.
3. "Collect coins" (anchor `#coins`), only while the coins programme is switched on: an intro, the rules of the programme with the figures of the API (`RewardsRules`), and the link "Your coins" to the account. See [Rewards](rewards.md).
4. "Questions and answers": six fixed questions with their answers, all open, as one list on a glass panel.
5. The button "Shop now", which leads to all products.

| Question | Text key |
| --- | --- |
| "Do I need an account?" | `help.howItWorks.q1`. The answer (`a1`) since 2027-01-01: "You can browse and fill your cart without one. You can order as a guest or with an account; with an account your cart comes with you and you see your orders in one place." Until then it said that ordering needs a sign-in, which is not so since the guest checkout |
| "How do I pay?" | `help.howItWorks.q2` |
| "When does my order arrive?" | `help.howItWorks.q3` |
| "Can I change or cancel my order?" | `help.howItWorks.q4` |
| "What if something is missing or damaged?" | `help.howItWorks.q5` |
| "Why can I not order a product right now?" | `help.howItWorks.q6` |

These six are texts of the shop in `messages/en.json` and `messages/de.json`; the admin cannot edit them. The page hands them to search engines as a `FAQPage` block of structured data. The questions the admin keeps are a separate page, the [FAQ](faq.md).

### About us

`src/app/[locale]/(shop)/about-us/page.tsx` (owner, 2026-12-24), the page behind "About Radhe" in the footer: what Radhe Foods is, what it is for and what it promises its customers, written for visitors and for the search and answer engines that describe the shop. From top to bottom:

| Part | Content | From |
| --- | --- | --- |
| Head, on strong glass | The label "About Radhe", the one `h1` "Authentic Indian groceries, delivered across Germany" · "Authentische indische Lebensmittel, deutschlandweit geliefert", an intro, and the buttons "Browse the range" (all products) and "All categories" | Texts of the shop (`about`) |
| "Who we are" and "Our mission" | Two cards side by side from `lg`: the story in two paragraphs with the link "How ordering works", and the mission on leaf glass | Texts of the shop |
| "What we stand for" | Four cards: "An authentic range", "In stock in Germany", "Clear prices", "Secure payment" | Texts of the shop |
| "Our commitment to you" | Three cards, each with a link: delivery across Germany ("Delivery and payment"), "If something is not right" ("Legal Guarantee"), "People who answer" ("FAQ") | The delivery time (`delivery.estimate`), the amount that frees delivery (`deliveryFee.freeFrom`) and the days for a return (`returns.windowDays`) are the settings'; a sentence whose figure is missing is left out, and with a return window of 0 days the card says "Tell us about it. We look at every case and put it right." |
| "How to reach us" | The email address (a `mailto:` link), the phone number (a `tel:` link), the times of the customer service, and the postal address with the country of the page's language | `footerContact` of the settings, as in the footer. A detail that is not stated has no row; without any, the card is left out and the questions take the width |
| "Questions about Radhe" | Four questions with their answers, all open | Texts of the shop; the answer about delivery carries the delivery time of the settings |

The page states nothing the shop cannot stand behind: no year of founding, no number of customers or products, no award. Its figures are the admin's and change with the panel within five minutes. It hands three blocks of structured data to search engines: `AboutPage` with the company as its subject (`Organization` with the email address, the phone number as dialled, and `sameAs`: the profiles of the footer), the breadcrumb, and `FAQPage` with the four questions exactly as the page shows them. The title is "About us | Radhe" · "Über uns | Radhe"; the page is in the sitemap with priority 0.6.

### Delivery and payment

`src/app/[locale]/(shop)/delivery-and-payment/page.tsx`, six glass panels in a column of `max-w-3xl`:

| Section | Content | Figures from |
| --- | --- | --- |
| "Where we deliver" | Every address in Germany; own driver or a parcel with DHL or Hermes | Fixed text |
| "Delivery fee" | A table of fee steps by order value; or, where delivery is priced by the box, what a box holds, the value of goods that makes a box free and the fee per paid box | The settings of the API |
| "Delivery time" | "Paid orders are packed and on their way soon. Delivery time: 2 to 4 working days." and a note that it is an estimate | The settings: the estimate in the language of the page |
| "Payment at checkout" | The ways of paying the API names now, one per line, on the payment page of Stripe (no list while it names none); when the order is confirmed | `GET /v1/store/payment-methods` ([payments](payments.md#the-sentences)); the rest is fixed text |
| "Cancellation" | In the account, until the order is on its way | Fixed text |
| "Returns" | "Within 14 days after delivery you can ask in your account to send products back. …" and the link "Your right of withdrawal" | The settings: the return window in days |

| State | What shows |
| --- | --- |
| The settings cannot be loaded | Fee: "The delivery fee is shown in your cart before you order." Time: "The delivery time is shown in your cart and on your order." Returns: "Please contact us if something is wrong with your delivery." The page never shows the error page |
| No fee step in the settings | The same fee sentence |
| A return window of 0 days | The same returns sentence |
| No estimate in this language | The same time sentence |

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| The fee steps, the estimate, the return window, the box rules | Printed as sent; the shop computes no fee | The API (`GET /v1/store/settings`); see [Shipping](shipping.md) |
| Which fee section shows | The box rules when the settings say `shipping.boxBased` and carry both `feeTiers` and `boxCapacity`; else the flat steps | `src/app/[locale]/(shop)/delivery-and-payment/page.tsx` |
| The label of a flat fee step | Steps sorted by `minOrderValue`; the first reads "under {next}", a middle one "{from} to under {to}", the last "from {from}" | The page |
| The label of a box fee step | Tiers sorted by `upTo`, the open one last; "up to {amount}", the open one "above {previous}", a single open tier "any order value" | The page |
| A fee of 0 | "Free", in green | The page |
| Whether the coins section shows | Only when `GET /v1/store/rewards/program` answers `enabled: true`; off, missing or unreachable all hide it | `programOf` in the "How it works" page |

Worked example with the settings of the mock API (`deliveryFee.tiers`: `{ "minOrderValue": 0, "fee": 499 }`, `{ "minOrderValue": 5000, "fee": 0 }`; estimate "2 to 4 working days"; `returns.windowDays` 14):

| Order value | Delivery fee |
| --- | --- |
| under €50.00 | €4.99 |
| from €50.00 | Free |

## Data and API

| Call | Made by | Kept | When it fails |
| --- | --- | --- | --- |
| `GET /v1/store/settings` | The server (`getSettings` in `src/features/catalogue/data.ts`), for "Delivery and payment" | 300 seconds (`REVALIDATE.settings`, tag `settings`) | `null`: the fallback sentences above |
| `GET /v1/store/rewards/program` | The server, for "How it works" | 300 seconds | No coins section |
| `GET /v1/store/payment-methods` | The server (`getPaymentWays` in `src/features/payments/data.ts`), for the sentences about paying of the three pages | 300 seconds (`REVALIDATE.payments`, tag `payments`) | An empty list: the sentences name no way of paying |

"Delivery and payment" is rendered at every visit (`revalidate = 0`, since 2026-12-20) from the settings the server keeps for 300 seconds, so a change of the threshold, the fees or the weight of a box in the admin panel shows within five minutes. Until then the page itself was kept for 300 seconds on top of the kept settings and could be two intervals behind, longer on a page nobody visited: the owner saw "up to 25 kg" on it while the panel and the product page said 30. Every figure of the fee section is the API's: the weight of a box (`shipping.boxCapacity`), the amount that frees a box (`shipping.freeThresholdPerBox`), the fee steps with their order values (`shipping.feeTiers`), or under the flat fee `deliveryFee.tiers`; the delivery time is `delivery.estimate` and the days to return `returns.windowDays`. Both pages are in the sitemap. The browser calls nothing.

## Ways to reach Radhe Foods

| Way | State in the shop |
| --- | --- |
| Problem report on a delivered order | Built, for signed-in customers: what went wrong, a text, photos. See [Returns and reports](returns-and-reports.md) |
| Return request | Built, for signed-in customers, within the return window. See [Returns and reports](returns-and-reports.md) |
| Support email address | The one the admin keeps in the panel (`footer.company.email` of the settings): the footer and "About us" show it, and since 2027-01-01 the `Organization` structured data of the home page carries it too (`organizationJsonLd` in `src/lib/seo/json-ld.tsx`, with the address of `footerContact`), left out when the settings state none. Until that day the home page took it from a variable of the host ("NEXT_PUBLIC_SUPPORT_EMAIL", by default another address than the imprint's); the variable is gone and no code reads it |
| WhatsApp | No button and no chat. `NEXT_PUBLIC_FEATURE_WHATSAPP=true` shows, in the profile of the account, a WhatsApp number and the consent "Yes, tell me by WhatsApp when my order is on its way." (`src/components/account/profile-view.tsx`). That is a choice about messages from Radhe Foods, not a way to write to it. See [Account](account.md) |
| The footer | On every shop page, under "Support" (since 2026-12-24; "Help and contact" from 2026-12-18): the email address (a `mailto:` link) with "The fastest way to reach us.", and the phone number (a `tel:` link) with "Customer service hotline" and the times it is answered, each with a button that copies it ([footer](header-navigation-footer.md#footer)). Since 2026-12-20 the footer also leads to the shop's profiles on other sites, each in a new tab, and all of these details are the admin's: kept in the admin panel, read with the settings, and left out where the company states none. The postal address and the opening hours as rows of their own left the footer on 2026-12-24 |
| "About us" | The card "How to reach us": the same email address and phone number, the times of the customer service and the postal address |
| The shop's own legal texts | The legal guarantee and the accessibility statement list the email address, the phone number with its times and the postal address, filled in from the same settings ([Legal pages](legal-pages.md)) |
| "Withdraw from a contract" | A form that declares a withdrawal to the shop through the API, which confirms it by email ([Legal pages](legal-pages.md#withdraw-from-a-contract)) |
| The imprint | The page for the provider's contact details. From the file of the shop it shows placeholders for the phone number and the email address until they are filled in or the text is published in the admin panel. See [Legal pages](legal-pages.md) |
| The reference of an error | An unexpected error shows "Reference for our support: {requestId}", a number to quote; no address stands beside it. See [Error pages](error-pages.md) |

Several texts ask the customer to "contact us" or "contact Radhe" (a return window of 0 days, a blocked account, an order that can no longer be cancelled, an item too heavy to ship, an account that cannot be deleted yet). None of them carries a link or an address; on a shop page the footer below does.

No value of these details is written into the shop. Where the settings state none, the footer, "About us" and the legal texts show none, and "Withdraw from a contract" points to the imprint.

## Not built

Confirmed by a search of `src` for contact pages, `mailto:`, `tel:`, `wa.me` and the names of chat services (the `mailto:` and `tel:` links are the footer's, those of "About us", the email address in the shop's own legal texts and the email the page "Withdraw from a contract" prepares):

- A contact page or contact form.
- A chat with a person. Since 2026-12-28 the shop has the [AI chatbot](chatbot.md), while the admin has it switched on: an assistant of the API that answers questions and gives these contact details; its link "Contact customer support" leads to "How to reach us" on "About us" (`#about-contact`).
- A WhatsApp button or link to a chat with Radhe Foods.
- A phone number or an email address beside the texts that ask to "contact us", on an error page or in the cart: they stand in the footer and on "About us".
- On "About us": a team, a history with dates, pictures of the shop or its warehouse, figures about the shop (customers, products, years) and texts the admin can edit. The page is a text of the shop.
- A problem report or a return request for an order placed as a guest, and a message to Radhe Foods that is not about a delivered order.
- A search within the help pages, and help texts the admin can edit apart from the FAQ and the legal pages.

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/how-it-works/page.tsx` | The steps, the coins section, the six fixed questions with their structured data |
| `src/app/[locale]/(shop)/delivery-and-payment/page.tsx` | The six sections with the figures of the settings and their fallbacks |
| `src/features/catalogue/data.ts` | `getSettings`: the settings, `null` when they do not arrive |
| `src/components/rewards/rewards-rules.tsx` | The rules of the coins programme as shown on "How it works" |
| `src/app/[locale]/(shop)/about-us/page.tsx` | "About us": its parts, the figures and details of the settings, its structured data |
| `src/features/footer/contact.ts` | `footerContact`: the email address, the phone number, the times and the address from the settings |
| `src/components/shell/footer.tsx` | The columns "About us & FAQ" and "Support" |
| `src/config/env.ts` | `features.whatsapp`, `isFeatureEnabled` |
| `src/lib/seo/json-ld.tsx` | `organizationJsonLd`: the one place the support address is used. `aboutPageJsonLd` and `faqPageJsonLd`: the structured data of "About us" |

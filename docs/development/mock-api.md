# The mock API

`mocks/` is a stand-in for the backend (`radhe-api`) that runs on the development computer: `npm run dev:mock` starts it on port 3000. It answers in the shapes and with the error codes of the backend's documents ([reference/backend/](../reference/backend/README.md)), from fixtures kept in memory; a restart forgets everything. The unit tests, the browser tests, the smoke test and the build check all run against it.

The mock is not the authority: where it and the real API differ, the API is right and the mock is fixed. It reads its TypeScript at the start, so **restart it after changing a file of `mocks/`**.

## 1. What it holds

| File | Holds |
| --- | --- |
| `mocks/server.ts` | The server, every route of the store API, and the test controls. The newsletter sign-up of 2026-12-18 lives here whole: a visitor's address gets a record, the address of an account switches the news of the account on, and the unsubscribe link serves both. Since 2026-12-20 it has the call of the signed-in customer too (`POST /v1/store/me/newsletter`: `401 AUTH_TOKEN_INVALID` without a live session, a body of `consent: true` and nothing else), and it keeps with the yes that switches the news of an account on where it was given and whether signed in, as the API does: signed in for the call of the account and the switch of the profile, and for the public call only when it carries a live session of that very account. No route of the shop answers that record. It has no limit of sign-ups per minute, and an account made later does not take a record over |
| `mocks/state.ts` | The state in memory: customers, sessions, carts, orders, wishlists |
| `mocks/views.ts` | How the state becomes the answers of the API |
| `mocks/data/` | The fixtures: catalogue, banners, FAQ, blog, discount codes |
| `mocks/orders.ts`, `mocks/payments.ts` | Orders, the bill, and the page that stands in for Stripe Checkout. Since 2026-12-25 both checkouts take `billingAddress` as the API does: checked like a delivery address, refused with the field named `billingAddress.{field}` (also for `phone`, `label` and `isDefault`), kept with the order only when it differs from the delivery address; an order answers `billingAddress` and `billingSameAsDelivery`, and its invoice is made out to the billing address and names `deliveryAddress` beside it |
| `mocks/shipping.ts` | A copy of the backend's rules of delivery by the box, switched off at the start |
| `mocks/stock-alerts.ts` | The backend's rules of "Notify me" in memory: one request per address and pack size, the confirmation of a visitor, the limits. Switched off at the start |
| `mocks/discounts.ts`, `mocks/rewards.ts`, `mocks/issues.ts`, `mocks/content.ts`, `mocks/multipart.ts`, `mocks/errors.ts` | Discount codes, coins, problem reports, FAQ and blog, uploads, the error answers |
| `mocks/demo.ts` | The demo account with its orders |
| `mocks/testing.ts` | Helpers for tests that run the shop's API client against the mock |
| `mocks/*.test.ts` | Tests of the mock through the shop's own client: they hold the contract between the two |

## 2. Accounts

| What | How |
| --- | --- |
| Sign up | Any address with a password of eight or more characters. The API answers `202` and waits for the six-digit code of the email; the mock prints it in its terminal, and `GET /__mock/tokens?email=…` answers it as `signupCode` |
| Demo account | `demo@radhefoods.de` with the password in `mocks/demo.ts` (created at the first sign-in): a profile, an address and orders in every state |
| A blocked account | `blocked@example.com` answers "account blocked" with whatever password it is first given |
| Forgot password | The reset link is printed in the mock's terminal; `GET /__mock/tokens?email=…` answers its token as `passwordReset` |

## 3. Payment

"Buy now" and "Pay now" lead to a page of the mock that stands in for Stripe Checkout (`GET /__mock/stripe/{orderNumber}`): it offers the ways of paying that are switched on (`GET /v1/store/payment-methods`; all six at the start: cards, Apple Pay, Klarna, Google Pay, PayPal, Link). Card, Klarna, the two wallets and Link pay at once (a wallet as a card with `payment.wallet`), PayPal a few seconds after the return, cancel leads back to the order. Paying takes the stock, issues the invoice and empties the cart; a product that sold out meanwhile cancels the order. Cancelling a paid order issues its cancellation invoice (a credit note with `creditReason: "cancellation"` over what the bill still held, once per invoice) and raises `payment.creditedAmount`; as with the API, the answer of the cancel call is from before that step. The demo order RF-1088 has one. [Payments](../features/payments.md) describes what the shop does on the way back.

## 4. Sample data

| What | Values |
| --- | --- |
| Products | The fixtures of `mocks/data/catalogue.ts`: products in several pack sizes, one on sale, one sold out, one with eight units left, one with a minimum quantity, one at 19 % VAT, one without a picture. Pictures are generated placeholders labelled "mock picture" |
| Long descriptions of categories | In `mocks/data/catalogue.ts`: "Rice" has one in English and in German, with every kind of formatting the API lets through (three heading levels, both lists, a quote, a line, a table with caption, head, body and foot, the four alignments, a link of the shop and one to a new tab); "Spices" has an English one only, so `?locale=de` answers `richDescription: null`; every other category answers `null`. The mock stores the HTML as written and does not clean it |
| Discount codes | `DIWALI10` (10 %), `WELCOME5` (5 € from 20 € of goods, once per customer), `NOSALE15` (not on reduced products), `FREESHIP` (free delivery), and one code for each refusal: `PAUSED`, `SOON`, `OLDTIMES`, `GONE`. For some products only (2026-12-15): `RICE10` (10 % off the rice and the categories under it), `MDH15` (15 % off the brand MDH), `GATERICE5` (5 € off India Gate rice: a category and a brand); a cart with none of their products is refused with `no_matching_products`. For some customers only (2026-12-24): `MEMBERS10` (10 %, customers with an account), `VIP10` (10 %, for `gita@example.com` and `priya@example.com`) and `FRIENDS5` (5 €, for `anna@example.com`); a guest confirms the address with six digits, which the mock prints in its terminal and answers as `discountEmailCode` of `GET /__mock/tokens?email=…`, and it sends them only to an address the code is for. Typed in any case |
| Banners | Fixtures of `mocks/data/banners.ts`: live, switched off and scheduled ones |
| Homepage sections | Fixtures of `mocks/data/homepage.ts`: six sections (categories, bestsellers, deals, brands, new arrivals, a category), behind a switch that starts off. "Top Categories" is laid out as a grid (`displayLayout: "full_grid"`), the others as rows. Every section answers `bestsellerTag` (homepage.md 1.5): `true` for a section of products whose switch is on and always for the source `bestsellers`, else `false`; no fixture has the switch on. The items are read from the catalogue at every answer by the rules of homepage.md, section 2: the limit, sold-out products shown or hidden, an entry shown once, a section without items left out. The bestsellers count the paid orders of the mock by the day they were placed; a period per section is not played |
| Footer | In `mocks/state.ts`: the company "Radhe Foods" with `info@radhefoods.de`, the invented number "+49 155 12345678" and the invented address "Hauptstraße 1", "67655 Kaiserslautern"; the opening times "Monday to Friday" · "Montag bis Freitag" and "9:00 to 17:00" · "9:00 bis 17:00 Uhr"; the four social media links (Instagram, Facebook, X, Reddit), all switched on. The links and the opening times are the defaults of the API |
| FAQ and blog | Fixtures of `mocks/data/faq.ts` and `mocks/data/blog.ts` |

## 5. Environment of the mock

| Variable | Effect |
| --- | --- |
| `MOCK_PORT` | The port (`PORT` when unset, else 3000) |
| `MOCK_LATENCY_MS` | Every answer waits this long: `MOCK_LATENCY_MS=800 npm run dev:mock` shows the loading states |
| `MOCK_ACCESS_TTL_SECONDS` | How long a session's access lasts: `20` shows the refresh happen |
| `MOCK_STRIPE` | `off` starts the mock without online payment |
| `CORS_ORIGINS` | The origins the mock answers to; the shop on port 3001 when unset |
| `SHOP_URL` | Where the payment page sends the customer back to |

## 6. Test controls

Routes under `/__mock/` are not part of the real API. They do what an admin, Stripe or the passing of time would do, for tests and for looking at a state of the shop. All take JSON; the exact fields are beside each route in `mocks/server.ts`.

| Route | Does |
| --- | --- |
| `POST /__mock/reset` | Back to the fixtures: every test starts with it |
| `GET /__mock/tokens?email=…` | What the emails would carry: `signupCode`, `passwordReset`, `unsubscribe` (the token of the unsubscribe link), the customer's `referralCode`, and `discountEmailCode`, the six digits that confirm an address for a discount code (2026-12-24; `null` when none was sent, and answered for an address without a customer too) |
| `POST /__mock/discount-email-proofs/expire` | The two hours of every proof of an email address are over, as if the guest had waited (2026-12-24) |
| `POST /__mock/stock` | Sets the stock of a pack size (`variantId`, `quantity`) |
| `POST /__mock/price` | Changes the price of a pack size (`variantId`, `price`) |
| `POST /__mock/automatic-discount` | An automatic discount as the admin would set it (2026-12-15): `percent` with `brand` or `category` (a slug) or both, `exclude` (ids of pack sizes the rule leaves out) and `priorPrices` (by pack size, the lowest price of the 30 days before, where it is not the regular price). One rule at a time; a lower sale price stays the price; a body without `percent` takes the discount away, and so does a reset |
| `POST /__mock/shipping` | Delivery by the box: `{ enabled: true }` switches it on; the same call sets `freeThresholdPerBox`, `maxBoxWeight`, `boxTareWeight`, `feeTiers`, `countries`, `overweight` and the weights of pack sizes (`weights: [{ variantId, shippingWeight, shipsSeparately }]`) |
| `POST /__mock/rewards` | Changes the rules of the coins or adjusts a balance |
| `POST /__mock/stock-alerts` | "Notify me": `{ enabled: true }` switches it on. `guestConfirmation` is still taken and changes nothing: since 2026-12-26 a visitor always confirms by the link of an email, as in the API |
| `GET /__mock/stock-alerts?email=…` | The requests of an address, each with its `status`, `locale`, `cycle` and the tokens its emails would carry (`confirmToken`, `unsubscribeToken`) |
| `POST /__mock/stock-alerts/run` | What the API does every five minutes: the customers who wait for a pack size that can be ordered again are marked as told |
| `POST /__mock/newsletter` | The newsletter field of the footer: `{ enabled: false }` switches the sign-up off (the settings say so, and `POST /v1/store/newsletter` and `POST /v1/store/me/newsletter` answer `409 NEWSLETTER_DISABLED`). On at the start, as in the API |
| `GET /__mock/newsletter?email=…` | What is recorded for an address: `subscriber` (with `status` `pending`, `subscribed` or `unsubscribed`), `account` (whether the news of the account are on, and how the yes was given), `accountRequest` (the address of an account waits for its link), and the tokens its emails would carry (`confirmToken`, `unsubscribeToken`) |
| `GET /__mock/withdrawals?email=…` | The declarations of a withdrawal of an address, each as the status page is told, with its `id` and the `token` of its status link |
| `POST /__mock/withdrawal` | The shop decides about a declaration: `{ id, action: "accept" \| "reject" \| "complete" }`, with `settlement` (`return` by default, `order_cancelled`, `manual`), `reason` (`period_expired` by default) and `note` |
| `GET /__mock/newsletter?email=…` | What is recorded for an address without an account (`subscriber`: `email`, `locale`, `status`, `subscribedAt`; `null` for an address that never signed up or has an account), what the admin's list would read from the account of the address (`account`: `marketingOptIn`, and `consent` with `source` (`footer`, `profile`) and `signedIn` for the yes that switched the news on, `null` before the first yes; `account` is `null` for an address without an account) and `unsubscribeToken`, the token the link of its emails would carry (it begins with `n.`) |
| `POST /__mock/order` | Moves an order along: process, dispatch, deliver, refund |
| `POST /__mock/payment` | What Stripe would report about a payment page: settle, fail, expire |
| `POST /__mock/stripe` | Online payment configured or not |
| `POST /__mock/payment-methods` | The ways of paying that are switched on "at Stripe": `{ "methods": ["card", "paypal"] }` is the whole list (cards are always offered, as in the API; the order stays the API's), `{ "answering": false }` makes `GET /v1/store/payment-methods` fail with 503 and `true` lets it answer again. The answer is the state after the change. The shop keeps the list five minutes on its server ([payments](../features/payments.md#the-ways-of-paying)) |
| `POST /__mock/cookie-consent` | The cookie banner and the record of carts: `{ "enabled": false }` switches the banner off; `{ "kinds": ["analytics"] }` is the whole list of the optional kinds that are offered (a kind that is switched on raises the version); `{ "askAgain": true }` raises the version; `{ "answering": false }` makes both calls fail with 503; `{ "recording": false }` makes only the recording of a decision fail; `{ "tracking": false }` switches the record of carts off |
| `GET /__mock/consent` | What the mock recorded: `version`, `decisions` (each with `consentId`, `action`, `choices`, `source`, `locale`) and `carts` (each with `cartKey`, `consentId`, `items`, `sends`, and `customerId` or `orderNumber` once a sign-in or a guest order named the key; since 2026-12-27 `source`, the first `visit` the cart was told, `checkoutViewed`, and `previews`, how often the cart was priced with its key) and `visits` (what `POST /v1/store/cart/visit` left for a customer: `customerId`, `source`, kept only with a choice that allows analytics, `checkoutViewed`, `calls`; the mock answers `recorded: false` while the customer's cart is empty) |
| `POST /__mock/return` | The admin's decision about a return: approve, reject, complete |
| `POST /__mock/issue` | The admin's decision on a problem report: review, resolve, reject |
| `POST /__mock/review` | The admin's decision on an order review |
| `POST /__mock/customer` | Blocks or unblocks a customer (`{ email, blocked }`). `{ email, marketingOfBefore: true }` makes the customer one who said yes to news before 2026-12-27: the news are on, and `communication.marketingCoversCartReminders` is `false` until the yes is renewed with `marketingWordingVersion` (the version of the settings; any other number changes nothing) |
| `POST /__mock/cart-recovery` | A reminder email of a cart went out (2026-12-27): `{ status?, customerType?, items? }` with `status` `ready` (default), `ordered` or `empty`, `customerType` `guest` (default) or `registered`, and `items` as pack sizes of the catalogue (`variantId`, `quantity`). Answers `201 { token }`, the token of the button "Back to my cart"; `GET /v1/store/cart-recovery/{token}` then answers as the API does (`items` only for a guest's cart that is ready, `signInRequired` for an account's), and `404 CART_RECOVERY_LINK_INVALID` for any other token. The words of the box for news are version 2 in the mock, as in the API |
| `POST /__mock/chatbot` | The AI chatbot (2026-12-28), off at the start as in the API: `{ "enabled": true }` switches it on (`chatbot.enabled` of the settings, `GET /v1/store/chat`). `answering: false` lets the model "fail", so every reply is the fallback with the contact details; `failing: true` answers `503` to a message; `throttled: n` answers `429` to the next `n` messages; `messageLength` and `messagesPerConversation` set the two limits; `shopHost` names the host the mock writes into links to the shop (default `localhost:3001`). The mock's assistant is a script in `mocks/chat.ts`, not a model: "delivery" answers with a link to the shop, "parcel" with a carrier's link, "human" with the contact details, "order" by whether a customer is signed in, any word that finds a product with its card |
| `GET /__mock/chatbot` | The conversations the mock keeps: `items`, each with `key`, `customerId`, `locale` and `messages` |
| `POST /__mock/banners` | `{ enabled: false }` answers no banner at all |
| `POST /__mock/homepage` | The homepage as the admin arranges it (2026-12-19). `{ enabled: true }` switches the admin's page on, with the fixture sections; off at the start, as in the API. `sections` replaces the sections, in display order: each needs `title` (a text, or `{ en, de }`) and `type`, and takes `source`, `items`, `categoryId` or `category` (a slug), `salesPeriodDays`, `maxItems`, `displayLayout` (`horizontal_scroll` unless said, or `full_grid`; any other text is kept and answered, to play an API that knows a later layout), `bestsellerTag` (since 2026-12-28: the admin's switch of the Bestseller tag, off unless said; `true` on a section of categories or brands answers `400`, as in the API; `null` leaves the field out of the answer, to play an API that does not send it yet), `hideSoldOut`, `showSeeAll`, `seeAllUrl` and `isActive` (on unless said). `failing: true` lets `GET /v1/store/homepage` answer `500`, as an API that is away would. `sold: { "<product id>": 3 }` (since 2026-12-27) says how many units of which product were sold, beside the paid orders, so that a section with the source `bestsellers` has something to show without an order being placed and paid; it replaces what was said before, and `{}` takes it back |
| `POST /__mock/footer` | The footer as the admin keeps it in the panel (2026-12-20). Every part is optional and a part that is left out stays: `company` takes any of `name`, `email`, `phone` (`null` states none) and `addressLines`, and keeps the fields it does not name; `openingDays` and `openingHours` are `null` or `{ en, de? }` (German falls back to English in the answer); `socialLinks` is the whole list in display order, each `{ network, url, isActive? }` (on unless said), and only the links that are on are answered. `answered: false` leaves `footer` out of the settings, as an API older than 2026-12-20 would |
| `POST /__mock/legal/publish` | Publishes a legal page that was a draft, or takes it back (`type`, `published`) |
| `POST /__mock/legal/republish` | Publishes a new version of a legal text |

## 7. Looking at the shop with real data

The built shop can read the deployed API without changing it: `API_INTERNAL_URL=https://api.radhefoods.de npm run start` makes the server pages ask the real API (public `GET` requests only), while the browser still talks to the mock. Pages keep their cached copy for their lifetime ([rendering and caching](../architecture/rendering-and-caching.md)), so a page shows the new source at its second request after that time.

# Backend reference: the contracts the shop was built against

Copies of documents of the backend (`radhe-api`), as they were when the shop's side of each feature was built. They say what the API does: its routes, fields, rules and error codes. The shop's own documents ([api/](../../api/README.md), [features/](../../features/README.md)) say what the shop does with them, and link here instead of repeating the backend's rules.

**These are copies, kept as they were written.** They are never edited to match the shop. The living documents are in the backend's repository, `radhe-api/docs/`; when a copy and the backend disagree, the backend is right and the copy is replaced by a new one. The checker of the documentation leaves this folder alone: the copies name files of the backend's old layout that do not exist here.

## 1. The documents

| Document | Holds | State of the copy | In the backend today (`radhe-api/docs/`) |
| --- | --- | --- | --- |
| [store-api.md](store-api.md) | The reference of every call of the store API, in numbered sections. New in this copy (2026-12-24, second copy of the day; not built in the shop when it was copied, built on 2026-12-25, see [Catalogue](../../features/catalogue.md#the-long-description-of-a-category); the brief is `radhe-api/docs/integration/prompts/retail-website-category-description.md`): the long description of a category, `richDescription` of `GET /v1/store/categories/{slug}` (section 7: HTML in the language of the request or `null`, cleaned by the API, answered by this call only, shown on the first page of the product list only). From the first copy of 2026-12-24 (not built in the shop when it was copied, built on the same day, see [Discount codes](../../features/discount-codes.md#who-a-code-is-for); the brief is `radhe-api/docs/integration/prompts/retail-website-discount-customer-eligibility.md`): who may use a discount code (section 9.6, "Who may use a code": the reasons `sign_in_required`, `email_required`, `email_verification_required` and `email_not_eligible`, `discount.message` on the bill and `details.messages` on the refusal, and the two calls with which a guest confirms the email address), and `email` and `discountEmailToken` of the cart preview with `discountEmailToken` of the guest checkout (section 20). This copy also has section 31 (withdrawal declarations), `youtube` among the social links of the footer (section 6) and the legal pages `guarantee` and `accessibility`, which the backend added earlier on the same day. From the copy of 2026-12-20 (second copy of the day; built in the shop on the same day, see [Home page](../../features/home.md#the-layout-of-a-section) and [Header, navigation and footer](../../features/header-navigation-footer.md#footer); the brief is `radhe-api/docs/integration/prompts/retail-website-homepage-layout-and-footer.md`): `footer` of the settings (section 6: the company's name, email address, phone number and address, the opening days and hours, the social media links that are switched on), and `displayLayout` of a homepage section (section 30: `horizontal_scroll` or `full_grid`). From the copy before, of the same day: in section 29, `POST /v1/store/me/newsletter` for a signed-in customer who signs up with the address of the account, and the table "Which call the footer sends" (built in the shop on the same day, see [Header, navigation and footer](../../features/header-navigation-footer.md#rules); the brief is `radhe-api/docs/integration/prompts/retail-website-newsletter-signed-in.md`). From the copy of 2026-12-19: section 30 (the homepage sections, `GET /v1/store/homepage`; built in the shop on the same day, see [Home page](../../features/home.md)). From the copy of 2026-12-18: section 29 (the newsletter sign-up for visitors, `POST /v1/store/newsletter`), `newsletter.enabled` of the settings (section 6), and the unsubscribe link that serves an address without an account too (section 4). From the copies before: the cancellation invoice of a cancelled paid order, a credit note with `creditReason: "cancellation"` (section 11, and "Credit note reasons" in section 13), and what `creditedAmount` holds after a cancellation (section 10). From the copies before: `pricing.lowestPriorPrice` and the meaning of `salePrice` and `onSale` with automatic discounts (section 7), `discount.scope` and the reason `no_matching_products` of a discount code, item 24 of the checklist; section 28 (product search), `search` and `sort=relevance` in section 7, item 23 of the checklist | 2026-12-24, from the working tree of `radhe-api` on top of commit `8c5bc55` (not committed there yet) | `api/store-api.md` |
| [category-descriptions.md](category-descriptions.md) | The long, formatted description of a category and sub-category, written by the admin in a rich text editor (2026-12-24; not built in the shop when it was copied, built on 2026-12-25, see [Catalogue](../../features/catalogue.md#the-long-description-of-a-category); the brief is `radhe-api/docs/integration/prompts/retail-website-category-description.md`): the rules (section 2: one text per language, no text of the other language in its place, answered for one category only), the HTML the API sends (section 3), `richDescription` of `GET /v1/store/categories/{slug}` (section 5), what the website builds (section 7: below the product list and its page numbers, rendered on the server, on the first page only, hidden when `null`). Its links to its neighbours follow the backend's paths and do not resolve here | 2026-12-24, from the working tree of `radhe-api` on top of commit `8c5bc55` (not committed there yet) | `features/category-descriptions.md` |
| [invoices.md](invoices.md) | Invoices and credit notes: when each is issued, the cancellation invoice of a cancelled paid order (section 1), how the PDF reads, with "Rechnungskorrektur" and "Stornorechnung" in German (section 2). Its links to its neighbours follow the backend's paths and do not resolve here. The shop names the documents after it since 2026-12-17 ([Orders](../../features/orders.md#how-a-document-is-named)) | 2026-12-17, from the working tree of `radhe-api` on top of commit `a289544` (not committed there yet) | `features/invoices.md` |
| [automatic-discounts.md](automatic-discounts.md) | Automatic discounts of 2026-12-14: the admin reduces the prices of brands and categories without a code. The rules (section 2), the 30-day reference price `pricing.lowestPriorPrice` (section 4), what the store API answers (section 7). Reduced prices arrive in the fields the shop already shows; the reference price line is on the product page since 2026-12-15 ([Prices and availability](../../business-logic/prices-and-availability.md#automatic-discounts-and-the-lowest-price-of-the-last-30-days)). The brief is `radhe-api/docs/integration/prompts/retail-website-discounts.md` | 2026-12-14, the same working tree | `features/automatic-discounts.md` |
| [discount-codes.md](discount-codes.md) | Discount codes of the checkout page. New in this copy (2026-12-24; not built in the shop when it was copied, built on the same day, see [Discount codes](../../features/discount-codes.md#who-a-code-is-for); the brief is `radhe-api/docs/integration/prompts/retail-website-discount-customer-eligibility.md`): customer eligibility (section 2.2: a code for all customers, for customers with an account or for some email addresses, and the four reasons with their English and German texts), `discount.message` and `details.messages` (section 5), how a guest confirms the email address (section 5.1), and the fields of the guest calls (section 9). From the copy before: the codes for categories and brands of 2026-12-14 (section 2.1) with `discount.scope` on the bill and the reason `no_matching_products`, built in the shop since 2026-12-15 ([Discount codes](../../features/discount-codes.md)). Its links to its neighbours follow the backend's paths and do not resolve here | 2026-12-24, from the working tree of `radhe-api` on top of commit `db80316` (not committed there yet) | `features/discount-codes.md` |
| [search.md](search.md) | The product search of 2026-12-14: what is searched, how a search is read (slips, sounds, other names, pack sizes), the order of the answers, corrections and "Did you mean?", `GET /v1/store/search/suggest` for the dropdown with its limits and marks, what the shop does and what to test (sections 8 and 10). The shop is built against it since 2026-12-14 ([Search](../../features/search.md)). The brief was `radhe-api/docs/integration/prompts/retail-website-search.md` | 2026-12-14, the same working tree | `features/search.md` |
| [stock-alerts.md](stock-alerts.md) | Back-in-stock emails ("Notify me"): the rules, the statuses, the calls, the errors, what the website and the admin panel do | 2026-11-26 | `features/stock-alerts.md` |
| [customer-auth.md](customer-auth.md) | Sign-up, sign-in and password recovery with email and password | 2026-10-18 | `features/customer-accounts.md` |
| [customer-accounts.md](customer-accounts.md) | The sign-up code, guest checkout, closing an account, address labels, the account overview, several wishlists, referrals, problem reports | 2026-11-16 | `features/customer-accounts.md`, `features/referrals.md`, `features/problem-reports.md` |
| [wishlist.md](wishlist.md) | The first wishlist: one list per customer, the preview for visitors, the merge | 2026-10-19 | `features/wishlist.md` |
| [product-display-order.md](product-display-order.md) | The admin's order of products and the three listing views | 2026-10-24 | `features/product-display-order.md` |
| [variant-images.md](variant-images.md) | Pictures per pack size | 2026-11-11 | `features/product-images.md` |
| [banners.md](banners.md) | The slides of the home page | 2026-10-19 | `features/banners.md` |
| [newsletter.md](newsletter.md) | The newsletter: signing up in the footer, and since 2026-12-20 the call of the signed-in customer (section 1, "Signing up"); how a yes is recorded as given signed in or as a guest (section 1, "The subscription source"); what the shop does (section 5). Its links to its neighbours follow the backend's paths and do not resolve here. The field in the footer is built ([Header, navigation and footer](../../features/header-navigation-footer.md#footer)), and since 2026-12-20 it sends the call of the signed-in customer for the address of the account; the copy's own line "Retail website" still reads "not started", as the backend wrote it that day. The brief is `radhe-api/docs/integration/prompts/retail-website-newsletter-signed-in.md` | 2026-12-20, from the working tree of `radhe-api` on top of commit `bf73ae1` (not committed there yet) | `features/newsletter.md` |
| [homepage.md](homepage.md) | Homepage management of 2026-12-19: the admin arranges the homepage as sections of products, categories and brands. The switch of the page (section 1.1), what the shop is answered of a section (section 2), `GET /v1/store/homepage` with "See all" and what the shop does (section 4), going live without a gap (section 6). Its links to its neighbours follow the backend's paths and do not resolve here. Built in the shop since 2026-12-19 ([Home page](../../features/home.md#2-to-4-the-admins-sections)): the sections show once the admin switches the page on, and the built-in home page stays the fallback. The brief is `radhe-api/docs/integration/prompts/retail-website-homepage-sections.md`. New in this copy, and built in the shop on the same day ([the layout of a section](../../features/home.md#the-layout-of-a-section)): the display layout of a section (section 1.4, `displayLayout` in section 4: one row that scrolls, or a grid of all items); the brief is `radhe-api/docs/integration/prompts/retail-website-homepage-layout-and-footer.md`. The copy's own line "Retail website" still reads "the display layout is to follow", as the backend wrote it that day | 2026-12-20, from the working tree of `radhe-api` on top of commit `abd8f17` (not committed there yet) | `features/homepage.md` |
| [footer.md](footer.md) | Footer settings of 2026-12-20: the admin keeps the social media links, the opening times and the name, email address, phone number and address of the company in the panel. What is kept where (section 1), the defaults, which are what the footer of the shop showed that day (section 2), `footer` of `GET /v1/store/settings` and what the shop does (section 4), going live without a gap (section 5). Its links to its neighbours follow the backend's paths and do not resolve here. Built in the shop on the same day ([Header, navigation and footer](../../features/header-navigation-footer.md#footer)): the footer shows what `footer` of the settings holds, and the values that were written into the shop (the contact file of `src/config`, the text `footer.hoursValue`) are gone. The copy's own line "Retail website" still reads "not started", as the backend wrote it that day. The brief is `radhe-api/docs/integration/prompts/retail-website-homepage-layout-and-footer.md` | 2026-12-20, from the working tree of `radhe-api` on top of commit `abd8f17` (not committed there yet) | `features/footer.md` |
| [faq.md](faq.md) | Questions and answers | 2026-10-24 | `features/faq.md` |
| [blog.md](blog.md) | The blog | 2026-10-24 | `features/blog.md` |
| [legal-pages.md](legal-pages.md) | The six legal pages written in the admin panel | 2026-11-11 | `features/legal-pages.md` |
| [order-reviews.md](order-reviews.md) | One review per delivered order | 2026-11-02 | `features/order-reviews.md` |
| [rewards.md](rewards.md) | Loyalty coins | 2026-11-16 | `features/rewards.md` |
| [box-based-shipping.md](box-based-shipping.md) | Delivery by the box: the rule, the formulas, the settings | 2026-11-20 | `features/shipping/README.md` |
| [box-based-shipping-web-integration.md](box-based-shipping-web-integration.md) | The guide for the website: the bill of a cart, the sentences, the ten scenarios | 2026-11-20 | `features/shipping/retail-website.md` |

Not copied, and read in the backend's repository when needed: the newsletter for visitors (`features/newsletter.md`: the rules of a sign-up, the address of an account, the unsubscribe token; the shop was built against its sections 1, 3 and 5 on 2026-12-18), discount codes (`features/discount-codes.md`), returns (`features/returns.md`), payments and refunds (`features/payments-and-refunds.md`), the bill (`business-logic/bill-calculation.md`).

## 2. What the comments in the code call them

Comments in `src/`, `mocks/` and `e2e/` name these documents in two older ways. Both still lead here:

| A comment says | It means |
| --- | --- |
| `doc 7`, `(doc 20)`, `doc 9.2` | Section 7, 20 or 9.2 of [store-api.md](store-api.md). The backend's current reference numbers its sections the same way |
| `REWARDS 4`, `LEGAL_PAGES` and the like | A section of the document of that name below |
| A path that begins with `doc/` | The file of the table below |

| Old path | Now |
| --- | --- |
| `doc/CUSTOMER_WEB_API_DOCUMENTATION.md` | [store-api.md](store-api.md) |
| `doc/CUSTOMER_AUTH.md` | [customer-auth.md](customer-auth.md) |
| `doc/CUSTOMER_ACCOUNTS.md` | [customer-accounts.md](customer-accounts.md) |
| `doc/WISHLIST.md` | [wishlist.md](wishlist.md) |
| `doc/PRODUCT_DISPLAY_ORDER.md` | [product-display-order.md](product-display-order.md) |
| `doc/VARIANT_IMAGES.md` | [variant-images.md](variant-images.md) |
| `doc/BANNERS.md` | [banners.md](banners.md) |
| `doc/FAQ.md` | [faq.md](faq.md) |
| `doc/BLOG.md` | [blog.md](blog.md) |
| `doc/LEGAL_PAGES.md` | [legal-pages.md](legal-pages.md) |
| `doc/ORDER_REVIEWS.md` | [order-reviews.md](order-reviews.md) |
| `doc/REWARDS.md` | [rewards.md](rewards.md) |
| `doc/BOX_BASED_SHIPPING.md` | [box-based-shipping.md](box-based-shipping.md) |
| `doc/BOX_BASED_SHIPPING_WEB_INTEGRATION.md` | [box-based-shipping-web-integration.md](box-based-shipping-web-integration.md) |
| `doc/DISCOUNT_CODES.md` | Never copied into this repository: `radhe-api/docs/features/discount-codes.md` |
| `doc/DEPLOYMENT.md`, `doc/DEPLOYMENT_HOSTINGER.md`, `doc/DEPLOYMENT_VERCEL.md` | [deployment/](../../deployment/README.md) (the shop's own guides, not the backend's) |

## 3. The sections of the store reference

| Section | Topic | Section | Topic |
| --- | --- | --- | --- |
| 0 | Conventions | 13 | Status reference |
| 1 | Customer authentication | 14 | What depends on the server configuration |
| 2 | Customer account | 15 | Integration checklist |
| 3 | Delivery addresses | 16 | Wishlist |
| 4 | Unsubscribe link | 17 | Homepage banners |
| 5 | Health | 18 | FAQ |
| 6 | Shop settings and legal texts | 19 | Blog |
| 7 | Catalogue | 20 | Guest checkout |
| 8 | Cart | 21 | Referrals |
| 9 | Orders and checkout | 22 | Order reviews |
| 10 | Payments | 23 | Problem reports |
| 11 | Invoices and credit notes | 24 | Points and rewards (loyalty coins) |
| 12 | Returns | 25 | Box-based shipping |
| 26 | Back-in-stock emails ("Notify me") | 27 | Trustpilot (not built in the shop) |
| 28 | Product search | 29 | Newsletter sign-up for visitors |
| 30 | Homepage sections | 31 | Withdrawal declarations |

## 4. Taking a new copy

When the backend hands over a document for a new feature, or the shop is rebuilt against a changed one: copy the document from `radhe-api/docs/` into this folder under a lower-case name, add or update its row in section 1 with the date, and commit it with the shop's change. Do not copy a document "to have it": a copy that nothing was built against only grows stale.

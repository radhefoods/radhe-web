# Testing

What checks the shop, how to run each check, and what each one does not see. Every check runs against the [mock API](mock-api.md); nothing here reaches the real API or the live shop.

## 1. The checks

| Check | Command | Covers |
| --- | --- | --- |
| Types | `npm run typecheck` | `next typegen` writes the types of the routes, `tsc --noEmit` checks the code against them and against the API types of `src/lib/api/types.ts` |
| Lint | `npm run lint` | ESLint with `eslint-config-next` (core web vitals and TypeScript), set in `eslint.config.mjs` |
| Formatting | `npm run format:check` | Prettier, with the Tailwind plugin that orders class names |
| Unit and integration tests | `npm run test` | Vitest: `src/**/*.test.ts(x)` and `mocks/**/*.test.ts`, in Node, without a browser |
| All four | `npm run check` | The check before every commit |
| Browser tests | `npm run test:e2e` | Playwright: a real Chromium against the shop and the mock |
| A build fit for a host | `npm run build && npm run smoke` | Starts the built shop and asks it for a handful of pages ([deployment](../deployment/README.md)) |
| Both hosts | The build check on GitHub (`.github/workflows/ci.yml`) | At every push to `main`, `production/vercel` and `feature/**`: `npm run check`, then the build of each host, started and asked for its pages |
| Documentation | `node docs/tools/check-docs.mjs` | The documents against the code ([standard](documentation-standard.md)) |
| Legal placeholders | `npm run check:content` | The `[[…]]` still open in `content/legal/` |

## 2. Unit and integration tests

Tests stand beside what they test (`shipping.ts`, `shipping.test.ts`). Three kinds carry most of the weight:

| Kind | Where | What it holds |
| --- | --- | --- |
| Rules of the browser | `src/features/**`, `src/lib/**` | Formatting, the guest cart, the case a bill falls into, addresses, availability, the pack size that is the best value, the groups and the icons of the navigation, the categories the search suggests |
| Texts | `src/i18n/messages.test.ts`, `src/i18n/client-messages.test.ts`, `src/i18n/shipping-messages.test.ts` | Both languages have the same keys and placeholders; every text a browser component uses is sent to it; the pills of the boxes and the sentence under them read right with every count, and never say "1 box free" |
| The contract with the API | `mocks/*.test.ts` | The shop's own API client (`src/lib/api`) run against the mock, flow by flow, through the helpers of `mocks/testing.ts` |

## 3. Browser tests

`playwright.config.ts` runs the specs of `e2e/` one at a time (they change the state of the mock) in two projects: `desktop` (Chrome, 1280 × 800) and `phone` (Pixel 7, with touch). A test starts with `POST /__mock/reset`.

| Spec | Covers |
| --- | --- |
| `e2e/public.spec.ts` | The unsubscribe link, the help and legal pages with every link of the footer that leads to a page of the shop, the contact details of the footer (the `mailto:` and `tel:` links, the texts in both languages, what the copy buttons put into the clipboard), all categories, the FAQ, the blog, the cookie notice, what search engines are given. A shop page shows the language switch twice, in the header and in the footer: the blog test looks for "Deutsch" in the banner |
| `e2e/catalogue.spec.ts` | Navigation (the category bar with its menus, "All categories" among them), the search with its dropdown, lists, filters, the product card and its basket, the visitor's cart, and the product page: the pack sizes switching in place, the pictures of the chosen size with their arrows, stock and limits, the tabs with their arrow keys, the three rows in their order, and the buying row ("a number, the button, then the number of the cart") |
| `e2e/checkout.spec.ts` | Ordering and paying as a customer, discount codes, addresses, what stops an order |
| `e2e/guest.spec.ts` | Ordering as a guest, the guest's order page, the cancellation invoice of a paid guest order |
| `e2e/shipping.spec.ts` | Delivery by the box in the cart, at the checkout and on the order page: the pill of every box, the sentence under the pills, the meter by its length, twelve boxes that scroll inside their list, and axe on both pages with the boxes |
| `e2e/rewards.spec.ts` · `e2e/referral.spec.ts` | Coins; the referral code |
| `e2e/account.spec.ts` | Sign-up, sign-in, the account, orders, returns, invoices, the names of the documents in both languages (cancellation invoice, credit note of a return) |
| `e2e/issues.spec.ts` · `e2e/reviews.spec.ts` | Problem reports; order reviews |
| `e2e/wishlists.spec.ts` | Wishlists |
| `e2e/stock-alerts.spec.ts` | "Notify me": switched off, a visitor and a customer on the product page and on a card, the account's list, the two link pages, what the API refuses. Run it against `next dev`, which reads the settings afresh for a page asked for with `Cache-Control: no-cache` (the spec opens its pages that way); the built shop keeps the settings, and with them the switch, for five minutes |
| `e2e/discounts.spec.ts` | An automatic discount on every list, in the dropdown, on the product page with each pack size and the lowest price of the last 30 days, in the cart, at the checkout and on the payment page; a code for one category: what it is for, the refusal for a cart without its products. Run it against `next dev`, like the spec above: it opens its pages with `Cache-Control: no-cache`, so the prices are those the mock has now |
| `e2e/accessibility.spec.ts` | axe on every kind of page against WCAG 2.2 A and AA, the keyboard, reduced motion ([accessibility](../design-system/accessibility.md)). axe measures from the top of the page, where the sticky header covers nothing |
| `e2e/polish.spec.ts` | Details of the interface: a change of the cart that fails, the loading line, the cookie notice, the menu and the tab bar on a phone, the steps of the delivery fee |
| `e2e/helpers.ts` | `createAccount`, `signupCode`, `discountCode` (opens the folded code field), `cartControl` (the cart of the frame by its spoken name, "Cart, 2 items": a button in the header of wide screens, a link in the tab bar of phones), `cartLines`, `settled` (waits for finite animations before axe measures colours) |

### Running them

`npm run test:e2e` builds the shop and starts both servers when they are not running. On a computer with little memory, start the servers yourself and run a part:

```bash
npm run dev:mock                       # terminal 1
npm run dev                            # terminal 2 (or: npm run build && npm run start)
npx playwright test e2e/shipping.spec.ts --workers=1 --reporter=line
npx playwright test e2e/catalogue.spec.ts -g "the add button of a product card"
```

Playwright reuses servers that already answer on ports 3000 and 3001 (not in the build check). Never run two Playwright runs at once: they share the mock and its state.

| Against | Mind |
| --- | --- |
| `next dev` | The first visit of each page compiles it and can run into a timeout; the whole suite is too slow this way. Fine for one spec |
| `next build && next start` | Pages cached for minutes keep the answer of an earlier test, so a test that changes the mock's catalogue can see the old one on a list page |

## 4. What no check sees

- Browsers other than Chromium, and real phones.
- A screen reader: axe finds what a machine can find.
- The real API, real Stripe, real emails. The mock follows the backend's documents, not the backend.
- Speed on the real domain. Measure the deployed shop with Lighthouse or PageSpeed Insights; a local run has no CDN and no product photos.

## 5. When a test fails

A test that fails before a change is said so, with its name, in the commit and to the owner; it is not "fixed" by weakening it. Known on 2026-11-25, in `next dev`, unrelated to each other: the axe check of the not-found page, "a resolved report shows" in `e2e/issues.spec.ts`, "a line at the top shows" in `e2e/polish.spec.ts`, and "a sold-out product says so and cannot be added" in `e2e/catalogue.spec.ts` (the mock serves the Alphonso Mango as orderable).

Runs after the changes of 2026-11-30, against `next dev` and the mock: `e2e/shipping.spec.ts` passed 20 of 20 in the `desktop` and in the `phone` project. `e2e/stock-alerts.spec.ts` passed 14 of 14 in `desktop` (one test is for phones only) and 15 of 15 in `phone`. `e2e/catalogue.spec.ts` in `desktop` has 36 tests: two are for phones only and skipped, 32 pass, and two fail that are known and not from these changes: "a sold-out product says so and cannot be added" (above) and "a visitor saves a product with the heart …" (the list shows two cards of Basmati Rice, and the test asks for one). In a run of the whole file four more missed a wait of five seconds while `next dev` was compiling ("the language switch keeps the product and its size", whose redirect takes 3 to 5 seconds there, the German basket label, the suggestions of the search field, the product without a picture); each passed when run again. The product page tests (pictures and arrows, sizes in place with the title of the tab, tabs and the three rows, the buying row, stock that ran out) also passed in `phone`. The product page parts of `e2e/accessibility.spec.ts` passed in `desktop` (7 of 7). Two tests of `e2e/catalogue.spec.ts` that had failed before were put right on the way: the product page test asked the rice page for the button of another product, and the size test now reaches the title of the tab (see [the product page](../features/product-page.md)).

Runs after the changes of 2026-12-18 (the footer's "Help and contact"): `npm run check` passed on the development machine (60 files, 528 unit tests), and `node docs/tools/check-docs.mjs`. Against `next dev` and the mock, in `desktop` and `phone`: the two footer tests of `e2e/public.spec.ts` (4 of 4) and, of `e2e/accessibility.spec.ts`, the pages `/en`, `/de` and `/en/faq` (6 of 6). The footer was looked at in a browser in English and German at 1440, 1280, 1024, 768 and 360 px: no sideways scrolling, no problem in the console, each copy button read back from the clipboard; the buttons of the profiles were looked at once with four placeholder addresses, which were taken out again. Not run: the other specs, a local production build.

Runs after the changes of 2026-12-17 (the cancellation invoice, "Rechnungskorrektur"): `npm run check` passed on the development machine (60 files, 528 unit tests), and `node docs/tools/check-docs.mjs`. Against `next dev` and the mock, in `desktop` and `phone`: `e2e/account.spec.ts`, `e2e/guest.spec.ts` and `e2e/issues.spec.ts` in full, 54 of 54 after one repair: "a resolved report shows what was done" of `e2e/issues.spec.ts` had failed in both projects because its `getByRole("status")` also met the live region the search field has since 2026-12-14; the locator now names its alert. The test "can be cancelled while it is only confirmed" was run once without the change to the order page and failed there, as it should. Not run: the other specs, `e2e/accessibility.spec.ts` among them, and a production build on the machine (the build is CI's).

Runs after the changes of 2026-12-15 (automatic discounts, the 30-day price, codes for some products): `npm run check` passed on the development machine (60 files, 525 unit tests), and `node docs/tools/check-docs.mjs`. Against `next dev` and the mock: `e2e/discounts.spec.ts` passed 5 of 5 in `desktop` and 5 of 5 in `phone`; of `e2e/checkout.spec.ts` the groups "discount codes on the checkout page" and "the summary of the bill" passed in both (10 of 10); of `e2e/catalogue.spec.ts` the card of one size, the pictures of the chosen pack size, "the product page: stock, limits, tabs …" and the buying row passed in both (8 of 8). axe (WCAG 2.1 and 2.2, A and AA) on the checkout with a code for one category, applied and no longer applying, on a desktop and a phone: no violations. On the product page with the new line axe reports one finding that is not from this change and is there without it: the red price per unit of a reduced size in a capsule that is not chosen, 4.4 : 1 on the track ([decision log](../decisions/decision-log.md)). The product page was looked at with the line on a desktop and a phone, the tile of the code in English and German at 1440 and 360 px; nothing scrolls sideways. The real API was asked with GET requests only: it sends `lowestPriorPrice` on lists, on the product answer and in the dropdown; no product was on an automatic discount, so the reduced prices and the line were seen with the mock's answers. NOT RUN: the rest of the browser suite, `e2e/accessibility.spec.ts`, and a production build on this machine (CI builds for both hosts).

Runs after the changes of 2026-12-14 (the search of the API): the whole of `npm run check` could not finish on the development machine, where it was stopped during the type check for lack of memory (0.03 GB free); it is the check of CI, which ran it for this commit on a `feature/…` branch before `main` moved. On the machine, in parts: the unit tests of `mocks/` (15 files, 184 tests), of `src/features/catalogue` and of `src/lib/format` passed, and `node docs/tools/check-docs.mjs`. Against `next dev` and the mock, "finding products" of `e2e/catalogue.spec.ts` (12 tests) passed in `desktop` and in `phone` except for the tests each project skips by its own rule; the last run of the whole group had two tests of the new ones failing on their own expectations, which were corrected and passed in both projects afterwards, each run by name. The open dropdown passed an axe check (WCAG 2.1 A and AA) in four states: results, "Did you mean?", "Try:" in German, and a correction on a phone. `e2e/accessibility.spec.ts` was started and stopped again for the same lack of memory; it has no run for these changes. The dropdown and the results page were looked at in English and German at 1440, 800, 412 and 320 px; nothing scrolls sideways. The letters that disappear were shown on the live shop with its scripts held back for four seconds (GET requests only): "bas" typed early was gone after a tap in the field; the same steps against the new code keep it. The API had no search route in the morning (`404`) and had it in the afternoon: after the release the searches of the brief were asked of the real API (GET requests only) and looked at on the live shop, in English and German, on a desktop and a phone; one request per search, the answers as the document describes them except `Flower` ([decision log](../decisions/decision-log.md)). The second commit of the day (the old calls removed) was checked by CI in the same way; on the machine the unit tests of `src/features/catalogue` and the linter on the changed files ran.

Runs after the changes of 2026-12-13 (the page of all categories, the search): `npm run check` passed (60 files, 522 unit tests), and `node docs/tools/check-docs.mjs`. Both parts were looked at in a browser against `next dev` reading the live catalogue (GET requests only; every other request was refused in the browser): the page of all categories in English and German at 1440, 1100, 800, 412 and 360 px, a pill followed to its group; the dropdown with results, empty, in a window 620 px high, at 1100 and 820 px and on a phone. Against `next dev` and the mock, in `desktop` and `phone`: "all categories" of `e2e/public.spec.ts` and "the field suggests products while the customer types" of `e2e/catalogue.spec.ts` passed in both; the category bar, the home page, the phone's menu and "search finds by word beginnings" passed (8, two skipped by their own rule); `e2e/accessibility.spec.ts` passed for `/en`, `/en/categories` and "nothing on the page keeps moving" in both. NOT RUN after these changes: the rest of the browser suite, and a production build on this machine (CI builds for both hosts).

Runs after the changes of 2026-12-07: `npm run check` passed (60 files, 522 unit tests), and `node docs/tools/check-docs.mjs`. Every changed part was looked at in a browser against `next dev` and the mock: the category bar and two of its menus, the search field with results, in a short window and empty, cards with the deal badge and the trolley, the leaves in the air, the product page of a reduced size, in English and German, on a wide screen and (the cards) on a phone. `e2e/catalogue.spec.ts` was started in `desktop` and was stopped by the machine's memory guard before the file was through. Until then: the tests of the search, the lists and the pictures passed; the test of the category bar passed its new checks (the first item, no counts, the middle) and then missed the five-second wait for the first compile of a category page; the three new tests of the add button failed on two mistakes, since corrected: they expected one item in the cart where the mock sells the khakhra from two packs on, and the badge had no space between its word and its percentage (put right in `DealBadge`); the known failures failed as before. NOT RUN after these corrections: the tests of the add button, of the product page and of its buying row, `e2e/stock-alerts.spec.ts`, `e2e/public.spec.ts`, `e2e/polish.spec.ts`, `e2e/guest.spec.ts`, `e2e/accessibility.spec.ts`, and the `phone` project. The build and the start of both hosts ran in CI.

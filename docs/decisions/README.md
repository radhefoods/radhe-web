# Decisions

Why the shop is the way it is. The [decision log](decision-log.md) records what the owner decided and what was decided while building, each with its reason and its date. The feature documents say what the shop does today; this folder says why.

## How the log is kept

- One section per round of decisions, headed by its topic and its date. A new section goes at the top of the file, under the introduction.
- A section is a table: the decision, and the reason. The owner's own words are quoted where they set a rule.
- A round that is built in parts has one subsection per part, added to its section when the part is built (the section of 2026-11-30).
- A section is not rewritten when the shop changes later: a later decision gets its own section and says what it replaces. The log is a record, so it names files and paths as they were on its day ([old paths](../archive/README.md#old-paths)).
- What was deliberately not built, and what the API could not do, is written down too: it answers the question before it is asked again.

## The sections

The dates are the ones in the headings of the log; search the file for the heading.

### The owner's design choices and redesigns

| Date | Section |
| --- | --- |
| 2026-12-27 | Late night: the page behind the link of a cart reminder (`/cart/recover`), the words of the box for news in version 2 also under the footer's field (in the place of the owner's line of 2026-12-25) and on the confirmation page, no sentence of the shop's own for the box, and the yes of before renewed in the profile |
| 2026-12-27 | The backend's compliance brief: the box for news in three places with the admin's words, the newsletter confirmed by email, the withdrawal sent to the API with its status page and the button on an order, legal texts by version, Notify Me always confirmed, the accessibility fixes; what was decided while building and what stays open |
| 2026-12-25 | The brief of ten tasks: cart rows without line total and heart; the texts of the product page as drawers under delivery and payment, with tables (nutrition read from the admin's text); a softer card shadow that fits the row; the search button inset evenly; "All products" and "All categories" at the foot of the menu; plain pagination; no product counts on category cards, chips and beside the sorting; the banner moves on under a resting pointer; "Radhe" as the shop's name everywhere but in legal places; five footer designs (F01 to F05) in a lab, not built |
| 2026-12-25 | Afternoon: the newsletter texts. No paragraph of consent under the footer's field (the title, the line, the owner's line and the link to the privacy policy say it); the profile's emails under the title and the line of the band, with the owner's sentence at the checkbox |
| 2026-12-25 | Night: the line under the newsletter field in the owner's words ("You can unsubscribe anytime, but we think you'll love staying with us!") |
| 2026-12-25 | Evening: the account in design A01 "Hairline Sidebar", "We'll email you" as plain text on the notifications page |
| 2026-12-25 | Later: the total of a bill as large as the amounts above it, by one utility for every final amount of the shop; five category cards to a line on a desktop |
| 2026-12-25 | The long description of a category below its list: the API's cleaned HTML as it is, on the first page only, a table in its own scrolling box, a column of 60 rem, no "Read more" |
| 2026-12-24 | Late night: who a discount code is for. The API's sentences for a refusal, the way to the sign-in, a guest's confirmation of the email address at the discount field; only a code for some email addresses is priced with the address |
| 2026-12-24 | Night: the chosen address card of the checkout has one leaf border of 2 px and no ring around it; the same cards of the account wait for the owner's word |
| 2026-12-24 | Evening: the withdrawal page as one centred column without the "other ways" and without the copy button; the footer's column "About us & FAQ" with five links in the owner's order and no link twice; one leaf line of 2 px as the focus of every field, set by one rule, with no ring and no glow |
| 2026-12-24 | The footer: the columns "About us" (with the new page of that name) and "Support" (email and phone with a line under each; no rows for the opening hours and the address), ten legal links with the new pages "Legal Guarantee", "Accessibility" and "Withdraw from a contract", YouTube among the profiles the shop has a mark for, the newsletter field with an arrow button inside it; what the API cannot do yet |
| 2026-12-24 | "Free shipping" · "Kostenloser Versand" in the pill of a free box, a pill as wide as its text needs (one to a line in the summary); "Who orders" and "Delivery address" of the checkout on the page itself, without a card, parted by a hairline |
| 2026-12-20 | Eight improvements from the owner's screenshots: the promise "Free delivery from {amount}" everywhere and "Delivery and payment" rendered at every visit; the 404 page and the page of all categories redesigned (the latter without sub-categories); why a product card shook under the pointer and how every lift now glides and rests; the legal pages as wide as the page; the rim of the search dropdown; the shape of the current page number; every row moving by one card |
| 2026-12-20 | The layout of a homepage section (a row whose arrows move it by one card, or a grid of all items in the row's columns) and the footer from the API: contact details and profiles read from the settings, nothing of them written into the shop; what the live API answered that day (no phone number, a comma in the street line) |
| 2026-12-20 | The header's promise of free delivery is "Free delivery from {amount}" also where delivery is priced by the box; the product page, the home page's card and "Delivery and payment" keep "per box" |
| 2026-12-20 | The pictures of the product page on one white card: the glass box around the white tile is gone, the card is the surface of the product cards; equal margins inside the picture files are the API's to make |
| 2026-12-20 | The profiles of the shop in the footer: Instagram, Facebook, X and Reddit with their official marks, in the buttons that had waited for the addresses; beside the logo below `xl` so that the footer grows by no line; the shop's tip and a spoken name that says a new tab opens |
| 2026-12-18 | Fields the browser fills in keep the shop's look: one rule for every field, and the red of a refused field as a shadow |
| 2026-12-18 | The newsletter field of the footer: the owner's direct sign-up without a confirming email, built against the API's new call; where what is agreed to stands, and the band gone only when the API says that it takes no sign-ups (the default since the evening of that day) |
| 2026-12-18 | A newsletter field in the footer is asked for and waits for the API, which has no sign-up for visitors; the small line under the band's button is gone |
| 2026-12-18 | The footer after design 01 with the shop's own details: "Help and contact" (email address, phone number, opening hours, postal address, copy buttons) in the place of the categories; buttons for the social profiles that wait for their addresses; the news stay a link to the profile; five columns from `xl` |
| 2026-12-17 | The cancellation invoice of a cancelled paid order: "Stornorechnung" · "Cancellation invoice" as the title of its row; "Rechnungskorrektur" for "Gutschrift" in German; the order page reads its documents again after a paid order is cancelled; two other German sentences still say "Gutschrift", reported |
| 2026-12-15 | Automatic discounts (nothing to build: checked wherever a price stands), the lowest price of the last 30 days under the price of the product page, what a discount code is for, the refusal for a cart without its products; "Sie" where the brief's German said "deinem"; a contrast finding on the size picker, reported |
| 2026-12-14 | The search of the API in the field and on the results page: one call for the dropdown, marks and corrections from the API, the field that keeps every letter (and what made it lose them), "Relevance"; the browser's own matching removed once the API had the route |
| 2026-12-13 | The page of all categories a directory (groups, cards of one build, sub-categories as tiles of one width, icons for tiles); the search field up to 54 rem, the dropdown larger, its height measured, "View all results" its foot |
| 2026-12-07 | Seven changes after the release: "All categories" first and the bar in the middle without counts; the plain search field and the brands by relevance; the trolley button, the leaves of the tap and the deal badge of a card; the cart of the header a link again |
| 2026-11-30 | The designs chosen from the labs, built part by part (part 1: the header, the search and the header of the checkout; part 2: the footer; part 3: the sign-in pages; part 4: the account; part 5: the boxes of an order in the summary; part 6: the product page; part 7: "Notify me" and a sold-out product card). Every part is built |
| 2026-11-25 | The basket of a product card opens and says "Add" |
| 2026-11-24 | The cart and the checkout in the chosen designs, the boxes under the button |
| 2026-10-31 | Liquid glass · Product page after a layout reference |
| 2026-10-29 | A card that keeps still, the cart's stepper in its own column, the dropdown flush with the field |
| 2026-10-28 | Summary, cart, checkout, product page, live search, phones · Basket on the card, compact cart, animated search |
| 2026-10-23 | Pictures on white, the price per unit on the size tiles |
| 2026-10-21 and 22 | Search, hero, product page, cart and checkout · Cart controls and checkout note · Product page, the column of the decision |
| 2026-10-19 | Header, cards, product page and cart, third round |
| 2026-10-16 and 18 | Product cards · Header and navigation · Home page product rows · Home page, second look · Product names and the cards, second round |
| 2026-10-14 | Design (redesign approved by the owner) |

### Features

| Date | Section |
| --- | --- |
| 2027-01-02 | The shop on phones: every page measured at 320, 360, 390 and 768 px on the website and against the mock; fixed: a web address that ran out of a legal text, headlines and the search placeholder on narrow phones, the chat button on the results of the search, three fields under 16 px, text links under 24 px, the pill of the cart beside the buttons it leads to, the line of the cart and the button "Benachrichtigen Sie mich" in two lines, three pictures in a phone's order row, and a call for the cookie settings the API refused; what was seen and left, and the new spec `e2e/mobile.spec.ts` |
| 2027-01-02 | The summary of the checkout page says the tax of the total as an amount, the API's `vatTotal` ("Including €0.49 in taxes" · "Inkl. 0,49 € MwSt."); the express buttons are gone and the list of the ways of paying is the one place to choose one: card, Apple Pay, Klarna, Google Pay, PayPal; Link is not on the page, because Stripe's list has no row for it; a wallet in the list reaches fewer customers than its button did |
| 2027-01-02 | Eight changes: every express button in one row from 640 px (Google Pay as its mark alone); a signed-in customer's contact as a card; "Your payment is encrypted and processed by Stripe."; the words Stripe draws inside a row cannot be changed; card fields 56 px; the discount code under the products and above the subtotal, and no field for it in the cart; the checkout page as wide as the header with a summary of up to 480 px; no language switch in the footer |
| 2027-01-02 | The express buttons stand above the contact again and are Apple Pay, Google Pay, Klarna, Link, both wallets asked for with `"always"` in every browser; Stripe shows a wallet among the buttons or in the list, never in both; Stripe's guide for this kind of page names no Klarna button |
| 2027-01-02 | The express buttons are Apple Pay, Klarna, Link again, Apple Pay asked for with `"always"`, Google Pay a row of the list; why Apple Pay, Klarna and Google Pay are missing for a visitor Stripe places outside Europe; the box for marketing emails is on the page, and its new words are the API's to change |
| 2027-01-02 | The express buttons of the checkout page in the order Klarna, Apple Pay or Google Pay, Link, each browser asking for its own wallet with `"always"`; why Klarna, Apple Pay and Google Pay were not seen; Link's screen for a code in the row of the card came from Link inside the list, which went on 2027-01-01 |
| 2027-01-01 | The saved addresses as cards: on the checkout page a customer with saved addresses chooses one by a radio button and sees the fields of an address only to add one or to change one, which saves to the account; the address book shows each address as a card of its own |
| 2027-01-01 | The payment step of the checkout page: Stripe's express buttons (Apple Pay, Klarna, Link) first in the step, under them the list with a radio button per way in the order card, Apple Pay, Klarna, Google Pay, PayPal; which of them show is Stripe's; the click confirms at once when the form is handed over; one payment at a time; no change of the API; for the owner: register the domain at Stripe and switch PayPal on |
| 2027-01-01 | The order button of the checkout page reads "Buy now" · "Jetzt kaufen" in the place of "Order with obligation to pay" · "Zahlungspflichtig bestellen"; the cart's "Secure Checkout" · "Sicher zur Kasse" as before; open for the owner: the terms still name the old button |
| 2027-01-01 | The cookie banner wider again: at most 720 px from `sm`, 20 px from both edges, so its text takes three lines in both languages; below 940 px the chat button stands above it |
| 2027-01-01 | The cookie banner a little wider: at most 544 px from `sm` in the place of 448 px, so its text takes four lines in both languages; the phone as before |
| 2027-01-01 | The cookie banner in the owner's design: a cookie and "Your privacy matters to us", a new text, "Accept" filled, "Decline" outlined and as large, "Customise" as a link; what it asks and records as before |
| 2027-01-01 | The spark of the chat button in four colours: a star drawn in the shop, emerald to purple with a glow, on the green itself and no longer on a white disc; the button as wide as it was |
| 2027-01-01 | The chat head without the round mark: the name opens the head, 20 px from the edge; the menu, the cross and the button "Ask Radhe" as they were |
| 2027-01-01 | Every legal text from the published versions of the API: the cookie page reads the API, the shop's ten files of legal text and what served them are gone, a page without a published text answers "not found", the home page's structured data takes the email address of the settings, three wordings follow the published texts |
| 2027-01-01 | Two legal pages removed, the shipping information and the refund policy: their old addresses redirect, an old order names them without a link, the mock's one-language sample is the right of withdrawal |
| 2027-01-01 | The Impressum is called "Imprint" in English, wherever the shop names the page; the heading of the published page stays the admin's title |
| 2026-12-31 | The chat button "Ask Radhe" (a pill with its words in the place of the round button), the head without the badge, the name left to the admin, the notice behind "AI and privacy" of the menu, the welcome a size smaller |
| 2026-12-31 | A banner can be clicked with a mouse: the carousel takes the pointer only once a press is a drag |
| 2026-12-31 | The checkout page of the shop, designed without a handed-over design at the owner's word: a frame of its own, the steps and the summary, Stripe's payment fields inside the page, one checkout per bill, the cart keeps the code and the coins, the note and the box for marketing emails moved to the page; not released |
| 2026-12-30 | Late night: one checkout page on the website (store-api.md 38), the foundation without the page: the calls, the form, what is handed to Stripe.js, the packages of the release "dahlia", Stripe and Link in the Content Security Policy, the mock; the page waits for the approved design, and the cart still leads to Stripe's page |
| 2026-12-30 | In the cart, no sentence under the buttons of the way on: "You enter your address on the next page." and "You enter your delivery address and pay on the secure page of our payment provider Stripe. Your order is placed there." are gone; English and German |
| 2026-12-30 | In the cart, the line under the total says only "You will earn {coins} coins with this order." (the sentence about the 15 days is gone), and the box for marketing emails has no heading above it; English and German |
| 2026-12-30 | The coin rules of 2026-12-30 in the shop: the reward of an order said as coins for every 100 euros paid, credited with the payment and redeemable 15 days later; "100 coins = €1.00"; a validity per credit; the coins page with the coins that can be redeemed, the pending ones and the coins by credit; "You have 141 coins (€1.41)." in the cart (the days under the cart's total were taken out again the same day, see the row above) |
| 2026-12-30 | A discount code is named once: the row of the bill reads "Discount {code}" · "Rabatt {code}", and no product row carries a tag of the code (the pill left the rows of an order, the last place; `DiscountTag` removed) |
| 2026-12-29 | A discount code under its minimum waits in the field: the API's amount to add under it, following the cart; a customer's code is sent again after the cart changed, a visitor's is kept with the cart; nothing is worked out in the shop |
| 2026-12-29 | "Indian" in place of "South Asian" in the shop's own texts (footer, "About us", the newsletter's line), English and German; legal texts and the API's product content untouched |
| 2026-12-29 | The product page's "Secure payment at checkout" shows neither Klarna nor Link (there alone), and its six marks stand as pills of one width in a grid |
| 2026-12-28 | Evening: no version numbers beside the names of legal texts, no link to Stripe's receipt on the order page, the owner's peacock feather as the icon of the shop, a description (`alt`) on every picture |
| 2026-12-28 | After the API's four changes: no heading above the box for marketing emails at the sign-up (the cart and the profile keep it) |
| 2026-12-28 | The API's four changes: hints under the order number and the email field of the withdrawal form (`POST /v1/store/withdrawals/check`; a hint never stops the form), the newsletter subscribed at once ("You are subscribed.", no confirmation email; the page of the old links stays), the notice of account creation above the button of the sign-up and the box for marketing emails under the API's heading (the profile's box "agree to the words of today" gone), public reviews without date and without the answer of Radhe Foods; Trustpilot dropped by the API, never built in the shop |
| 2026-12-28 | After the release: in the cart's summary the code and the coins stand under the total, above the note; the button reads "Secure Checkout" · "Sicher zur Kasse" again |
| 2026-12-28 | Night: the checkout on Stripe's page, started from the cart (the code, the coins, a note and the box for news in the cart; "Continue to payment"; the page after the payment; the checkout page gone), built on the branch `feature/stripe-checkout` and released the same day at the owner's word |
| 2026-12-28 | After it: no link to the privacy policy after the newsletter line of the footer; the line stands alone |
| 2026-12-28 | Last: the owner's line under the newsletter field of the footer again ("You can unsubscribe anytime, but we think you'll love staying with us!"), for visitors and signed-in customers alike; it replaces the API's words there (2026-12-27, late night) |
| 2026-12-28 | Evening: the Bestseller tag without its icon, first of the badges in the top left corner of the picture, the others under it; a little smaller on a narrow card, to keep clear of the heart |
| 2026-12-28 | Later: the Bestseller tag follows `bestsellerTag` of the section a card stands in and shows nowhere else (replaces the rule of 2026-12-27); the cart's button reads "Secure Checkout" · "Sicher zur Kasse", the footer's link "Withdraw from contract" |
| 2026-12-28 | The AI chatbot: the button in the shop layout only, the window loaded with the first press, the key in session storage, text never as HTML, the name on a card, the link to customer support without a contact page, the session asked afresh before a chat call |
| 2026-12-25 | The billing address of an order at the checkout: the box "Billing address is the same as shipping address" under the delivery address, the address form in a third use, the two addresses on the order page |
| 2026-12-20 | The newsletter call of the signed-in customer: `POST /v1/store/me/newsletter` for the address of the account, so that the yes is recorded as given signed in after the access cookie ran out; the session the shop holds decides, and a session that is over falls back to the public call |
| 2026-12-19 | The home page as the admin arranges it: sections of products, categories and brands from `GET /v1/store/homepage` in the place of the built-in regions, which stay the fallback; where "See all" leads; the brand tile; what was decided while building |
| 2026-11-17 | What Google is given to index |
| 2026-11-16 | The shop in Google's results: icon and name · The sitemap for Search Console |
| 2026-11-11 | The six legal pages from the API · The category navigation in groups · Pictures per pack size · A picture whose file is gone |
| 2026-11-02 | Coins, the loyalty program · The referral code at the sign-up · Order reviews · Six improvements from the owner's screenshots |
| 2026-11-01 | Accounts, guests, wishlists, reviews and reports |
| 2026-10-27 | Discount codes |
| 2026-10-25 | Popular categories |
| 2026-10-24 | The admin's order and one card per pack size · The rows of the home page run through every round · FAQ and blog |
| 2026-10-19 | Wishlist and homepage banners |
| 2026-10-18 | Email and password |
| 2026-10-16 | The shop sells from stock · Pack sizes as variants |

### How the shop is built and run

| Date | Section |
| --- | --- |
| 2026-11-21 | Two hosts, one code |
| 2026-11-05 | The production audit |
| 2026-10-03 | Decided by the owner |
| – | Working rules · Stack · Architecture · What the API cannot do, and what the shop does instead · Open items |

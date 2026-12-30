# Coins

The loyalty program: a signed-in customer collects coins (for paid orders, the sign-up, invitations and published reviews) and redeems them in the cart for money off the goods (on the checkout page until that page went: 2026-12-28). The admin sets the rules and can switch the program off; the API counts, prices and expires the coins. The shop shows the coins that can be redeemed and the pending ones, each with its value, the coins by credit with their dates, the rules in words, the history, and the control that puts coins on a bill. Nothing about coins is calculated in the browser.

Since 2026-12-30 (the owner's rules, [What changed on 2026-12-30](#what-changed-on-2026-12-30)): an order earns coins with its payment, a percentage of what was paid, delivery included; those coins are pending for 15 days; 100 coins are 1.00 euro; every credit has its own expiry date.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | 2026-11-02. Redeeming in the cart: 2026-12-28. The rules of 2026-12-30 (coins with the payment, 15 days pending, a fixed value of a coin, a validity per credit): built 2026-12-30 |
| **Pages** | `/en/account/coins` · `/de/konto/coins`; a box in the summary of `/en/cart` · `/de/warenkorb`; a section on `/en/how-it-works` · `/de/so-funktionierts`; a figure on `/en/account` · `/de/konto` |
| **Code** | `src/components/account/rewards-view.tsx`, `src/components/rewards/rewards-rules.tsx`, `src/components/cart/redeem-coins.tsx`, `src/components/cart/cart-checkout.tsx`, `src/features/account/rewards.ts`, `src/components/cart/bill-summary.tsx` (the bill row) |
| **API** | [Rewards](../api/endpoints.md#rewards) |
| **State** | The API. TanStack Query entries `["account", "rewards"]` (fresh for 30 seconds) and `["account", "rewards", "history"]`; the coins chosen for an order are kept with the cart by the API |
| **Texts** | `rewards`, `checkout.rewards`, `cart` (`coinsRedeemed`), `account` (`overview.coins`, `nav.coins`), `auth` (`welcomeCoins`), `shipping` (`lostByCoins`) |
| **Tests** | `src/components/rewards/rewards-rules.test.tsx` (the rules in words, both languages), `src/components/account/rewards-view.test.tsx` (the coins page), `src/components/cart/cart-checkout.test.tsx` (the box in the cart and the line under the total), `mocks/rewards.test.ts` (the rules as the mock runs them), `mocks/hosted-checkout.test.ts` (`REWARDS_NOT_APPLICABLE` at the start of a checkout), `e2e/rewards.spec.ts` (rewritten on 2026-12-28 for the new flow and on 2026-12-30 for the new rules, not run since) |
| **Backend reference** | [reference/backend/rewards.md](../reference/backend/rewards.md), [reference/backend/store-api.md](../reference/backend/store-api.md) (section 24) |

The visible word is "Coins" in both languages.

## What the customer sees

### The coins page of the account

`RewardsView` in `src/components/account/rewards-view.tsx`: "Your coins" with "Collect coins with every paid order and redeem them in the cart for money off the goods."

| Region | Content |
| --- | --- |
| The balance | "Available coins" with `account.available` as a large figure (48 px) and "coins", and under it "worth €0.41" (`availableAmount`). Then, as names beside their sums: "Pending coins" with "22 (€0.22)" (`pending`, `pendingAmount`) while above zero, "Earned in all" (`earnedTotal`), "Redeemed in all" (`redeemedTotal`) and "Held by an unpaid order" (`reserved`) while above zero. No card: the page stands without boxes (owner, 2026-12-25: design A01; [account.md](account.md)) |
| Notes, each only in its case | "The coins program is paused at the moment. Your balance stays." (program off) · "The next can be redeemed from 14 January 2027." (`nextAvailableAt`, while coins are pending) · "41 coins expire on 2 November 2027." (`expiringCoins` and `expiresAt`, while both are set) · "After a credit, 12 coins more were taken back than you had. New coins make up for them first." (`account.balance` below zero) · "You can redeem from 200 coins on." (program on, `reason` is `below_min_coins`) · "Redeem your coins in the cart." (`canRedeem`) |
| "How it works" | While the program is on: the rules as two plain lists, "Collect" and "Redeem" (below), their points in leaf (`RewardsRules` with `look="plain"`; the public "How it works" page shows the same rules as two panes of glass) |
| "Coins and their validity" | The list `account.coins[]`, in the API's order (the pending credits first, then the ones that can be redeemed, by the day they expire), while it has an entry. One row per credit: what gave the coins, with the labels of the history ("Order RF-1084" as a link, "Welcome coins"); "Pending" and "redeemable from 14 January 2027" (`availableAt`) while its `state` is `pending`; "valid until 30 December 2027" (`expiresAt`), nothing for coins that do not expire; and at the end what is left of it with its value, "22 coins (€0.22)" (`coins`, `amount`). The entry without a `type`, the coins from before 2026-12-30, reads "Earlier coins" and has no dates |
| "History" | One row per movement, newest first, 20 at a time with "Load more": what it was, the day, "Held" while the coins are reserved by an unpaid order, and the coins with their sign (earned in green). On a row that gave coins: "Pending" and "redeemable from …" while the API says `pending`, and "valid until …" from its `expiresAt` |

| State | What shows |
| --- | --- |
| Loading | Two grey blocks; two grey rows for the history |
| No movement yet | "No coins have moved yet. Your first paid order brings the first ones." |
| The balance or the history fails | "We could not load your coins." with "Try again" |

The labels of the history, by the API's `type`:

| `type` | Label |
| --- | --- |
| `welcome` | Welcome coins |
| `order` | Order RF-1084 |
| `referral_inviter` | A friend's first order |
| `referral_invitee` | Invited by a friend |
| `review` | Review of RF-1084 |
| `redeem` | Redeemed on RF-1085 |
| `redeem_return` | Returned from RF-1085 |
| `reversal` | Taken back |
| `adjustment` | Adjusted by Radhe |
| `expiry` | Expired |

A row that names an order links to it.

### The rules in words

`RewardsRules` (`src/components/rewards/rewards-rules.tsx`) turns the program of the API into sentences. A rule that is switched off (`null`, or 0) has no line. The same component serves the coins page and the public "How it works" page.

| Card | Line | From |
| --- | --- | --- |
| Collect | "100 coins for every €100.00 you pay for an order, delivery included." | `earning.order.percent`: the reward in percent of what is paid, which is that many coins for a payment of 100 euros (50 %: "50 coins for every €100.00 …") |
| Collect | "The coins of an order are credited with its payment and can be redeemed 15 days later." ("… at once." for 0 days) | `earning.order.pendingDays` |
| Collect | "Right now 2 × the coins per euro (Diwali) until 12 November 2026." | `earning.campaign`, while `active`; name and end only when set |
| Collect | "100 coins for creating your account." | `earning.welcome` |
| Collect | "100 coins when a friend's first order is delivered." | `earning.referral.inviter` |
| Collect | "50 coins when you sign up with a friend's link." | `earning.referral.invitee` |
| Collect | "25 coins for a published review." | `earning.review` |
| Redeem | "100 coins = €1.00." | `redemption.centsPerCoin` |
| Redeem | "At most €5.00 per order." · "At most 500 coins per order." | `maxDiscount` · `maxCoinsPerOrder` |
| Redeem | "Redeem from 200 coins on." · "Redeem from a value of €1.00 on." · "For goods worth €20.00 or more." | `minCoins` · `minRedeemValue` · `minOrderValue` |
| Redeem | "Can be combined with a discount code." or "Not together with a discount code." | `combinableWithDiscountCodes` |
| Redeem | "Coins cannot be redeemed at the moment." | `redemption` is `null` |
| Redeem | "Coins are valid for 365 days from the day they are credited." | `expiry.validityDays`; no line while `expiry` is `null` |

The numbers above are examples; every one comes from the program. The sentences of before 2026-12-30 are gone: a coin as a percentage of the goods ("100 coins take 1% off the goods of an order."), coins at the delivery ("… counted when the order is delivered.") and the expiry after months without a movement.

### Coins in the cart

`RedeemCoins` (`src/components/cart/redeem-coins.tsx`) stands in the summary of the cart page, under the discount code, for signed-in customers ([cart](cart.md#the-summary)). Until the checkout page went (2026-12-28) it stood in the summary of that page. What it shows follows `bill.rewards`:

| `bill.rewards` | What shows |
| --- | --- |
| Absent or `null` (a guest, or an API without the program) | Nothing |
| `applied: false`, `maxCoins` above 0 | The box "Redeem coins": "You have 141 coins (€1.41)." (the bill's `available` and `availableAmount`: the coins that can be redeemed now and their value; pending coins are not among them), "Redeem up to 100 coins for €1.00." (`maxCoins`, `maxAmount`), a number field that starts at the most allowed, "Redeem", and the link "Redeem all" |
| `applied: true` | One row: "300 coins redeemed", "You save €3.00." and "Remove" |
| `maxCoins` 0 with a `reason` | One grey line with the reason; nothing for `no_coins`, which is also what a customer gets whose coins are all pending |

The figures are examples; each is the bill's own. Once coins are on the bill, the totals carry the row "Coins redeemed (300)" with the amount as a minus (`BillTotals`; also on the order).

Under the totals of the cart, while `bill.rewards.earn` is above zero: "You will earn 22 coins with this order. They can be redeemed 15 days after the payment." The coins are the bill's `earn`. The days are not on the bill: they are `earning.order.pendingDays` of the program, read with `GET /v1/store/me/rewards` while the bill promises coins. Until that answer is there, when it fails, and for 0 days, the first sentence stands alone.

The reasons, as worded in the cart:

| `reason` | Text |
| --- | --- |
| `disabled` | Coins cannot be redeemed at the moment. |
| `no_coins` | You have no coins to redeem. |
| `below_min_coins` | You do not have enough coins to redeem yet. |
| `below_min_order` | The goods in the cart are worth less than coins require. |
| `below_min_value` | Your coins are not worth enough yet to be redeemed. |
| `code_applied` | Coins cannot be combined with a discount code. |
| `too_small` | These coins would take nothing off this order. |
| `insufficient` | You do not have that many coins. |

### Elsewhere

| Place | What shows |
| --- | --- |
| The account's overview | A fifth figure "Coins" with the balance and "Redeem in the cart"; in the invitation box "A friend's first delivered order earns you coins." |
| The account's navigation | The entry "Coins", the first of the group "Rewards" |
| The account's panel of the header | A card with "{n} coins" from `rewards.available` and "Redeem in the cart", a link to the coins page ([header](header-navigation-footer.md#the-accounts-panel)) |
| After the code of the sign-up | "You received 100 coins. Redeem them in your cart." ([authentication.md](authentication.md)) |
| The referral page | "You receive 100 coins when a friend's first order is delivered." ([referrals.md](referrals.md)) |
| "How it works" | The section "Collect coins" with the rules and the link "Your coins" |

## Rules

### Where the shop reads the switch

The program is switched on and off in the admin panel. The shop has no setting of its own; each place reads the API's word for it.

| Place | Reads | While the program is off |
| --- | --- | --- |
| The figure of the overview, the note of the invitation box, the coins card in the account's panel of the header | `rewards.enabled` of `GET /v1/store/me/overview` | No figure, no note, no card |
| The entry "Coins" of the navigation | `rewards.enabled` or `rewards.available > 0` of the overview | Listed only while the customer still has coins |
| The coins page | `program.enabled` of `GET /v1/store/me/rewards` | The balance and the history stay; "The coins program is paused at the moment. Your balance stays."; no rules |
| The box of the cart | `bill.rewards` | "Coins cannot be redeemed at the moment." when the bill says `disabled`; nothing when the bill has no `rewards` |
| "You will earn …" | `bill.rewards.earn` | No line |
| The referral page | `program.enabled` of `GET /v1/store/me/rewards` | No line about coins |
| "How it works" | `program.enabled` of `GET /v1/store/rewards/program` | No coins section (also on `404` and when the API is away) |
| The sign-up | `rewards.welcomeCoins` of the answer to the code | No line |

An API that does not know coins at all leaves the fields out; every place then shows nothing.

### Redeeming

| Case | What happens | Decided by |
| --- | --- | --- |
| How many coins a cart takes, and what they are worth | `maxCoins`, `maxAmount`, `coins`, `amount` of the bill | The API |
| "Redeem" with a typed number | Sent as typed; a number above the most allowed is cut down by the API | The API |
| The typed value is not a whole number from 1 up | Not sent: "Enter a whole number of coins, 1 or more." | The browser |
| "Redeem all" | The request goes without a number: as many as the rules allow | The API |
| The API refuses (`REWARDS_NOT_APPLICABLE`) | Its reason under the field | The API |
| "Remove" | The bill comes back without coins | The API |
| Coins and a discount code together | Only when the program allows it; otherwise the bill says `code_applied` | The API |
| The coins lowered the goods so far that a box is no longer free | A note above the totals: "With these coins one box is no longer free. Add €4.20 more to get it free again." ([shipping.md](shipping.md)) | The API's bill; the browser compares the bill before and after |
| The coins stopped applying when the checkout is started | The API takes them off the cart and refuses the start (`409 REWARDS_NOT_APPLICABLE`); the cart loads the bill again and says "Your coins were not redeemed", the reason, and "You can place the order without them." | The API |
| The coins were gone while the customer was on Stripe's page (the checkout is `failed` with `rewards_unavailable`) | The page after the payment says "We could not accept your order", "You have not been charged." and "Your coins were no longer available." ([checkout](checkout.md#the-page-after-the-payment)) | The API |
| When coins are held, spent, given back, earned, pending and expired, and which coins are spent first | [rewards.md](../reference/backend/rewards.md) | The API |

### What changed on 2026-12-30

The owner changed the rules of the coins and the API follows them ([rewards.md](../reference/backend/rewards.md), sections 2, 5 and 8). What the shop shows changed with them; no call was added or removed.

| | Before | Since 2026-12-30 |
| --- | --- | --- |
| What an order earns | Coins per euro of the goods, at the delivery | A percentage of what was paid, delivery included, with the payment (`earning.order.percent`) |
| When those coins can be redeemed | At once | `earning.order.pendingDays` after the payment (15); pending until then |
| What a coin is worth | A percentage of the goods (`redemption.percentPerCoin`) | A fixed amount (`redemption.centsPerCoin`: 100 coins are 1.00 euro); `percentPerCoin` is always `null` |
| Expiry | The whole balance after months without a movement (`expiry.inactivityMonths`) | Every credit by itself, `expiry.validityDays` after the day it was credited; `account.expiresAt` is the next such day and `expiringCoins` how many expire then |
| The account | `available`, the two totals | Also `availableAmount`, `pending`, `pendingAmount`, `nextAvailableAt` and the list `coins[]` |
| The history | A row per movement | A row that gave coins also says `availableAt`, `expiresAt` and `pending` |
| The bill | `maxCoins`, `maxAmount`, `earn` | Also `available` and `availableAmount`: the cart reads the customer's coins from the bill and no longer asks `GET /v1/store/me/rewards` for them |
| An order | `rewards.percentPerCoin` | `rewards.centsPerCoin`; an order from before keeps `percentPerCoin`. The shop types both and shows neither: the order page names the coins and their amount ("Coins redeemed (59)", −€0.59) |

### What the browser formats

- **"100 coins = €1.00"**: `100 × centsPerCoin`, printed as money. The value of the coins a customer has is not worked out from it: `availableAmount`, `pendingAmount` and the `amount` of a credit are the API's.
- **"100 coins for every €100.00"**: the number of coins is `earning.order.percent` as it is answered, which the API defines as the coins for a payment of 100 euros; "€100.00" is the fixed amount of that definition, printed as money.
- **The sign of a history row**: `coins` of 100 shows as "+100", of -56 as "−56".
- **The balance** is printed with the thousands separator of the language (1,240 in English, 1.240 in German).

## Data and API

```
coins page     GET    /v1/store/me/rewards                         available and pending coins with their values, the credits, totals, canRedeem, the program
               GET    /v1/store/me/rewards/transactions?page=1&limit=20   the history, page by page
cart           GET    /v1/store/cart                               the bill with its `rewards`
               GET    /v1/store/me/rewards                         only while the bill promises coins (`earn` above 0), for `pendingDays`
               PUT    /v1/store/checkout/rewards   { coins } | {}  -> the bill with the coins priced in
               DELETE /v1/store/checkout/rewards                   -> the bill without them
how it works   GET    /v1/store/rewards/program                    on the server, cached like the settings
overview       GET    /v1/store/me/overview                        `rewards.enabled`, `rewards.available`
```

- Every answer of the two `checkout/rewards` calls is the whole bill; it replaces the bill on the page and in the cache (`replace` of `useBill`), so the row and the total change at once.
- The history is read again at every visit; the coins of the customer (and with them the program, for the days under the cart's total) are reused for 30 seconds.
- An error that is not a refusal (network, rate limit) shows as an alert under the box.

## Behaviour

- The box is a small form: Enter in the field redeems. The field is a number input with the numeric keyboard; its refusal is announced and tied to the field (`aria-invalid`, `aria-describedby`).
- "Remove" is named "Remove the coins" for screen readers.
- The box and the discount code share one compact field style (`compactInput` in `src/components/cart/discount-code.tsx`).
- On the public page the two rule panes stand side by side from `sm`. In the account the two lists stand side by side once the page's column is 38.75 rem wide; from 56.25 rem the balance stands left of the rules, and the coins by credit and the history run under both.

## Not built

- Coins for guests: a guest order neither earns nor redeems.
- "You will earn …" on product cards, the product page and the order page.
- What one coin was worth on an order (`rewards.centsPerCoin`, or `percentPerCoin` on an order from before 2026-12-30): the order page shows how many coins were redeemed and what they took off, as before.
- The coins in an email: the order confirmation that names the coins an order earned is the API's.
- Levels or tiers, gifting coins to someone else, and redeeming for anything but money off the goods.
- A setting in the shop to switch the program: the API's word is the only switch.

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/account/coins/page.tsx` | The coins page |
| `src/components/account/rewards-view.tsx` | The coins that can be redeemed and the pending ones, the notes, the rules, the coins by credit, the history |
| `src/components/rewards/rewards-rules.tsx` | The rules of the program in words |
| `src/components/cart/redeem-coins.tsx` | The box of the cart |
| `src/components/cart/cart-checkout.tsx` | Places the box, the "You will earn" line with the days of the program, and the note when coins stopped applying |
| `src/components/cart/bill-summary.tsx` | The row "Coins redeemed" of every bill |
| `src/features/account/rewards.ts` | `useMyRewards` and its cache key |
| `src/app/[locale]/(shop)/how-it-works/page.tsx` | Reads the public program and shows the rules |
| `src/components/account/overview.tsx` | The coins figure |
| `src/components/account/account-shell.tsx` | The entry "Coins" |

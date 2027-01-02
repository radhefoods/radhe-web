# Radhe Foods – Customer Web API Documentation

For the customer-facing Next.js shop. Generated from the implemented NestJS backend (`radhe-api`) on 2026-10-16; every route, field, status and error below exists in the code as of this date. Admin-only APIs are documented separately in [admin-api.md](admin-api.md).

**What the shop is:** an online shop for Indian groceries in Germany, sold from stock. Customers browse without an account, sign in to order, and **pay at checkout** (through Stripe Checkout: cards, Apple Pay, Google Pay, PayPal or Klarna, as far as they are switched on at Stripe; section 10.6). The payment confirms the order; Radhe Foods then prepares, dispatches and delivers it. The invoice is issued the moment the payment is captured and comes with the confirmation email.

A product comes in one or more **pack sizes** (`variants`): the product holds the name, texts, category and VAT rate; each pack size has its own id (`variantId`), article number, URL, price, stock, ordering state and **pictures**. The cart, the orders and the returns name the pack size.

## Contents

0. Conventions (base URL, versioning, responses, errors, auth, cookies, pagination, formats)
1. Customer authentication
2. Customer account: profile, communication preferences
3. Delivery addresses
4. Unsubscribe link (public)
5. Health
6. Shop settings and legal texts
7. Catalogue
8. Cart
9. Orders and checkout (9.6: discount codes on the checkout page)
10. Payments
11. Invoices and credit notes
12. Returns
13. Status reference
14. What depends on the server configuration
15. Integration checklist
16. Wishlist (16.2: several named lists)
17. Homepage banners
18. FAQ
19. Blog
20. Guest checkout
21. Referrals
22. Order reviews
23. Problem reports
24. Points and rewards (loyalty coins)
25. Box-based shipping
26. Back-in-stock emails ("Notify me")
27. Trustpilot (removed on 2026-12-28)
28. Product search (the search field, corrections, "Did you mean?")
29. Newsletter and marketing consent (the footer field, the box at sign-up and at checkout; subscribed at once since 2026-12-28)
30. Homepage sections (the homepage as the admin arranges it)
31. Withdrawal from the contract ("Vertrag widerrufen": the form, the status page, the button on the order)
32. Billing address (the box "same as shipping address" at the checkout)

Added on 2026-11-01 ([customer-accounts.md](../features/customer-accounts.md) has the long version): the sign-up needs an emailed code (section 1), guest checkout (20), closing an account and the account overview (2), address labels (3), orders given up unpaid are hidden and deleted (9), several wishlists (16), referrals (21), order reviews (22, changed on 2026-11-02), problem reports (23).

---

## 0. Conventions

### 0.1 Base URL and versioning

- All shop routes are under `/v1/store/...`. The public link route is `/v1/unsubscribe/{token}`. Health is `/health` (no version).
- Local development: `http://localhost:3000`. Production: the API domain (for example `https://api.radhefoods.de`). Interactive OpenAPI documentation: `<API>/docs` (dev only), JSON at `<API>/docs/openapi.json`.
- Versioning is in the URI (`/v1`). There is no version header.

### 0.2 Requests

- JSON bodies with `Content-Type: application/json`.
- Validation is strict: **unknown fields are rejected** (`400 VALIDATION_FAILED`, "property X should not exist"). Send only documented fields.
- Strings are trimmed; an empty optional string counts as "not provided".
- Optional header `X-Request-Id` (8–64 chars `[A-Za-z0-9_-]`): echoed back; otherwise the API generates one. Every response carries `x-request-id` — log it with client-side errors.

### 0.3 Responses

There is no envelope. Each endpoint returns the object documented for it, usually keyed by what it is (`{ customer }`, `{ order }`, `{ items, nextCursor }`). Empty answers use `204 No Content`.

### 0.4 Error format

Every error, from any endpoint:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The request contains invalid data.",
    "details": [
      { "field": "items.0.quantity", "problems": ["quantity must not be less than 1"] }
    ]
  },
  "requestId": "3f0c1a2e-8b1d-4c2e-9f3a-1b2c3d4e5f60"
}
```

- `code` is stable and meant for the frontend (translate it); `message` is English, for developers and as a fallback.
- `details` is present only for some codes; its shape is documented per endpoint. For `VALIDATION_FAILED` it is always `[{ field, problems[] }]` with dotted paths (`consent.versions.terms`, `items.0.quantity`).
- Generic codes: `VALIDATION_FAILED` (400), `BAD_REQUEST` (400), `AUTH_TOKEN_INVALID` (401, a store route that needs a session), `UNAUTHENTICATED` (401, other unauthenticated requests), `FORBIDDEN` (403), `ORIGIN_NOT_ALLOWED` (403), `NOT_FOUND` (404, also for unknown routes), `CONFLICT` (409), `RATE_LIMITED` (429), `SERVICE_UNAVAILABLE` (503), `INTERNAL_ERROR` (500).

### 0.5 Authentication and cookies (read this before anything else)

Authentication is **cookie based**. The API sets two `httpOnly` cookies after a successful sign-in; the browser sends them automatically. Tokens are **never** returned in a response body.

| Cookie | Purpose | Path | Lifetime |
| ------ | ------- | ---- | -------- |
| `rf_customer_access` | Access token (JWT). Sent with every request. | `/` | 15 minutes (`accessTokenExpiresInSeconds` in the sign-in answer) |
| `rf_customer_refresh` | Refresh token. Sent **only** to `/v1/store/auth/*`. | `/v1/store/auth` | 30 days, extended on every refresh, at most 180 days in total |

Cookie attributes: `HttpOnly`, `SameSite=Lax`, `Secure` in production, `Domain` = the configured cookie domain (for example `.radhefoods.de`, so that `radhefoods.de` and `api.radhefoods.de` share them).

**What the Next.js app must do**

1. Call the API with credentials: `fetch(url, { credentials: 'include' })` (or `withCredentials: true` in axios). Without it no cookie is sent or stored.
2. Host the shop on an origin listed in the API's `CORS_ORIGINS` (dev: `http://localhost:3001`). The API answers CORS with `Access-Control-Allow-Credentials: true`, methods `GET, POST, PATCH, PUT, DELETE, OPTIONS`, headers `Content-Type, Authorization, X-Request-Id`.
3. Every non-GET request from the browser carries an `Origin` header; if it is not one of the allowed origins the API answers `403 ORIGIN_NOT_ALLOWED` (CSRF protection). Server-side calls (Next.js route handlers / server components, no `Origin` header) pass.
4. Handle `401 AUTH_TOKEN_INVALID` on any protected call by calling `POST /v1/store/auth/refresh` **once** and retrying; if the refresh answers `401 AUTH_REFRESH_INVALID`, the session is over: clear local state and show sign-in. (The refresh cookie only travels to `/v1/store/auth/*`, so the refresh call must use that exact path.)
5. The access token is verified without a database read, so it stays valid until it expires (≤15 min) even after `logout-all` or after the account was blocked; the next refresh then fails.
6. Server-side rendering: forward the incoming `Cookie` header to the API (`headers: { cookie: request.headers.get('cookie') }`). The guards also accept `Authorization: Bearer <access token>`, but since the token only exists inside the httpOnly cookie, forwarding the cookie is the practical way.
7. Cookies are `SameSite=Lax`: top-level navigations from other sites (e.g. the return from Stripe) still carry them.

**Rate limits:** 120 requests per minute per IP on everything (`429 RATE_LIMITED`), and lower limits on the auth endpoints (see section 1). Back off on 429.

### 0.6 Locale

Every store endpoint answers in **one** language. Pass `?locale=en` / `?locale=de` (or, for the auth and return-request bodies, the `locale` body field); otherwise the `Accept-Language` header decides (first supported language by weight), default `en`. A translated field that is missing in the requested language falls back to English. Error messages are not localized: translate `code`.

### 0.7 Data formats

| Kind | Representation |
| ---- | -------------- |
| IDs | MongoDB ObjectId as a 24-character hex string (`"66f1a2b3c4d5e6f7a8b9c0d1"`). Path parameters that take an id answer `400 VALIDATION_FAILED` ("The id in the URL is not valid.") for anything else. |
| Human numbers | Orders `RF-1001`, returns `RF-1001-R1`, invoices `INV-2026-000001`, credit notes `CN-2026-000001`. Case-insensitive in URLs. |
| Money | Integer **cents** in EUR, VAT included (`1999` = €19.99). `currency` is always `"EUR"`. Never floats. |
| VAT rates | Hundredths of a percent: `700` = 7 %, `1900` = 19 %. Views also give `vatPercent` (`7`). |
| Date-times | ISO 8601 strings in UTC (`"2026-10-16T10:15:00.000Z"`). |
| Booleans/nulls | Optional values are `null` when not set, except where a section says a key is absent. |
| Images | Absolute `https` URLs (WebP), see section 7.1. Never construct image URLs yourself. |

### 0.8 Pagination

Two styles exist:

- **Page/limit** (catalogue): `?page=1&limit=24` → `{ items, page, limit, total, totalPages }`. `page` 1–500, `limit` 1–100.
- **Cursor** (orders, invoices): `?limit=25&cursor=<nextCursor>` → `{ items, nextCursor }`; newest first; `nextCursor` is `null` on the last page. `limit` 1–100, default 25.

### 0.9 HTTP status codes

`POST` answers `201` when something was created and `200` otherwise (documented per endpoint; `POST /v1/store/checkout` answers `201` for a new order and `200` when the same `Idempotency-Key` is sent again). `DELETE` answers `200` with the updated list or `204` (documented).

---

## 1. Customer authentication

Sign-up and sign-in with **email and password**. The sign-up proves the address with a six-digit code sent by email; signing in afterwards needs no code. There is no Google sign-in. Visitors can browse, price a cart, and order as guests (section 20). [customer-accounts.md](../features/customer-accounts.md) is the long version of the sign-in and password flows; section 1 of [customer-accounts.md](../features/customer-accounts.md) describes the code step.

### `POST /v1/store/auth/signup`

**Purpose:** Start the sign-up: the details are kept aside and a code is emailed. The account is created by `POST /v1/store/auth/signup/verify` with that code. The welcome email follows then.

**Authentication:** none. Rate limit 5 per minute per IP.

**Request Body:**

```json
{ "firstName": "Anna", "lastName": "Schmidt", "email": "anna@example.com", "password": "Mangoes-in-May-2026", "locale": "de" }
```

| Field | Type | Required | Validation |
| ----- | ---- | -------- | ---------- |
| `firstName`, `lastName` | string | yes | 1 to 80 characters after trimming |
| `email` | string | yes | valid email, ≤254 chars; stored lower-case |
| `password` | string | yes | 8 to 128 characters; not a common password, not one repeated character, not the own email name |
| `locale` | `en` \| `de` | no | Language of the account and its emails. Defaults to `Accept-Language`. |
| `referralCode` | string, 6–12 letters or digits | no | The `ref` of a referral link (section 21). A code that does not count never fails the sign-up. |
| `marketingOptIn` | boolean | no | The optional box "news and offers by email" (section 29), since 2026-12-26. Never ticked for the customer; left out or `false`: the account starts with the news off. `true`: the news are on when the account is created with the code. |

**Success Response (202):** `{ "email": "anna@example.com", "validMinutes": 15, "resendAfterSeconds": 60 }`. No account exists yet.

**Possible Errors:** `409 CUSTOMER_EMAIL_TAKEN` (an account with this email exists; offer sign-in and "forgot password"; an address with guest orders only is not refused), `400 PASSWORD_TOO_WEAK`, `400 VALIDATION_FAILED`, `429 RATE_LIMITED`.

### `POST /v1/store/auth/signup/verify`

**Purpose:** Finish the sign-up with the code from the email, create the account and sign it in on this device. A guest record with the same email becomes the account (section 20).

**Authentication:** none. Rate limit 10 per minute per IP.

**Request Body:** `{ "email": "anna@example.com", "code": "483920" }`

**Success Response (201)** + both cookies set:

```json
{
  "customer": {
    "id": "66f1a2b3c4d5e6f7a8b9c0d1",
    "email": "anna@example.com",
    "firstName": "Anna",
    "lastName": "Schmidt",
    "phone": null,
    "locale": "de",
    "communication": {
      "whatsappNumber": null,
      "whatsappOptIn": false,
      "whatsappOptInAt": null,
      "marketingOptIn": false,
      "marketingOptInAt": null,
      "marketingOptOutAt": null,
      "marketingCoversCartReminders": false
    },
    "createdAt": "2026-10-18T10:00:00.000Z",
    "kind": "registered",
    "emailVerifiedAt": "2026-10-18T10:00:00.000Z"
  },
  "accessTokenExpiresInSeconds": 900,
  "referral": { "applied": false, "reason": null }
}
```

`referral.reason` ∈ `unknown_code`, `own_code`, `already_customer`, `already_referred` when a code was given and did not count.

**Possible Errors:**

- `400 SIGNUP_CODE_INVALID` – wrong code; `details.attemptsLeft` says how many tries are left (five in all).
- `400 SIGNUP_NOT_FOUND` – no sign-up waits for this address, the code expired (15 minutes), the attempts are used up, or the sign-up was finished already: start again at `signup`, or sign in.
- `400 VALIDATION_FAILED`, `429 RATE_LIMITED`.

### `POST /v1/store/auth/signup/resend`

**Purpose:** Email a new code for a sign-up that waits. The old code stops working. At most once a minute and three times per sign-up; answers the same whatever happened.

**Authentication:** none. Rate limit 5 per minute per IP. **Request Body:** `{ "email": "anna@example.com" }`. **Success Response (204).**

### `POST /v1/store/auth/login`

**Purpose:** Sign in with email and password.

**Authentication:** none. Rate limit 10 per minute per IP.

**Request Body:**

```json
{ "email": "anna@example.com", "password": "Mangoes-in-May-2026" }
```

**Success Response (200):** same as `signup`, both cookies set.

**Possible Errors:**

- `401 CUSTOMER_CREDENTIALS_INVALID` – wrong password **or** unknown email; the answer is the same in both cases. Show one message.
- `403 CUSTOMER_BLOCKED` – the password was right, but the account is blocked by Radhe Foods.
- `400 VALIDATION_FAILED`, `429 RATE_LIMITED`.

### `POST /v1/store/auth/password/forgot`

**Purpose:** Email a link to choose a new password.

**Authentication:** none. Rate limit 5 per minute per IP; per account at most 3 links per hour (further requests answer the same and send nothing).

**Request Body:**

```json
{ "email": "anna@example.com", "locale": "de" }
```

**Success Response (204)**, always, whether or not the address has an account. Show "If an account exists for this address, we have sent an email." The email links to `<SHOP_URL>/reset-password?token=<token>`; **the shop must serve this page**. The link is valid for 60 minutes and works once.

**Possible Errors:** `400 VALIDATION_FAILED`, `429 RATE_LIMITED` only.

### `POST /v1/store/auth/password/reset`

**Purpose:** Set the new password with the token from the link. Every session of the customer is revoked; the customer signs in again.

**Authentication:** none. Rate limit 10 per minute per IP.

**Request Body:**

```json
{ "token": "<token from the link>", "password": "Coriander-and-Cumin-7" }
```

| Field | Type | Required | Validation |
| ----- | ---- | -------- | ---------- |
| `token` | string | yes | 20 to 200 characters, as in the link |
| `password` | string | yes | as in `signup` |

**Success Response (204).** Lead to the sign-in page.

**Possible Errors:**

- `400 PASSWORD_RESET_INVALID` – unknown, used, replaced or expired link; offer a new one.
- `400 PASSWORD_TOO_WEAK` – the link stays valid.
- `400 VALIDATION_FAILED`, `429 RATE_LIMITED`.

### `POST /v1/store/auth/refresh`

**Purpose:** Get a new access cookie (and a rotated refresh cookie) with the refresh cookie. Call it when a request answered `401 AUTH_TOKEN_INVALID`, or proactively before the 15 minutes are over.

**Authentication:** the `rf_customer_refresh` cookie (sent automatically to this path). No body. Rate limit 30 per minute.

**Success Response (200):** same as `login` (current profile + `accessTokenExpiresInSeconds`), cookies replaced.

**Possible Errors (both clear the cookies):**

- `401 AUTH_REFRESH_INVALID` – cookie missing, expired, already used, or revoked (also when a stolen token was reused: the whole session is revoked; also after a password reset). Show sign-in.
- `403 CUSTOMER_BLOCKED`.

Refresh tokens rotate on every call. Two parallel refreshes within 10 seconds are tolerated (tabs racing); later reuse of an old token revokes the session.

### `POST /v1/store/auth/logout`

**Purpose:** Sign out on this device. Revokes the session of the refresh cookie (if any) and clears both cookies.

**Authentication:** none required. **Success Response:** `204`.

### `POST /v1/store/auth/logout-all`

**Purpose:** Sign out on every device (all sessions revoked), cookies cleared.

**Authentication:** customer session. **Success Response:** `204`.

### 1.7 Sign-in flow for the shop

1. New customer: the sign-up form → `signup` → signed in. Existing customer: email and password → `login`. In both cases store `customer` in app state and, if a guest cart exists, call `POST /v1/store/cart/merge` (section 8).
2. Forgotten password: `password/forgot` → the neutral confirmation; the email leads to `/reset-password?token=…` → `password/reset` → sign-in page.
3. On page load, `GET /v1/store/me` tells whether a session exists (`401` = signed out).
4. There is no "change password" for a signed-in customer; point to "forgot password".

---

## 2. Customer account

### `GET /v1/store/me`

**Purpose:** The signed-in customer (profile + communication preferences).

**Authentication:** customer session.

**Success Response (200):** `{ "customer": { …profile as in 1 … } }`

**Possible Errors:** `401 AUTH_TOKEN_INVALID`, `404 CUSTOMER_NOT_FOUND`.

### `PATCH /v1/store/me`

**Purpose:** Change name, phone or language. Send only what changes.

**Authentication:** customer session.

**Request Body:**

```json
{ "firstName": "Anna", "lastName": "Schmidt", "phone": "+4915112345678", "locale": "de" }
```

| Field | Type | Required | Validation |
| ----- | ---- | -------- | ---------- |
| `firstName`, `lastName` | string | no | 1–80 chars |
| `phone` | string | no | international format `^\+[1-9]\d{6,14}$` |
| `locale` | `en` \| `de` | no | Language of emails and of new orders by default |

**Success Response (200):** `{ "customer": { …profile… } }`

### `PATCH /v1/store/me/communication`

**Purpose:** How the customer wants to hear from Radhe Foods. Emails about the customer's own orders always come and need no consent. WhatsApp messages need a number and a yes; news about products and offers (marketing) needs a yes of its own and can be withdrawn any time.

**Authentication:** customer session.

**Request Body:**

```json
{ "whatsappNumber": "+4915112345678", "whatsappOptIn": true, "marketingOptIn": true }
```

| Field | Type | Required | Validation / meaning |
| ----- | ---- | -------- | -------------------- |
| `whatsappNumber` | string or `null` | no | international format; `null` removes it. When absent, the profile `phone` is used for WhatsApp. |
| `whatsappOptIn` | boolean | no | Messages about own orders by WhatsApp (the dispatch message). |
| `marketingOptIn` | boolean | no | News about products and offers, by email (and WhatsApp when `whatsappOptIn`). |
| `marketingWordingVersion` | integer | no | Since 2026-12-27, only with `marketingOptIn: true` while the news are on already: the `marketingConsent.version` of the words the customer has **just ticked a box beside**. When it is the version in force, the proof of the yes takes these words. Any other number, or leaving it out, changes nothing. Never send it without that tick. Since 2026-12-28 nothing depends on it: every yes in force allows a reminder of a cart. |

**Success Response (200):**

```json
{
  "communication": {
    "whatsappNumber": "+4915112345678",
    "whatsappOptIn": true,
    "whatsappOptInAt": "2026-10-16T12:00:00.000Z",
    "marketingOptIn": true,
    "marketingOptInAt": "2026-10-16T12:00:00.000Z",
    "marketingOptOutAt": null,
    "marketingCoversCartReminders": true
  }
}
```

`marketingCoversCartReminders` (since 2026-12-27, also in `GET /v1/store/me`): whether the customer can be reminded of a cart. Since 2026-12-28 it equals `marketingOptIn`: every yes in force allows a reminder (section 35).

Show the wording of the two consents clearly (they are dated for the record). WhatsApp sending itself needs credentials on the server (section 14); the preference can be stored in any case.

`marketingOptIn` is the one truth of the account (section 29): it is also switched on by the box at sign-up and at checkout and by the newsletter field, and switched off by the unsubscribe link of an email. Show the words of `marketingConsent.text` of `GET /v1/store/settings` beside the switch. Switching it off takes effect at once, also for news that wait to be sent.

---

### `GET /v1/store/me/overview`

**Purpose:** The account at a glance, in one call: the profile, "member since", counts (orders, open orders, invoices, wishlists and their products, addresses, open problem reports), the default address, the referral code and link. Section 4 of [customer-accounts.md](../features/customer-accounts.md) shows the answer.

**Authentication:** customer session. **Success Response (200):** `{ "customer", "memberSince", "counts": { "orders", "openOrders", "invoices", "wishlists", "wishlistItems", "addresses", "openIssues" }, "defaultAddress", "referral": { "code", "link", "counts": { "registered", "qualified" } }, "locale" }`.

### `POST /v1/store/me/delete`

**Purpose:** Close the account for good: everything personal is removed, every session ends, the email address is free for a new account; orders and invoices stay for the books with no person attached. No way back. Section 3 of [customer-accounts.md](../features/customer-accounts.md).

**Authentication:** customer session. Rate limit 5 per minute. **Request Body:** `{ "password": "…", "confirm": true }`. **Success Response (204)**, cookies cleared.

**Possible Errors:** `401 CUSTOMER_CREDENTIALS_INVALID` (wrong password), `409 CUSTOMER_HAS_OPEN_ORDERS` with `details { orderNumbers, openReturns, openIssues }` (an order waits for its payment, delivery or refund, or a return or report is open), `400 VALIDATION_FAILED`.

---

## 3. Delivery addresses

Up to 10 addresses per customer, Germany only. One is the default and is proposed at checkout. Orders keep a copy of the address they were placed with. Every address may carry a `label` the customer chose ("Home", "Work", "Mummy"; up to 30 characters); send it on create and update, `null` removes it.

**Address object:**

```json
{
  "id": "66f1a2b3c4d5e6f7a8b9c0e2",
  "label": "Home",
  "firstName": "Max",
  "lastName": "Müller",
  "company": null,
  "street": "Hauptstraße",
  "houseNumber": "12a",
  "additionalLine": null,
  "postalCode": "60311",
  "city": "Frankfurt am Main",
  "countryCode": "DE",
  "phone": null,
  "isDefault": true
}
```

Every address endpoint answers with the full list: `{ "items": [ …addresses… ] }`.

### `GET /v1/store/me/addresses`

**Authentication:** customer session. **Success Response (200):** `{ "items": [...] }`

### `POST /v1/store/me/addresses`

**Purpose:** Add an address. The first address becomes the default.

**Authentication:** customer session.

**Request Body:**

```json
{
  "firstName": "Max", "lastName": "Müller", "company": null,
  "street": "Hauptstraße", "houseNumber": "12a", "additionalLine": "c/o Schmidt",
  "postalCode": "60311", "city": "Frankfurt am Main", "countryCode": "DE",
  "phone": "+4915112345678", "isDefault": true
}
```

| Field | Type | Required | Validation |
| ----- | ---- | -------- | ---------- |
| `firstName`, `lastName` | string | yes | 1–80 |
| `company` | string or `null` | no | ≤120 |
| `street` | string | yes | 1–120 |
| `houseNumber` | string | yes | 1–20 |
| `additionalLine` | string or `null` | no | ≤120 (floor, flat, c/o) |
| `postalCode` | string | yes | exactly 5 digits |
| `city` | string | yes | 1–80 |
| `countryCode` | `DE` | no | only `DE` |
| `phone` | string or `null` | no | international format |
| `isDefault` | boolean | no | propose at checkout |

**Success Response (201):** `{ "items": [...] }`

**Possible Errors:** `400 ADDRESS_LIMIT_REACHED` (`details: { maximum: 10 }`), `400 VALIDATION_FAILED`.

### `PATCH /v1/store/me/addresses/{id}`

**Purpose:** Change an address; send only what changes. `null` clears `company`, `additionalLine`, `phone`. `isDefault: true` makes it the default.

**Authentication:** customer session. **Success Response (200):** `{ "items": [...] }`. **Possible Errors:** `404 ADDRESS_NOT_FOUND`.

### `POST /v1/store/me/addresses/{id}/default`

**Purpose:** Make this the default address. **Success Response (200):** `{ "items": [...] }`. **Possible Errors:** `404 ADDRESS_NOT_FOUND`.

### `DELETE /v1/store/me/addresses/{id}`

**Purpose:** Delete an address (the first remaining one becomes default if needed). **Success Response (200):** `{ "items": [...] }`. **Possible Errors:** `404 ADDRESS_NOT_FOUND`.

---

## 4. Unsubscribe link (public page)

Marketing emails carry a link `<SHOP_URL>/unsubscribe/<token>`. The shop needs a page at that route that calls the endpoint below and confirms "You will get no more news from us." No sign-in. The same page serves a customer and an address that signed up for the newsletter without an account (section 29): the token says which it is, and the answer is the same.

### `POST /v1/unsubscribe/{token}`

**Purpose:** Switch off news about products and offers for the customer, or the newsletter address, the token stands for. Emails about the customer's own orders keep coming. Using the link twice changes nothing. It takes effect at once: news that wait to be sent to the address are cancelled, and the switch in My Account shows the no.

**Authentication:** none (the signed token is the key). Rate limit 10 per minute.

**Parameters:** `token` (path) – opaque string from the email link; pass it through unchanged. The token of a newsletter address begins with `n.` and can be up to about 400 characters long.

**Success Response (200):**

```json
{ "email": "anna@example.com", "marketingOptIn": false }
```

**Possible Errors:** `404 CUSTOMER_NOT_FOUND` – "This link is not valid." (tampered or unknown token).

---

## 5. Health

`GET /health/live` → `200 { "status": "ok" }` (process up). `GET /health` → `200 { "status": "ok", "database": "up", "uptimeSeconds": 1234 }` or `503 SERVICE_UNAVAILABLE` when the database is unreachable. No version prefix, not rate limited.

---

## 6. Shop settings and legal texts

Public. Used by the layout (currency, delivery-fee hint, delivery estimate, return window, the footer) and by checkout (the legal texts the customer accepts).

### `GET /v1/store/settings`

**Purpose:** What the shop needs to render prices, the delivery-fee hint, the delivery estimate, the return window and its footer.

**Authentication:** none.

**Success Response (200):**

```json
{
  "currency": "EUR",
  "timezone": "Europe/Berlin",
  "deliveryFee": {
    "tiers": [
      { "minOrderValue": 0, "fee": 499 },
      { "minOrderValue": 5000, "fee": 0 }
    ],
    "freeFrom": 5000
  },
  "shipping": {
    "boxBased": false,
    "countries": ["DE"],
    "freeThresholdPerBox": null,
    "maxBoxWeight": null,
    "boxCapacity": null,
    "feeTiers": null
  },
  "delivery": {
    "estimate": { "en": "2 to 4 working days", "de": "2 bis 4 Werktage" }
  },
  "returns": { "windowDays": 14 },
  "stockAlerts": { "enabled": false },
  "newsletter": { "enabled": true },
  "marketingConsent": {
    "version": 4,
    "label": { "en": "Marketing emails", "de": "Marketing-E-Mails" },
    "text": {
      "en": "I agree to receive exclusive deals, special promotions and delicious recipes. I can unsubscribe at any time.",
      "de": "Ich stimme zu, exklusive Angebote, Sonderaktionen und leckere Rezepte per E-Mail zu erhalten. Ich kann mich jederzeit abmelden."
    }
  },
  "footer": {
    "company": {
      "name": "Radhe Foods",
      "email": "info@radhefoods.de",
      "phone": "+49 155 12345678",
      "addressLines": ["Hauptstraße 1", "67655 Kaiserslautern"]
    },
    "openingDays": { "en": "Monday to Friday", "de": "Montag bis Freitag" },
    "openingHours": { "en": "9:00 to 17:00", "de": "9:00 bis 17:00 Uhr" },
    "socialLinks": [
      { "network": "instagram", "url": "https://www.instagram.com/radhefoods.de/" },
      { "network": "facebook", "url": "https://www.facebook.com/profile.php?id=61594678580069" }
    ]
  },
  "chatbot": { "enabled": false }
}
```

| Field | Type | Description |
| ----- | ---- | ----------- |
| `currency` | string | Always `EUR`. |
| `timezone` | string | The business time zone (`Europe/Berlin`); the dates on invoices are meant in it. |
| `deliveryFee.tiers[]` | `{ minOrderValue: int cents, fee: int cents }` | The highest tier whose `minOrderValue` the value of the goods reaches applies. One tier always starts at 0. Sorted ascending. |
| `deliveryFee.freeFrom` | int cents or `null` | Lowest goods value from which delivery is free, or `null` when no tier is free. While delivery is priced by the box (`shipping.boxBased`), `deliveryFee` states those rules for an order of one box. |
| `shipping` | object | Delivery by the box (section 25): `boxBased` (boolean), `countries` (where the shop delivers), and, `null` while `boxBased` is `false`: `freeThresholdPerBox` (cents of goods per free box), `maxBoxWeight` and `boxCapacity` (grams), `feeTiers[] { upTo, fee }` (what one paid box costs for goods up to `upTo` cents; the last tier has `upTo: null`). |
| `delivery.estimate` | `{ en: string, de: string }` | How long delivery takes, as Radhe Foods words it. Both languages are always given (this endpoint takes no `locale`); show it at checkout and on the order page. |
| `returns.windowDays` | int | Days after delivery in which a return can be requested; `0` = returns switched off. |
| `stockAlerts.enabled` | boolean | Whether the shop offers "Notify me" for a pack size that cannot be ordered (section 26). |
| `newsletter.enabled` | boolean | Whether the shop shows the newsletter field in its footer (section 29). |
| `marketingConsent` | `{ version: int, label: { en: string, de: string }, text: { en: string, de: string } }` | The box for marketing emails, the same at sign-up, in the cart or at checkout, in the account and at the newsletter field (section 29, since 2026-12-26). `text`: the words beside the box. Show them exactly as they are, add nothing; never tick the box for the customer. `label` (since 2026-12-28): the heading above the box, which says that it is about marketing emails. Version 4 since 2027-01-02: the owner's words (version 3 from 2026-12-28 until then). |
| `footer.company` | `{ name: string, email: string or null, phone: string or null, addressLines: string[] }` | How to reach the company, as the admin keeps it in the panel (since 2026-12-20; [footer.md](../features/footer.md)). `phone` is the number as it is printed; for a `tel:` link drop everything but the digits and a leading `+`. `addressLines` are the street, and the postcode with the city, without the country: add the country from the texts of the website. `null` or an empty list: show no row. |
| `footer.openingDays`, `footer.openingHours` | `{ en: string, de: string }` or `null` | "Monday to Friday" and "9:00 to 17:00". Both languages are always given (German falls back to English), as with `delivery.estimate`. Show them in one row, joined by a comma; `null`: none stated. |
| `footer.socialLinks[]` | `{ network, url }` | The profiles of the shop on other sites that are switched on, in the order to show them. `network` ∈ `instagram`, `facebook`, `x`, `reddit`, `youtube` (since 2026-12-24); `url` is an `https://` address for a new tab. Empty: show no buttons. Leave out a `network` the website has no mark for. |
| `chatbot.enabled` | boolean | Whether the shop shows the chat of the AI assistant (section 36, since 2026-12-28): switched on in the panel, and the server can reach the model. `false`: show no chat button. |

The cancellation rule (until when a customer may cancel) is not part of this answer: use `canCancel` of each order (section 9).

**The footer comes from this answer.** The social media links, the email address, the phone number, the opening times and the address are not written into the website: the admin changes them in the panel, and the website shows what `footer` holds at its next read. Keep the answer no longer than the catalogue (five minutes).

### `GET /v1/store/legal`

**Purpose:** Every legal page that is published, in the version that applies now, without the texts: for the footer, the sitemap and the checkout. Checkout shows the ones with `requiresConsent` and sends their versions back in `consent.versions`.

**Authentication:** none.

**Parameters:**

| Field | Location | Type | Required | Description |
| ----- | -------- | ---- | -------- | ----------- |
| `locale` | query | `en` \| `de` | no | Language of `title` and `slug`. Defaults to `Accept-Language`, then `en`. |

**Success Response (200):**

```json
{
  "items": [
    { "type": "imprint", "version": 2, "title": "Imprint", "publishedAt": "2026-11-11T08:00:00.000Z", "slug": "imprint", "slugs": { "en": "imprint", "de": "impressum" }, "requiresConsent": false },
    { "type": "terms", "version": 3, "title": "Terms and Conditions", "publishedAt": "2026-09-01T08:00:00.000Z", "slug": "terms", "slugs": { "en": "terms", "de": "agb" }, "requiresConsent": true },
    { "type": "privacy", "version": 2, "title": "Privacy Policy", "publishedAt": "2026-09-01T08:00:00.000Z", "slug": "privacy", "slugs": { "en": "privacy", "de": "datenschutz" }, "requiresConsent": true }
  ]
}
```

There are seven types (`terms` and `privacy` at first; more since 2026-11-11; `guarantee` and `accessibility` since 2026-12-24; `cookies`, the cookie policy, since 2026-12-31; **`shipping` and `refund` were removed on 2027-01-01**, section 40): `imprint`, `terms`, `privacy`, `withdrawal`, `guarantee`, `accessibility`, `cookies`, answered in this order. **Only published types appear.** `slug` is the part of the URL of the page in the language of the answer, `slugs` in both; the admin can change them. Only `terms` and `privacy` have `requiresConsent: true`: both must be published before any order can be placed, and only their versions are sent back at checkout. The other pages are never part of the consent.

### `GET /v1/store/legal/{key}`

**Purpose:** One legal text with its content (plain text or Markdown, exactly as the admin entered it), in the version that applies now, or with `version` in an earlier published one.

**Authentication:** none.

**Parameters:**

| Field | Location | Type | Required | Description |
| ----- | -------- | ---- | -------- | ----------- |
| `key` | path | string | yes | The type (`terms`), or the address of the page in either language (`agb`). |
| `locale` | query | `en` \| `de` | no | |
| `version` | query | int ≥ 1 | no | Since 2026-12-26: an earlier **published** version of the page, for the link from an order to the text as it was accepted (`acceptedTerms`, section 9.2). Left out: the version that applies now. |

**Success Response (200):**

```json
{
  "document": {
    "type": "terms",
    "version": 3,
    "title": "AGB",
    "publishedAt": "2026-09-01T08:00:00.000Z",
    "slug": "agb",
    "slugs": { "en": "terms", "de": "agb" },
    "requiresConsent": true,
    "isCurrent": true,
    "validFrom": "2026-09-01T08:00:00.000Z",
    "validUntil": null,
    "content": "…markdown or plain text…",
    "contentLanguage": "de",
    "seo": { "title": "AGB | Radhe Foods", "description": "…" }
  }
}
```

- `isCurrent`, `validFrom`, `validUntil` (since 2026-12-26): whether this is the version that applies now, from when it applies, and until when it applied (`null`: still). For an earlier version show a line such as "Version 2, valid from 1 September 2026 to 3 January 2027. This is not the current version." with a link to the current one.
- `content` is in the language asked for when the admin wrote it in that language, else in the other one. `contentLanguage` (`en` or `de`) says which it is: use it for the `lang` attribute of the text.
- `seo.title` is the admin's title for search engines, else the title of the text. `seo.description` is `null` when the admin wrote none.
- `slug` and `slugs` are the canonical address. When the page was opened under another one (the type, or the address of the other language), link or redirect to the canonical one.
- Render the text as Markdown and **never render HTML it contains**: the API passes on what was typed.

**Possible Errors:**

- `404 LEGAL_DOCUMENT_NOT_FOUND` – no published version of this page, `key` names no legal page ("This legal text is not published yet."), or `version` names a version that does not exist or was never published. Until 2026-11-11 an unknown type answered `400`.

---

## 7. Catalogue

Public. Products, categories and, for every pack size, the answer "can the customer order this right now?", which follows from the stock.

A product has one or more pack sizes, smallest first in `variants`. One of them is the **default size** and stands for the product in lists: the smallest enabled size whose stock covers the smallest order, else the smallest enabled size. Each size has its own `id` (the `variantId` of the cart and the orders), `sku`, URL (`slug`), `packSize`, `pricing` and `ordering`. The **display name** is the product name followed by the pack label in parentheses: `Basmati Rice (1 kg)`, in German `Basmati Reis (1 kg)`.

The **order** of every list is the admin's: within a category the positions set in the admin panel, and category by category (in the order of the navigation) when a list spans several categories. The **view** of a list (`view` parameter, or the category's `listingView`) decides what one entry is: a product, or one pack size as a card of its own, grouped by product or in rounds of ascending size. [product-display-order.md](../features/product-display-order.md) explains both with examples.

### 7.1 Shared objects

**PriceView** (in every product answer as `pricing`, always the price of one pack size):

```json
{
  "currency": "EUR",
  "price": 1999,
  "regularPrice": 2499,
  "salePrice": 1999,
  "onSale": true,
  "discountPercent": 20,
  "discountAmount": 500,
  "lowestPriorPrice": null,
  "vatIncluded": true,
  "vatRate": 700,
  "vatPercent": 7,
  "vatAmount": 131,
  "basePrice": { "amount": 400, "per": "kg" }
}
```

| Field | Type | Description |
| ----- | ---- | ----------- |
| `price` | int cents | The price to show and to charge (the reduced price when on sale). VAT included. |
| `regularPrice` | int cents | The crossed-out price when `onSale`. |
| `salePrice` | int cents or `null` | The reduced price, or `null`. Reduced by a sale price of the pack size or by an automatic discount of its brand or category ([automatic-discounts.md](../features/automatic-discounts.md)): both arrive the same way, and a shop shows them the same way. |
| `onSale` | boolean | `price` is below `regularPrice`. |
| `lowestPriorPrice` | int cents or `null` | Since 2026-12-14. The lowest price of the 30 days before the reduction began. Since 2026-12-31 for every reduced price: one an automatic discount gives, and a sale price the admin typed on the pack size. `null` when the price is not reduced, or when no earlier price is known. Wherever a price is shown as reduced (crossed-out price, percentage, badge), show it as the earlier price ("Niedrigster Preis der letzten 30 Tage" / "Lowest price of the last 30 days") and count an advertised percentage from it, as German price law wants (§ 11 PAngV). |
| `discountPercent` | int | `floor((regular − sale) × 100 / regular)`; `0` when not on sale. |
| `vatRate` | int | Hundredths of a percent: `700` = 7 %, `1900` = 19 %. |
| `basePrice` | `{ amount: int cents, per: "kg" \| "l" \| "pcs" }` | Price per kilogram / litre / piece (German price-indication rule). Show it next to every price. |

**PackSize:** `{ "value": 5, "unit": "kg", "label": "5 kg" }`. `unit` ∈ `g`, `kg`, `ml`, `l`, `pcs`. `label` is localized (`"0,5 kg"`, `"Stk."` in German). All sizes of one product share one unit family (weight, volume or pieces).

**Pack size entry** (each item of `variants[]` on a product):

```json
{
  "id": "66f4a0c1e4b0f1a2b3c4d5e7",
  "sku": "RF-00041",
  "slug": "basmati-rice-1kg",
  "packSize": { "value": 1, "unit": "kg", "label": "1 kg" },
  "displayName": "Basmati Rice (1 kg)",
  "pricing": { "…PriceView…": "" },
  "ordering": { "canOrder": true, "reason": null, "minQuantity": 1, "maxQuantity": 10, "remaining": 37 },
  "isDefault": true,
  "isSelected": true
}
```

| Field | Type | Description |
| ----- | ---- | ----------- |
| `id` | ObjectId string | The `variantId` for the cart. |
| `slug` | string | The URL of this size in the requested language (`basmati-rice-1kg`, `basmati-reis-1kg`; `1-5kg` for 1.5, `6pcs` and in German `6stk` for pieces). |
| `displayName` | string | Name with the pack label; the title of this size. |
| `isDefault` | boolean | The size that stands for the product in lists. |
| `isSelected` | boolean | The size the answer is about (the one shown by the list entry or the product page). Exactly one entry is selected. |

`variants` holds only enabled sizes, smallest first; a size Radhe Foods switched off is not listed and its URL answers 404.

**Image:**

```json
{
  "id": "66f2a0c1e4b0f1a2b3c4d5e6",
  "alt": "Basmati Rice",
  "isPrimary": true,
  "url": "https://cdn.radhefoods.de/catalog/products/66f1…/a1b2…/large.webp",
  "sizes": {
    "small":  { "url": "https://…/small.webp",  "width": 320,  "height": 240 },
    "medium": { "url": "https://…/medium.webp", "width": 800,  "height": 600 },
    "large":  { "url": "https://…/large.webp",  "width": 1600, "height": 1200 }
  }
}
```

All image URLs are absolute, WebP, immutable (cache them for a year). A picture that is replaced gets a new URL; the old URL keeps working for 24 hours after a picture was replaced or removed, so a page that was cached before the change does not show a broken picture, and stops working after that. `url` is the largest variant. `small` is 320 px on the longest side, `medium` 800 px, `large` 1600 px (never enlarged: a 600 px source gives `medium`/`large` of 600 px). `alt` is localized and falls back to the name with the pack size, "Basmati Rice (5 kg)".

**Pictures belong to the pack size.** Every `image` and `images` of a product entry is that of the pack size the entry shows; each entry of `variants` carries its own. A pack size without pictures answers `image: null` and `images: []`: show the placeholder, never the picture of another pack size. The details for the website are in [product-images.md](../features/product-images.md).

**Ordering block** (`ordering` on a product entry, for the size it shows, and on each entry of `variants`; the same object is `line.ordering` in the cart):

```json
{ "canOrder": true, "reason": null, "minQuantity": 1, "maxQuantity": 10, "remaining": 37 }
```

| Field | Type | Description |
| ----- | ---- | ----------- |
| `canOrder` | boolean | Whether this pack size can be put in an order at this moment: the product and the size are switched on and the stock covers the smallest order. This is the "add to cart" button state. |
| `reason` | `null` \| `product_unavailable` \| `sold_out` | Why not. `product_unavailable`: Radhe Foods switched the product or this size off for ordering, or holds the product back until its information is complete. `sold_out`: the stock of this size does not cover `minQuantity`. |
| `minQuantity` | int | Least packs per order line (the product's `quantity.min`, the same for every size). |
| `maxQuantity` | int | Most packs in one order line: the product's limit per order (`quantity.max`) and the packs of this size in stock, whichever is lower. `0` when sold out. |
| `remaining` | int | Packs of this size in stock. Nothing is reserved before the payment, so this is what every customer sees; it can still change until a payment goes through. |

Products carry no other stock field: `remaining` is the number to use for "only 3 left" hints. Stock is per pack size: a sold-out 5 kg pack says nothing about the 1 kg pack.

### `GET /v1/store/categories`

**Purpose:** All visible categories as a tree, for navigation.

**Authentication:** none.

**Parameters:** `locale` (query, optional).

**Success Response (200):**

```json
{
  "items": [
    {
      "id": "66f0…",
      "slug": "rice",
      "slugs": { "en": "rice", "de": "reis" },
      "name": "Rice",
      "tagline": "Long grain and more",
      "description": null,
      "parentId": null,
      "level": 1,
      "listingView": "variants_by_size",
      "image": { "…Image…": "" },
      "productCount": 12,
      "seo": { "title": "Rice", "description": "Long grain and more" },
      "children": [
        { "id": "66f1…", "slug": "basmati", "slugs": { "en": "basmati", "de": "basmati" }, "name": "Basmati", "tagline": null, "description": null, "parentId": "66f0…", "level": 2, "listingView": "variants_by_size", "image": null, "productCount": 4, "seo": { "title": "Basmati", "description": null }, "children": [] }
      ]
    }
  ]
}
```

`level` is 1–3. `productCount` counts active products of the category and its sub-categories. `image` can be `null`. Hidden categories (and everything below them) are not returned. The long description of a category (`richDescription`) is not part of the tree: `GET /v1/store/categories/{slug}` answers it. `listingView` (`product` | `variants_by_product` | `variants_by_size`) is how `GET /v1/store/products?category=<slug>` lists the category when the request sends no `view`; the shop needs it only to label the list.

### `GET /v1/store/categories/{slug}`

**Purpose:** One category page: the category, its long description, its breadcrumbs and its sub-categories. Products come from `GET /v1/store/products?category=<slug>`.

**Authentication:** none.

**Parameters:**

| Field | Location | Type | Required | Description |
| ----- | -------- | ---- | -------- | ----------- |
| `slug` | path | string | yes | Slug in either language (`rice` or `reis` both work). Lower-case letters, digits and single hyphens, max 120 characters. |
| `locale` | query | `en` \| `de` | no | |

**Success Response (200):**

```json
{
  "category": {
    "id": "66f1…", "slug": "basmati", "slugs": { "en": "basmati", "de": "basmati" }, "name": "Basmati",
    "tagline": null, "description": null, "parentId": "66f0…", "level": 2, "listingView": "variants_by_size", "image": null, "productCount": 4,
    "seo": { "title": "Basmati", "description": null },
    "richDescription": "<h2>Basmati rice</h2><p style=\"text-align:center\">Long grain, <strong>aged</strong> for two years.</p><ul><li>Fragrant</li></ul>",
    "breadcrumbs": [
      { "id": "66f0…", "slug": "rice", "name": "Rice" },
      { "id": "66f1…", "slug": "basmati", "name": "Basmati" }
    ],
    "children": []
  }
}
```

**`richDescription` (since 2026-12-24)** is the long description of the category, written by the admin in a rich text editor: HTML in the language of the request, or `null`. It belongs below the product list and its page numbers, above the footer. `description` stays the short plain text and is a different field.

- **`null` means: show no section.** It is `null` when the category has no long description in the language of the request. A text in the other language is not sent in its place.
- **The HTML is safe to put into the page as it is**, without cleaning it again: the API stores it cleaned and cleans it once more for this answer. It contains nothing but `h2`, `h3`, `h4`, `p`, `br`, `hr`, `blockquote`, `strong`, `em`, `u`, `s`, `sub`, `sup`, `ul`, `ol` (attribute `start`), `li`, `a` (`href`; `target="_blank"` with `rel="noopener noreferrer"`), `table`, `caption`, `thead`, `tbody`, `tfoot`, `tr`, `th` (`colspan`, `rowspan`, `scope`), `td` (`colspan`, `rowspan`), and the attribute `style="text-align:left|center|right|justify"` on `p`, `h2` to `h4`, `th` and `td`. No class, no id, no script, no picture, no other style. A link goes to `http`, `https`, `mailto`, `tel`, a path of the shop (`/en/category/rice`) or `#…`.
- **Headings start at `h2`**: the page keeps its own `h1` (the name of the category).
- **Only this call carries it.** The sub-categories in `children`, the tree of `GET /v1/store/categories` and the categories of a homepage section have no `richDescription` field.
- **Pages of the product list:** the text belongs to the category, not to a page of its products. Show it on the first page only, so that page 2 and the pages after it do not repeat it.

[category-descriptions.md](../features/category-descriptions.md) has the rules and what the website builds.

**Possible Errors:**

- `404 CATEGORY_NOT_FOUND` – unknown or hidden category.
- `404 NOT_FOUND` – malformed slug.

### `GET /v1/store/products`

**Purpose:** Product listing with filters, search, sorting and pages, in one of three views. `product`: one entry per product, shown as one of its pack sizes (the default size, or, with the `packSize` filter, the smallest enabled size that was asked for). `variants_by_product`: one entry per pack size, the sizes of a product together, smallest first. `variants_by_size`: one entry per pack size in rounds: the smallest size of every product, then the second size of every product that has one, and so on. Every entry has the same shape whatever the view. The order within a view is the admin's (category by category, then by position), unless `sort` says otherwise.

**Authentication:** none.

**Parameters (all query, all optional):**

| Field | Type | Description |
| ----- | ---- | ----------- |
| `locale` | `en` \| `de` | |
| `category` | string (slug) | Products of the category and its sub-categories. |
| `q` | string, 2–80 chars | Search (section 28). Every word must be found in the product: name, subtitle, descriptions, brand, categories, tags, search keywords, pack sizes or the article number of any of its sizes. Slips (`basmti`), spellings that sound the same (`magi`), other names (`chickpeas` finds Chana), beginnings and parts of words are understood; umlauts are folded (`musli` finds `Müsli`). A pack size in the search (`rice 5kg`) puts the products with that size first and shows them as that size. The answer then has `search`. |
| `tag` | string, repeatable | Labels. A product matches when it has any of them: `tag=vegan&tag=new`. |
| `brand` | string ≤80, repeatable | Brands, any of them: `brand=Amul&brand=Tata`. |
| `storageType` | `ambient` \| `chilled` \| `frozen`, repeatable | Any of them. |
| `packSize` | string, repeatable | Pack sizes as value and unit without a space: `500g`, `1kg`, `0.5l`, `6pcs`. A product is listed when one of its enabled sizes is among them, and is shown as the smallest of those sizes (its `variantId`, `sku`, `slug`, `packSize`, `pricing`, `ordering`) instead of the default size. |
| `onSale` | boolean | `true`: only products with a reduced enabled size; `false`: only products without one. |
| `available` | boolean | `true`: only products switched on for ordering by Radhe Foods; `false`: only switched-off ones. Says nothing about stock or single sizes. |
| `orderable` | boolean | `true`: only products with an enabled size that can be ordered **now** (switched on, and its stock covers the smallest order). `false` is accepted and changes nothing. |
| `featured` | boolean | |
| `minPrice`, `maxPrice` | int cents, ≥0 | On the price of the default size. |
| `sort` | `recommended` (default) \| `relevance` \| `newest` \| `price_asc` \| `price_desc` \| `discount` \| `name` | `recommended` is the admin's order: the categories in navigation order, within a category the positions set in the panel. **With `q`, `recommended` (and so a search without `sort`) and `relevance` put the best answer first** (section 28.2); without `q`, `relevance` means `recommended`. In the `product` view `price_*` and `discount` use the default size; in the pack-size views they order the entries one by one by their own price or discount (the sizes of a product are then no longer together). `name` and `newest` keep the grouping or the rounds. |
| `view` | `product` \| `variants_by_product` \| `variants_by_size` | What one entry is (see Purpose). Left out: the `listingView` of the category when `category` is given, else `product`. The home page sends `variants_by_size`, search and "All products" send `variants_by_product`. |
| `page` | int 1–500, default 1 | |
| `limit` | int 1–100, default 24 | |

**Success Response (200):**

```json
{
  "items": [
    {
      "id": "66f3…",
      "variantId": "66f4…",
      "sku": "RF-00041",
      "slug": "basmati-rice-1kg",
      "name": "Basmati Rice",
      "displayName": "Basmati Rice (1 kg)",
      "subtitle": null,
      "shortDescription": "Aged long-grain rice",
      "brand": "India Gate",
      "category": { "id": "66f0…", "slug": "rice", "name": "Rice" },
      "packSize": { "value": 1, "unit": "kg", "label": "1 kg" },
      "pricing": { "…PriceView…": "" },
      "isAvailable": true,
      "isFeatured": false,
      "quantity": { "min": 1, "max": 10 },
      "ordering": { "canOrder": true, "reason": null, "minQuantity": 1, "maxQuantity": 10, "remaining": 37 },
      "storageType": "ambient",
      "tags": ["new"],
      "image": { "…Image…": "" },
      "variants": [
        {
          "id": "66f4…", "sku": "RF-00041", "slug": "basmati-rice-1kg",
          "packSize": { "value": 1, "unit": "kg", "label": "1 kg" },
          "displayName": "Basmati Rice (1 kg)",
          "pricing": { "…PriceView…": "" },
          "ordering": { "canOrder": true, "reason": null, "minQuantity": 1, "maxQuantity": 10, "remaining": 37 },
          "isDefault": true, "isSelected": true,
          "image": { "…Image…": "" }
        },
        {
          "id": "66f5…", "sku": "RF-00042", "slug": "basmati-rice-5kg",
          "packSize": { "value": 5, "unit": "kg", "label": "5 kg" },
          "displayName": "Basmati Rice (5 kg)",
          "pricing": { "…PriceView…": "" },
          "ordering": { "canOrder": false, "reason": "sold_out", "minQuantity": 1, "maxQuantity": 0, "remaining": 0 },
          "isDefault": false, "isSelected": false,
          "image": null
        }
      ],
      "variantCount": 2,
      "updatedAt": "2026-09-20T09:30:00.000Z"
    }
  ],
  "page": 1,
  "limit": 24,
  "total": 57,
  "totalPages": 3,
  "view": "product"
}
```

- With `q` the answer also has `search { query, correction, alternatives, packSize }`: how the words were read, a corrected spelling, and shorter searches when nothing is found (section 28.3). Without `q` the field is absent.
- `view` is the view that was applied. In the pack-size views `total`, `totalPages` and `limit` count entries, that is pack sizes, not products; for a "N products" label use `total` of `GET /v1/store/products/facets`, which always counts products.
- In the pack-size views the filters `packSize`, `onSale`, `orderable`, `minPrice` and `maxPrice` hold for the size of each entry: a product whose 200 g is sold out and whose 500 g is in stock appears once with `orderable=true`, as the 500 g. The rounds of `variants_by_size` are formed from the sizes that remain after the filters. Entries whose size cannot be ordered are still listed without `orderable=true`, with `ordering.canOrder: false`.
- `id` is the product; `variantId`, `sku`, `slug`, `displayName`, `packSize`, `pricing`, `ordering` and `image` belong to the pack size the entry shows (the one with `isSelected: true` in `variants`). `name` is the product name without the size; `displayName` is the title of the card. In the pack-size views two entries can share `id` (one product) and always differ in `variantId`: key the cards by `variantId`.
- `isAvailable` is the admin's switch for the whole product; `ordering` combines it with the size's own switch and stock. Use `ordering` for the button, not `isAvailable`.
- `quantity` is the product's own limit per order, the same for every size (`max` may be `null`); `ordering.maxQuantity` is that limit capped by the size's stock.
- `variants` holds every enabled size, smallest first, the shown one included, each with its own `ordering` (section 7.1). Use it for the size chooser: each entry has its own `slug` for the product page and its own `id` for the cart. `variantCount` is its length. Each entry has `image`, the main picture of that pack size, or `null`. Texts, `quantity` and `storageType` are the product's and apply to every size.
- `storageType` ∈ `ambient`, `chilled`, `frozen`. `category` can be `null`. `image` is `null` when the pack size the entry shows has no picture: show the placeholder.
- `updatedAt` is when the product last changed in any of its pack sizes (texts, a price, a picture, the stock), the same value as on the product page: the `lastmod` of its pages in the sitemap. In the pack-size views every entry of one product carries the same date. (In the list since 2026-11-16.)
- Drafts, archived products and products in hidden categories are never returned.

**Possible Errors:**

- `404 CATEGORY_NOT_FOUND` – `category` slug unknown or hidden.
- `400 VALIDATION_FAILED` – e.g. `q` shorter than 2 characters, unknown query parameter, `packSize` not in the form `1kg`.

### `GET /v1/store/products/facets`

**Purpose:** The counts behind the filter panel: how many products each brand, label, storage type, pack size, price band, offer and ordering state has under the current filters. Exact at any size of the catalogue, and one request instead of one per filter value. Always counts products, whatever `view` the list uses (`view` is accepted and ignored).

**Authentication:** none.

**Parameters:** the same as `GET /v1/store/products`. `page`, `limit` and `sort` are accepted and ignored. `q` is the same search as in the list (section 28); the answer has no `search` field.

**Counting rule:** each facet is counted **without its own filter and with all the others**. With `brand=Amul` chosen, `brands` still lists Tata with the number of products that choosing Tata too would add (the values of one facet are "any of"), while `tags`, `packSizes` and the price facets count only among Amul's products. `total` is the number of products with every filter applied, the `total` of the list. A product with several pack sizes counts once, except in `packSizes`, where each of its enabled sizes counts.

**Success Response (200):**

```json
{
  "total": 57,
  "brands": [ { "value": "Amul", "count": 12 }, { "value": "India Gate", "count": 8 } ],
  "tags": [ { "value": "vegan", "count": 20 }, { "value": "new", "count": 6 } ],
  "storageTypes": [ { "value": "ambient", "count": 50 }, { "value": "frozen", "count": 7 } ],
  "packSizes": [
    { "value": "200g", "packSize": { "value": 200, "unit": "g", "label": "200 g" }, "count": 9 },
    { "value": "1kg", "packSize": { "value": 1, "unit": "kg", "label": "1 kg" }, "count": 30 }
  ],
  "priceBands": [
    { "min": 0, "max": 199, "count": 4 },
    { "min": 200, "max": 499, "count": 21 },
    { "min": 500, "max": 999, "count": 17 },
    { "min": 1000, "max": 1999, "count": 10 },
    { "min": 2000, "max": 4999, "count": 4 },
    { "min": 5000, "max": null, "count": 1 }
  ],
  "price": { "min": 149, "max": 7999 },
  "onSale": [ { "value": true, "count": 5 }, { "value": false, "count": 52 } ],
  "orderable": [ { "value": true, "count": 30 }, { "value": false, "count": 27 } ]
}
```

- `brands`, `tags`, `storageTypes` and `packSizes` list only values with at least one product, most products first (`packSizes` by unit and size). The values go straight into the `brand`, `tag`, `storageType` and `packSize` parameters; `packSizes[].packSize.label` is the localized text to show.
- `priceBands` are fixed bands in cents, `min` and `max` inclusive; `max` is `null` for the last band. Pass a band as `minPrice` and `maxPrice`. Both use the price of each product's default size, like the `minPrice`/`maxPrice` filter. `price` is the cheapest and the dearest default size under the other filters, for a slider, or `null` without products.
- `onSale` and `orderable` always contain both values and count by the same rules as the filters: `onSale` when any enabled size is reduced, `orderable` when the product is switched on and any enabled size has the stock for the smallest order.

**Possible Errors:** as for the list.

### `GET /v1/store/products/{slug}`

**Purpose:** The product page, opened on one pack size.

**Authentication:** none.

**Parameters:**

| Field | Location | Type | Required | Description |
| ----- | -------- | ---- | -------- | ----------- |
| `slug` | path | string | yes | The URL of a pack size (`basmati-rice-1kg`: selects that size) or the base slug of the product (`basmati-rice`: selects the default size), in either language. The requested language is tried first, then the other one, so a link still works after the language switch. The URL of a disabled size answers 404. |
| `locale` | query | `en` \| `de` | no | |

**Success Response (200):** everything of the list entry, shown as the selected size (`isSelected: true` on it in `variants`), plus:

```json
{
  "product": {
    "…all list-entry fields…": "",
    "slugs": { "en": "basmati-rice-1kg", "de": "basmati-reis-1kg" },
    "gtin": "8901234567890",
    "description": "…",
    "highlights": ["Aged 2 years"],
    "uses": ["Biryani"],
    "images": [ { "…Image…": "", "isPrimary": true }, { "…Image…": "", "isPrimary": false } ],
    "breadcrumbs": [ { "id": "66f0…", "slug": "rice", "name": "Rice" } ],
    "food": {
      "ingredients": "Basmati rice",
      "allergens": null,
      "nutrition": "Energy 1500 kJ / 355 kcal …",
      "storageInstructions": null,
      "origin": "India",
      "manufacturer": "…"
    },
    "seo": { "title": "Basmati Rice (1 kg)", "description": "Aged long-grain rice" },
    "publishedAt": "2026-09-01T08:00:00.000Z",
    "updatedAt": "2026-09-20T09:30:00.000Z"
  }
}
```

- `slugs` is the URL of the selected size in both languages, for the language switch and `hreflang`. `gtin` is the selected size's and may be `null`.
- Switching sizes on the page needs no request: every enabled size is in `variants` with its `slug`, `pricing`, `ordering`, `image` and, in this answer, `images` (its gallery, main picture first). Render the chosen size from the same answer, pictures included, and set the URL to its `slug` with the history API.
- `seo.title` defaults to `displayName`, `seo.description` to `shortDescription`. `food.*` texts are free text as the admin typed them (may be `null`). `images` is the gallery of the selected size, main image first, and `[]` when it has none. `description`, `highlights`, `uses`, `food` and `breadcrumbs` are the product's and apply to every size.

**Possible Errors:**

- `404 PRODUCT_NOT_FOUND` – unknown slug, product not active or in a hidden category, or the URL of a disabled pack size.
- `404 NOT_FOUND` – malformed slug.

---

## 8. Cart

The cart is stored on the server for signed-in customers. Visitors can price a cart without an account (`preview`) and hand it over after signing in (`merge`). Every cart endpoint answers with the same **bill** object. Prices come from the catalogue, never from the browser. The cart is kept through checkout and emptied when the payment is captured.

A cart line is a **pack size**: lines are keyed by `variantId` (the `id` of an entry of `variants` in the catalogue), and two sizes of one product are two lines. A guest cart in the browser stores `variantId` and `quantity` per line.

### 8.1 The bill (response of every cart endpoint)

```json
{
  "canOrder": true,
  "lines": [
    {
      "variantId": "66f4a0c1e4b0f1a2b3c4d5e7",
      "productId": "66e9f0a1b2c3d4e5f6a7b8c9",
      "quantity": 2,
      "unitPrice": 399,
      "lineTotal": 798,
      "vatRate": 700,
      "vatAmount": 52,
      "issue": null,
      "ordering": { "canOrder": true, "reason": null, "minQuantity": 1, "maxQuantity": 5, "remaining": 5 },
      "product": { "…product list entry (section 7), this size selected…": "" }
    },
    {
      "variantId": "66f6a0c1e4b0f1a2b3c4d5e9",
      "productId": "66e9f0a1b2c3d4e5f6a7b8ca",
      "quantity": 1,
      "unitPrice": 999,
      "lineTotal": 999,
      "vatRate": 700,
      "vatAmount": 65,
      "issue": null,
      "ordering": { "canOrder": true, "reason": null, "minQuantity": 1, "maxQuantity": 10, "remaining": 10 },
      "product": { "…": "", "pricing": { "price": 999, "regularPrice": 1299, "onSale": true, "…": "" } }
    }
  ],
  "totals": {
    "currency": "EUR",
    "subtotal": 1797,
    "deliveryFee": 499,
    "total": 2296,
    "netTotal": 2146,
    "vatTotal": 150,
    "vat": [ { "vatRate": 700, "vatPercent": 7, "gross": 2296, "net": 2146, "vat": 150 } ]
  },
  "delivery": { "fee": 499, "freeFrom": 5000, "missingForFree": 3203 }
}
```

**The start of the bill (since 2026-12-26).** `totals` carries two more fields, in cents: `regularSubtotal`, the goods at their regular prices, and `productDiscount`, what reduced prices (sale prices and automatic discounts) take off them. `regularSubtotal − productDiscount = subtotal`, always; `productDiscount` is 0 when nothing is reduced. Show the bill in this order, every reduction as a row of its own with a minus sign: **Subtotal** (`regularSubtotal`), **Product discount** (`−productDiscount`, only when above 0), **Discount <code>** (`−discount`), coins (`−rewards`), delivery, total. Do not also take `productDiscount` off `subtotal`: it is in it already. **The row of a code reads "Discount" and the code** ("Discount DWARKA5", in German "Rabatt DWARKA5"; not "Discount code DWARKA5"), **and it is the only place that names the code** (since 2026-12-30): no row of a product shows the code or `lines[].discountAmount`, neither as a tag nor as an amount ([discount codes](../features/discount-codes.md#10-admin-panel-and-retail-website), "How a code is shown"). The example above with a ghee reduced from 12.99 to 9.99 has `"regularSubtotal": 2097, "productDiscount": 300`.

A line whose pack size left the shop, and the bill of goods at two VAT rates:

```json
{
  "lines": [
    { "variantId": "66f7…", "productId": null, "quantity": 1, "unitPrice": 0, "lineTotal": 0, "vatRate": 0, "vatAmount": 0, "issue": "product_not_found", "ordering": null, "product": null },
    { "variantId": "66f4…", "productId": "66e9…", "quantity": 2, "unitPrice": 399, "lineTotal": 798, "vatRate": 700, "vatAmount": 52, "issue": null, "ordering": { "…": "" }, "product": { "…": "" } },
    { "variantId": "66f8…", "productId": "66ea…", "quantity": 1, "unitPrice": 299, "lineTotal": 299, "vatRate": 1900, "vatAmount": 48, "issue": null, "ordering": { "…": "" }, "product": { "…": "" } }
  ],
  "totals": {
    "currency": "EUR", "subtotal": 1097, "deliveryFee": 499, "total": 1596, "netTotal": 1451, "vatTotal": 145,
    "vat": [
      { "vatRate": 700, "vatPercent": 7, "gross": 1161, "net": 1085, "vat": 76 },
      { "vatRate": 1900, "vatPercent": 19, "gross": 435, "net": 366, "vat": 69 }
    ]
  }
}
```

| Field | Type | Description |
| ----- | ---- | ----------- |
| `canOrder` | boolean | `true` only when the cart is not empty and **every** line is free of issues. This is the checkout button state. |
| `lines[].variantId` | ObjectId string | The pack size of the line, as sent. |
| `lines[].productId` | ObjectId string or `null` | Its product; `null` when the pack size is not in the shop. |
| `lines[].issue` | `null` or one of `product_not_found`, `quantity_below_minimum`, `quantity_above_maximum`, `product_unavailable`, `sold_out`, `too_heavy` | Why this line cannot be ordered as it is. Show it on the line. `too_heavy`: one pack is heavier than a box may be and the shop does not send such packs (section 25). `product_not_found`: the pack size or its product is gone, or the product is no longer active. `product_unavailable`: the product or this size was switched off. `quantity_above_maximum` also means "more than in stock" (`ordering.maxQuantity` is capped by the stock). |
| `lines[].ordering` | Ordering block or `null` | Of this pack size. `null` when the line is `product_not_found`. Inside `lines[].product` the `ordering` fields (on the entry and in its `variants`) are always `null`; use the line-level one. |
| `lines[].discountAmount` | int cents | What the discount code of the checkout page takes off this line; `0` without one (section 9.6). Not shown on the row of the product (since 2026-12-30): the code and what it takes off stand in the bill alone. |
| `lines[].product` | product entry or `null` | The product list entry (section 7) with this pack size selected: its `displayName`, `packSize`, `pricing` and `image` are the line's (`image` is the picture of this pack size, or `null`). `null` when the line is `product_not_found` (then `unitPrice`, `lineTotal`, `vatRate`, `vatAmount` are `0`). |
| `totals` | object | Computed over issue-free lines only. `vat[]` is grouped by rate; the delivery fee is shared across the rates in proportion to the value of the goods, VAT included. An empty bill has `deliveryFee: 0` and `vat: []`. |
| `delivery.freeFrom` | int cents or `null` | Goods value from which delivery is free. `missingForFree` = what is still missing (`0` when reached; `null` when there is no free tier). Counts what is paid for the goods after the discount. While delivery is priced by the box: the value at which **this cart** is delivered free, the threshold once for every box it needs. |
| `shipping` | object or `null` | Delivery by the box: the boxes the order needs, which are free, what the others cost, what is missing for the next free one (section 25). `null` while the shop charges the flat delivery fee. |
| `lines[].weight` | `{ unit, total, estimated }` or `null` | Grams of one pack and of the line as shipped; `estimated` when the weight is not on record. `null` while the shop charges the flat delivery fee. |
| `totals.discount` | int cents | What the discount code takes off the goods; `0` without one. `subtotal` is the goods before it; `total = subtotal − discount + deliveryFee`. |
| `discount` | object or `null` | The discount code of the checkout page: `{ code, type, value, amount, applied, reason, message, minOrderValue, missingAmount, scope }` (section 9.6). |

### `POST /v1/store/cart/preview`

**Purpose:** Price a cart kept in the browser (visitor not signed in). Nothing is stored.

**Authentication:** none. Rate limit 60 requests per minute per IP.

**Parameters:** `locale` (query, optional).

**Request Body:**

```json
{ "items": [ { "variantId": "66f4a0c1e4b0f1a2b3c4d5e7", "quantity": 2 } ] }
```

| Field | Type | Required | Validation |
| ----- | ---- | -------- | ---------- |
| `items` | array | yes | 1–100 entries, no duplicate `variantId`. |
| `items[].variantId` | ObjectId string | yes | A pack size (`variants[].id` of a product). |
| `items[].quantity` | int | yes | 1–10000 |

**Success Response (200):** the bill.

**Possible Errors:** `400 VALIDATION_FAILED`, `429 RATE_LIMITED`.

### `GET /v1/store/cart`

**Purpose:** The stored cart of the signed-in customer, as a bill.

**Authentication:** customer session.

**Parameters:** `locale` (query, optional).

**Success Response (200):** the bill (with `lines: []` when empty).

### `POST /v1/store/cart/merge`

**Purpose:** After signing in, hand over the cart the visitor filled before. For a pack size in both carts the larger quantity wins. Unknown or disabled pack sizes and sizes of inactive products are dropped silently. Sending the same cart twice changes nothing.

**Authentication:** customer session.

**Request Body:** same as `preview`.

**Success Response (200):** the bill.

**Possible Errors:** `400 CART_FULL` (`details: { maximum: 100 }`), `400 VALIDATION_FAILED`.

### `PUT /v1/store/cart/items/{variantId}`

**Purpose:** Set the quantity of a pack size (adds it when missing). A quantity the size cannot be ordered in is kept and reported as the line's `issue`.

**Authentication:** customer session.

**Parameters:** `variantId` (path, ObjectId: `variants[].id` of a product), `locale` (query, optional).

**Request Body:**

```json
{ "quantity": 2 }
```

`quantity`: int 0–10000; `0` removes the pack size.

**Success Response (200):** the bill.

**Possible Errors:**

- `404 CART_PRODUCT_NOT_FOUND` – no such pack size, the size is disabled, or its product is not active (only when `quantity > 0`).
- `400 CART_FULL` – the cart already has 100 lines (`details: { maximum: 100 }`).
- `400 VALIDATION_FAILED`.

### `DELETE /v1/store/cart/items/{variantId}`

**Purpose:** Remove a pack size. Never fails when it is not in the cart.

**Authentication:** customer session. **Success Response (200):** the bill.

### `DELETE /v1/store/cart`

**Purpose:** Empty the cart.

**Authentication:** customer session. **Success Response (200):** the bill (empty).

---

## 9. Orders and checkout

An order is made from the **server-stored cart** at `POST /v1/store/checkout` and is paid at once on Stripe's payment page. It exists from that moment with status `pending_payment`; the payment confirms it. Nothing is reserved until the payment goes through, and the cart is kept until then. The items of an order cannot be changed afterwards: cancel and order again.

### 9.1 Order statuses

| `status` | Meaning for the customer |
| --- | --- |
| `pending_payment` | Waiting for the payment. The customer can pay (section 10) or give the order up. Nothing is reserved. |
| `confirmed` | Paid. Radhe Foods has the order; the invoice is issued. |
| `processing` | Radhe Foods is preparing it. |
| `dispatched` | On its way (carrier and tracking in `delivery`). |
| `delivered` | Delivered. Returns are possible within the return window. |
| `cancelled` | Cancelled by the customer, by Radhe Foods, or by the API (see `cancellation`). |
| `returned` | Everything was returned after delivery. |

| `paymentStatus` | Meaning |
| --- | --- |
| `pending` | Not paid yet. A payment page may be open (`payment.checkout`). |
| `authorized` | The bank approved the amount; the API is taking the stock and capturing the money. Lasts moments. |
| `paid` | Captured. |
| `failed` | The last attempt did not go through (declined, amount mismatch, or sold out before capture). The customer can open a new page while the order is `pending_payment`. |
| `refunded` | Everything that was paid went back. |

### 9.2 Order objects

**Order summary** (list entries):

```json
{
  "orderNumber": "RF-1001",
  "isGuest": false,
  "status": "dispatched",
  "paymentStatus": "paid",
  "placedAt": "2026-10-16T10:15:00.000Z",
  "total": 2296,
  "finalTotal": 2296,
  "currency": "EUR",
  "itemCount": 3,
  "preview": [
    { "name": "Bhakhri Atta", "imageUrl": "https://cdn…/small.webp" },
    { "name": "Cow Ghee", "imageUrl": null }
  ],
  "delivery": {
    "method": "dhl",
    "trackingNumber": "JD0001234567",
    "trackingUrl": "https://www.dhl.de/de/privatkunden/pakete-empfangen/verfolgen.html?piececode=JD0001234567&lang=en",
    "dispatchedAt": "2026-10-18T08:00:00.000Z",
    "deliveredAt": null
  }
}
```

- `placedAt` is when the checkout started. `total` is the agreed bill; `finalTotal` the bill after corrections and returns.
- `preview` holds the first three items (`imageUrl` may be `null`). `itemCount` = sum of quantities.
- `delivery.method` ∈ `radhe_delivery`, `dhl`, `hermes`, chosen by Radhe Foods (never by the customer). `trackingNumber`/`trackingUrl` are `null` until set; `trackingUrl` is `null` for `radhe_delivery`. `dispatchedAt` and `deliveredAt` are set when the order reaches that status. There is no promised date: show `delivery.estimate` from `GET /v1/store/settings`.

**Order detail** (`GET /v1/store/orders/{orderNumber}`, and the `order` of checkout and cancel) = summary plus:

```json
{
  "language": "en",
  "items": [
    {
      "productId": "66e9f0a1b2c3d4e5f6a7b8c9",
      "variantId": "66f4a0c1e4b0f1a2b3c4d5e7",
      "sku": "RF-00042",
      "name": "Bhakhri Atta",
      "displayName": "Bhakhri Atta (1 kg)",
      "packSize": { "value": 1, "unit": "kg", "label": "1 kg" },
      "imageUrl": "https://cdn…/small.webp",
      "quantity": 2,
      "unitPrice": 399,
      "regularUnitPrice": null,
      "lineTotal": 798,
      "vatRate": 700,
      "vatPercent": 7,
      "vatAmount": 52,
      "deliveredQuantity": 2,
      "returnedQuantity": 0,
      "finalLineTotal": 798
    },
    {
      "productId": "66e9f0a1b2c3d4e5f6a7b8ca",
      "variantId": "66f6a0c1e4b0f1a2b3c4d5e9",
      "sku": "RF-00043",
      "name": "Cow Ghee",
      "displayName": "Cow Ghee (500 ml)",
      "packSize": { "value": 500, "unit": "ml", "label": "500 ml" },
      "imageUrl": null,
      "quantity": 1,
      "unitPrice": 999,
      "regularUnitPrice": 1299,
      "lineTotal": 999,
      "vatRate": 700,
      "vatPercent": 7,
      "vatAmount": 65,
      "deliveredQuantity": 1,
      "returnedQuantity": 0,
      "finalLineTotal": 999
    }
  ],
  "totals": { "currency": "EUR", "subtotal": 1797, "deliveryFee": 499, "total": 2296, "netTotal": 2146, "vatTotal": 150, "vat": [ { "vatRate": 700, "gross": 2296, "net": 2146, "vat": 150 } ] },
  "finalTotals": { "…same shape as totals…": "" },
  "adjustments": [
    { "productId": "66e9…", "variantId": "66f4…", "sku": "RF-00042", "from": 2, "to": 1, "reason": "missing", "at": "2026-10-20T09:00:00.000Z" }
  ],
  "deliveryAddress": {
    "firstName": "Anna", "lastName": "Schmidt", "company": "…", "street": "Hauptstraße", "houseNumber": "12a",
    "additionalLine": "2. OG", "postalCode": "60311", "city": "Frankfurt am Main", "countryCode": "DE", "phone": "+4915112345678"
  },
  "billingAddress": { "…the delivery address again, or the billing address the customer typed…": "" },
  "billingSameAsDelivery": true,
  "note": "Please ring twice.",
  "payment": { "…payment block, section 10.1…": "" },
  "canCancel": true,
  "returns": { "possible": false, "until": null },
  "cancellation": null,
  "acceptedTerms": {
    "at": "2026-10-16T10:15:00.000Z",
    "documents": [ { "type": "terms", "version": 3 }, { "type": "privacy", "version": 2 } ],
    "applicable": [ { "type": "withdrawal", "version": 1 }, { "type": "shipping", "version": 2 } ]
  }
}
```

- `acceptedTerms.documents` are the versions the customer accepted at checkout; `acceptedTerms.applicable` (since 2026-12-26) are the versions of the other legal pages that were in force at that moment (the withdrawal instruction, shipping, refunds and the rest). Link each to `GET /v1/store/legal/{type}?version={version}`: the text as it was on the day of the purchase. Empty on an order of before 2026-12-26.
- Everything the customer saw at checkout is copied into the order: later changes of prices or addresses do not touch it.
- An item is one pack size: `variantId` names it (the key for returns, section 12), `name` is the product name, `displayName` the name with the size, `packSize` the size as ordered. `adjustments[]` name the item by `productId`, `variantId` and `sku`.
- `regularUnitPrice` is the crossed-out price or `null`. `finalLineTotal = (deliveredQuantity − returnedQuantity) × unitPrice`. `totals.vat[]` has no `vatPercent` (derive it: `vatRate / 100`).
- `totals` and `finalTotals` carry `regularSubtotal` and `productDiscount` (since 2026-12-26), worked out from the prices the order keeps, for orders placed before that day too: the goods at their regular prices and what reduced prices took off, with `regularSubtotal − productDiscount = subtotal`. The order page shows Subtotal (`regularSubtotal`), Product discount (`−productDiscount`, only when above 0), Discount with its code (`−discount`; "Discount DWARKA5" / "Rabatt DWARKA5"), coins, delivery, total: the same rows as the invoice and the emails. In `finalTotals` they count the quantities that were kept. No row of a product shows the code or `items[].discountAmount` (since 2026-12-30; before, a row the code reached carried a green tag with both): the fields are answered as before and are not drawn.
- `adjustments[].reason` ∈ `missing`, `damaged`, `wrong_item`, `customer_complaint`, `other` (corrections of delivered quantities made by Radhe Foods). A correction lowers `finalTotals`, produces a credit note (section 11) and the difference is refunded by Radhe Foods.
- `deliveryAddress`: `company`, `additionalLine`, `phone` are **absent** when they were not set.
- `billingAddress` (since 2026-12-25) is who the invoice is made out to, and **always an address**: the one the customer typed at the checkout (the fields of `deliveryAddress` without `phone`), or the delivery address itself where there is no other. `billingSameAsDelivery` says which: `true` when the order has one address, as every order from before has. Section 32.
- `canCancel`: whether `POST …/cancel` is allowed right now: always while `pending_payment`; for a paid order by the rule of the shop (section 9.5).
- `returns.until`: end of the return window (delivery + `returns.windowDays`, ISO) or `null` when not delivered or returns are switched off; `returns.possible` is `true` while the window is open and something can still be sent back.
- `isGuest`: placed without an account (section 20). The review of a delivered order is read and written through `GET`/`POST /v1/store/orders/{orderNumber}/review` (section 22); the order itself does not carry it.
- An order may be paid for **72 hours**; when nothing was paid by then it is deleted. An unpaid order that was cancelled is not listed and its detail answers `404` (it is deleted after 72 hours too). Paid orders stay, cancelled or not.
- `cancellation`: `null` or `{ "reason": "changed_mind", "text": "…", "by": "customer" | "admin" | "system", "at": "…" }`. `text` is only shown when `by` is `customer`. Reasons by `by`: see section 13.

### `POST /v1/store/checkout`

**Purpose:** Turn the stored cart into an order that waits for its payment, and get the address of the Stripe payment page (which offers the ways of paying of section 10.6). Redirect the browser to `checkout.url`.

**Authentication:** customer session. Rate limit 20 per minute.

**Headers:**

| Header | Required | Description |
| ------ | -------- | ----------- |
| `Idempotency-Key` | yes | 8–64 characters `[A-Za-z0-9_-]` (a UUID works). Generate it when the customer reaches the last step of checkout and **reuse it on retries**. The same key sent again answers the first order (HTTP 200, `created: false`) with its payment page instead of creating a second order. Keys count per customer. |

**Parameters:** `locale` (query, optional; language of the `order` in the answer).

**Request Body:**

```json
{
  "addressId": "66e1a2b3c4d5e6f7a8b9c0d1",
  "billingAddress": null,
  "expectedTotal": 2296,
  "consent": {
    "accepted": true,
    "versions": { "terms": 3, "privacy": 2 }
  },
  "marketingOptIn": false,
  "note": "Please ring twice.",
  "language": "de"
}
```

| Field | Type | Required | Validation / meaning |
| ----- | ---- | -------- | -------------------- |
| `addressId` | ObjectId string | yes | One of the customer's delivery addresses: where the goods go. |
| `billingAddress` | object \| null | no | Who the invoice is made out to. Left out or `null`: the same as the shipping address (the default). An object: `firstName`, `lastName`, `street`, `houseNumber`, `postalCode` (five digits), `city` required; `company`, `additionalLine`, `countryCode` (`DE`) optional; no `phone`, no `label`. Section 32. |
| `expectedTotal` | int cents | yes | 1–1 000 000 000. `totals.total` of the bill the customer saw. If the bill changed since (prices, fee, cart), the checkout is refused with the new bill. |
| `consent.accepted` | boolean | yes | Must be `true`. |
| `consent.versions` | object | yes | `{ terms?: int ≥1, privacy?: int ≥1 }` – the versions of the two texts with `requiresConsent` from `GET /v1/store/legal`. Both must be the versions that apply now. No other legal page is part of the consent: another key answers `400 VALIDATION_FAILED`. |
| `marketingOptIn` | boolean | no | The optional box "news and offers by email", below the acknowledgement of the terms and above the button that buys (section 29, since 2026-12-26). Never ticked for the customer, never required, separate from `consent`. Read only when this call creates the order. |
| `note` | string | no | ≤500 characters, for Radhe Foods. |
| `language` | `en` \| `de` | no | Language of the order and its emails. Defaults to the account language. |

**What happens:** the cart is priced again and every line is checked against the stock (without reserving anything); the order is created as `pending_payment` with `payment.amount` = the total; a Stripe Checkout Session is created on which the bank only **approves** the amount (nothing is taken yet). The page stays open for the time set by Radhe Foods (`checkoutMinutes`, 60 by default): `checkout.expiresAt`. The API records the IP address and user agent of the request with the consent.

**Success Response:** `201` when created, `200` when the idempotency key was seen before.

```json
{
  "created": true,
  "order": { "…order detail, status pending_payment…": "" },
  "checkout": { "url": "https://checkout.stripe.com/c/pay/cs_…", "expiresAt": "2026-10-16T11:15:00.000Z" },
  "newsletter": null
}
```

`newsletter` (since 2026-12-26) is `null` unless `marketingOptIn` was `true` and the order was created by this call; then `{ subscribed, alreadySubscribed, confirmationRequired }` as in section 29: `subscribed: true` for a signed-in customer and, since 2026-12-28, for a guest too: the address of the order is subscribed at once and gets one notice with an unsubscribe link. `confirmationRequired` is always `false`. The box never fails an order.

`order.payment.checkout` carries the same page. When the key is sent again: the same page while it is open (more than five minutes left), otherwise a new page for the same order; if the first order can no longer be paid (paid, or cancelled), `409 ORDER_NOT_PAYABLE`.

**Possible Errors (in the order they are checked):**

- `400 VALIDATION_FAILED`.
- `400 IDEMPOTENCY_KEY_REQUIRED` – header missing or malformed.
- `503 PAYMENTS_NOT_CONFIGURED` – online payment is not set up on the server (section 14). The shop cannot sell until it is.
- `409 COMPANY_DETAILS_MISSING` – the seller's invoice details are not complete in the admin settings (`details: { missing: [...] }`).
- `403 CUSTOMER_BLOCKED` – the account is blocked.
- `404 ADDRESS_NOT_FOUND`.
- `409 LEGAL_DOCUMENTS_MISSING` – the shop has no published `terms`/`privacy` yet (`details: { missing: [...] }`).
- `409 LEGAL_VERSION_CHANGED` – `terms` or `privacy` was republished since the page loaded, or a version is missing. A new version of another legal page never causes this. `details.current` holds the current versions (`{ terms, privacy }`); reload the texts and ask again.
- `409 CART_EMPTY`.
- `409 ORDER_ITEMS_NOT_ORDERABLE` – `details.lines[]`: `{ productId, variantId, sku, quantity, issue, minQuantity, maxQuantity, remaining }`, one per cart line with an issue (`productId`, `sku`, `minQuantity`, `maxQuantity`, `remaining` are `null` for `product_not_found`). Show the lines and send the customer back to the cart.
- `409 ORDER_TOTAL_CHANGED` – `details: { expectedTotal, total, totals }` (`totals` is the new bill's totals). Show the new total and let the customer confirm again.
- `409 DELIVERY_COUNTRY_NOT_SERVED` – `details: { countryCode, countries }`. The delivery address is in a country the shop does not deliver to (`countries` lists where it does). No order was created.
- `409 ORDER_TOTAL_TOO_LOW` – `details: { total, minimum }`, both in cents. The total is under the smallest amount that can be paid online (`minimum`, 50 = 0.50 euros, the payment provider's limit). No order was created. Tell the customer the minimum and send them back to the cart; trying again does not help.
- `409 DISCOUNT_NOT_APPLICABLE` – `details: { code, reason, messages: { en, de } }`, for `below_minimum` also `minOrderValue` and `missingAmount`: the discount code stopped applying and was removed from the cart (section 9.6). Load the bill again.
- `409 ORDER_NOT_PAYABLE` – the key was sent again for an order that was paid or cancelled meanwhile (`details: { status, paymentStatus }`).
- `502 PAYMENT_PROVIDER_ERROR` – Stripe could not be reached or returned no page; ask to try again.
- `429 RATE_LIMITED`.

### `GET /v1/store/orders`

**Purpose:** Own orders, newest first. Orders that wait for their payment are listed too (`status: "pending_payment"`), as are orders the API gave up because no payment came (`cancelled`).

**Authentication:** customer session.

**Parameters:**

| Field | Location | Type | Required | Description |
| ----- | -------- | ---- | -------- | ----------- |
| `locale` | query | `en` \| `de` | no | |
| `limit` | query | int 1–100 | no | Default 25. |
| `cursor` | query | ObjectId string | no | `nextCursor` of the previous page. |

**Success Response (200):**

```json
{ "items": [ { "…order summary…": "" } ], "nextCursor": "66f0…" }
```

`nextCursor` is `null` on the last page.

### `GET /v1/store/orders/{orderNumber}`

**Purpose:** One order with the full bill and the payment block.

**Authentication:** customer session.

**Parameters:** `orderNumber` (path, `RF-1001`; case-insensitive), `locale` (query, optional).

**Success Response (200):** `{ "order": { …order detail… } }`

**Possible Errors:** `404 ORDER_NOT_FOUND` (malformed number, or not this customer's order).

### `POST /v1/store/orders/{orderNumber}/cancel`

**Purpose:** Cancel an order while `canCancel` is true. An order that is not paid yet can always be given up: its open payment page is closed and nothing is charged. A paid order can be cancelled until the point the shop's rule sets; its units go back to the stock and Radhe Foods refunds what was paid (the customer gets an email when the refund is on its way; `payment.refundedAmount` shows it).

**Authentication:** customer session.

**Parameters:** `orderNumber` (path), `locale` (query, optional).

**Request Body:**

```json
{ "reason": "changed_mind", "text": "Found it elsewhere." }
```

| Field | Type | Required | Validation |
| ----- | ---- | -------- | ---------- |
| `reason` | `changed_mind` \| `ordered_by_mistake` \| `wrong_items` \| `delivery_too_late` \| `other` | yes | |
| `text` | string | no | ≤1000 |

**Success Response (200):** `{ "order": { …order detail… } }` with `status: "cancelled"`. Cancelling an already cancelled order answers 200 unchanged.

**Possible Errors:**

- `404 ORDER_NOT_FOUND`.
- `409 ORDER_CANNOT_BE_CANCELLED` – `details: { status }`; the message asks the customer to contact Radhe.
- `409 ORDER_CHANGED_MEANWHILE` with `details: { settling: true }` – the payment was approved and is being completed at this very moment. Load the order again after a few seconds: it is then confirmed, and `canCancel` says whether it can still be cancelled. The same answer on the guest route.
- `400 VALIDATION_FAILED`.

### 9.5 Cancellation rule

Radhe Foods sets until when a paid order can be cancelled by the customer. An unpaid order can always be given up.

| Setting | Customer can cancel while status is |
| --- | --- |
| `never` | `pending_payment` only (otherwise ask Radhe Foods) |
| `while_confirmed` | `pending_payment`, `confirmed` |
| `until_dispatched` (default) | `pending_payment`, `confirmed`, `processing` |

The setting is not exposed to the shop: use `order.canCancel` rather than computing this yourself.

---

### 9.6 Discount codes on the checkout page

A customer may enter one promotional code on the checkout page (not on the cart page). The code is checked against the cart and kept with it; from then on **every cart endpoint** answers the bill with the discount, until the order is paid or the code is removed. [discount-codes.md](../features/discount-codes.md) has the rules and the arithmetic; in short: the discount comes off the goods in proportion to each line, never off delivery, VAT is computed on what is paid, and free delivery counts what is paid for the goods.

The bill (section 8.1) carries `lines[].discountAmount` (cents taken off the line), `totals.discount` (the amount; `totals.subtotal` stays the goods before it, `totals.total = subtotal − discount + deliveryFee`) and:

```json
"discount": { "code": "DIWALI10", "type": "percent", "value": 10, "amount": 180, "applied": true, "reason": null, "message": null, "minOrderValue": null, "missingAmount": null, "scope": null }
```

`message` (since 2026-12-24) is `null` for a code that is applied, else the text for `reason` in the language of the request, ready to show.

`minOrderValue` and `missingAmount` (since 2026-12-29, int cents or `null`) are set only while `reason` is `below_minimum`: the goods value the code requires, and what the goods in the cart are short of it. `message` then says the amount: "Add €10.50 more to your cart to use this discount code." / "Legen Sie noch Artikel im Wert von 10,50 € in den Warenkorb, um diesen Rabattcode zu nutzen." Both are worked out with every bill, so the text follows the cart; once the minimum is reached the code applies and all three are `null`. Show `message`; do not compute the amount in the shop.

```json
"discount": { "code": "SAVE5", "type": "fixed", "value": 500, "amount": 0, "applied": false, "reason": "below_minimum", "message": "Add €10.50 more to your cart to use this discount code.", "minOrderValue": 2000, "missingAmount": 1050, "scope": null }
```

`scope` (since 2026-12-14) is `null` for a code for all products. A code for some categories or brands answers `{ "categories": [{ "id", "slug", "name" }], "brands": ["Daawat"] }`: it takes its discount off the lines of those products only (`lines[].discountAmount` is 0 on the others), and the page can say what the code is for.

`discount` is `null` while no code is entered. A code that was applied and later stops applying (the cart shrank below the minimum, the code ran out) stays with `applied: false`, `amount: 0` and a `reason`, so the page can say so.

#### `PUT /v1/store/checkout/discount`

**Body:** `{ "code": "diwali10" }` (any case, at most 40 characters). **Rate limit:** 20 per minute.

- `200`: the bill with the discount (the code replaces one applied before).
- `400 DISCOUNT_NOT_APPLICABLE`, `details: { code, reason, messages: { en, de } }`; nothing is kept. `messages` (since 2026-12-24) is the text for the reason in English and German; `message` of the error is the English one. `reason`: `not_found`, `inactive`, `not_started`, `expired`, `exhausted`, `already_used` (one order per customer, and this customer **paid** one with it; an order of theirs that was not paid never causes it, so a customer who comes back from the payment page without paying can apply the code again), `below_minimum`, `nothing_eligible` (every product in the cart that the code is for is on sale, and the code excludes those), `no_matching_products` (since 2026-12-14: the code is for some categories or brands, and the cart has none of their products), `email_not_eligible` (since 2026-12-24: the code is for some email addresses, and the address of the account is not one of them).
- `below_minimum` (since 2026-12-29): `details` also carries `minOrderValue` and `missingAmount` (int cents), and the texts say the amount: `{ "code": "SAVE5", "reason": "below_minimum", "messages": { "en": "Add €10.50 more to your cart to use this discount code.", "de": "Legen Sie noch Artikel im Wert von 10,50 € in den Warenkorb, um diesen Rabattcode zu nutzen." }, "minOrderValue": 2000, "missingAmount": 1050 }`. Nothing is kept with the cart, as for every refusal. To let the text follow the cart, keep the code in the field and send this call again after every change of the cart: it answers the new amount, or `200` with the code applied once the minimum is reached. A visitor's bill (`POST /v1/store/cart/preview` with `discountCode`) says the same in `discount` with every call.

#### `DELETE /v1/store/checkout/discount`

Removes the code. `200` with the bill.

#### Who may use a code (since 2026-12-24)

A code is for all customers (as every code before), for customers with an account, or for some email addresses. The API checks who the customer is when the code is applied, on every later bill, and again when the order is made. Four more values of `reason` come with it, on the bill and in `details` of the refusals:

| `reason` | Who gets it | What the page does |
|---|---|---|
| `sign_in_required` | a visitor or a guest, with a code for customers with an account | says so and offers the sign-in |
| `email_required` | a guest, with a code for some email addresses, before the address is known | asks for the email address, then sends `email` with the preview |
| `email_verification_required` | a guest whose address is not confirmed (no token, a token of another address, one that ran out) | confirms the address, below |
| `email_not_eligible` | a customer or a guest whose confirmed address is not one of the code's | says so; the code is not for this address |

A customer who is signed in has nothing to confirm: the address of the account counts, and it was confirmed at the sign-up. The answer never tells whether an address that is not confirmed is on a code, and no answer carries the addresses of a code.

**A guest confirms the address** in two calls, both without a session:

- `POST /v1/store/checkout/discount/email-verification` – body `{ "discountCode": "VIP10", "email": "gita@example.com" }`, `?locale=` for the language of the email. Rate limit 5 per minute. Always `202 { "accepted": true, "validMinutes": 15, "resendAfterSeconds": 60 }`: a six-digit code is emailed only when the discount code is for that address, and at most once in 60 seconds, but the answer is the same either way. Say "If this code is for your address, we have sent you a confirmation code."
- `POST /v1/store/checkout/discount/email-verification/confirm` – body `{ "email": "gita@example.com", "verificationCode": "482913" }`. Rate limit 10 per minute. `200 { "discountEmailToken": "…", "expiresAt": "…" }`: keep the token in memory with the address; it counts for two hours and for this address only. `400 DISCOUNT_EMAIL_CODE_INVALID` (`details.messages { en, de }`) for a wrong code, one that ran out (15 minutes, five wrong codes) and an address no code was sent to alike: offer a new code.

Then send `email` and `discountEmailToken` with `POST /v1/store/cart/preview`, and `discountEmailToken` with `POST /v1/store/guest/checkout` (section 20). [discount-codes.md](../features/discount-codes.md), sections 2.2 and 5.1.

#### At `POST /v1/store/checkout`

`expectedTotal` is the `totals.total` of the bill with the discount. The order is made with the code, one use of it is reserved for the order, and the payment counts it; an order given up unpaid frees the use again. New refusal: `409 DISCOUNT_NOT_APPLICABLE` with `details: { code, reason, messages: { en, de } }` (for `below_minimum` also `minOrderValue` and `missingAmount`): the code stopped applying and was removed from the cart; load the bill again and tell the customer.

The order carries `discount { code, type, value, amount, state }` (`state`: `reserved` until paid, `used` once paid, `released` when given up), `items[].discountAmount`, `totals.discount` and `finalTotals.discount`; orders from before discount codes answer `discount: null` and `0`. Invoices and credit notes (section 11) list the discount as negative lines per VAT rate named `Discount DIWALI10` / `Rabatt DIWALI10`, and carry `totals.discount`.

---

## 10. Payments

The customer pays on Stripe's hosted page right after checkout, with one of the ways of paying of section 10.6. The bank approves the amount on the page; Stripe tells the API through a webhook; the API takes the stock of every item and only then captures the money, issues the invoice, confirms the order and empties the cart. If a product sold out in the meantime, the approval is let go of, nothing is charged, and the order is cancelled with reason `sold_out` (the customer gets an email). The order page can also ask Stripe itself (`GET …/payment`), so the answer is right the moment the customer comes back.

Stripe's page shows the order as it was placed: every product with its picture, name, pack size, brand, price and quantity, the discount of a code and of coins, the delivery ("Standard · 2 to 4 working days", or "Free · …") and the total, which is the total of the order to the cent. The API sends that to Stripe when it creates the page; the shop sends nothing for it and redirects to `checkout.url` as before. The page carries the name of the shop with its tagline, its logo and its colours, in the language of the order (`language` of the checkout); the API sends that too. The sizes of the text on the page are Stripe's: the amount to pay at its top is larger than the rows under it, and that cannot be changed.

### 10.1 The payment block

Part of every order detail (`order.payment`) and of `GET …/payment`.

While the order waits for its payment:

```json
{
  "status": "pending",
  "amount": 2296,
  "paidAmount": 0,
  "creditedAmount": 0,
  "refundedAmount": 0,
  "method": null,
  "wallet": null,
  "paidAt": null,
  "receiptUrl": null,
  "invoice": null,
  "checkout": { "url": "https://checkout.stripe.com/c/pay/cs_…", "expiresAt": "2026-10-16T11:15:00.000Z" },
  "canPayOnline": true,
  "lastFailure": null
}
```

After the payment:

```json
{
  "status": "paid",
  "amount": 2296,
  "paidAmount": 2296,
  "creditedAmount": 0,
  "refundedAmount": 0,
  "method": "card",
  "wallet": "apple_pay",
  "paidAt": "2026-10-16T10:17:30.000Z",
  "receiptUrl": "https://pay.stripe.com/receipts/…",
  "invoice": { "number": "INV-2026-000001", "issuedAt": "2026-10-16T10:17:30.000Z", "pdfPath": "/v1/store/invoices/INV-2026-000001/pdf" },
  "checkout": null,
  "canPayOnline": false,
  "lastFailure": null
}
```

| Field | Type | Description |
| ----- | ---- | ----------- |
| `status` | payment status (9.1) | |
| `amount` | int cents | The total to pay, agreed at checkout (= `totals.total`). |
| `paidAmount` | int cents | What was captured. |
| `creditedAmount` | int cents | Sum of the credit notes issued after the invoice (corrections, returns), and since 2026-12-17 of the cancellation invoice of a paid order that was cancelled. |
| `refundedAmount` | int cents | Sum of the refunds Radhe Foods completed. Partial refunds keep `status: "paid"`. |
| `method` | `card` \| `paypal` \| `klarna` \| `null` | The way of paying as Stripe names it, once paid. Show an unknown value as it is. |
| `wallet` | `apple_pay` \| `google_pay` \| `link` \| `null` | The wallet a card payment came from (since 2026-12-25). When set, show it in place of "Card": "Apple Pay". |
| `paidAt` | ISO or `null` | When the money was captured. |
| `receiptUrl` | string or `null` | Stripe receipt. |
| `invoice` | object or `null` | `{ number, issuedAt, pdfPath }` once paid. `pdfPath` is relative to the API base URL (needs the customer's cookies). |
| `checkout` | object or `null` | `{ url, expiresAt }` while a payment page is open and not expired. Send the customer there for "Pay now". |
| `canPayOnline` | boolean | `true` while the order is `pending_payment`, the payment is `pending` or `failed` and online payment is set up on the server. Show "Pay now" only when `true`. |
| `lastFailure` | string or `null` | Why the last attempt did not go through, in English for developers (for example `Stripe: the payment failed`). Show a generic message. |

### `GET /v1/store/orders/{orderNumber}/payment`

**Purpose:** The payment block and the documents of an order. Call it when the customer **returns from Stripe** or opens the page of a pending order: while a payment page is open the API asks Stripe how it ended before answering, so a completed payment is settled on the spot and `payment.status` is `paid` even before the webhook arrived. An expired page is forgotten the same way (`checkout` becomes `null`).

**Authentication:** customer session. Rate limit 30 per minute.

**Success Response (200):**

```json
{
  "orderNumber": "RF-1001",
  "status": "confirmed",
  "payment": { "…payment block…": "" },
  "documents": [ { "…invoice summary (section 11)…": "" } ]
}
```

`status` is the order status. `documents` are the invoice and its credit notes, oldest first; empty while the order is not paid.

**Possible Errors:** `404 ORDER_NOT_FOUND`; `502 PAYMENT_PROVIDER_ERROR` (Stripe could not be reached); `429 RATE_LIMITED`.

### `POST /v1/store/orders/{orderNumber}/pay`

**Purpose:** A payment page for an order that still waits: after its page expired, or after an attempt that did not go through. Asking while a page is open (more than five minutes left) answers the same page. Redirect the browser to `url`.

**Authentication:** customer session. Rate limit 10 per minute. No body.

**Success Response (200):**

```json
{ "url": "https://checkout.stripe.com/c/pay/cs_…", "expiresAt": "2026-10-16T12:20:00.000Z" }
```

**Possible Errors:**

- `409 ORDER_NOT_PAYABLE` – `details: { status, paymentStatus }`: the order is paid ("This order is paid."), cancelled, or online payment is not set up on the server (`canPayOnline` is `false` in every one of these cases, so the button should not be shown).
- `409 ORDER_NOT_PAYABLE` with `details: { status: "cancelled", paymentStatus, reason: "discount_unavailable", discount: { code, reason } }` – the order was made with a discount code that is no longer available (someone else took its last use, or the customer paid another order with it). The order is cancelled by this call: say "The discount code of this order is no longer available. Please order again." and lead back to the cart.
- `502 PAYMENT_PROVIDER_ERROR`, `404 ORDER_NOT_FOUND`, `429 RATE_LIMITED`.

### 10.4 The way back from Stripe

After paying, Stripe sends the browser to `<SHOP_URL>/account/orders/<orderNumber>?payment=success`; when the customer leaves the page without paying, to `<SHOP_URL>/account/orders/<orderNumber>?payment=cancelled`. The page needs the customer signed in (the cookies survive the top-level navigation). On it, call `GET …/payment` and act on the answer:

| Answer | What to show |
| --- | --- |
| `payment.status` is `paid` | The confirmation. `documents[0]` is the invoice; the confirmation email with the PDF is on its way. |
| `?payment=success`, but `status` still `pending` and `checkout` set | The payment method is asynchronous (PayPal can take a moment). Show "we are confirming your payment" and poll `GET …/payment` every few seconds; the webhook settles it. |
| `status` is `pending` and `checkout` is `null` | The page expired or was left. Offer "Pay now" (`POST …/pay`). |
| `status` is `failed` | The attempt did not go through. Say so and offer "Pay now". |
| order `status` is `cancelled` with `cancellation.reason` `sold_out` | A product sold out before the payment was captured; nothing was charged. |

### 10.5 While the order is `pending_payment`

- Show the order as "waiting for payment" with "Pay now" (while `payment.checkout` is set, link to its `url`; otherwise `POST …/pay`) and "Cancel order" (`canCancel` is always `true` while pending; cancelling closes the page, nothing is charged).
- The payment-failed email links to `<SHOP_URL>/account/orders/<orderNumber>?pay=1`: on `?pay=1` the page should open the payment page straight away (`POST …/pay`, then redirect to `url`).
- Nothing is reserved: the products stay available to every customer until the payment is approved, and `ordering.remaining` in the catalogue can go down meanwhile.
- The API gives an unpaid order up some time after its last payment page expired (at least ten minutes later, at the next run of the cleanup job): the order becomes `cancelled` with `cancellation.reason` `payment_not_completed` and `by: "system"`; no email is sent. The customer orders again from the cart, which was kept.

### 10.6 The ways of paying

The shop offers five ways of paying: cards (Visa, Mastercard, American Express), Apple Pay, PayPal, Klarna and Google Pay. Which of them a customer can use at this moment is decided in the Stripe account, and the API answers exactly those. **Every mark and every sentence about ways of paying on the website comes from this answer**: the footer, the product page, the cart and the checkout. A way of paying that is not in the answer is not shown and not named.

### `GET /v1/store/payment-methods`

**Purpose:** The ways of paying the payment page offers now, in the order to show them.

**Authentication:** none. Rate limit: the general one. `Cache-Control: public, max-age=300`.

**Success Response (200):**

```json
{
  "methods": [
    { "id": "card", "name": { "en": "Credit or debit card", "de": "Kredit- oder Debitkarte" }, "kind": "card", "brands": ["visa", "mastercard", "amex"] },
    { "id": "apple_pay", "name": { "en": "Apple Pay", "de": "Apple Pay" }, "kind": "wallet" },
    { "id": "paypal", "name": { "en": "PayPal", "de": "PayPal" }, "kind": "redirect" },
    { "id": "klarna", "name": { "en": "Klarna", "de": "Klarna" }, "kind": "redirect" },
    { "id": "google_pay", "name": { "en": "Google Pay", "de": "Google Pay" }, "kind": "wallet" }
  ]
}
```

| Field | Type | Description |
| ----- | ---- | ----------- |
| `methods[]` | array | Only what is offered now, in the order to show it. Never empty: cards are always there. |
| `id` | `card` \| `apple_pay` \| `klarna` \| `google_pay` \| `paypal` \| `link` | In this order (since 2026-12-26; `link` is new). Which mark to show. Ignore an id the website has no mark for. |
| `name` | `{ en, de }` | The name for sentences and for the text alternative of a mark. |
| `kind` | `card` \| `wallet` \| `redirect` | `wallet`: a card kept in a phone or browser; whether the payment page shows it depends on the device of the customer as well. `redirect`: the customer confirms at the provider. |
| `brands` | string[], cards only | The card networks whose marks stand for cards: `visa`, `mastercard`, `amex`. |

- The list follows the Stripe account within about ten minutes (five in the API, five in a cache). While Stripe cannot be asked, it holds cards and PayPal.
- The order of the list is the order for the shop. On Stripe's page, Stripe arranges the ways of paying itself.
- Klarna is named and shown like the others. The website writes no sentence of its own about paying later or in instalments: Klarna's rules ask for Klarna's own approved wording for that.
- Marks: the official ones of each brand, unchanged in colour and proportion, with the clear space the brand asks for.

---

## 11. Invoices and credit notes

The invoice (`INV-2026-000001`) is issued the moment the payment is captured, is attached as a PDF to the confirmation email and can be fetched any time. Corrections by Radhe Foods and completed returns produce credit notes (`CN-2026-000001`). Since 2026-12-17 a paid order that is cancelled gets a cancellation invoice: a credit note with `creditReason: "cancellation"` over all that is left of its invoice. It is not emailed; it is in the lists below. Documents never change once issued; numbers run without gaps per type and year. The PDF is rendered on request.

### 11.1 Document objects

**Summary:**

```json
{
  "id": "66f1c0a2b3d4e5f6a7b8c9d1",
  "number": "INV-2026-000001",
  "type": "invoice",
  "orderNumber": "RF-1001",
  "issuedAt": "2026-10-16T10:17:30.000Z",
  "paidAt": "2026-10-16T10:17:30.000Z",
  "total": 2296,
  "currency": "EUR",
  "language": "en",
  "invoiceNumber": null,
  "creditReason": null
}
```

`type` ∈ `invoice`, `credit_note`. An invoice is paid when it is issued, so `paidAt` is set. For a credit note `paidAt` is `null`, `invoiceNumber` names the invoice it corrects, `creditReason` is `return`, `adjustment` or `cancellation`, and `total` is the amount credited.

**Detail** = summary plus:

```json
{
  "orderId": "66f1…", "customerId": "66f1…",
  "creditReference": null,
  "seller": { "name": "Radhe Foods GmbH", "addressLines": ["Hauptstraße 1", "60311 Frankfurt am Main"], "email": "billing@radhefoods.de", "phone": "+49 69 1234567", "website": null, "vatId": "DE123456789", "taxNumber": null, "registration": null },
  "customer": { "name": "Anna Schmidt", "company": null, "addressLines": ["Hauptstraße 12a", "60311 Frankfurt am Main", "Deutschland"], "email": "anna@example.com" },
  "deliveryAddress": null,
  "lines": [
    { "description": "Bhakhri Atta, 1 kg", "sku": "RF-00042", "quantity": 2, "unitPrice": 399, "vatRate": 700, "vatPercent": 7, "lineTotal": 798 },
    { "description": "Cow Ghee, 500 ml", "sku": "RF-00043", "quantity": 1, "unitPrice": 999, "vatRate": 700, "vatPercent": 7, "lineTotal": 999 }
  ],
  "totals": { "currency": "EUR", "subtotal": 1797, "deliveryFee": 499, "total": 2296, "netTotal": 2146, "vatTotal": 150, "vat": [ { "vatRate": 700, "gross": 2296, "net": 2146, "vat": 150 } ] },
  "footer": null
}
```

- `lines` are the goods, in the language of the order, followed by one negative line per VAT rate for a discount code (`Discount DIWALI10`, `quantity: 1`, `lineTotal: -80`) when the order had one; the delivery fee is in `totals.deliveryFee`. `totals.discount` is what the code took off (`0` without one). A credit note lists what is credited; when a whole order is credited, the delivery fee appears as a line of its own (`Delivery` / `Lieferung`).
- `creditReference`: for a credit note, what it is for: the return number (`RF-1001-R1`), the corrected product with the reason (`RF-00042: missing`), or the order number for a cancellation. `null` on invoices.
- `customer` is who the document is made out to: the billing address of the order. `deliveryAddress` (since 2026-12-25) is where the goods went, `{ name, company, addressLines }`, when the order had a billing address of its own; `null` when they went to the address of `customer` (section 32).
- `footer` is free text from the company settings, or `null`.

### `GET /v1/store/invoices`

**Purpose:** Own invoices and credit notes, newest first.

**Authentication:** customer session.

**Parameters:**

| Field | Location | Type | Required | Description |
| ----- | -------- | ---- | -------- | ----------- |
| `orderNumber` | query | `RF-1001` | no | Only the documents of one order. |
| `limit` | query | int 1–100 | no | Default 25. |
| `cursor` | query | ObjectId string | no | |

**Success Response (200):** `{ "items": [ …summaries… ], "nextCursor": null }`

### `GET /v1/store/invoices/{number}`

**Purpose:** One document with every line.

**Authentication:** customer session.

**Parameters:** `number` (path, `INV-2026-000001` or `CN-2026-000001`; case-insensitive).

**Success Response (200):** `{ "invoice": { …detail… } }`

**Possible Errors:** `404 INVOICE_NOT_FOUND`.

### `GET /v1/store/invoices/{number}/pdf`

**Purpose:** The PDF.

**Authentication:** customer session (send the cookies; open it with `fetch` + `credentials: 'include'` and a Blob URL, or as a direct link on the same site domain).

**Success Response (200):** binary body, `Content-Type: application/pdf`, `Content-Disposition: inline; filename="INV-2026-000001.pdf"`, `Cache-Control: private, no-store`.

**Possible Errors:** `404 INVOICE_NOT_FOUND`.

---

## 12. Returns

After delivery, within the return window, a customer can ask to send single items back. An item is a pack size of the order, named by its `variantId`. Radhe Foods decides; once the goods are back the bill goes down (credit note) and Radhe Foods refunds the difference.

### 12.1 Return statuses and reasons

| `status` | Meaning |
| --- | --- |
| `requested` | Waiting for Radhe Foods. The customer can still cancel. |
| `approved` | Accepted (possibly with fewer units: see `approvedQuantity`). Goods not back yet. |
| `rejected` | Declined; `answer` says why. Possible after approval too. |
| `completed` | Goods are back; `creditAmount` was taken off the bill. The refund follows. |
| `cancelled` | Withdrawn by the customer. |

Reasons: `damaged`, `wrong_item`, `quality`, `not_as_described`, `changed_mind`, `other`.

### 12.2 Return object

```json
{
  "returnNumber": "RF-1001-R1",
  "orderNumber": "RF-1001",
  "status": "requested",
  "requestedAt": "2026-10-26T12:00:00.000Z",
  "decidedAt": null,
  "completedAt": null,
  "items": [
    {
      "productId": "66e9…", "variantId": "66f4…", "sku": "RF-00042", "name": "Bhakhri Atta",
      "packSize": { "value": 1, "unit": "kg", "label": "1 kg" },
      "quantity": 1, "approvedQuantity": null, "unitPrice": 399,
      "reason": "damaged", "comment": "Bag was torn"
    }
  ],
  "comment": "Please collect on Monday.",
  "answer": null,
  "creditAmount": null,
  "canCancel": true
}
```

`fromWithdrawal` (boolean, since 2026-12-26; not shown above) is `true` for a return the shop opened because it accepted a withdrawal from the contract (section 31): show "Return for your withdrawal", and no "Cancel" wording that suggests the withdrawal is taken back.

`answer` is what Radhe Foods wrote with the decision (or `null`). `creditAmount` is set when completed: the cents the final bill went down by (the credit note); when everything of an order comes back, the delivery fee is credited too.

### `GET /v1/store/orders/{orderNumber}/returns`

**Purpose:** The returns of an order (newest first) and what can still be sent back.

**Authentication:** customer session.

**Parameters:** `orderNumber` (path), `locale` (query, optional).

**Success Response (200):**

```json
{
  "items": [ { "…return…": "" } ],
  "returnable": [ { "productId": "66e9…", "variantId": "66f4…", "sku": "RF-00042", "available": 1 } ]
}
```

`returnable` has one row per order item (pack size); `available` = delivered − returned − units in open requests (can be `0`). Send `variantId` in the request below.

**Possible Errors:** `404 ORDER_NOT_FOUND`.

### `POST /v1/store/orders/{orderNumber}/returns`

**Purpose:** Ask to send items back. Only for a delivered order while `order.returns.possible` is true.

**Authentication:** customer session. Rate limit 10 per minute.

**Request Body:**

```json
{
  "items": [ { "variantId": "66f4…", "quantity": 1, "reason": "damaged", "comment": "Bag was torn" } ],
  "comment": "Please collect on Monday.",
  "locale": "en"
}
```

| Field | Type | Required | Validation |
| ----- | ---- | -------- | ---------- |
| `items` | array | yes | 1–100, unique `variantId`. |
| `items[].variantId` | ObjectId string | yes | The `variantId` of an item of the order. |
| `items[].quantity` | int | yes | 1–10000, at most `available`. |
| `items[].reason` | reason enum | yes | |
| `items[].comment` | string | no | ≤500 |
| `comment` | string | no | ≤1000 |
| `locale` | `en` \| `de` | no | In the **body** for this endpoint. |

**Success Response (201):** `{ "return": { …return… } }`

**Possible Errors:**

- `404 ORDER_NOT_FOUND`.
- `409 RETURN_NOT_POSSIBLE` – order not delivered (`details: { status }`).
- `409 RETURN_WINDOW_CLOSED` – `details: { until, windowDays }` (also when returns are switched off, `windowDays: 0`).
- `400 ORDER_ITEM_NOT_FOUND` – the order has no item with this `variantId`: `details: { variantId }`.
- `409 RETURN_QUANTITY_INVALID` – more than available: `details: { variantId, sku, available }`.
- `409 CONFLICT` – two requests for the same order arrived at the same moment; try again.
- `400 VALIDATION_FAILED`, `429 RATE_LIMITED`.

### `GET /v1/store/returns/{returnNumber}`

**Purpose:** One return. `returnNumber` like `RF-1001-R1` (case-insensitive).

**Authentication:** customer session. **Parameters:** `locale` (query, optional). **Success Response (200):** `{ "return": { … } }`. **Possible Errors:** `404 RETURN_NOT_FOUND`.

### `POST /v1/store/returns/{returnNumber}/cancel`

**Purpose:** Take the request back while it is `requested`.

**Authentication:** customer session. No body. **Parameters:** `locale` (query, optional).

**Success Response (200):** `{ "return": { …, "status": "cancelled" } }` (already cancelled → 200 unchanged).

**Possible Errors:** `404 RETURN_NOT_FOUND`; `409 RETURN_TRANSITION_NOT_ALLOWED` (`details: { from, to: "cancelled" }`) once Radhe Foods has decided.

---

## 13. Status reference

### Order status (`order.status`)

`pending_payment` → (payment captured) `confirmed` → `processing` → `dispatched` → `delivered`; `returned` when everything was returned after delivery; `cancelled` from `pending_payment` (customer, Radhe Foods, or the API), from `confirmed`/`processing` (customer by the rule, or Radhe Foods) and from `dispatched` (Radhe Foods). An order is never confirmed by hand: the payment confirms it. Radhe Foods can step one status back to correct a mistake, so a status can move backwards once in a while.

### Payment status (`order.paymentStatus`, `payment.status`)

`pending` → `authorized` → `paid`; `pending`/`authorized` → `failed` → `pending` (a new page was opened); `paid` → `refunded` (everything paid went back; partial refunds keep `paid` with `refundedAmount > 0`).

### Return status

`requested` → `approved` → `completed`; `requested`/`approved` → `rejected`; `requested` → `cancelled` (by the customer).

### Cart line issue / ordering reason

`product_unavailable` (the product or the pack size is switched off, or the product is held back until its information is complete), `sold_out` (the stock of the pack size does not cover the smallest order), both from the ordering rule and per pack size; plus cart-only `product_not_found` (the pack size or its product is gone, or the product is not active), `quantity_below_minimum`, `quantity_above_maximum`, `too_heavy` (one pack is heavier than a box may be; only while delivery is priced by the box and the admin chose not to send such packs).

### Delivery methods

`radhe_delivery` (Radhe Foods' own driver, no tracking), `dhl`, `hermes` (tracking link available). Chosen by Radhe Foods, never by the customer.

### Cancellation reasons

- By the customer (`by: "customer"`, the only ones the shop sends): `changed_mind`, `ordered_by_mistake`, `wrong_items`, `delivery_too_late`, `other`.
- By Radhe Foods (`by: "admin"`): `customer_request`, `product_unavailable`, `duplicate_order`, `suspected_misuse`, `other`.
- By the API (`by: "system"`): `payment_not_completed` (no payment came), `sold_out` (a product sold out before the payment was captured).

### Adjustment reasons (`adjustments[].reason`)

`missing`, `damaged`, `wrong_item`, `customer_complaint`, `other`.

### Return reasons

`damaged`, `wrong_item`, `quality`, `not_as_described`, `changed_mind`, `other`.

### Credit note reasons (`creditReason`)

`return`, `adjustment`, `cancellation`.

`cancellation` (since 2026-12-17) is the cancellation invoice of a paid order that was cancelled. Its PDF reads "Stornorechnung" in German and "Cancellation invoice" in English; the PDF of the other two reads "Rechnungskorrektur" and "Credit note". A shop that shows a text per reason needs one for the new value.

---

## 14. What depends on the server configuration

| Feature | How it shows | What the shop should do |
| ------- | ------------ | ----------------------- |
| Online payment (Stripe Checkout; the ways of paying of `GET /v1/store/payment-methods`) | Needs the Stripe keys on the server. Without them `POST /v1/store/checkout` answers `503 PAYMENTS_NOT_CONFIGURED`, `payment.canPayOnline` is `false` and `POST …/pay` answers `409 ORDER_NOT_PAYABLE`. There is no other way to pay. | Show "checkout is not available right now" on the 503; show "Pay now" only when `canPayOnline` is `true`. |
| Seller details and legal texts | Set by Radhe Foods in the admin panel. Until then checkout answers `409 COMPANY_DETAILS_MISSING` or `409 LEGAL_DOCUMENTS_MISSING`. | Show "ordering is not possible yet". |
| Emails | Sent by the API through the configured provider (log in development, Amazon SES or SMTP in production). | Nothing to do; email content is the API's. |
| WhatsApp messages | Only the dispatch message and announcements go by WhatsApp, and only with the WhatsApp Business credentials on the server; without them those messages are recorded as skipped. The preference (`whatsappOptIn`) can be stored in any case. | Offer the WhatsApp opt-in; explain that messages come by WhatsApp "as soon as the service is available", or hide the toggle until Radhe Foods confirms. |

---

## 15. Integration checklist

1. `fetch` with `credentials: 'include'`; shop origin in `CORS_ORIGINS`; handle `401` → refresh once → sign-in. Sign-up and sign-in with email and password, forgot and reset password pages (section 1 and [customer-accounts.md](../features/customer-accounts.md)).
2. Pass `?locale=` on every store call (or rely on `Accept-Language`).
3. Layout: `GET /v1/store/settings` for the delivery-fee hint, the delivery estimate and the return window; `GET /v1/store/categories` for navigation.
4. Catalogue: `view` per list ([product-display-order.md](../features/product-display-order.md)): home rows `variants_by_size`, search and "All products" `variants_by_product`, category pages no `view` (the category decides); cards keyed by `variantId`; in the pack-size views `total` counts cards and the facets' `total` counts products. Each entry is shown as one pack size (`displayName` as the title, `pricing.basePrice` next to every price); product pages by the URL of a pack size or the base slug (either language); `variants` for the size chooser (switch from the same answer and set the URL to the chosen `slug` with the history API); `ordering` per size for the "add to cart" state (`canOrder`, `reason`, `minQuantity`, `maxQuantity`, `remaining`); `orderable=true` and the facets for an "in stock" filter.
5. Cart by pack size: `variants[].id` is the `variantId` of `PUT /v1/store/cart/items/{variantId}` and of the `items` of `preview` and `merge`. Guest cart in local storage (`variantId`, `quantity`) → `POST /v1/store/cart/preview` for prices; after sign-in `POST /v1/store/cart/merge`, then the server cart. Show `lines[].issue` per line; the checkout button is `canOrder`.
6. Checkout page: `GET /v1/store/me/addresses` (address chooser), `GET /v1/store/legal` (consent versions and links), `GET /v1/store/cart` (`canOrder`, `totals.total` → `expectedTotal`), then `POST /v1/store/checkout` with an `Idempotency-Key` and redirect to `checkout.url`; handle `ORDER_TOTAL_CHANGED`, `ORDER_ITEMS_NOT_ORDERABLE`, `LEGAL_VERSION_CHANGED`, `CART_EMPTY`, `PAYMENTS_NOT_CONFIGURED`.
7. The way back from Stripe: `/account/orders/<orderNumber>?payment=success|cancelled` (sign-in required) → `GET …/payment`; poll while a page is still open after `?payment=success`; "Pay now" → `POST …/pay` → redirect.
8. Order page while `pending_payment`: "Pay now" when `canPayOnline` (the open `payment.checkout.url`, else `POST …/pay`), "Cancel order" (`canCancel`); `?pay=1` from the payment-failed email opens the payment page at once.
9. Account: orders list/detail (status, `delivery` with the tracking link, items with `displayName`, `adjustments`, `finalTotal`), cancel when `canCancel` (after cancelling an unpaid order go to the list: it is hidden from then on); the `payment` block with `invoice.pdfPath`; invoices and PDFs; returns within `returns.until`, requested by the item's `variantId`; the overview `GET /v1/store/me/overview` for the account home; address labels; "Delete account" in the settings.
10. Pages without sign-in: `/unsubscribe/<token>` (link in marketing emails) and `/reset-password?token=<token>` (link in the password reset email); announcement emails also link to `/products/<slug>` (English slug) and the shop root.
11. Emails the API sends, all linking to `/account/orders/<orderNumber>`: order confirmed (with the invoice PDF), cancelled, dispatched (tracking), delivered (return window), payment failed (`?pay=1`), refund completed, return requested / approved / rejected / completed. Announcements go to customers with `marketingOptIn`.
12. Show `x-request-id` (or include it in support emails) when an unexpected error occurs.
13. Wishlist (section 16, [wishlist.md](../features/wishlist.md)): heart on cards and product pages; visitors keep `{ productId, variantId? }` in local storage and use `POST /v1/store/wishlist/preview`; signed-in customers use `GET`/`PUT`/`DELETE /v1/store/wishlist…`; `POST …/merge` once after sign-in and sign-up.
14. Homepage carousel (section 17, [banners.md](../features/banners.md)): `GET /v1/store/banners`; nothing rendered when empty; the picture's ratio kept on every screen; `srcset` from `sizes`; external links in a new tab.
15. FAQ page (section 18, [faq.md](../features/faq.md)): `GET /v1/store/faqs?locale=…`, groups as headings with their questions in the order given, Markdown answers, `FAQPage` structured data, nothing shown when `groups` is empty.
16. Blog (section 19, [blog.md](../features/blog.md)): list, article, category and tag pages from the four `/v1/store/blog` routes of section 19; Markdown content with the existing renderer; `seo`, `featuredImage` and `alternates` for the meta tags, Open Graph, `hreflang` and `Article` structured data; drafts and scheduled posts answer 404.
17. Sign-up with the emailed code (section 1): the code step after the form, "Resend code", `SIGNUP_CODE_INVALID` / `SIGNUP_NOT_FOUND`; `ref` from the URL sent as `referralCode`.
18. Guest checkout (section 20): "Continue as guest" on the checkout page, `POST /v1/store/guest/checkout`, the page `/guest/orders/<orderNumber>?token=…` for the way back from Stripe and the links in the emails.
19. Several wishlists (section 16.2): the list chooser, new, rename, make default, delete, move and copy; the heart keeps using the default list.
20. Referrals (section 21): the code, the link and the invitees in the account.
21. Order reviews (section 22): the review form (stars and words, both required) on a delivered order, the "Reviews" page in the account, the "What our customers say" section from the public endpoint; no stars on products.
22. Problem reports (section 23): the "Report a problem" page from a delivered order, the photos, the report page with its history, the reports list in the account.
23. Search (section 28, [search.md](../features/search.md)): the dropdown of the search field from one call, `GET /v1/store/search/suggest`, after a pause in typing and with outdated requests cancelled; the marks from `highlight`; "Showing results for …" and "Did you mean …?" from `search.correction`; the results page from `GET /v1/store/products?q=…` without `sort`.
24. Discounts (2026-12-14, [automatic-discounts.md](../features/automatic-discounts.md) section 7, [discount-codes.md](../features/discount-codes.md) section 2.1): automatic discounts need nothing, they arrive as reduced prices. Show `pricing.lowestPriorPrice` as the earlier price where it is lower than `regularPrice`; say what a code is for from `discount.scope`; know the reason `no_matching_products`.
25. Compliance (2026-12-26): the optional box "news and offers by email" at sign-up, at checkout and in the account with the words of `marketingConsent`, the page `/newsletter/confirm?token=…` (section 29; since 2026-12-28 only for the links of older emails, and the footer message "check your inbox" is gone); the withdrawal form calling `POST /v1/store/withdrawals`, the page `/withdrawal/status?token=…` and the button on the order (section 31); the legal texts of an order by version (section 6); the accessibility points of [the prompt](../integration/prompts/retail-website-compliance-2026-12-26.md).

---

## 16. Wishlist

Products a customer wants to find again: one entry per **product** (not per pack size), with the pack size the customer had open remembered as a preference. Visitors keep the list in the browser and ask for a preview; signed-in customers have it on the server; after sign-in or sign-up the shop merges the visitor's list once. At most 200 products. [wishlist.md](../features/wishlist.md) has the flows in full.

Every answer is the whole list, newest first:

```json
{
  "items": [
    { "productId": "66f1…", "variantId": "66f2…", "addedAt": "2026-10-19T09:30:00.000Z", "product": { "…as in GET /v1/store/products, with the remembered size selected…" } }
  ],
  "count": 1
}
```

`variantId` is `null` when no size is remembered or that size is gone (`product.variantId` is then the size listings show); `addedAt` is `null` in a preview. Products that left the shop are left out and dropped from a stored list; sold-out products stay, with `ordering.canOrder: false`.

| Endpoint | Auth | Body | Answer |
| --- | --- | --- | --- |
| `POST /v1/store/wishlist/preview` | none (60/min per IP) | `{ "items": [{ "productId", "variantId"? }] }`, 1 to 200, unique products | 200, the list, nothing stored |
| `GET /v1/store/wishlist` | customer | | 200, the list |
| `PUT /v1/store/wishlist/items/{productId}` | customer | `{ "variantId"? }` | 200, the list. Adds the product or changes its remembered size |
| `DELETE /v1/store/wishlist/items/{productId}` | customer | | 200, the list |
| `DELETE /v1/store/wishlist` | customer | | 200, the emptied list |
| `POST /v1/store/wishlist/merge` | customer | as `preview` | 200, the merged list; existing entries keep their size, nothing is doubled |

**Errors:** `404 PRODUCT_NOT_FOUND` (unknown or not in the shop), `404 PRODUCT_VARIANT_NOT_FOUND` (not a sold size of this product), `400 WISHLIST_FULL` (`details: { maximum: 200 }`), `400 VALIDATION_FAILED`, `429 RATE_LIMITED`.

### 16.2 Several named lists

Since 2026-11-01 a customer has one **default** list, which the routes above address and the heart adds to, and up to 20 lists under names of their own. The answers above start with `"wishlist": { "id", "name", "isDefault", "count", "createdAt", "updatedAt" }` before `items`. The named lists live under `/v1/store/wishlists`: `GET` (all, the default first), `POST { name, isDefault? }`, `GET`/`PATCH { name?, isDefault? }`/`DELETE …/{id}`, `PUT`/`DELETE …/{id}/items/{productId}`, `POST …/{id}/items/{productId}/transfer { to, copy? }` (move or copy to another list), `DELETE …/{id}/items`. Errors `404 WISHLIST_NOT_FOUND`, `409 WISHLIST_NAME_TAKEN`, `400 WISHLIST_LIMIT_REACHED`. Section 6 of [customer-accounts.md](../features/customer-accounts.md) has the table in full.

---

## 17. Homepage banners

The hero carousel of the homepage: pictures the admin uploads, each with everything already on it (no titles or buttons from the API), optionally linked, switched on and scheduled. [banners.md](../features/banners.md) has the rendering rules in full.

### `GET /v1/store/banners`

**Authentication:** none. `?locale=en|de` for the descriptions. Answers only the banners that are switched on and inside their period, in display order; `Cache-Control: public, max-age=60`. An empty array means: show no carousel.

```json
{
  "banners": [
    {
      "id": "66f3…",
      "image": {
        "id": "66f4…",
        "alt": "Diwali offer",
        "url": "https://cdn.radhefoods.de/…/large.webp",
        "sizes": {
          "small": { "url": "…/small.webp", "width": 768, "height": 320 },
          "medium": { "url": "…/medium.webp", "width": 1536, "height": 640 },
          "large": { "url": "…/large.webp", "width": 2400, "height": 1000 }
        },
        "width": 2400,
        "height": 1000
      },
      "linkUrl": "/products/basmati-rice-1kg",
      "isExternal": false
    }
  ]
}
```

`sizes` are the three stored widths of the one upload (never enlarged, same ratio); `width` and `height` are those of the largest. The shop keeps the picture's ratio on every screen (`aspect-ratio: width / height`, never cropped) and builds a `srcset` from `sizes`. `linkUrl` is a shop path or an `https://` address; `isExternal: true` opens in a new tab with `rel="noopener noreferrer"`. `linkUrl` is `null` when the banner is not clickable.

---

## 18. FAQ

The questions and answers the admin keeps, under headings. [faq.md](../features/faq.md) has the rules and the shop workflow.

### `GET /v1/store/faqs`

**Authentication:** none. `?locale=en|de`. `Cache-Control: public, max-age=300`.

```json
{
  "groups": [
    { "id": "66f3…", "name": "Orders", "items": [ { "id": "66f4…", "question": "Can I cancel my order?", "answer": "Yes, until we start preparing it. …" } ] },
    { "id": null, "name": null, "items": [ { "id": "66f8…", "question": "Do you have a shop in Frankfurt?", "answer": "Not yet." } ] }
  ]
}
```

Only visible groups with at least one published question, in the admin's order, each with its published questions in the admin's order; published questions without a group come last under `id: null`. `answer` is plain text or Markdown: render it as the legal texts. `groups: []` means there is nothing to show. The page emits `FAQPage` structured data from the same answer.

---

## 19. Blog

Articles in both languages with a featured picture, a category, tags and SEO fields. [blog.md](../features/blog.md) has the objects in full and the shop workflow. **Authentication:** none; `?locale=en|de` on every call; `Cache-Control: public, max-age=300`.

| Endpoint | Query | Answer |
| --- | --- | --- |
| `GET /v1/store/blog/posts` | `page`, `limit` (≤100), `category` (slug of either language), `tag`, `q` (words of the title, summary or tags) | page `{ items, page, limit, total, totalPages }` of published posts whose date has come, newest first, without their texts |
| `GET /v1/store/blog/posts/{slug}` | slug of either language | `{ post }` with `content` (Markdown), `contentLocale`, `seo { title, description }`, `alternates { en, de }`, `updatedAt`, `related` (up to three); `404 BLOG_POST_NOT_FOUND` for drafts, scheduled posts and unknown slugs |
| `GET /v1/store/blog/categories` | | `{ items: [{ id, slug, name, description, postCount, seo, alternates }] }` in display order |
| `GET /v1/store/blog/tags` | | `{ items: [{ tag, count }] }` of the published posts, most used first |

A list entry:

```json
{
  "id": "66f1…",
  "slug": "the-perfect-dal",
  "title": "The perfect dal",
  "summary": "Five lentils, one pot.",
  "featuredImage": { "id": "…", "alt": "A bowl of dal", "isPrimary": false, "url": "…/large.webp", "sizes": { "small": { "url": "…", "width": 480, "height": 270 }, "medium": { "…": "" }, "large": { "…": "" } } },
  "author": "Vrushabh",
  "publishedAt": "2026-10-20T08:00:00.000Z",
  "updatedAt": "2026-10-21T10:00:00.000Z",
  "readingMinutes": 4,
  "category": { "id": "66e1…", "slug": "recipes", "name": "Recipes" },
  "tags": ["recipes", "lentils"]
}
```

`featuredImage` is `null` without a picture; `summary` and `category` may be `null`. `updatedAt` is when the post last changed, the same value as on the post itself: the `lastmod` of its page in the sitemap (in the list since 2026-11-16). Routes of the shop: `/blog`, `/blog/[slug]`, `/blog/category/[slug]`, `/blog/tag/[tag]`; the language switch of an article goes to `alternates[otherLocale]`.

---

## 20. Guest checkout

Ordering without an account. The visitor sends the cart from the browser, the address and the email to `POST /v1/store/guest/checkout` (header `Idempotency-Key`; body `{ email, items: [{ variantId, quantity }], address: { …as a saved address, without label and isDefault… }, billingAddress?: { …section 32… } | null, discountCode?, discountEmailToken?, expectedTotal, consent, marketingOptIn?, note?, language? }`), gets `201 { created, token, order, checkout: { url, expiresAt }, newsletter }` and is sent to Stripe. `marketingOptIn` is the optional box of section 29: a guest who ticks it gets a confirmation email and is subscribed once its link is used (`newsletter.confirmationRequired: true`). The order belongs to a guest record of that email; the **token** opens it afterwards (`?token=` or header `X-Order-Token`): `GET /v1/store/guest/orders/{orderNumber}` (`{ order, payment, documents }`), `POST …/pay`, `POST …/cancel`, `GET …/invoices/{number}/pdf`. The way back from Stripe and every email about the order lead to `/guest/orders/<orderNumber>?token=<token>`. `POST /v1/store/cart/preview` takes `discountCode` so a guest can price a code first; for a code that is for some email addresses it takes `email` and `discountEmailToken` too, and the guest checkout `discountEmailToken` (section 9.6, "Who may use a code"). A code for customers with an account is refused to a guest (`409 DISCOUNT_NOT_APPLICABLE`, `reason: "sign_in_required"`). `409 CUSTOMER_EMAIL_TAKEN` with `details.action: "sign_in"` when the address has an account; `403 ORDER_TOKEN_INVALID` for a wrong token. A guest who signs up with the same email gets the orders, invoices and the address of the paid orders in the account. Section 2 of [customer-accounts.md](../features/customer-accounts.md) has the detail.

## 21. Referrals

`GET /v1/store/me/referral` → `{ referral: { code, link, counts: { registered, qualified }, invitees: [{ name, email (masked), status, registeredAt, qualifiedAt }] } }`. The shop reads `ref` from the URL and sends it as `referralCode` with the sign-up; the verify answer says whether it counted. Before that, the sign-up form may check the code: `GET /v1/store/referral-codes/{code}` (no session, 10 calls per minute per IP) → `200 { valid: true, inviter: { firstName } }` for the code of an active account, `404 REFERRAL_CODE_UNKNOWN` otherwise (case does not matter; added 2026-11-02). A referral is `registered` at the sign-up and `qualified` when the invited person's first delivered order stands with nothing to refund; `void` when the goods of that order are all credited later. No rewards yet. Section 7 of [customer-accounts.md](../features/customer-accounts.md).

## 22. Order reviews

Changed on 2026-11-02. A customer reviews a **delivered order as a whole**, once: `GET /v1/store/orders/{orderNumber}/review` → `{ review | null, canReview }`; `POST /v1/store/orders/{orderNumber}/review` `{ rating: 1–5, text (10–2000), locale? }` → `201 { review }`, status `pending` until the admin publishes it (`409 REVIEW_NOT_POSSIBLE` before the delivery, `409 REVIEW_ALREADY_WRITTEN` the second time; no edit, no delete). `GET /v1/store/me/reviews` lists the own reviews with `status` and `rejectionNote`; `GET /v1/store/me/reviews/reviewable` the delivered orders without a review, as order summaries. Public: `GET /v1/store/reviews?page=&limit=&rating=` → the published reviews, newest first (`id`, `rating`, `text`, `locale`, `authorName`, `verifiedPurchase`), with `summary { average, count, distribution }`, for a "What our customers say" section. **Since 2026-12-28 a public review carries no date and no answer of Radhe Foods** (`writtenAt`, `publishedAt` and `reply` are gone from it): show the name, the stars, the text and the mark "Verified order", and nothing else. The own reviews of a customer (`GET /v1/store/me/reviews`, `GET /v1/store/orders/{orderNumber}/review`) still carry the three fields. Reviews are not about products: products carry no `rating`, and the order feedback of 2026-11-01 is gone. [order-reviews.md](../features/order-reviews.md) has the detail.

## 23. Problem reports

After a delivery, within `returns.issueWindowDays` of `GET /v1/store/settings`: `GET /v1/store/orders/{orderNumber}/issues` (`items`, `window { possible, until }`, `reportable[]`), `POST /v1/store/orders/{orderNumber}/issues` `{ items?: [{ variantId, quantity }], problems: [damaged | missing | wrong_item | not_fresh | late | other], description, preferredResolution: refund | replacement | none }` → `201 { issue }` ("RF-1084-P1"), `POST /v1/store/issues/{issueNumber}/images` (multipart `files`, up to five), `DELETE …/images/{imageId}`, `GET /v1/store/issues`, `GET /v1/store/issues/{issueNumber}`, `POST …/cancel` while `open`. Statuses `open`, `in_review`, `resolved` (with `resolution { type, amount, note, at }`), `rejected`, `cancelled`; the customer is emailed when the report is received, resolved or rejected. Errors `ISSUE_NOT_POSSIBLE`, `ISSUE_WINDOW_CLOSED`, `ISSUE_QUANTITY_INVALID`, `ISSUE_TRANSITION_NOT_ALLOWED`, `IMAGE_LIMIT_REACHED`. Section 9 of [customer-accounts.md](../features/customer-accounts.md).

## 24. Points and rewards (loyalty coins)

Added on 2026-11-02; **the rules changed on 2026-12-30** ([rewards.md](../features/rewards.md) has the long version, with the texts and what the website changes). Customers collect **coins**: for a paid order (a percentage of what was paid, delivery included, after the code and the coins, rounded; credited with the payment, **pending for 15 days**, then redeemable), for the verified sign-up (`rewards.welcomeCoins` in the answer of `POST /v1/store/auth/signup/verify`), when a referral qualifies, and when the admin publishes a review. They redeem coins in the cart at a fixed value: **100 coins are 1.00 euro**, spread over the lines like a discount code. Coins expire after a validity period counted from the day they are credited, when the admin switched that on. Guests have no coins.

- `GET /v1/store/rewards/program` (no session) → `{ program: { enabled, earning { order { coinsPerEuro, percent, pendingDays } | null, welcome, referral { inviter, invitee }, review, campaign }, redemption { centsPerCoin, percentPerCoin, minCoins, minRedeemValue, minOrderValue, maxCoinsPerOrder, maxDiscount, combinableWithDiscountCodes } | null, expiry { validityDays } | null } }`: the rules, `null` where switched off. `earning.order.percent` is the reward in percent of what is paid (50: 50 coins for a payment of 100 euros), `pendingDays` the days until the coins of an order can be redeemed (15), `redemption.centsPerCoin` the value of a coin in cents (1). **Since 2026-12-30** `redemption.percentPerCoin` is always `null` and `expiry` holds `validityDays` in place of `inactivityMonths`.
- `GET /v1/store/me/rewards` → `{ account, canRedeem, reason, program }` with `account { available, availableAmount, balance, pending, pendingAmount, reserved, earnedTotal, redeemedTotal, lastActivityAt, nextAvailableAt, expiresAt, expiringCoins, coins[] }`: `available` the coins that can be redeemed now and `availableAmount` their value in cents; `pending` the coins that were credited and cannot be redeemed yet and `pendingAmount` their value; `nextAvailableAt` the day the next pending coins can be redeemed; `expiresAt` the next day on which coins expire and `expiringCoins` how many do (`null` and `0` when none do; before 2026-12-30 `expiresAt` was the day the whole balance expired); `coins[] { id, type, orderNumber, coins, amount, creditedAt, availableAt, expiresAt, state }` the coins by credit, the pending ones first: `coins` what is left of the credit, `availableAt` the day it can be redeemed (`null`: at once), `expiresAt` the day it expires (`null`: never), `state` `pending` or `available`; coins credited before 2026-12-30 are one entry without `id`, `type` and dates. `GET /v1/store/me/rewards/transactions?page=&limit=` → the history, newest first (`type`, signed `coins`, `state`, `orderNumber`, `reference`, `reason`, `availableAt`, `expiresAt`, `pending`, `at`; the three before `at` are set on rows that gave coins). `GET /v1/store/me/overview` also answers `rewards { enabled, available }`.
- Every cart answer (section 8) carries `lines[].rewardAmount`, `totals.rewards` and `rewards { requested, coins, amount, applied, reason, maxCoins, maxAmount, available, availableAmount, earn }` (`null` for visitors): `available`/`availableAmount` the coins the customer can redeem now and their value in cents (since 2026-12-30), `maxCoins`/`maxAmount` the most this cart allows, `earn` the coins the order will bring with its payment (on the total, delivery included), `reason` why coins cannot be redeemed (`disabled`, `no_coins`, `below_min_coins`, `below_min_order`, `below_min_value`, `code_applied`, `too_small`, `insufficient`; `null` when nothing was chosen yet). Pending coins are not offered: a customer who has only pending coins gets `no_coins`.
- `PUT /v1/store/checkout/rewards` `{ coins? }` (without `coins`: as many as allowed) → the bill with the coins applied, or `400 REWARDS_NOT_APPLICABLE` with `details.reason`; the choice stays with the cart until the order is paid. `DELETE /v1/store/checkout/rewards` → the bill without them. `POST /v1/store/checkout` prices the coins in and holds them; `409 REWARDS_NOT_APPLICABLE` when they stopped applying (the choice is dropped). The payment spends them; an order given up unpaid frees them.
- The order (section 9) carries `rewards { coins, amount, centsPerCoin, percentPerCoin, state } | null` (`centsPerCoin` 1 on an order since 2026-12-30 and `percentPerCoin` `null`; the other way round on an order from before), `items[].rewardAmount`, `totals.rewards`, `finalTotals.rewards`; invoices and credit notes (section 11) a negative line "Coins redeemed (59)" per VAT rate and `totals.rewards`. An amount refunded later gives the coins spent on it back and takes back its share of the coins the order earned. The order confirmation email says the coins the order earned, from when they can be redeemed and until when, and the coins the customer can redeem now.

---

## 25. Box-based shipping

Added on 2026-11-20 ([shipping/retail-website.md](../features/shipping/retail-website.md) has the long version, with full answers, the texts in English and German and the scenarios to test). The admin can price delivery by the boxes an order needs: every time the goods reach a threshold again, the delivery of one more box is free, and every other box costs a fee. It can be off; the shop then charges the flat delivery fee as before, `shipping` of a bill is `null` and nothing below applies. Amounts are cents with VAT included, weights whole grams.

- `GET /v1/store/settings` carries `shipping { boxBased, countries, freeThresholdPerBox, maxBoxWeight, boxCapacity, feeTiers }`. With `boxBased: false` the four rule fields are `null`. With `boxBased: true`: `freeThresholdPerBox` cents of goods per free box (`null`: never free by value), `maxBoxWeight` grams a box may weigh, `boxCapacity` grams of goods it holds, `feeTiers[] { upTo, fee }` what one paid box costs for goods up to `upTo` cents (included; the last tier has `upTo: null`); and `deliveryFee { tiers, freeFrom }` then states the same rules for an order of one box.
- Every bill (section 8: the cart, the preview, the answers of the checkout discount and rewards calls) carries `shipping`: `orderValue` (the goods after the discount code and the coins: the figure every threshold looks at), `requiredBoxes`, `unlockedFreeBoxes` (`floor(orderValue / freeThresholdPerBox)`), `freeBoxes` (`min(requiredBoxes, unlockedFreeBoxes)`), `paidBoxes`, `freeThresholdPerBox`, `missingForNextFreeBox` (cents of goods to one more free box), `missingForFreeDelivery` (cents until every box of this order is free; `0` when it is), `feePerPaidBox`, `fee` (`paidBoxes × feePerPaidBox`, the same as `totals.deliveryFee`), `regularFee` (the fee without a free-delivery code), `freeByCode`, `weight { goods, packaging, total, estimated }`, `box { maxWeight, tareWeight, capacity }`, `boxes[] { number, weight, remaining, utilization, separate, overweight, free, fee }` (the first 50; `utilization` in whole percent of `box.maxWeight`; `separate`: a pack that travels as a parcel of its own) and `currentBox { number, weight, remaining, utilization } | null` (the box the next goods go into). Lines carry `weight { unit, total, estimated }`. Since 2026-12-08 the weight of a pack is its pack size (500 g → 500, 5 kg → 5000, 250 ml → 250, times the quantity): `weight.packaging` and `box.tareWeight` are always `0`, `weight.total` equals `weight.goods`, and `estimated` is true only for a pack sold by the piece.
- The shop displays these figures and never works them out: packs are not divided, so the number of boxes is not the weight divided by the capacity.
- A discount code and coins are taken off the goods before the boxes are counted, so either can cost a free box; the bill after applying them says so.
- Discount codes have a third type, `free_delivery`: `discount { type: "free_delivery", value: 0, amount: 0, applied: true }`. It takes nothing off the goods (`totals.discount` is `0`: show no discount row) and makes the delivery free: `totals.deliveryFee` is `0`, and under the box rules `shipping.freeByCode` is `true` and `shipping.regularFee` says what it saved. It works under the flat fee too.
- `POST /v1/store/checkout` and `POST /v1/store/guest/checkout` are called as before, with `expectedTotal` of the bill shown. `409 ORDER_TOTAL_CHANGED` also when the rules or a weight changed since; `409 ORDER_ITEMS_NOT_ORDERABLE` with the line issue `too_heavy`; `409 DELIVERY_COUNTRY_NOT_SERVED`.
- The order (section 9) carries `shipping { orderValue, weight { goods, packaging, total, estimated }, requiredBoxes, freeBoxes, paidBoxes, feePerPaidBox, regularFee, fee, freeByCode, boxes[] { number, weight, separate, overweight, free, fee } } | null` and `items[].unitWeight` (grams, or `null`), `items[].weightEstimated`: what was agreed when the order was placed. It does not change when the shop changes its rules. The delivery fee stays after a correction or a partial return and goes back with a cancelled or fully returned order, as before.

---

## 26. Back-in-stock emails ("Notify me")

Added on 2026-11-25 ([stock-alerts.md](../features/stock-alerts.md) has the long version, with the screens and every error). For a pack size that cannot be ordered (`ordering.canOrder: false`), a customer asks to be told when it can and gets one email then. `GET /v1/store/settings` carries `stockAlerts { enabled }`: show nothing of this while it is `false`.

- **Since 2026-12-26 a request is kept only while it waits:** it is deleted when its email was sent, when it is taken back or unsubscribed, and after twelve months at most. For a visitor the email address goes with it; for a customer only the request. A visitor always confirms the address by the link first.
- **A visitor:** `POST /v1/store/stock-alerts` `{ variantId, email, consent: true, locale? }` → `202 { variantId, productId, confirmationRequired }`. With `confirmationRequired: true` the address gets an email with a link, and the request counts once the link is used. The answer is the same whether or not the address was waiting already. 10 calls per minute per IP.
- **The page of the confirmation link** (`/stock-alerts/confirm?token=…`): `POST /v1/store/stock-alerts/confirm` `{ token }` → `{ alert { variantId, productId, status, email (masked), requestedAt }, unsubscribeToken }`. Using the link twice changes nothing.
- **The page of the unsubscribe link** (`/stock-alerts/unsubscribe?token=…`): `POST /v1/store/stock-alerts/unsubscribe` `{ token, all? }` → `{ alert, cancelled, waiting }`; `all: true` takes back every request of the address that still waits. `unsubscribeToken` of the confirmation works here too.
- **A signed-in customer:** `POST /v1/store/me/stock-alerts` `{ variantId, locale? }` → `201 { alert, created: true }`, or `200 { alert, created: false }` when already waiting; `GET /v1/store/me/stock-alerts?locale=` → `{ items }` (what the customer waits for; each with `id`, `variantId`, `productId`, `status`, `requestedAt` and `product`, the pack size as listings show it or `null`); `DELETE /v1/store/me/stock-alerts/{id}` → `{ alert }` (`status: "cancelled"`: the request as it was, which is deleted; a second call answers `404 STOCK_ALERT_NOT_FOUND`).
- **Errors:** `409 STOCK_ALERT_NOT_NEEDED` (it can be ordered now: reload the product), `409 STOCK_ALERTS_DISABLED`, `404 PRODUCT_VARIANT_NOT_FOUND`, `409 STOCK_ALERT_LIMIT_REACHED` (`details.maximum`; with `details.unconfirmed: true` the address has five requests that wait for their confirmation), `404 STOCK_ALERT_TOKEN_INVALID`, `404 STOCK_ALERT_NOT_FOUND`, `403 CUSTOMER_BLOCKED`, `400 VALIDATION_FAILED` (no `consent: true`, no valid address).

## 27. Trustpilot (removed)

The Trustpilot integration was removed on 2026-12-28 by the owner's decision. The route `/v1/store/trustpilot` is gone and answers `404`. The website removes the Trustpilot score, the Trustpilot reviews, every Trustpilot widget and every link to Trustpilot, and the call itself. What customers say is shown from the order reviews of section 22.

## 28. Product search

Added on 2026-12-14 ([search.md](../features/search.md) has the long version: what is searched, how words are read, the order, the synonym groups). The search runs in the API; the shop shows what it answers, in the order it answers.

### 28.1 `GET /v1/store/search/suggest`

**Purpose:** everything the dropdown of the search field shows while the customer types, in one call: search terms, categories, brands, the first products, and how the words were read.

**Authentication:** none.

**Parameters (query):**

| Field | Type | Description |
| ----- | ---- | ----------- |
| `q` | string, 2–80 chars, **required** | What was typed so far. |
| `locale` | `en` \| `de` | |
| `limit` | int 0–12, default 6 | Products to answer. |
| `terms` | int 0–10, default 5 | Search terms to answer at most. |
| `categories` | int 0–10, default 4 | Categories to answer at most. |
| `brands` | int 0–10, default 4 | Brands to answer at most. |

The numbers are upper limits: a kind with nothing relevant answers an empty list, and no brand or category is added to fill a row. `0` leaves a kind out.

**Success Response (200):**

```json
{
  "search": { "query": "Poh", "correction": null, "alternatives": [], "packSize": null },
  "terms": [
    { "text": "poha", "highlight": [[0, 3]] },
    { "text": "thin poha", "highlight": [[5, 8]] }
  ],
  "categories": [
    {
      "id": "66f0…",
      "slug": "poha-mamra-vermicelli",
      "name": "Poha, Mamra & Vermicelli",
      "parent": { "id": "66ef…", "slug": "snacks", "name": "Snacks" },
      "level": 2,
      "productCount": 31,
      "matchCount": 12,
      "highlight": [[0, 3]]
    }
  ],
  "brands": [],
  "products": {
    "items": [
      {
        "id": "66f3…",
        "variantId": "66f4…",
        "slug": "annam-thick-poha-1kg",
        "name": "Annam Thick Poha",
        "displayName": "Annam Thick Poha (1 kg)",
        "brand": "Annam",
        "…": "every field of an entry of GET /v1/store/products",
        "highlight": { "name": [[12, 15]], "brand": [] }
      }
    ],
    "total": 14
  }
}
```

- `terms[]`: searches the typed letters may become, the most common first, in the language of `locale`. Choosing one searches for `text`.
- `categories[]`: the categories the search is about. `slug` opens the category page; `parent` is the category above it or `null`; `level` is 1 for a top category; `productCount` counts the products the shop offers in it and below it, `matchCount` how many of the products found are among them.
- `brands[]`: the brands the search is about. `name` goes into the `brand` filter of the list; `productCount` is how many of the products found carry it. A placeholder ("N/A") is never a brand.
- `products.items[]`: the first `limit` products, the best answer first, each the entry of `GET /v1/store/products` in the `product` view, shown as the pack size the search names where the product offers it. `products.total` is every product the search finds, the number of the results page.
- `highlight`: the parts of a text that answer the search, as pairs `[start, end)` of character positions (`text.slice(start, end)`), in order and never overlapping: of `text` on a term, of `name` on a category and a brand, and on a product `highlight.name` of `name` (it fits `displayName`, which begins with the name) and `highlight.brand` of `brand`. A beginning is marked as far as it was typed, a word found by its sound or with a slip is marked whole, and a product found by another name or its description has no marks. Mark with these ranges; do not look for the typed letters in the text.
- Call it after a pause in typing of 150 to 250 ms, cancel the request that is still running when the text changes, and show only the answer for the text now in the field.

**Possible Errors:** `400 VALIDATION_FAILED` (`q` missing, shorter than 2 or longer than 80 characters; a number outside its range; an unknown parameter), `429` (the rate limit of section 0).

### 28.2 The order of a search

`GET /v1/store/products?q=…` without `sort`, with `sort=recommended` or with `sort=relevance`: the best answer first. In this order: the product whose name is the search; whole words in name, brand or article number; beginnings of words and words that sound the same; subtitle, category, pack size; search keywords, tags and other names of the thing; parts of longer words; words with a slip; descriptions. Among equal answers, products that offer the pack size of the search come first, then products that can be ordered now (a sold-out product is never hidden), then the order of the shop. A product is listed once. With any other `sort`, the search decides which products are listed and the sort decides their order.

### 28.3 `search`: how the words were read

Part of the answer of `GET /v1/store/products` when `q` is sent, and of `GET /v1/store/search/suggest`.

```json
{
  "query": "Basmti",
  "correction": { "query": "basmati", "applied": true },
  "alternatives": [],
  "packSize": null
}
```

| Field | Meaning |
| ----- | ------- |
| `query` | The search as it was typed. |
| `correction` | `null`, or the search with its slips put right. `applied: true`: the typed words find nothing of their own and the products are those of `correction.query`; show "Showing results for **basmati**". `applied: false`: the typed words find products of their own and another spelling finds far more; show "Did you mean **flour**?" as a link that searches for `correction.query`. |
| `alternatives` | Only when nothing is found: up to three shorter searches that find something, `[{ "query": "basmati", "total": 18 }]`, the most products first. Empty when nothing similar exists. |
| `packSize` | `null`, or the pack size the search names: `{ "key": "5kg", "label": "5 kg" }`; `key` has the form of the `packSize` filter. Products that offer it come first and are shown as that size; in the pack-size views such a product shows only the card of that size. A `packSize` filter, when sent, decides instead. |

---

## 29. Newsletter and marketing consent

Added on 2026-12-18, changed on 2026-12-26 and on 2026-12-28 ([newsletter.md](../features/newsletter.md) has the long version, with the law, the rules and the screens). The yes to marketing emails can be given in four places: the field in the footer, the box when an account is made (section 1), the box at checkout or in the cart (sections 9 and 37) and the switch in the account (section 2). **Since 2026-12-28 a yes counts at once, in every place: there is no confirmation link any more.** An address that was signed up without a sign-in to its account gets one notice by email ("You are subscribed", with an unsubscribe link); the website has nothing to do for it.

- The box is optional, never ticked for the customer, and separate from the terms, the privacy notice and the cookies.
- The words beside it come from `GET /v1/store/settings` → `marketingConsent { version, label { en, de }, text { en, de } }`. Show `text` exactly as it is, word for word, with nothing added: the proof of every yes records these words. Show `label` as the heading above the box ("Marketing emails" / „Marketing-E-Mails“): it says what the box is about.
- Since 2027-01-02 the words are version 4, the owner's: "I agree to receive exclusive deals, special promotions and delicious recipes. I can unsubscribe at any time." / „Ich stimme zu, exklusive Angebote, Sonderaktionen und leckere Rezepte per E-Mail zu erhalten. Ich kann mich jederzeit abmelden.“ (Version 3, 2026-12-28 to 2027-01-02: "I agree to receive exclusive deals and special promotions. I can unsubscribe at any time." / „Ich stimme zu, exklusive Angebote und Sonderaktionen zu erhalten. Ich kann mich jederzeit abmelden.“) Every yes in force allows every marketing email of the shop, the reminder of a cart included (section 35).
- **The notice at account creation** (2026-12-28) is text of the website, with links to the two legal pages (section 6): "By creating an account, you agree to our Terms of Service and acknowledge our Privacy Policy." / „Mit der Erstellung eines Kontos stimmen Sie unseren Allgemeinen Geschäftsbedingungen zu und nehmen unsere Datenschutzerklärung zur Kenntnis.“ It is a notice, not a box, and the sign-up call takes nothing for it.
- `GET /v1/store/settings` carries `newsletter { enabled }`: show the footer field and the checkout box only while it is `true`.
- `communication.marketingOptIn` of `GET /v1/store/me` is what is true for an account, whichever place set it.

### `POST /v1/store/newsletter`

**Purpose:** Ask for the news about products and offers with an email address.

**Authentication:** none. Rate limit 5 per minute per IP address.

**Request Body:**

```json
{ "email": "gita@example.com", "consent": true, "locale": "de" }
```

| Field | Type | Required | Description |
| ----- | ---- | -------- | ----------- |
| `email` | string | yes | A valid address, at most 254 characters. Case and surrounding spaces do not matter. |
| `consent` | boolean | yes | Must be `true`: the visitor pressed "Subscribe" under the words of the box. |
| `locale` | `en` or `de` | no | The language of the emails. Defaults to `Accept-Language`. |

**Success Response (200):**

```json
{ "subscribed": true, "alreadySubscribed": false, "confirmationRequired": false }
```

| Field | Meaning |
| ----- | ------- |
| `subscribed` | Always `true` since 2026-12-28: the address is subscribed from this moment. Say: "You are subscribed." **This is the answer for every visitor, whatever the address**: nobody finds out here whether an address was subscribed before. |
| `alreadySubscribed` | `true` only when the call carried the session of the account the address belongs to and the news of that account were on before this call. Always `false` for a visitor. |
| `confirmationRequired` | Always `false` since 2026-12-28. The field stays so that a website that reads it keeps working; the message "check your inbox" is not shown any more. |

The address gets one notice by email when this call switched the news on: that it is subscribed, when and to which words, with an unsubscribe link. Typing an address that is subscribed already sends nothing. This call cannot renew a session that ran out: **a signed-in customer who signs up with the address of the account uses `POST /v1/store/me/newsletter`.**

**Possible Errors:**

| Status | Code | When |
| ------ | ---- | ---- |
| 400 | `VALIDATION_FAILED` | Not an email address, `consent` not `true`, an unknown `locale`, an unknown field. |
| 409 | `NEWSLETTER_DISABLED` | The shop does not take sign-ups: hide the field. |
| 429 | `RATE_LIMITED` | More than 5 sign-ups per minute from one IP address. |

### `POST /v1/store/newsletter/confirm`

Added on 2026-12-26. **Since 2026-12-28 no confirmation email is sent any more.** The call and its page stay for the links of the emails sent from 2026-12-26 to 2026-12-28.

**Purpose:** The page of the link in such a confirmation email, `<SHOP_URL>/newsletter/confirm?token=…`, sends the token here. The address is subscribed from this moment.

**Authentication:** none. Rate limit 20 per minute.

**Request Body:** `{ "token": "…" }` (20 to 800 characters; pass it through unchanged).

**Success Response (200):**

```json
{ "subscribed": true, "email": "gi***@example.com" }
```

`email` is masked. Using the link twice answers the same. Call the API when the visitor presses a button on the page, not when the page loads: programs that check the links of an email open them.

**Possible Errors:** `404 NEWSLETTER_TOKEN_INVALID` (the link is not genuine, older than 7 days, or the address unsubscribed meanwhile: "This link is not valid any more. Please sign up again."), `400 VALIDATION_FAILED`, `429 RATE_LIMITED`.

### `POST /v1/store/me/newsletter`

Added on 2026-12-20.

**Purpose:** The signed-in customer subscribes with the address of the account. The news of the account are switched on at once.

**Authentication:** the customer session. `401 AUTH_TOKEN_INVALID` without one: renew the session and repeat the call, as for every call under `/v1/store/me`. Rate limit 5 per minute.

**Request Body:** `{ "consent": true }`

**Success Response (200):** `{ "subscribed": true, "alreadySubscribed": false, "confirmationRequired": false }`. The emails come in the language of the account.

**Possible Errors:**

| Status | Code | When |
| ------ | ---- | ---- |
| 400 | `VALIDATION_FAILED` | `consent` not `true`, an unknown field. |
| 401 | `AUTH_TOKEN_INVALID` | No customer session. |
| 409 | `NEWSLETTER_DISABLED` | The shop does not take sign-ups: hide the field. |
| 429 | `RATE_LIMITED` | More than 5 sign-ups per minute. |

**Which call the footer sends:**

| The visitor | The address typed | Call | Result |
| --- | --- | --- | --- |
| Signed in | The address of the account | `POST /v1/store/me/newsletter` | Subscribed at once |
| Signed in | Any other address | `POST /v1/store/newsletter` | Subscribed at once; the address gets the notice |
| Not signed in | Any | `POST /v1/store/newsletter` | Subscribed at once; the address gets the notice |

**The box in the other places** (2026-12-26):

| Place | Field | Result |
| --- | --- | --- |
| Create your account | `marketingOptIn: true` in `POST /v1/store/auth/signup` | On when the account is created with the code. No extra email: the code proved the address |
| Checkout, signed in | `marketingOptIn: true` in `POST /v1/store/checkout` | On at once; the answer has `newsletter { subscribed: true, … }` |
| Checkout, guest | `marketingOptIn: true` in `POST /v1/store/guest/checkout` | The address of the order is subscribed at once and gets the notice; the answer has `newsletter { subscribed: true, … }` |
| Stripe's page (checkout on Stripe's page, section 37), since 2026-12-29 | Nothing from the website: the customer chooses the consent sentence in the optional list "Marketing emails" on Stripe's page | Subscribed once the order is paid: the account of a signed-in customer, else the address typed at Stripe, which gets the notice. The answers of the checkout carry no `newsletter` object |
| Cart, signed in (only a website with a box of its own in the cart) | `marketingOptIn: true` in `POST /v1/store/checkout/sessions` | On at once; Stripe's page does not ask again |
| Cart, guest (only a website with a box of its own in the cart) | `marketingOptIn: true` in `POST /v1/store/guest/checkout/sessions` | The address typed at Stripe is subscribed once the order is paid, and gets the notice; Stripe's page does not ask again |
| My Account | `PATCH /v1/store/me/communication` `{ marketingOptIn }` | On or off at once |

**Unsubscribing:** every marketing email links to `/unsubscribe/<token>`, and `POST /v1/unsubscribe/{token}` (section 4) answers `{ "email": "gita@example.com", "marketingOptIn": false }` for an address as for a customer, without a sign-in. It takes effect at once, also for news that wait to be sent, and the switch in My Account shows it.

---

## 30. Homepage sections

Added on 2026-12-19 ([homepage.md](../features/homepage.md) has the long version, with the rules and the worked examples). The admin arranges the homepage as sections of products, categories or brands. The shop reads them with one call and renders them in the order given, between the banners (section 17) and its reviews.

### `GET /v1/store/homepage`

**Purpose:** The sections of the homepage that are live and have something to show.

**Authentication:** none. `Cache-Control: public, max-age=60`.

**Query:** `locale` (`en` or `de`; defaults to `Accept-Language`).

**Success Response (200):**

```json
{
  "enabled": true,
  "sections": [
    {
      "id": "6764…",
      "type": "products",
      "source": "deals",
      "title": "Deals & Offers",
      "displayLayout": "horizontal_scroll",
      "bestsellerTag": false,
      "seeAll": { "linkUrl": null, "isExternal": false, "target": "deals" },
      "category": null,
      "items": [ { "…": "a product as in section 7" } ]
    }
  ]
}
```

| Field | Meaning |
| ----- | ------- |
| `enabled` | `false`: the homepage of the admin is switched off and `sections` is empty. |
| `sections` | In the order to show them. A section that is switched off, outside its period or has nothing to show is not in the list. |
| `type` | `products`, `categories` or `brands`: what the `items` are. |
| `source` | `manual`, or for products `bestsellers`, `deals`, `new_arrivals`, `featured`, `category`, for categories `main`, `all`. Information for the layout; the items are ready. |
| `title` | The heading, in the language of the answer. |
| `displayLayout` | How to lay the items out (since 2026-12-20), chosen by the admin per section, for every `type`. `horizontal_scroll` (the default, and what every section was until then): one row that moves sideways, an arrow moves it by one card per click, smooth scrolling and touch gestures. `full_grid`: every item at once in a grid of several rows that follows the width of the screen, without sideways scrolling and without arrows, cards of one size with the same spacing. Always present; lay out a value the website does not know as `horizontal_scroll`. |
| `bestsellerTag` | `true`: mark the products of this section as bestsellers (since 2026-12-27). `true` when the admin switched it on for the section and always for a section with `source: "bestsellers"`; `false` for every other section, also for `categories` and `brands`. Always present; treat a missing field as `false`. It changes nothing else: the items, their order, their number and `seeAll` are what they are without it. |
| `seeAll` | `null`: no "See all". Else `{ linkUrl, isExternal, target }`: with `linkUrl` the address the admin named (a path of the shop, or with `isExternal` an `https://` address for a new tab, as the `linkUrl` of a banner); without it the list `target` names. |
| `category` | `{ id, slug, name }` of a section with `source: "category"`, else `null`. |
| `items` | In the order to show them, never more than the section allows. `products`: exactly an entry of `GET /v1/store/products` (section 7), as the pack size `variantId`. `categories`: an entry of `GET /v1/store/categories` without `children`. `brands`: `{ name, productCount, image }`, `image` a picture of one product of the brand or `null`. |

| `seeAll.target` | Leads to |
| ------ | ---- |
| `products` | The list of all products |
| `deals` | The list of all products, reduced ones only (`onSale`) |
| `new_arrivals` | The list of all products, sorted `newest` |
| `category` | The page of `category.slug` |
| `categories` | The page of all categories |

**While `enabled` is `false` or `sections` is empty, show the built-in homepage.** Render every item of a section as answered, in either layout: do not sort, filter, cut or fill up. A sold-out product arrives with `ordering.canOrder: false` as in the lists, unless the admin lets the section leave such products out. A brand leads to the product list with `brand=<name>`.

**Possible Errors:** `400 VALIDATION_FAILED` (an unknown `locale`).

---

## 31. Withdrawal from the contract ("Vertrag widerrufen")

Added on 2026-12-24, extended on 2026-12-26 ([withdrawals.md](../features/withdrawals.md) has the long version, with the law, the rules, the emails and the workflow of the pages). The customer declares the withdrawal on the page behind "Vertrag widerrufen" or with one button on the order. The API keeps the declaration with the time of the server, links it to its order, and sends a confirmation of receipt at once. The shop then accepts or rejects it; the customer is told by email and can follow the status by the link of the emails, without a sign-in.

| Call | Who | For |
| --- | --- | --- |
| `POST /v1/store/withdrawals` | anyone | The public form: name, order number, email |
| `POST /v1/store/withdrawals/check` | anyone | A hint for the public form while it is filled in: is there an order of this number, and does the email address belong to it |
| `GET /v1/store/withdrawals/status?token=` | anyone with the link | The status page `/withdrawal/status?token=…` |
| `GET /v1/store/orders/{orderNumber}/withdrawals` | signed-in customer | The order page: the period and the declarations of the order |
| `POST /v1/store/orders/{orderNumber}/withdrawals` | signed-in customer | The button "Withdraw from contract" on the order page |

### `POST /v1/store/withdrawals`

**Authentication:** none. 5 calls per minute per IP address.

**Request Body:**

```json
{
  "name": "Anna Schmidt",
  "orderNumber": "RF-1084",
  "email": "anna@example.com",
  "items": "1 x Basmati Rice 5 kg",
  "locale": "de"
}
```

| Field | Type | Validation |
| ----- | ---- | ---------- |
| `name` | string | required, 1–120 after trimming |
| `orderNumber` | string | required, 1–40 after trimming; any text, not checked against a pattern |
| `email` | string | required; an email address, ≤254; trimmed and put in lower case |
| `items` | string | optional, ≤2000; which goods, in the customer's words; line breaks are kept. Empty: not said |
| `locale` | string | optional, `en` or `de`: the language of the confirmation. Default: `Accept-Language`, else English |

There is no field for a reason, and the page must not ask for one.

**Success Response:** `201`

```json
{ "received": true, "receivedAt": "2026-12-24T13:05:09.412Z" }
```

`receivedAt` is the moment of receipt (UTC), the one the confirmation email names. **The answer is the same whether or not an order was found**, so the page says the same for every `201`: the declaration was received at this time, and a confirmation went to the address. The confirmation email carries the link to the status page. The same declaration sent again within ten minutes (word for word) is answered as the first and creates no second one.

**Possible Errors:** `400 VALIDATION_FAILED` (a required field missing or empty, a text too long, no email address, an unknown `locale`, a field the API does not know; nothing was stored), `429 RATE_LIMITED`. There is no "order not found".

### `POST /v1/store/withdrawals/check`

Added on 2026-12-28.

**Purpose:** A hint for the public form, so that a slip in the order number or the email address is noticed before the declaration is sent. **It decides nothing:** `POST /v1/store/withdrawals` takes every declaration, whatever this call answered and whether or not it was called at all.

**Authentication:** none. 10 calls per minute per IP address.

**Request Body:**

```json
{ "orderNumber": "RF-1084", "email": "anna@example.com" }
```

| Field | Type | Validation |
| ----- | ---- | ---------- |
| `orderNumber` | string | required, 1–40 after trimming; as the customer writes it ("RF-1084", "rf 1084", "#RF-1084") |
| `email` | string | optional; an email address, ≤254; trimmed and put in lower case. Left out: only the order number is looked at |

**Success Response:** `200`

```json
{ "orderNumber": "found", "email": "match" }
```

| Field | Value | Means | What the form says |
| ----- | ----- | ----- | ------------------ |
| `orderNumber` | `found` | An order has this number | Nothing, or a small tick |
| | `not_found` | No order has this number | "We could not find an order with this number. Please check it. You can still send your withdrawal." |
| | `invalid` | What was written is no order number | "This does not look like an order number (for example RF-1084). You can still send your withdrawal." |
| `email` | `match` | The order was placed with this address | Nothing, or a small tick |
| | `no_match` | The order was placed with another address | "This email address does not belong to this order. Please use the address you ordered with. You can still send your withdrawal." |
| | `not_checked` | No address was sent, or no order was found | Nothing |

- The answer says these two things and **nothing else about an order**: no name, no address, no goods, no amount, no date, no status, and never the address the order was placed with.
- **The button of the form is never disabled by this answer.** A hint is a hint: the customer can send the declaration with a number or an address the shop does not know, and it is received and confirmed like every other (the shop then links it by hand). The right of withdrawal does not depend on a form field.
- Call it when the customer leaves the order number field and again when they leave the email field (with both values), not on every key. When the call fails (`429`, the network), show nothing and let the form go on.

**Possible Errors:** `400 VALIDATION_FAILED` (no order number, a text too long, `email` that is no address, an unknown field), `429 RATE_LIMITED`. Neither stops the form.

### `GET /v1/store/withdrawals/status`

Added on 2026-12-26.

**Purpose:** How far a declaration is. The page `<SHOP_URL>/withdrawal/status?token=…`, linked from the confirmation of receipt and from the email about the decision, passes the token through.

**Authentication:** none (the signed token is the key). 30 calls per minute.

**Parameters:** `token` (query, 30 to 200 characters).

**Success Response (200):**

```json
{
  "withdrawal": {
    "name": "Anna Schmidt",
    "orderNumber": "RF-1084",
    "items": "1 x Basmati Rice 5 kg",
    "receivedAt": "2026-12-24T13:05:09.412Z",
    "status": "accepted",
    "decidedAt": "2026-12-25T09:00:00.000Z",
    "reason": null,
    "note": null,
    "settlement": "return",
    "return": { "returnNumber": "RF-1084-R1", "status": "approved" },
    "returnDueOn": "2027-01-08",
    "refundDueOn": "2027-01-08",
    "completedAt": null
  }
}
```

| Field | Meaning |
| ----- | ------- |
| `status` | `received`: the shop has not decided yet. `accepted`: the withdrawal holds. `rejected`: it does not. `completed`: settled, the money is back or on its way |
| `decidedAt` | When the shop decided; `null` while `received` |
| `reason` | Only with `rejected`: `period_expired`, `excluded_goods`, `order_not_found`, `not_a_consumer_contract`, `other` |
| `note` | What the shop wrote to the customer with its decision, accepted or rejected, or `null` |
| `settlement` | Only once accepted. `order_cancelled`: the order was not on its way and was cancelled. `return`: the goods are to be sent back. `manual`: the shop settles it another way and will write |
| `return` | The return that was opened for the goods (`returnNumber`, `status` as in section 12), or `null` |
| `returnDueOn` | The day by which the goods are to be sent back: 14 days from the declaration. `null` unless `settlement` is `return` |
| `refundDueOn` | Once accepted: the day by which the money goes back, 14 days from the declaration. The shop may wait until the goods are back or their dispatch is shown. `null` otherwise |
| `completedAt` | When it was settled, or `null` |

Dates without a time are days of the shop's calendar. The page shows what was declared, when it arrived, and the status in words; it is not indexed and sends no referrer.

**Possible Errors:** `404 WITHDRAWAL_TOKEN_INVALID` (the link is not genuine), `403 LINK_EXPIRED` (since 2026-12-31: the link is genuine, the declaration was received more than 180 days ago), `400 VALIDATION_FAILED`, `429 RATE_LIMITED`.

### `GET /v1/store/orders/{orderNumber}/withdrawals`

Added on 2026-12-26.

**Authentication:** customer session; the order must be the customer's own (`404 ORDER_NOT_FOUND` otherwise).

**Success Response (200):**

```json
{
  "period": { "deliveredOn": "2026-12-20", "endsOn": "2027-01-04", "running": true },
  "items": [ { "…as withdrawal above…": "" } ]
}
```

| Field | Meaning |
| ----- | ------- |
| `period.deliveredOn` | The day the order was delivered, or `null` before delivery |
| `period.endsOn` | The last day of the 14 days from delivery; moved to the next working day when it falls on a Saturday or Sunday. `null` before delivery: the period has not begun |
| `period.running` | `true` until the end of `endsOn`, and before delivery; `false` afterwards and for a cancelled order |
| `items` | The declarations of this order, newest first, each as `GET /v1/store/withdrawals/status` shows it |

`period` is a help for the page (show "You can withdraw from this contract until …"). **A declaration can be sent in any case**, also after `endsOn`: the shop decides whether it holds. Show the button while the order is not cancelled and has no declaration that is `received` or `accepted`.

### `POST /v1/store/orders/{orderNumber}/withdrawals`

Added on 2026-12-26.

**Purpose:** The same declaration as the public form, with the name and the email address of the order, so nothing has to be typed.

**Authentication:** customer session. 5 calls per minute.

**Request Body:**

```json
{ "confirm": true, "items": "1 x Basmati Rice 5 kg", "locale": "de" }
```

| Field | Type | Validation |
| ----- | ---- | ---------- |
| `confirm` | boolean | required, must be `true`: the customer pressed the button that confirms the withdrawal ("Withdraw from contract now" / "Vertrag jetzt widerrufen") |
| `items` | string | optional, ≤2000: which goods, in the customer's words. Left out: the whole order |
| `locale` | string | optional, `en` or `de` |

**Success Response:** `201 { "received": true, "receivedAt": "…", "period": { … }, "items": [ … ] }`, the list of the `GET` with the new declaration first. The confirmation of receipt goes to the address of the order at once. Sent again within ten minutes with the same content, nothing is stored or emailed twice.

**Possible Errors:** `400 VALIDATION_FAILED` (`confirm` not `true`), `404 ORDER_NOT_FOUND`, `429 RATE_LIMITED`.

## 32. Billing address

Since 2026-12-25 an order has a shipping address and a billing address. Both checkouts take `billingAddress` beside the shipping address (`addressId` of `POST /v1/store/checkout`, `address` of `POST /v1/store/guest/checkout`):

| `billingAddress` | Means |
| --- | --- |
| left out, or `null` | "Billing address is the same as shipping address" is ticked, which is the default: the invoice goes to the shipping address |
| an object | The invoice goes to this address |

```json
{
  "firstName": "Bina", "lastName": "Payer", "company": "Payer & Töchter",
  "street": "Rechnungsweg", "houseNumber": "7", "additionalLine": "c/o Buchhaltung",
  "postalCode": "80331", "city": "München", "countryCode": "DE"
}
```

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `firstName`, `lastName` | string | yes | 1–80 after trimming |
| `company` | string \| null | no | ≤120 |
| `street` | string | yes | 1–120 |
| `houseNumber` | string | yes | 1–20 |
| `additionalLine` | string \| null | no | ≤120 |
| `postalCode` | string | yes | Five digits |
| `city` | string | yes | 1–80 |
| `countryCode` | string | no | `DE`, the default; no other country |

- `phone`, `label`, `isDefault` and any other field answer `400 VALIDATION_FAILED`; `error.details[]` names the field (`billingAddress.postalCode`).
- The address is kept with the order and nowhere else: not in the address book, not for the next order.
- A billing address that equals the shipping address in every field is not kept apart: the order answers `billingSameAsDelivery: true`.
- Every answer with an order carries `billingAddress` (always an address) and `billingSameAsDelivery` (section 9.2). The invoice is made out to the billing address and names the shipping address beside it (section 11).

The rules and what the website builds: [billing-address.md](../features/billing-address.md), sections 1 and 5.

---

## 33. Cookie consent

Added on 2026-12-26. The banner asks about four kinds of cookies; the API says which and in which words, and keeps every decision. The rules and what the website builds: [cookie-consent.md](../features/cookie-consent.md), sections 1 and 4.

### `GET /v1/store/cookie-consent`

Public. Optional query `consentId` (the id kept in the browser).

```json
{
  "enabled": true,
  "version": 1,
  "renewAfterDays": 180,
  "categories": [
    { "id": "required", "required": true, "title": { "en": "Required", "de": "Erforderlich" }, "description": { "en": "…", "de": "…" } },
    { "id": "personalization", "required": false, "title": { "en": "Personalization", "de": "Personalisierung" }, "description": { "en": "…", "de": "…" } },
    { "id": "marketing", "required": false, "title": { "en": "Marketing", "de": "Marketing" }, "description": { "en": "…", "de": "…" } },
    { "id": "analytics", "required": false, "title": { "en": "Analytics", "de": "Statistik" }, "description": { "en": "…", "de": "…" } }
  ],
  "consent": null
}
```

| Field | Type | Description |
| --- | --- | --- |
| `enabled` | boolean | `false`: show no banner and use required cookies only |
| `version` | number | A choice kept in the browser for another version is asked again |
| `renewAfterDays` | number | How long a choice lasts |
| `categories[]` | array | What to show, in order. `required: true` is shown as on, without a switch. A kind the shop does not use is not in the list. A text without `de` is shown in English |
| `consent` | object \| null | With `consentId`: the newest decision under it (the shape below), `valid: false` when it must be asked again; `null` when none is known |

### `POST /v1/store/cookie-consent`

Public, 20 calls a minute per IP address. Send it for every button of the banner and of the preferences.

```json
{ "consentId": "0b7c1c0e-6f5a-4f0e-9d58-1f6d0f0f4a11", "action": "custom", "choices": { "analytics": true }, "source": "preferences", "locale": "de" }
```

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `action` | string | yes | `accept_all` (every kind the shop offers), `decline_all` (none; required cookies stay), `custom` ("Save my choice") |
| `choices` | object | no | Read for `custom` only: `personalization`, `marketing`, `analytics` as booleans. A kind that is left out is refused. Any other key is `400` |
| `consentId` | UUID | no | Left out the first time; afterwards the id of the first answer |
| `source` | string | no | `banner` (default) or `preferences` |
| `locale` | string | no | `en` or `de`; default: the `Accept-Language` header |

`200`:

```json
{
  "consent": {
    "consentId": "0b7c1c0e-6f5a-4f0e-9d58-1f6d0f0f4a11",
    "version": 1,
    "action": "custom",
    "choices": { "required": true, "personalization": false, "marketing": false, "analytics": true },
    "decidedAt": "2026-12-26T10:15:00.000Z",
    "expiresAt": "2027-06-24T10:15:00.000Z",
    "valid": true
  }
}
```

Keep the answer in the browser and apply `choices` at once. **Errors:** `400 VALIDATION_FAILED`; `409 COOKIE_CONSENT_DISABLED` while the banner is switched off.

## 34. Recording the cart of a visitor

Added on 2026-12-26, for the Shopping Carts module of the panel ([shopping-carts.md](../features/shopping-carts.md), sections 1 and 6). The cart of a signed-in customer is recorded by the cart routes themselves: nothing to do. The cart of a visitor is recorded only when the website sends it **and** the visitor allows `analytics`.

### `POST /v1/store/cart/track`

Public, 60 calls a minute per IP address. Send the whole cart after every change, about a second after the last one.

```json
{
  "cartKey": "5e0c2a0e-4b6b-4c53-9b0a-7d2f6a1c9e10",
  "consentId": "0b7c1c0e-6f5a-4f0e-9d58-1f6d0f0f4a11",
  "items": [ { "variantId": "66f7…", "quantity": 2 } ]
}
```

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `cartKey` | UUID | yes | Made once by the browser (`crypto.randomUUID()`), kept with the cart, dropped after an order or a sign-in |
| `consentId` | UUID | yes | The id of the cookie choice (section 33) |
| `items` | array | yes | The whole cart: 0 to 100 lines of `{ variantId, quantity }` (quantity 1 to 10,000), no pack size twice. Empty when the cart was emptied |

`200 { "tracked": true }`, or `{ "tracked": false }` when nothing was recorded: the choice under `consentId` does not allow analytics (or is old, or unknown), or the module is switched off. Ignore the answer; never let this call hold up the cart. Since 2026-12-31 a call whose choice does not allow analytics also **deletes the open record** kept under `cartKey`: when a visitor takes the yes to analytics back, call this once more with the same `cartKey` and `consentId` before forgetting the key (section 39).

**Since 2026-12-27: the visit.** The kind of device, system and browser is read from the request (nothing to send), the language from `?locale=` or `Accept-Language`. The call takes one more optional field:

```json
{
  "cartKey": "5e0c2a0e-4b6b-4c53-9b0a-7d2f6a1c9e10",
  "consentId": "0b7c1c0e-6f5a-4f0e-9d58-1f6d0f0f4a11",
  "items": [ { "variantId": "66f7…", "quantity": 2 } ],
  "visit": { "referrer": "https://www.google.de/", "utmSource": "newsletter", "utmMedium": "email", "utmCampaign": "diwali-2026", "step": "checkout" }
}
```

| Field of `visit` | Type | Required | Validation |
| --- | --- | --- | --- |
| `referrer` | string | no | The page the visitor came to the shop from, as `document.referrer` named it on the first page of the visit; its origin is enough. An empty text when there was none. Left out: the source stays unknown. Cut at 300 characters; only its kind is kept |
| `utmSource`, `utmMedium`, `utmCampaign` | string | no | The `utm_…` tags of the address the visit began with. Cut at 200 characters and cleaned |
| `step` | string | no | Only `checkout`: the checkout page was opened. Send the unchanged cart with it |

### `POST /v1/store/cart/visit`

Since 2026-12-27, for a **signed-in customer**, 30 calls a minute. Send it once after the first product went into the cart, and with `step` when the checkout page is opened.

```json
{ "referrer": "https://www.google.de/", "utmSource": "newsletter", "utmMedium": "email", "utmCampaign": "diwali-2026", "step": "checkout", "consentId": "0b7c1c0e-6f5a-4f0e-9d58-1f6d0f0f4a11" }
```

The fields of `visit` above, all optional, and `consentId` (UUID, optional): where the visit came from is kept **only** when the cookie choice under it allows analytics; the step is noted either way. Each is kept once: the first counts. `200 { "recorded": true }`, or `{ "recorded": false }` when the customer has no recorded cart or the module is off. `401` without a sign-in, `400 VALIDATION_FAILED` for another `step`. Ignore the answer.

**Remembering the visit needs the yes to analytics.** Keep the referrer and the tags of the first page (in session storage) only while the cookie choice allows `analytics`, and send them only then.

### `cartKey` on two existing calls

- `POST /v1/store/cart/merge` (section 8) takes `cartKey?`: at a sign-in, the record of the visitor's cart becomes the customer's.
- `POST /v1/store/guest/checkout` (section 20) takes `cartKey?`: the record follows the cart to its order.
- `POST /v1/store/cart/preview` (section 8) takes `cartKey?` since 2026-12-27: the discount code that was tried and a sold-out pack size are noted on the visitor's record, when there is one. Send it only while the visitor allows analytics.

All are optional and change nothing else about the calls.

## 35. Reminder emails of abandoned carts

Added on 2026-12-27 ([shopping-carts.md](../features/shopping-carts.md), section 8, has the long version). The shop can remind a customer by email of a cart that was left behind. The email is marketing: it goes only to somebody whose yes to marketing emails is in force. Since 2026-12-28 every such yes allows a reminder, so the website has two things to do: the page of the link and the words of the box.

### `GET /v1/store/cart-recovery/{token}`

Public, 20 calls a minute per IP address. Called by the page **`/cart/recover?token=…`**, which the button "Back to my cart" of a reminder email opens. Pass the token on as it is.

```json
{
  "recovery": {
    "status": "ready",
    "customerType": "guest",
    "signInRequired": false,
    "items": [ { "productId": "66f6…", "variantId": "66f7…", "quantity": 2 } ]
  }
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `status` | `ready` \| `ordered` \| `empty` | `ordered`: the cart was paid for meanwhile. `empty`: nothing is left in it |
| `customerType` | `registered` \| `guest` | Whose cart it is |
| `signInRequired` | boolean | `true` for the cart of an account that is `ready`: it is in the account and shows after signing in |
| `items` | array | Only for the cart of a guest that is `ready`: `{ productId, variantId, quantity }` to put into the cart of the browser. Always empty for an account |

What the page does:

| Answer | Page |
| --- | --- |
| `ready`, `signInRequired: true` | When signed in: open the cart. Else: the sign-in, then the cart |
| `ready`, a guest | Put `items` into the cart of the browser, then open the cart. When the browser cart already holds something, add only the pack sizes it does not hold; never lower a quantity. Prices and availability come from `POST /v1/store/cart/preview` as always |
| `ordered` | "You have already ordered this cart", with a link to the shop |
| `empty` | The empty cart |
| `404 CART_RECOVERY_LINK_INVALID` | "This link is not valid any more", with a link to the shop. The link works for 30 days |

The answer names no person and no address. Do not keep the token after the page, and do not send it to analytics.

### The words of the box

- Show `marketingConsent.label` and `marketingConsent.text` of `GET /v1/store/settings` wherever the box for marketing emails stands (sign-up, cart or checkout, footer, account). Since 2027-01-02 it is version 4, the owner's words. Never type the words into the website.
- **No renewed yes any more.** From 2026-12-27 to 2026-12-28 a customer who had agreed to older words got no reminder until they ticked a box beside the new ones (`marketingCoversCartReminders: false`). Since 2026-12-28 every yes in force allows a reminder: `marketingCoversCartReminders` equals `marketingOptIn`, and that box is not shown. `marketingWordingVersion` of `PATCH /v1/store/me/communication` still exists and needs not be sent.
- Unsubscribing stays as it is (`POST /v1/unsubscribe/{token}`): the link of a reminder is the one of every marketing email, and it stops the reminders at once.

## 36. AI chatbot

Added on 2026-12-28 ([chatbot.md](../features/chatbot.md) has the long version, with the rules and what the window shows). A chat window in which an AI assistant answers questions about products, delivery, payment, returns, the account and, for a signed-in customer, their own orders and coins. The API asks the language model; the website only calls the five routes below. Show the chat button only while `chatbot.enabled` of `GET /v1/store/settings` is `true`.

All five routes are public. A signed-in customer is recognised as everywhere (session cookie or bearer token); a missing or expired session is no error, the chat is then a visitor's. The key of a conversation travels in the body, never in an address.

### `GET /v1/store/chat`

Read when the window is opened. 60 calls a minute per IP address.

| Field | Location | Type | Required | Description |
| ----- | -------- | ---- | -------- | ----------- |
| `locale` | query | `en` \| `de` | no | Language of the texts. Defaults to `Accept-Language`, then `en`. |

```json
{
  "chat": {
    "enabled": true,
    "name": "Radhe AI",
    "welcome": "Hello! I am the AI assistant of Radhe. Ask me about products, delivery, payment or your order.",
    "notice": "You are chatting with an AI assistant. Its answers can be wrong: the product page and your order confirmation are what counts. Please do not type passwords, payment details or health data. Messages are processed for us by Amazon Web Services in the EU and kept for up to 30 days.",
    "suggestions": ["How much does delivery cost?", "Which payment methods do you accept?", "Where is my order?", "How can I return a product?"],
    "limits": { "messageLength": 500, "messagesPerConversation": 30 },
    "support": { "name": "Radhe Foods", "email": "info@radhefoods.de", "phone": "+49 155 12345678", "openingDays": "Monday to Friday", "openingHours": "9:00 to 17:00" }
  }
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `enabled` | boolean | `false`: the answer is `{ "chat": { "enabled": false } }` and nothing else. Hide the chat |
| `name` | string | The name of the assistant, for the header of the window. Show the word "AI" beside it |
| `welcome` | string | The first message of the assistant, shown before the customer wrote anything. It is not part of the conversation |
| `notice` | string | That an AI answers and what happens to the messages. Fixed text of the API, in small print. The customer must be able to read it in the chat window at any time: since 2027-01-01 the shop shows it from the menu of the chat, "AI and privacy" (before: under the welcome message) |
| `suggestions` | string[] | Up to 6 questions, as buttons that send their text |
| `limits.messageLength` | int | The most characters of one message: limit the input field |
| `limits.messagesPerConversation` | int | Messages of the customer in one conversation |
| `support` | object | How to reach a person: `name`, and `email`, `phone`, `openingDays`, `openingHours`, each `null` when the shop does not state it |

### `POST /v1/store/chat/messages`

Sends a message and answers with the reply. 10 calls a minute per IP address. The answer comes in one piece, usually within 1 to 4 seconds and after 30 seconds at the latest: show a typing indicator meanwhile.

| Field | Type | Required | Description |
| ----- | ---- | -------- | ----------- |
| `message` | string | yes | What the customer wrote, 1 to `limits.messageLength` characters |
| `conversation` | string | no | The key of the conversation. Left out for the first message |
| `locale` | `en` \| `de` | no | The language of the page. The reply is in the language the customer writes in; this is used while a message shows neither. Defaults to `Accept-Language` |

**Success Response (200):**

```json
{
  "conversation": { "key": "q1Zr8mQ0c3VnT5yKx2aLw9bD4eF6gH7iJ0kLmN1oPqR", "messagesLeft": 29, "ended": false, "locale": "en" },
  "message": { "id": "Hk3v9QmXa2Lp", "role": "customer", "text": "Do you have basmati rice?", "at": "2026-12-28T10:15:00.000Z" },
  "reply": {
    "id": "b7TqY1nWc0Rd",
    "role": "assistant",
    "kind": "answer",
    "text": "Yes: Basmati Rice by Daawat costs €4.99 for 1 kg. The 5 kg pack is sold out at the moment.",
    "products": [
      {
        "productId": "6950f0a1b2c3d4e5f6a7b8c9",
        "variantId": "6950f0a1b2c3d4e5f6a7b8ca",
        "slug": "daawat-basmati-rice-1-kg",
        "name": "Basmati Rice",
        "displayName": "Daawat Basmati Rice 1 kg",
        "brand": "Daawat",
        "packSize": { "value": 1, "unit": "kg", "label": "1 kg" },
        "pricing": { "currency": "EUR", "price": 499, "regularPrice": 499, "onSale": false, "discountPercent": 0 },
        "canOrder": true,
        "image": null
      }
    ],
    "support": null,
    "helpful": null,
    "at": "2026-12-28T10:15:02.000Z"
  }
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `conversation.key` | string | Keep it in **session storage** and send it as `conversation` with every later message, and with `history`, `end` and `feedback` |
| `conversation.messagesLeft` | int | Messages the customer can still send in this conversation |
| `conversation.ended` | boolean | `true`: the conversation is full. Send the next message without `conversation`: it starts a new one |
| `conversation.locale` | `en` \| `de` | The language of the reply |
| `message` | object | The customer's message as it was kept (trimmed). `id` is `null` when nothing was kept (a full conversation) |
| `reply.id` | string or `null` | The id for `feedback`. `null`: the reply was not kept and cannot be rated |
| `reply.kind` | `answer` \| `fallback` | `fallback`: the assistant could not answer; the text points to customer support |
| `reply.text` | string | Plain text with line breaks, at most 2000 characters. Show it as text, never as HTML, and make the links in it clickable. A link leads to the shop or to the tracking page of a carrier |
| `reply.products[]` | array | Up to 4 products the reply speaks of, as cards. `slug`: the address of the product page in the language of the reply. `pricing`: cents with VAT; `regularPrice` struck through when `onSale`. `canOrder: false`: sold out. `image`: the picture as every product list gives it, or `null`. Use `variantId` for the cart |
| `reply.support` | object or `null` | Set when the reply points to customer support: the same shape as `chat.support`. Show the contact details under the reply |
| `reply.helpful` | boolean or `null` | The rating of the customer; `null` on a new reply |

**Errors:**

| Status | Code | When |
| --- | --- | --- |
| 409 | `CHATBOT_DISABLED` | The assistant is off. Hide the chat |
| 400 | `CHAT_MESSAGE_TOO_LONG` | Longer than `details.max` characters |
| 400 | `VALIDATION_FAILED` | An empty message, or a key that is not 32 to 128 characters of `A-Z a-z 0-9 _ -` |
| 404 | `CHAT_CONVERSATION_NOT_FOUND` | The conversation was deleted, its time is up, or it belongs to an account that is not signed in. Forget the key and send the message again without it |
| 429 | | More than 10 messages a minute from one address: "One moment, please" |

A conversation that was begun while signed in belongs to that account: after signing out, its key answers `404`. A conversation a visitor began stays theirs after signing in and becomes the account's with the next message.

### `POST /v1/store/chat/history`

For a page that was loaded again within the session. Body `{ "conversation": "<key>" }`. 30 calls a minute.

```json
{
  "conversation": {
    "messagesLeft": 28,
    "ended": false,
    "locale": "en",
    "messages": [
      { "id": "Hk3v9QmXa2Lp", "role": "customer", "text": "Do you have basmati rice?", "at": "2026-12-28T10:15:00.000Z" },
      { "id": "b7TqY1nWc0Rd", "role": "assistant", "kind": "answer", "text": "Yes: Basmati Rice by Daawat costs €4.99 for 1 kg.", "products": [], "support": null, "helpful": true, "at": "2026-12-28T10:15:02.000Z" }
    ]
  }
}
```

A message of the assistant has the fields of `reply` above. `404 CHAT_CONVERSATION_NOT_FOUND`: forget the key and show an empty chat.

### `POST /v1/store/chat/end`

"Delete chat": body `{ "conversation": "<key>" }`, answers `204`. The conversation and everything said in it is deleted at once. Forget the key. `404 CHAT_CONVERSATION_NOT_FOUND` when it is gone already. 20 calls a minute.

### `POST /v1/store/chat/feedback`

Thumb up or down under a reply: body `{ "conversation": "<key>", "messageId": "b7TqY1nWc0Rd", "helpful": false }`, answers `204`. Sent again, the last word counts. `404 CHAT_MESSAGE_NOT_FOUND` for an id that is not a reply of the conversation. 30 calls a minute.

### What the website builds

1. A floating chat button in the bottom right corner on every page, only while `chatbot.enabled`.
2. The window: header with `name`, `welcome` as the first bubble, the `suggestions` as buttons, the input with a counter towards `limits.messageLength`, a typing indicator while a message is on its way. Since 2027-01-01 the shop shows `notice` from the menu of the chat, as the entry "AI and privacy" (before: under the welcome message), and no badge "AI" beside the name: the default name is "Radhe AI", and the welcome message says that an AI answers.
3. Product cards under a reply (picture, name, pack size, price, "Sold out"), each a link to the product page.
4. The contact details of `reply.support` under a reply that has them, and a link "Contact customer support" in the window at all times, also when the API cannot be reached.
5. Thumbs under every reply with an `id`; "Delete chat"; the conversation restored with `history` after a page load; "This chat is full, your next message starts a new one" at `ended: true`.
6. English and German through the i18n of the website, light and dark mode, and the full screen on a phone.

The key in session storage is needed for the chat to work, like the cart: it is set only when the customer sends a message.

---

## 37. Checkout on Stripe's page

Added on 2026-12-28 ([stripe-checkout.md](../features/stripe-checkout.md) has the long version, with the rules and what Stripe cannot do). The checkout without a checkout page of the shop: the customer goes from the cart straight to Stripe, gives email, name, delivery and billing address there (a phone number if they like), pays under the notice of the legal texts, and comes back to a confirmation page. **The order is made after the payment.** The checkout of section 9 and section 20 (`POST /v1/store/checkout`, `POST /v1/store/guest/checkout`) is unchanged and works beside it.

What stays in the cart, because Stripe's page cannot do it: the discount code of the shop (`PUT /v1/store/checkout/discount`, or `discountCode` in the preview of a visitor), the coins (`PUT /v1/store/checkout/rewards`), the note. The address and the phone number are **not** asked for by the website any more.

**Since 2026-12-29, all on Stripe's page and all done by the API:**

- **No box of the terms.** Above the pay button stands the notice "By placing your order, you agree to our Terms and Conditions and acknowledge our Privacy Policy and Right of Withdrawal." (until 2026-12-31: "… and Cancellation Policy."; the right of withdrawal is not the cancellation of an order) / „Mit Ihrer Bestellung stimmen Sie unseren Allgemeinen Geschäftsbedingungen zu und nehmen unsere Datenschutzerklärung sowie unsere Widerrufsbelehrung zur Kenntnis.“, with links to `<shop>/<language>/legal/terms`, `/privacy` and `/withdrawal`: these three pages must exist in both languages. The order records the versions of the legal texts as before (`acceptedTerms`, section 9.2).
- **The phone number is optional.** A field "Phone number" / "Telefonnummer" that may stay empty; an order can have no phone number.
- **Marketing emails are asked about on Stripe's page**, with an optional list "Marketing emails" / "Marketing-E-Mails" that starts without an answer. Its first entry is the consent sentence of `marketingConsent.text`; the second is "No, thank you" / "Nein, danke". A customer who chooses the first is subscribed when the order is paid (section 29). The cart needs no box for it. The list is left off the page when the start call sends `marketingOptIn: true`, and for an account that gets marketing emails already.
- **What stays Stripe's own:** the address form (one field for the name, one line for street and house number, postal code and city, country, and Stripe's own box "Billing address is the same as shipping address"), which ways of paying stand as buttons at the top, and the order of the others. The API cannot arrange them.

### `POST /v1/store/checkout/sessions`

For a signed-in customer; the cart is the one on the server, with its code and its coins. 20 calls a minute.

| Field | Location | Type | Required | Description |
| ----- | -------- | ---- | -------- | ----------- |
| `Idempotency-Key` | header | 8 to 64 of `[A-Za-z0-9_-]`, a UUID | yes | One attempt to order. Make it when the customer clicks, keep it for a retry of the same click. The same key answers the same page while it is open. |
| `expectedTotal` | body | integer (cents) | yes | `totals.total` of the cart the customer saw. |
| `language` | body | `en` \| `de` | no | The language of the website: Stripe's page, the order and its emails follow it. Default: the language of the account. |
| `note` | body | string, up to 500 | no | A note for Radhe Foods. |
| `marketingOptIn` | body | boolean | no | `true`: the customer ticked a box of the website for marketing emails in the cart (never ticked for them), and Stripe's page does not ask again. Left out or `false`: Stripe's page asks with its list (above), while the consent sentence fits an entry of that list. **Since 2027-01-02 it does not fit** (version 4 has 108 and 127 characters, an entry takes 100), and Stripe's page has no such question. A website without such a box leaves the field out. |

`201` when a page was made, `200` when the same key came again:

```json
{
  "created": true,
  "checkout": {
    "checkoutId": "6790a1b2c3d4e5f6a7b8c9d0",
    "token": "p3q…",
    "status": "open",
    "url": "https://checkout.stripe.com/c/pay/cs_live_…",
    "expiresAt": "2026-12-28T15:30:00.000Z",
    "codeField": true,
    "order": null,
    "failure": null
  }
}
```

Send the browser to `url` (`window.location.assign`). `codeField` says whether Stripe's page has a field for a discount code: it has one only when the cart has no code and no coins, and only codes without special rules are accepted there, so the field of the cart stays the place for a code.

**Errors**, all before Stripe is asked, the same as the checkout of section 9: `400 IDEMPOTENCY_KEY_REQUIRED`, `409 CART_EMPTY`, `409 ORDER_ITEMS_NOT_ORDERABLE` (`details.lines[]`), `409 ORDER_TOTAL_CHANGED` (`details { expectedTotal, total, totals }`: show the new bill and let the customer click again), `409 ORDER_TOTAL_TOO_LOW`, `409 DISCOUNT_NOT_APPLICABLE`, `409 REWARDS_NOT_APPLICABLE`, `403 CUSTOMER_BLOCKED`, `409 LEGAL_DOCUMENTS_MISSING`, `409 COMPANY_DETAILS_MISSING`, `503 PAYMENTS_NOT_CONFIGURED`, `502 PAYMENT_PROVIDER_ERROR`.

### `POST /v1/store/guest/checkout/sessions`

For a visitor; public. 10 calls a minute. The fields above, and:

| Field | Location | Type | Required | Description |
| ----- | -------- | ---- | -------- | ----------- |
| `items` | body | 1 to 100 of `{ variantId, quantity }` | yes | The cart of the browser, as in `POST /v1/store/cart/preview`. |
| `cartKey` | body | UUID | no | The key of `POST /v1/store/cart/track` (section 34), when the visitor allowed analytics. |
| `discountCode` | body | string | no | The code of the cart, as in the preview. |
| `email`, `discountEmailToken` | body | email, string | no | Only with a code for some email addresses (section 9.6): the address and its proof. Stripe's page then starts with the address and does not let it be changed. |
| `language` | body | `en` \| `de` | no | Default: `Accept-Language`, then `en`. |

The answer and the errors are the same. No email and no address are sent: the visitor types them at Stripe. A visitor whose email belongs to an account gets the order kept under that account; it is still opened with its token.

### `GET /v1/store/checkout/sessions/{checkoutId}?token=…`

Public, with or without a session; 60 calls a minute. How the checkout stands. `checkoutId` and `token` are in the answer of the start call and in the address Stripe sends the customer back to. When the news of the payment has not arrived yet, the API asks Stripe, so the answer is right the moment the customer is back.

```json
{
  "checkout": {
    "checkoutId": "6790a1b2c3d4e5f6a7b8c9d0",
    "token": "p3q…",
    "status": "completed",
    "url": null,
    "expiresAt": "2026-12-28T15:30:00.000Z",
    "codeField": true,
    "order": {
      "orderNumber": "RF-1203",
      "isGuest": true,
      "token": "9fK…",
      "url": "https://www.radhefoods.de/guest/orders/RF-1203?token=9fK…"
    },
    "failure": null
  }
}
```

| `status` | Meaning | What the page shows |
| -------- | ------- | ------------------- |
| `open` | Not paid; `url` is the page at Stripe | "Your order is not paid yet", with a button to `url` and a link to the cart |
| `processing` | Paid; the order is being made | "One moment, we are confirming your order"; ask again |
| `completed` | The order exists and is paid: `order.orderNumber`, `order.isGuest`, `order.token` (guest orders only) | The confirmation. The order itself: `GET /v1/store/orders/{orderNumber}` for an account order, `GET /v1/store/guest/orders/{orderNumber}?token=…` for a guest order |
| `failed` | The shop could not accept the order; **nothing was charged** and the customer got an email. `failure.reason` | The sentence of the reason and a button to the cart |
| `expired`, `replaced` | The page closed unpaid, or a newer checkout took its place | Go to the cart |

`failure.reason` is one of `discount_unavailable`, `rewards_unavailable`, `sold_out`, `customer_blocked`, `address_unusable`, `email_mismatch`, `amount_mismatch`, `no_payment`, `payment_failed` (and `terms_not_accepted` on a checkout of before 2026-12-29 only; it is not given any more). `404 CHECKOUT_NOT_FOUND` for an unknown checkout or a wrong token.

### Where Stripe sends the customer

The API fixes both addresses; the website builds the two pages.

| Address | When |
| ------- | ---- |
| `<shop>/<language>/checkout/complete?checkout=<checkoutId>&token=<token>` | After the payment. The page asks the status route: every second for the first ten seconds while `processing` or `open`, then every three seconds, for a minute at most; then "We are still confirming your payment; you get an email as soon as it is done" |
| `<shop>/<language>/cart?checkout=cancelled` | The customer turned back on Stripe's page. The cart is as it was; show "You have not been charged" once |

`<language>` is the `language` of the start call (`en` or `de`). The cart of a signed-in customer is emptied by the API when the order is paid; the cart of the browser is emptied by the confirmation page once `status` is `completed`.

### What the website builds

1. The cart gets what the checkout page had and Stripe cannot do: the discount code field, the coins, the note, the summary with delivery and total. No box for marketing emails: Stripe's page asks (since 2026-12-29; a real tick box is possible only here, with `marketingOptIn: true`, and is the owner's choice). And two ways on: for a visitor "Sign in" and "Continue as guest"; signed in, one button.
2. The button starts the checkout (the two routes above) and sends the browser to `url`. Its label is not the legally binding one: the order is placed on Stripe's page.
3. The page `/<language>/checkout/complete` and the notice on the cart, as above.
4. The checkout page of the shop, its address form and its consent box go. "Pay now" on an order that waits (section 10) stays: orders made by the old checkout can still wait for their payment.
5. **Do not go live with it before the owner says so:** the legal adviser confirms the pay button of Stripe's page first.

## 38. Checkout on the page of the shop

Added on 2026-12-30 ([checkout-on-the-shop.md](../features/checkout-on-the-shop.md) has the long version). One checkout page on the website and **no page at Stripe**: the form is the shop's own (email, delivery address field by field, billing address, phone number), the bill and the delivery stand beside it, and the customer pays in payment fields and wallet buttons that Stripe.js draws inside the page (Stripe Elements with a Checkout Session). It is the checkout of section 37 with another front: **the order is made after the payment**, and the status route, the page `/checkout/complete`, the statuses and the reasons of section 37 hold unchanged.

### Starting: `ui: "elements"`

`POST /v1/store/checkout/sessions` and `POST /v1/store/guest/checkout/sessions` of section 37, with one body field more:

| Field | Location | Type | Required | Description |
| ----- | -------- | ---- | -------- | ----------- |
| `ui` | body | `hosted` \| `elements` | no | `elements`: the checkout happens on the page of the shop. Left out or `hosted`: Stripe's page, as in section 37. |

`note` and `marketingOptIn` can be left out here and sent with the form. The answer, `201` for a new session and `200` when the same key came again:

```json
{
  "created": true,
  "checkout": {
    "checkoutId": "6790a1b2c3d4e5f6a7b8c9d0",
    "token": "p3q…",
    "ui": "elements",
    "status": "open",
    "url": null,
    "clientSecret": "cs_live_…_secret_…",
    "publishableKey": "pk_live_…",
    "expiresAt": "2026-12-30T15:30:00.000Z",
    "codeField": false,
    "order": null,
    "failure": null
  }
}
```

| Field | Meaning |
| ----- | ------- |
| `ui` | `elements` here; `hosted` for a checkout of section 37 (whose answer has `clientSecret: null` and `publishableKey: null` since 2026-12-30) |
| `clientSecret` | What Stripe.js opens the session with. In every answer about the checkout while it is `open`; `null` afterwards |
| `publishableKey` | The publishable key of the Stripe account of the server; `null` when the server does not have it (then the website uses the key of its own configuration) |
| `url` | Always `null`: there is no page at Stripe |
| `codeField` | Always `false`: a code is typed into the field of the shop (section 9.6), and every code works |

- **The same `Idempotency-Key` answers the same session** while it is open: a page that is loaded again goes on with the same `clientSecret`.
- **A cart that changed is a new checkout**: after a code or coins were applied or taken off, or a quantity changed, send the start call again with a new key and the new `expectedTotal`, open Stripe's fields again with the new `clientSecret`, and send the form again. The session of before is closed by the API (`replaced`).
- The errors are those of section 37.

### `PUT /v1/store/checkout/sessions/{checkoutId}/form?token=…`

Public, with or without a session; 60 calls a minute. The form of the page, whole, whenever it changed and once more before the payment is confirmed. The order is made of what was sent last.

| Field | Location | Type | Required | Description |
| ----- | -------- | ---- | -------- | ----------- |
| `token` | query | string | yes | `checkout.token` |
| `email` | body | email | a visitor: yes | Where the order emails go. Not looked at for a signed-in customer, and for a visitor who confirmed an address for a discount code (the start call had it). |
| `address` | body | object | yes | The delivery address, with the rules of a saved address (section 3): `firstName`, `lastName`, `company?`, `street`, `houseNumber`, `additionalLine?`, `postalCode` (5 digits), `city`, `countryCode?` (`DE`), `phone?` (international format, `+49…`). |
| `billingAddress` | body | object \| null | no | Who the invoice is made out to, when that is not the delivery address: the fields of `address` without `phone` (section 32). Left out or `null`: the delivery address. |
| `marketingOptIn` | body | boolean | no | The box for marketing emails as it stands (section 29). Left out: as sent before. |
| `note` | body | string, up to 500 \| null | no | The note for Radhe Foods as it stands; `null` or empty takes it off. Left out: as sent before. |

`200`:

```json
{
  "checkout": { "checkoutId": "6790a1b2c3d4e5f6a7b8c9d0", "ui": "elements", "status": "open", "clientSecret": "cs_live_…_secret_…", "…": "…" },
  "stripe": {
    "email": "anna@example.com",
    "shipping": {
      "name": "Anna Maria van der Berg",
      "address": { "line1": "Am Alten Markt 12 a", "line2": "3. OG", "city": "Frankfurt am Main", "postal_code": "60313", "country": "DE" }
    },
    "billing": {
      "name": "Berta Berg",
      "address": { "line1": "Kaiserstraße 5", "line2": null, "city": "Frankfurt am Main", "postal_code": "60311", "country": "DE" }
    }
  }
}
```

**Hand `stripe.email`, `stripe.shipping` and `stripe.billing` to Stripe.js exactly as they are** (the email, the shipping address and the billing address of the session). Stripe keeps one name and one street line; the API keeps the fields and knows the form again by these values when the payment arrives, so the order has first name, last name, street and house number as they were typed. `stripe.email` is the address the order will have: for a signed-in customer the one of the account.

| Error | When |
| ----- | ---- |
| `400 VALIDATION_FAILED` | A field is not valid, or a visitor sent no `email`. `details[]` has `field` (`address.postalCode`, `email`, …) and `problems` |
| `403 CUSTOMER_BLOCKED` | The account or the email address cannot place orders |
| `409 DELIVERY_COUNTRY_NOT_SERVED` | `details { countryCode, countries }` |
| `409 CHECKOUT_NOT_OPEN` | The checkout is not open any more, or is one of Stripe's page. `details.status`: `completed` or `processing` (show `/checkout/complete`), `replaced`, `expired` or `failed` (start again), `open` (a checkout of section 37) |
| `404 CHECKOUT_NOT_FOUND` | An unknown checkout or a wrong token |

### The order of things on the page

1. Show the bill (`GET /v1/store/cart` or `POST /v1/store/cart/preview`), the form, and the delivery: one method, already chosen, with `totals.deliveryFee` and `delivery.estimate` of `GET /v1/store/settings`.
2. Start the checkout with `ui: "elements"`; open Stripe.js with `publishableKey` and `clientSecret`; draw the wallet buttons at the top and the payment fields.
3. Send the form when it changed; hand `stripe` of the answer to Stripe.js.
4. On the click of the button of the shop ("Zahlungspflichtig bestellen" / "Order with obligation to pay"): send the form once more, hand `stripe` over, check that the total Stripe.js reports is `totals.total`, and confirm the payment with Stripe.js.
5. Confirmed: show `/<language>/checkout/complete?checkout=<checkoutId>&token=<token>` (section 37). PayPal, Klarna and the bank's own check of a card bring the customer back to that address by themselves.

### A payment with a wallet button

Apple Pay, Google Pay and Link bring their own email, name and addresses, and Stripe uses those, not the form. The order then has what the wallet said: the last word of the name as the last name, a number at the end of the street line as the house number, as in section 37. The page needs no form for such a payment. A wallet address the shop does not deliver to ends as `failed` with `address_unusable`; nothing is charged.

## 39. Legal changes of 2026-12-31

What changed for the website with the legal work of 2026-12-31. Each point is described where it belongs; this is the list.

| Change | What the website does |
| --- | --- |
| **`pricing.lowestPriorPrice` for every reduced price** (section 7; [automatic-discounts.md](../features/automatic-discounts.md) section 4). It was `null` for a sale price the admin typed; now it carries the lowest price of the 30 days before the reduction began | Wherever a price is shown as reduced, show "Niedrigster Preis der letzten 30 Tage: …" from this field, and count a percentage from it. Where it is `null`, show no crossed-out price and no percentage |
| **`consentId` on the calls that change the cart of a signed-in customer**: `PUT /v1/store/cart/items/{variantId}`, `DELETE /v1/store/cart/items/{variantId}`, `DELETE /v1/store/cart`, `POST /v1/store/cart/merge` take the query parameter `consentId` (UUID, optional) | Send the id of the cookie choice with these four calls, always, also when the visitor said no (`?consentId=…`). With it, the record of the cart follows the choice ([shopping-carts.md](../features/shopping-carts.md) section 1). Without it the cart is recorded as before, which the privacy policy no longer allows |
| **`POST /v1/store/cart/track` deletes on a no** (section 34) | When a visitor takes the yes to analytics back: call it once with the same `cartKey` and `consentId`, then forget the key |
| **The link of a guest order ends after 180 days**: every call of `/v1/store/guest/orders/{orderNumber}…` with the right token answers `403 LINK_EXPIRED` once the order is older ([customer-accounts.md](../features/customer-accounts.md)) | On `LINK_EXPIRED` say: "Dieser Link ist nicht mehr gültig. Bitte schreiben Sie uns, wenn Sie eine Auskunft zu Ihrer Bestellung brauchen." / "This link is no longer valid. Please write to us if you need information about your order.", with the address of the support |
| **The link to the status of a withdrawal ends after 180 days**: `GET /v1/store/withdrawals/status` answers `403 LINK_EXPIRED` | The same sentence, for the withdrawal |
| **The photos of a problem report have addresses that stop working** ([problem-reports.md](../features/problem-reports.md)): `images[].url` and `images[].sizes.*.url` are `<API_URL>/v1/store/issue-photos/{issueId}/{imageId}/{size}?expires=…&signature=…`, good for about an hour | Use the addresses as they come, in an `<img>`. Do not store them, and do not build them. Allow the host of the API as a source of images (`img-src` of the content security policy, the image settings of the framework). A page open for more than an hour reads the report again |
| **The order confirmation carried the legal texts as PDFs**, from 2026-12-31 to 2027-01-02. Since then it carries the invoice only ([legal-pages.md](../features/legal-pages.md#the-texts-of-an-order-as-pdfs)) | Nothing |
| **A discount code comes back** when a paid order is cancelled or refunded in full ([discount-codes.md](../features/discount-codes.md) section 1.1) | Nothing; the code simply works again |
| **Words of the emails and of the payment page**: "Right of withdrawal" in place of "Cancellation Policy" in the footer of the emails and in the legal note of Stripe's page | Use the same words for the link to the page `withdrawal` |

### `GET /v1/store/issue-photos/{issueId}/{imageId}/{size}`

**Purpose:** A photo of a problem report, by the signed address the answers about the report name. The website never builds this address.

**Authentication:** none. The address is the permission.

**Parameters:** `issueId`, `imageId` (path, ObjectId), `size` (path: `small`, `medium`, `large`), `expires` (query, milliseconds), `signature` (query).

**Answer:** `200` with the picture (`image/webp`), `Cache-Control: private, max-age=<seconds left>`.

**Possible Errors:** `403 LINK_EXPIRED` (its time is over: read the report again), `404 IMAGE_NOT_FOUND` (anything else), `400 VALIDATION_FAILED` (no `expires` or `signature`), `429 RATE_LIMITED`.


## 40. Two legal pages removed (2027-01-01)

The shop has seven legal pages. The shipping information (`shipping`; addresses `shipping` / `versand`) and the refund policy (`refund`; addresses `refund-policy` / `rueckerstattung`) were removed by the owner's decision of 2027-01-01 ([legal-pages.md](../features/legal-pages.md#the-two-pages-that-were-removed-on-2027-01-01)). No text had been published for either.

- `GET /v1/store/legal` never lists them, and `GET /v1/store/legal/{key}` answers `404 LEGAL_DOCUMENT_NOT_FOUND` for `shipping`, `versand`, `refund`, `refund-policy` and `rueckerstattung`, with or without `version`.
- The website removes its two routes (`/legal/shipping`, `/legal/refund-policy` and their German addresses) and every link to them. What they would have said is on the page on delivery and payment, in the terms and in the right of withdrawal.
- An old order may still name one of the two types in `acceptedTerms.applicable`; there is no page to link it to. Show its name without a link.

Brief: [retail-website-legal-pages-removed-2027-01-01.md](../integration/prompts/retail-website-legal-pages-removed-2027-01-01.md).

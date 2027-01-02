# AI chatbot

A chat window in which an AI assistant answers questions about products, delivery, payment, returns, the account and, for a signed-in customer, their own orders. The API asks the language model and writes every answer; the shop draws the button "Ask Radhe" in the corner of its pages, the window behind it, and what the five calls of the API answer. The shop holds no key, calls no model and writes no text of the assistant.

| | |
| --- | --- |
| **Status** | Implemented, switched off in the live API: `GET /v1/store/settings` answered `chatbot.enabled: false` and `GET /v1/store/chat` answered `{ "chat": { "enabled": false } }` on 2026-12-28 |
| **Since** | 2026-12-28; the button with its words, the head without a badge, the notice in the menu and the smaller welcome since 2026-12-31 ([decision log](../decisions/decision-log.md#the-chat-button-ask-radhe-and-the-notice-in-the-menu-2026-12-31)); the head without the round mark since 2027-01-01 ([decision log](../decisions/decision-log.md#the-chat-head-without-the-round-mark-2027-01-01)); the spark of the button in four colours, without its white disc, since 2027-01-01 ([decision log](../decisions/decision-log.md#the-spark-of-the-chat-button-in-four-colours-2027-01-01)) |
| **Pages** | No page of its own. The button stands on every page under the shop layout (`src/app/[locale]/(shop)`): the home page, the lists, the product page, the cart, the account, the guest's order page, the content and legal pages, sign-in and sign-up, and the page after the payment (`/checkout/complete`). Not on the pages behind email links (`(plain)`), and not on the style guide. Not on the checkout page either (`/en/checkout` · `/de/kasse`), which has a frame of its own without the button ([checkout](checkout.md#the-checkout-page)) |
| **Code** | `src/components/chat`, `src/features/chat`, `src/app/[locale]/(shop)/layout.tsx`, `src/features/session/session.ts` (`customerFresh`, and the key that goes with the session) |
| **API** | [AI chatbot](../api/endpoints.md#ai-chatbot) |
| **State** | `sessionStorage` `rf.chat.v1`: the key of the conversation, nothing else. The conversation on the screen and whether the window is open live in the memory of the page. The texts of the window in the TanStack Query cache under `["chat", locale]` |
| **Texts** | `chat` (sent to the browser only while the assistant is on), four sentences of `errors`. The name of the assistant, the welcome, the notice, the suggestions and every answer are the API's |
| **Tests** | `e2e/chat.spec.ts` (first run on 2026-12-31, [testing](../development/testing.md)), `mocks/chat.test.ts`, `src/features/chat/reply-text.test.ts`, `src/features/chat/conversation.test.ts`, `src/features/chat/clearance.test.ts`, `src/features/chat/problem.test.ts`, `src/components/chat/chat-messages.test.tsx`, `src/components/chat/chat-launcher.test.tsx` |
| **Backend reference** | [reference/backend/chatbot.md](../reference/backend/chatbot.md), sections 1, 2 and 4; section 36 of [reference/backend/store-api.md](../reference/backend/store-api.md) |

**Switched off until the admin switches it on.** `GET /v1/store/settings` carries `chatbot { enabled }`. While it is `false`, or the settings have no such field, or the settings could not be read, the shop draws nothing of the chat and sends none of its texts to the browser. The settings are kept for five minutes on the shop's server, so the button appears and goes within five minutes of the switch; a prerendered page follows with its next rendering.

## What the customer sees

### The button

`ChatLauncher` (`src/components/chat/chat-launcher.tsx`): a pill of 52 px height in the leaf gradient with a fine light line inside its edge, fixed in the bottom right corner (16 px from the edge on a phone, 20 px from `sm`), above the page content (`z-40`, the level of the header and the tab bar; the cookie banner and every dialog are above it; on a phone the header is one step above it since 2027-01-02, so that the open results of the search cover the button and not the other way round). It holds a spark of 30 px and, beside it, its words in bold white. Until 2026-12-31 it was a round button of 56 px with a speech bubble and no words.

**The spark** (`AiSpark` in `src/components/chat/ai-spark.tsx`, since 2027-01-01) is a star of four slim rays with a small one at its shoulder, drawn in the shop as one inline SVG. One sweep of colour runs through both from the lower left to the upper right: emerald, turquoise, blue, a little purple (the tokens `spark-*`, [design system](../design-system/README.md#spark-the-chat-button-only)). The heart of the large star is lit white, and a soft turquoise glow lies around the whole (two `drop-shadow` filters). It stands on the green of the button itself, 14 px from the left edge; the words begin 56 px from it, as they did beside the white disc of 40 px the spark had until that day, so the button is as wide as it was. The colours are light tints, each 3:1 or more against the green, because the spark is seen against the button and not against the page: it looks the same on any page behind it. The shop has one look, the light one, so there is no dark look to draw it for. It is a picture without a name (`aria-hidden`).

| | |
| --- | --- |
| Words on it | "Ask Radhe" · "Radhe fragen" (`chat.ask`) |
| Name | "Ask Radhe: open chat with the AI assistant" · "Radhe fragen: Chat mit dem KI-Assistenten öffnen" (`chat.open`). It begins with the words the button shows, so what is said aloud holds what is seen |
| State | `aria-expanded`, `aria-haspopup="dialog"`, `aria-controls` once the window is on the page (Radix `Dialog.Trigger`) |
| Under a pointer | The hand of a link, a shade brighter, a deeper shadow; pressed, it gives a little |
| While the window is open | A round button of 52 px with a cross; a press closes the window. (On a phone the window covers it) |
| While the window loads | A white spinner in the place of the spark, `aria-busy` |
| In print | Not printed |

**Clear of what stands at the foot of the page.** The button measures the page instead of assuming it (`useFootRoom` in `src/features/chat/use-foot-clearance.ts`, the rule in `src/features/chat/clearance.ts`). Whatever carries one of the marks `data-tab-bar` (the tab bar of a phone), `data-foot-bar` (the line of the cart above the tab bar, the pill of the cart page with the total and "Continue", the buying bar of a product page) or `data-cookie-banner` (the banner while it asks) and stands within the 200 px at the right edge (the button with its words and the room around it; 96 px for the round button until 2026-12-31) is stood clear of by 12 px. The measurement is repeated when a bar comes or goes, changes its size, or the window is resized, and the button moves with a short transition.

| Screen | Where the button stands |
| --- | --- |
| A wide screen | 20 px above the foot. The cookie banner stands at the left and is not in its way; on a window so narrow that the banner reaches into the 200 px (narrower than 940 px since the banner is 720 px wide, 2027-01-01), the button stands above it |
| A phone | 12 px above the tab bar; above the line of the cart or the buying bar when one shows; above the cookie banner while it asks, and down again once it is answered |
| A phone so small that the banner leaves less than 88 px above it | At the foot, under the banner (which is above it), until the banner is answered |
| Before the page is measured (the server's page) | `5.25rem` plus the safe area above the foot on a phone, 20 px from `md` |

**Nothing of the chat is loaded before the first press.** The window is a `next/dynamic` import without server rendering: its code, the calls and everything it needs arrive with the first press. Until then the page holds the button alone and makes no call under `/v1/store/chat`.

### The window

`ChatWindow` (`src/components/chat/chat-window.tsx`), a pane of the shop's glass (`glass-pop`).

| Screen | Layout |
| --- | --- |
| From `sm` (640 px) | 380 px wide and up to 600 px high, anchored 12 px above the button, 20 px from the right edge; lower than 600 px when the screen is (never nearer than 20 px to its top). The page beside it stays usable: it is not dimmed, it scrolls, and a press on it does not close the window. Where the window would lie over the cookie banner (a screen narrower than about 870 px), it ends 12 px above the banner |
| Below `sm` | The whole screen, sliding up; the page behind rests (a modal dialog). It is sized to the part of the screen that can be seen (`window.visualViewport`), so with the keyboard open the field stays above the keyboard. The field is 16 px, so iOS does not zoom |

From top to bottom:

| Part | Content |
| --- | --- |
| Head | `chat.name` as the title of the dialog ("Radhe AI" once the admin has set it), 20 px from the left edge; no badge beside it since 2026-12-31 and no round mark with a speech bubble before it since 2027-01-01. Then, on the right, the menu "Chat options" with "AI and privacy" · "KI und Datenschutz" and "Delete chat", and "Close chat" |
| The notice, only after "AI and privacy" of the menu | A band under the head, on a tint of leaf: "AI and privacy:" and `chat.notice` as the API words it (that an AI answers, that its answers can be wrong, what not to type, who processes the messages and how long they are kept), with a cross "Close the notice" · "Hinweis schließen". It stays while the conversation goes on under it, until the cross is pressed or the page is loaded anew. At most 45 % of the window's height; a longer notice scrolls |
| Body, a log (`role="log"`, `aria-live="polite"`, named "Chat messages") | `chat.welcome` as the first bubble of the assistant, in 14 px (a size under the 15 px of the answers, since 2026-12-31); then up to six `chat.suggestions` as buttons, until the customer has written; then the conversation. The newest message is scrolled into view. `chat.notice` is not part of the conversation since 2026-12-31 (the row above) |
| Foot | A message about what went wrong, when something did; the field "Your message" with the round send button; the link "Contact customer support" · "Kundenservice kontaktieren", always there; the counter near the limit |

The field is a text area of one line that grows to about five. **Enter sends, Shift and Enter break the line**; Enter does not send while an input method composes a word. It takes no more than `chat.limits.messageLength` characters (`maxLength`); in the last fifth of the limit (at least the last 20 characters) a counter shows, "470/500", read out as "30 characters left". The send button is disabled while the field is empty, while a message is on its way, and for five seconds after a `429`.

**The link to customer support** leads to the contact details on "About us" (`/en/about-us#about-contact`): the shop has no contact page ([help and support](help-and-support.md)).

### A message and its reply

| Step | What shows |
| --- | --- |
| The customer sends | Their bubble at once, on the right in the leaf gradient, and under it three dots ("The assistant is writing…" for a screen reader) until the answer is there. The field is emptied |
| The answer arrives | The bubble shows the text as the API kept it (trimmed); the reply stands on the left on white |
| A suggestion is pressed | It is sent as a message; the suggestions go |

A reply (`ChatReplyBlock` in `src/components/chat/chat-messages.tsx`) has up to four parts:

| Part | Shown | Rule |
| --- | --- | --- |
| `reply.text` | Always | **Plain text with its line breaks, never HTML**: React prints it as text, so tags in it are read as characters. Addresses that begin with `https://` are made clickable (`replyParts` in `src/features/chat/reply-text.ts`); nothing else is, not `http://`, not a bare domain, not an address with a user name in it. A full stop, comma or closing bracket of the sentence after an address is not part of the link |
| `reply.products` | When there are any, at most four | Cards in a row that scrolls sideways when it does not fit: the picture (the mark of the shop when `image` is `null`), the name, the price; while `pricing.onSale` the price in red, the regular price struck through and the percent ("−20 %"); the tag "Sold out" · "Ausverkauft" and a paler picture when `canOrder` is `false`. The whole card is a link to the product page of `slug`, built as the product lists build it (`{ pathname: "/products/[slug]" }`). Prices are the API's cents with VAT, formatted by `formatMoney` |
| `reply.support` | When it is set | "Customer support": the email address as a `mailto:` link, the phone number as a `tel:` link, the opening days and hours. What is `null` has no row; with nothing stated the block is left out |
| Thumbs | When `reply.id` is not `null` | "This answer helped" and "This answer did not help" (`aria-pressed`). A press marks the thumb at once and sends the rating; the other thumb sends again; the same thumb twice sends nothing. A rating that could not be saved is taken back, with "Your rating could not be saved." |

**The name on a card** is the one every list of the shop shows, `productTitle(name, packSize)` ("Guava / Jamfal (500g)"), not the API's `displayName`: the owner's rule of 2026-10-18 that `displayName` is never shown as it comes.

**Links in a reply.**

| The address | Opens |
| --- | --- |
| On the shop itself (the host of the page or of `NEXT_PUBLIC_SITE_URL`, with or without `www.`) and a page the shop knows without its language (`/products/ghee`, `/faq`) | In the same tab, through the router, in the language of the page (`shopLink`) |
| On the shop itself, any other path (`/de/produkte/ghee`, `/account/orders/RF-1084`) | In the same tab, through the router, as it is written; the shop's routing adds the language to a path without one |
| Anywhere else (a carrier's tracking page) | In a new tab with `rel="noopener noreferrer"`, and "(opens in a new tab)" for a screen reader |

On a phone, following a link to the shop or a product card closes the window, which would cover the page it leads to. On a wide screen the window stays open beside the page.

### What goes wrong

| The API answers | The window |
| --- | --- |
| `409 CHATBOT_DISABLED`, to any call; or `chat.enabled: false` when the window is opened | Closes, and the button goes |
| `400 CHAT_MESSAGE_TOO_LONG` | "Please shorten your message to 500 characters or fewer." with `details.max` (the limit the window read, when the answer carries none). The message is back in the field |
| `404 CHAT_CONVERSATION_NOT_FOUND` to a message | The key is forgotten, the screen keeps only the message on its way, and the same message is sent once more without `conversation` |
| `429` | "One moment, please."; the message is back in the field, and sending is possible again after five seconds |
| Any other error, no answer within 45 seconds, or the network fails | "The assistant cannot be reached at the moment." with the contact details of `chat.support`; the message is back in the field and its bubble is gone |
| The texts of the window cannot be read at all | The same sentence in the body, with the email address and the phone number of the shop's settings (the footer's) and "Try again". The link to customer support stays |
| `conversation.ended: true` | Under the last reply: "This chat is full. Your next message starts a new one." The key is forgotten in storage, so the next message goes without `conversation` and the screen begins anew with it. Until then the thumbs of the full conversation still work |

### Reloading, deleting, signing out

| Case | What happens |
| --- | --- |
| The customer moves to another page of the shop | The window stays as it is, open or closed, with the conversation: the shop layout is not rebuilt between its pages |
| The page is loaded anew (a reload, a new tab's first page, the way back from Stripe) | The window is closed. When it is opened with a key in session storage, `POST /v1/store/chat/history` is read and the conversation is drawn, each reply with its rating; the suggestions stay away |
| The history answers `404` (or the key is not one) | The key is forgotten and the empty chat shows |
| The history fails otherwise | "Your earlier messages could not be loaded." with "Try again"; the key is kept |
| "Delete chat" | The foot asks once, in the place of the field: "Delete this chat? Everything said in it is deleted at once." with "Cancel" and "Delete". "Delete" calls `POST /v1/store/chat/end` (a `404` counts as done), forgets the key and shows the empty chat with the welcome and the suggestions. Without a conversation there is nothing to send, and the chat is simply emptied |
| The customer signs out, or the session ends | The key is forgotten and an open window is emptied: the conversation of an account does not open without its session |
| The customer signs in during a conversation | The conversation goes on; with the next message the API makes it the account's |

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| Whether the button shows | `chatbot.enabled === true` in the settings | The API; read in `chatOffered` (`src/features/chat/offered.ts`) |
| The name of the assistant | `chat.name`, in the head, as the name of the dialog and before every answer for a screen reader. The admin sets it (Admin Panel, the chatbot's settings, 1 to 40 characters per language), and the API puts the same name into what the model is told about itself, so the shop does not replace it with a word of its own. Until the texts of the window are read, the head says "Radhe AI" (`chat.title`) | The API; the admin |
| That an AI answers | Said by the name once it is "Radhe AI", by the welcome of the API ("I am the AI assistant of …", the admin's text), and by the notice behind "AI and privacy". The shop shows the welcome and the name as they come: an admin who takes the word "AI" out of both leaves the notice in the menu as the only place that says it | The admin; the shop for the menu |
| The language of the window's texts | `GET /v1/store/chat?locale=` with the language of the page | The API |
| The language of an answer | The language the customer writes in, else the language of the page (sent as `locale` with every message) | The API |
| What the assistant says, which products and contact details go with it, whether it is the fallback | – | The API |
| Whose a conversation is, how long it is kept, how many messages it takes | – | The API (`chat.limits`, `conversation.messagesLeft`, `conversation.ended`) |
| Where the key is kept | `sessionStorage` only, set with the first answer; never `localStorage`, a cookie or an address. It is checked against the shape the API takes (32 to 128 characters of `A-Z a-z 0-9 _ -`) before it is kept or used | The browser (`src/features/chat/storage.ts`) |
| What is sent to analytics | Nothing: the key and the messages go to the five calls of the chat and nowhere else. The shop has no analytics, and the record of a cart (`POST /v1/store/cart/track`) carries nothing of the chat | The browser |
| A signed-in customer's session at a chat call | The chat routes take an expired session for a visitor instead of refusing it, so the shop's refresh would never happen. Before every chat call of a browser that signed in before, `customerFresh` asks `GET /v1/store/me` afresh, which renews the session when it has run out. A visitor's browser makes no extra call | The browser (`src/features/session/session.ts`) |
| How long the shop waits for an answer | 45 seconds (`AbortSignal.timeout`); the API answers within 30 | The browser (`src/features/chat/use-chat.ts`) |
| The texts of the window | Read once per page load and language, when the window is first opened; one more try after 0.6 seconds when the call fails | The browser |

## Data and API

1. The server reads the settings for the shop layout (300 seconds, tag `settings`) and draws the button while `chatbot.enabled` is `true`.
2. First press: the window's code is loaded; `GET /v1/store/chat?locale=` is read. `enabled: false` hides button and window.
3. With a key in session storage: `POST /v1/store/chat/history`, once per page load.
4. A message: `POST /v1/store/chat/messages` with `{ message, conversation?, locale }`; `conversation` only when a key is kept. The answer's `conversation.key` is kept, or forgotten when `ended` is `true`.
5. A thumb: `POST /v1/store/chat/feedback` with `{ conversation, messageId, helpful }`.
6. "Delete chat": `POST /v1/store/chat/end` with `{ conversation }`.

Every call goes through the shop's API client like every other call of the browser: with the session cookies, and the language as `Accept-Language` on the four `POST` calls (they take no query field; the key is never part of an address). Nothing of the chat is cached beyond the texts of the window.

## Behaviour

- **Keyboard.** Tab reaches the button on every page. Opening the window puts the focus into the field on a wide screen and on the window itself on a phone (the field would raise the keyboard over the welcome). Escape closes the window from inside it and from the button, and the focus returns to the button; Escape pressed elsewhere on the page belongs to what is used there. The log can be focused and scrolled with the arrow keys. After "Delete chat" in the menu the focus goes to "Cancel" of the question, and after the answer back to the field. After "AI and privacy" the focus goes to the cross of the notice, which is described by the notice, so a screen reader reads it; the cross gives the focus back to the menu's button.
- **Screen reader.** The window is a dialog named by the assistant's name. New messages are announced politely by the log; each bubble begins with who speaks ("You:", the assistant's name). Problems are alerts.
- **Motion.** The window pops in on a wide screen and slides up on a phone, the dots pulse, the button moves when a bar comes or goes. All of it rests under `prefers-reduced-motion` by the rule in `globals.css`.
- **One look.** The shop has a light look only; the window uses the tokens of the theme (`glass-pop`, `text-ink`, the leaf colours), so it would follow a dark set of tokens if the shop ever had one.

## Not built

- Answers that arrive word by word: the API answers in one piece.
- A list of earlier conversations, or a conversation that outlives the tab: the key lives in session storage.
- Attachments, pictures, voice, an emoji picker, and a transcript by email.
- "Add to cart" on a product card of the chat: the card is a link to the product page.
- A base price (per kg or litre) on a card: the API's card carries none. The product page shows it.
- A handover to a person inside the window: the assistant gives the contact details.
- A window that is open again after a reload: a page loaded anew starts with the window closed, and the conversation is read when it is opened.
- A contact page: the link leads to the contact details on "About us".
- A dark look: the shop has none.

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/layout.tsx` | Draws `ChatLauncher` inside `AreaMessages area="chat"` while `chatOffered(settings)` |
| `src/components/chat/chat-launcher.tsx` | The button with its words, the dialog's root, the lazy import of the window, where both stand |
| `src/components/chat/ai-spark.tsx` | The spark of the button |
| `src/components/chat/chat-window.tsx` | The window: head, the notice of the menu, log, foot, the question of "Delete chat", focus and Escape |
| `src/components/chat/chat-messages.tsx` | The bubbles, the text of a reply with its links, the product cards, the contact details, the thumbs, the dots |
| `src/features/chat/use-chat.ts` | `useChat`: the texts, sending with the one retry after a `404`, the history, rating, deleting, what went wrong |
| `src/features/chat/conversation.ts` | What the screen shows of a conversation, as a reducer; the counter of the field |
| `src/features/chat/reply-text.ts` | The parts of a reply's text: text, links to the shop, links elsewhere |
| `src/features/chat/problem.ts` | Which sentence an error leads to |
| `src/features/chat/storage.ts` | The key in session storage, and the event that empties an open window when the session ends |
| `src/features/chat/offered.ts` | Whether the settings offer the chat; the contact details of the settings for the case that the API cannot be reached |
| `src/features/chat/clearance.ts`, `src/features/chat/use-foot-clearance.ts` | What stands at the foot of the page and how far the chat keeps clear of it; whether the screen is a phone's; the visible part of the screen |
| `src/lib/api/store-api.ts`, `src/lib/api/types.ts`, `src/lib/api/errors.ts` | The five calls, their types (section 36), the four error codes |
| `mocks/chat.ts` | The chat of the mock API: a scripted assistant and the control `POST /__mock/chatbot` |

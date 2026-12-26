# FAQ

The questions customers ask most, with the answers of Radhe Foods, on one page for every visitor. The admin writes the questions, groups them and sets their order in the admin panel; the shop lists them all on the one page, topic by topic under a row of topics that stays in view, and hands them all to search engines.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | 2026-10-24 |
| **Pages** | `/en/faq` · `/de/faq` |
| **Code** | `src/app/[locale]/(shop)/faq/page.tsx`, `src/components/faq/faq-nav.tsx`, `src/components/faq/topic-icon.tsx`, `src/features/content/faq-nav.ts`, `src/features/content/data.ts`, `src/components/legal/legal-text.tsx`, `src/components/ui/disclosure.tsx` |
| **API** | [FAQ](../api/endpoints.md#faq) |
| **State** | The topic that is being read, in the page alone (`FaqNav`): worked out from where the page stands, not kept and not written into the address. Which answers are open is the browser's own state of the `details` elements |
| **Texts** | `faq`; the name of a table's scroll box from `legal` |
| **Tests** | `src/features/content/faq-nav.test.ts` (the picture of a topic, which topic is being read), `src/components/faq/faq-nav.test.tsx` (the row of topics as the server sends it), `e2e/public.spec.ts` ("questions and answers"), `e2e/accessibility.spec.ts`, `src/lib/format/markdown.test.ts` |
| **Backend reference** | [reference/backend/faq.md](../reference/backend/faq.md), section 18 of [reference/backend/store-api.md](../reference/backend/store-api.md) |

## What the customer sees

The page is reached from the footer ("FAQ"). It is as wide as the content of every other page (`container-page`, which is nine tenths of a laptop screen) and set from its left edge, in line with the logo of the header (owner, 2026-12-25: the column of `max-w-3xl` it had left empty room on both sides):

1. The heading "Questions and answers" and the intro "The questions we hear most, with our answers."
2. The topics as one row: the admin's groups by their names, in the admin's order, the questions without a group last as "Other questions". A topic is a small picture and its name (15 px, semibold, `ink-muted`, `ink` under the pointer) and nothing around it: no ground, no rim, no shadow. The topic that is being read has its picture and its name in leaf and a line of leaf of 2 px under it, which grows out of its middle. A row that is wider than the screen (a phone, a narrow laptop) moves sideways, by a finger or by itself, so that the marked topic stands in its middle; the page never moves sideways.
3. Every topic with its questions, one topic under the other: the name of the topic (`h2`, 24 px, `font-display`) with its picture in leaf before it, then its questions as rows between hairlines. Each row is a question (`h3`) with a chevron; a tap folds the answer open. An answer is at most 60 rem wide.

The row stays in view while the page moves: directly under the header where the header stays too (from `md`), at the top of the window on a phone, where the header leaves with the page. At rest it stands on the page; while it holds its place it stands on a pane of frosted white as wide as the window with a hairline at its foot, because the questions pass behind it. That pane is the only ground the row ever has.

A press on a topic glides the page to its questions, the name of the topic 20 px under the row, and marks the topic at once; the topics the page passes on its way are not marked one after the other. When the customer scrolls, the mark follows the reading: the topic whose section has last come up to the row.

**The pictures.** The API sends a topic as a name and nothing else, so the picture comes from the name (`topicIcon`): the first of the shop's words that is found in it, in English or German, decides.

| Picture | Words in the name |
| --- | --- |
| A bag | order, bestell, checkout, kasse, warenkorb |
| A card | pay, invoice, billing, zahl, rechnung |
| A van | deliver, shipping, shipment, liefer, versand, zustell |
| An arrow that turns back | return, refund, complaint, withdraw, rückgabe, rücksend, retoure, reklamation, erstattung, widerruf, umtausch |
| A box | product, produkt, availab, verfügbar, sortiment, assortment, quality, qualität |
| A person | account, konto, login, password, passwort, anmeld, profil |
| A headset | contact, kontakt, support, help, hilfe, service |
| A gift | reward, coin, voucher, discount, coupon, gutschein, rabatt, prämie, treue, referral, empfehl |
| An envelope | newsletter, email |
| A shield | privacy, data protection, datenschutz, sicherheit |
| A question mark | A name with none of these words, and "Other questions" |

The seven topics of the live shop on 2026-12-26 (Orders, Payment, Delivery, Returns and complaints, Products and availability, Customer account, Contact; and their German names) each get a picture of their own. The pictures are from the icon set of the whole shop (`lucide-react`).

**How it came to this.** The owner asked for a row of underlined tabs on 2026-12-25 and did not like it when it was live ("I am not satisfied with the current FAQ category navigation design"); a list at the left of the questions took its place the same night, one topic showing at a time. On 2026-12-26 the owner asked for the row again, in another form: "Replace the vertical topic sidebar with a horizontal navigation row above the FAQs. Display each topic with an appropriate icon and text. Display all FAQ categories and their questions below the navigation row on a single page. Make the topic navigation row sticky directly below the website header while scrolling. Automatically highlight the corresponding topic when the customer scrolls through its FAQ section." "Without unnecessary boxes, borders or shadows."

Every answer is closed when the page opens. Questions that have no group at all (the API sends one group without a name) need no row of topics: they are listed under the intro, each an `h2`. An answer is Markdown and is rendered by `LegalText` like a blog post: no HTML, headings stepped down one level, wide tables in their own scroll box (see [Blog](blog.md), "How the text is rendered and kept safe").

| State | What shows |
| --- | --- |
| Nothing published | The heading and the intro only; no message, no section |
| A question without a text in German | The English text: the API answers the fallback |
| The API cannot be reached | The [error page](error-pages.md) with "Try again" |

There is no loading state: the page arrives complete from the server.

## Rules

| Case | What happens | Decided by |
| --- | --- | --- |
| Which groups and questions show, hidden groups, drafts, the order, the language fallback | Shown as sent | The API |
| The topics | One per group the API sends, in its order, by its name; no topic is written into the code | The API |
| The topic of the questions without a group | "Other questions": the group whose `name` is `null` | `src/app/[locale]/(shop)/faq/page.tsx` |
| The picture of a topic | From its name, see the table above | `topicIcon` in `src/features/content/faq-nav.ts` |
| Which topic is marked | The last one whose section has come up to a line 32 px under the row; above the first section the first. At the foot of the page the last topic that is in the window at all, since a short last topic on a tall screen never comes up to the line. After a press the pressed topic, until the page is moved again | `topicInView` in `src/features/content/faq-nav.ts`, `FaqNav` |
| The anchor of a question | `#faq-<id>` with the id of the API, so a link can point at one question | The page |
| The anchor of a topic | `faq-group-<id>`, `faq-group-other` for the questions without a group: the id of its section, as it always was. Its heading is `faq-topic-<id>` | `topicId`, `topicTitleId` |
| Search engines | `noindex, follow` while no question is published; the sitemap leaves the page out for the same case | The page, `src/app/sitemap.ts` |

### Structured data

When at least one question is published, the page carries one `FAQPage` block (`faqPageJsonLd` in `src/lib/seo/json-ld.tsx`) with every question of every group. The answers go in as plain words: `markdownToText` in `src/lib/format/markdown.ts` drops the Markdown marks and keeps the text of links and the descriptions of pictures.

A question of the mock API (`mocks/data/faq.ts`), as the admin typed it and as the structured data carries it:

```
Markdown:   Yes, until we start preparing it. Open the order in your account and
            choose *Cancel order*. Once it is on its way, use the
            [right of withdrawal](/legal/withdrawal) instead.
Plain:      Yes, until we start preparing it. Open the order in your account and
            choose Cancel order. Once it is on its way, use the right of
            withdrawal instead.
```

A folded answer is still in the HTML the server sends, so search engines read them all on the page as well.

A link inside an answer is rendered with the address the admin typed. An address of the shop without a language (`/legal/withdrawal`) is sent to the visitor's language by the proxy (`src/proxy.ts`).

The page "How it works" has six fixed questions of its own with their own `FAQPage` block; those are texts of the shop, not of the admin. See [Help and support](help-and-support.md).

## Data and API

| Call | Made by | Kept | When it fails |
| --- | --- | --- | --- |
| `GET /v1/store/faqs` | The server (`getFaqs` in `src/features/content/data.ts`), once for the page and its metadata | 300 seconds (`REVALIDATE.content`, tag `content`) | The error page; during a build the page is left to its first visit (`leaveToFirstVisitWhileBuilding`) |

The page exports `revalidate = 300`: a change in the admin panel shows within five minutes. The sitemap asks the same endpoint, kept for an hour, to decide whether the page is listed. The browser calls nothing.

## Behaviour

- The row of topics is `FaqNav`, a component of the browser: a navigation named "Topics" with one link per topic to its section (`#faq-group-<id>`); the topic that is being read carries `aria-current="location"`. Each link is at least 44 px high. To the keyboard the links are stops like any other; Enter on one moves the page to the topic and puts the focus on its name (which shows no outline, being nothing to press), so the next Tab goes into its questions.
- Where the row holds its place is measured, not written down: the height of the header at that moment, as long as the header stays in view (`[data-shop-header]`, sticky from `md`); it follows the header when that draws together on a scrolled page. Until the script has measured, the row uses 114 px from `md`, the bar of wide screens on a scrolled page.
- The mark is worked out from where the sections stand, once per frame while the page moves. During the glide after a press it waits on the pressed topic; a wheel or a finger on the page ends that wait.
- With less motion asked for, a press jumps instead of gliding and the row moves sideways without gliding.
- The accordion is the shared `Disclosure` with `look="row"`: a native `details`, so it opens without scripts and the summary is a button to assistive technology.
- Several answers can be open at once; opening one does not close another.
- The answer glides open where the browser can animate `details`; elsewhere it appears at once. See [Motion](../design-system/motion.md).
- An address with `#faq-<id>` or `#faq-group-<id>` is scrolled to by the browser itself, and stops clear of the row (`scroll-mt-20` on the sections and the questions); the page does not open the question by itself.
- With scripts switched off the row is a list of links that jump to the topics; it still stays in view, without the mark that follows the reading.

## Not built

- A search within the questions.
- The topic in the address: a press on a topic changes no address, so a topic is shared by its anchor (`#faq-group-<id>`) or by that of one of its questions.
- A picture the admin chooses for a topic: the API sends a name only, so the picture follows the name.
- A sign at the edge of a row that is wider than the screen (a fade, an arrow): the topic that is cut at the edge is the sign.
- "Was this answer helpful?" and any other feedback on an answer.
- A form to ask a new question. The ways to reach Radhe Foods are in [Help and support](help-and-support.md).
- Opening the question an address points at.
- Questions on a product page or in the checkout: the FAQ is this one page.

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/faq/page.tsx` | The page: metadata, structured data, the row of topics and every group as a section with its questions, all rendered on the server |
| `src/components/faq/faq-nav.tsx` | `FaqNav`: the row of topics, its place under the header, the mark that follows the reading, the glide after a press |
| `src/components/faq/topic-icon.tsx` | `TopicIcon`: the drawing of each picture |
| `src/features/content/faq-nav.ts` | The picture of a topic (`topicIcon`), which topic is being read (`topicInView`), the ids (`topicId`, `topicTitleId`) |
| `src/components/shell/header-bar.tsx` | The header, which carries the mark the row measures (`data-shop-header`) |
| `src/features/content/data.ts` | `getFaqs`: the read of the API with its caching |
| `src/components/ui/disclosure.tsx` | The folding row |
| `src/components/legal/legal-text.tsx` | The Markdown renderer of the answers |
| `src/lib/format/markdown.ts` | `markdownToText`: an answer as plain words |
| `src/lib/seo/json-ld.tsx` | `faqPageJsonLd` |
| `mocks/data/faq.ts`, `mocks/content.ts` | The groups and questions of the mock API |

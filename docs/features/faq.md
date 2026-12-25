# FAQ

The questions customers ask most, with the answers of Radhe Foods, on one page for every visitor. The admin writes the questions, groups them and sets their order in the admin panel; the shop lists them, one topic at a time, and hands them all to search engines.

| | |
| --- | --- |
| **Status** | Implemented |
| **Since** | 2026-10-24 |
| **Pages** | `/en/faq` · `/de/faq` |
| **Code** | `src/app/[locale]/(shop)/faq/page.tsx`, `src/components/faq/faq-tabs.tsx`, `src/features/content/faq-tabs.ts`, `src/features/content/data.ts`, `src/components/legal/legal-text.tsx`, `src/components/ui/disclosure.tsx` |
| **API** | [FAQ](../api/endpoints.md#faq) |
| **State** | The chosen topic, in the page alone (`FaqTabs`): the first when the page opens, not kept and not written into the address. Which answers are open is the browser's own state of the `details` elements |
| **Texts** | `faq`; the name of a table's scroll box from `legal` |
| **Tests** | `src/features/content/faq-tabs.test.ts` (which topic shows), `src/components/faq/faq-tabs.test.tsx` (the list of topics as the server sends it), `e2e/public.spec.ts` ("questions and answers"), `e2e/accessibility.spec.ts`, `src/lib/format/markdown.test.ts` |
| **Backend reference** | [reference/backend/faq.md](../reference/backend/faq.md), section 18 of [reference/backend/store-api.md](../reference/backend/store-api.md) |

## What the customer sees

The page is reached from the footer ("FAQ"). It is as wide as the content of every other page (`container-page`, which is nine tenths of a laptop screen) and set from its left edge, in line with the logo of the header (owner, 2026-12-25: the column of `max-w-3xl` it had left empty room on both sides):

1. The heading "Questions and answers" and the intro "The questions we hear most, with our answers."
2. The topics as a list under the small label "Topics": the admin's groups by their names, in the admin's order, the questions without a group last as "Other questions". A topic is its name on a hairline at its left and nothing around it; the piece of that line beside the chosen one is leaf and 2 px wide and its name is leaf, the others are `ink-muted` and show a grey piece under the pointer. From `lg` the list is a rail at the left of the page, 15 rem wide (16.5 rem from `xl`), one topic under the other; it stays in view under the header while the questions move. Below `lg` it lies over the questions in two columns, three from `sm`, so every topic is in sight and nothing moves sideways; a long name takes two lines.
3. The questions of the chosen topic alone, as rows between hairlines: beside the rail under the name of the topic (24 px, `font-display`), on a narrower screen under the list. Each row is a question (`h2`) with a chevron; a tap folds the answer open. An answer is at most 60 rem wide.

The owner had asked for a row of underlined tabs across the page on 2026-12-25 and did not like it when it was live ("I am not satisfied with the current FAQ category navigation design"); the list beside the questions took its place the same night.

The first topic is chosen when the page opens, and every answer is closed. A topic that is chosen rises into its place (`animate-rise`). Questions that have no group at all (the API sends one group without a name) need no list of topics: they are listed under the intro. An answer is Markdown and is rendered by `LegalText` like a blog post: no HTML, headings stepped down one level, wide tables in their own scroll box (see [Blog](blog.md), "How the text is rendered and kept safe").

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
| The topics | One tab per group the API sends, in its order; nothing is written into the code | The API |
| The tab of the questions without a group | "Other questions": the group whose `name` is `null` | `src/app/[locale]/(shop)/faq/page.tsx` |
| Which topic shows | The one the customer chose; else the one the address points into; else the first. A new address counts for more than an older choice | `selectedTab` in `src/features/content/faq-tabs.ts` |
| The anchor of a question | `#faq-<id>` with the id of the API, so a link can point at one question | The page |
| The anchor of a topic | `faq-group-<id>`, `faq-group-other` for the questions without a group: the id of its panel, as it was the id of its heading before the tabs. Its tab is `faq-tab-<id>` | `panelId`, `tabId` |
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

A folded answer is still in the HTML the server sends, and so are the questions and answers of the topics that are not chosen, so search engines read them all on the page as well.

A link inside an answer is rendered with the address the admin typed. An address of the shop without a language (`/legal/withdrawal`) is sent to the visitor's language by the proxy (`src/proxy.ts`).

The page "How it works" has six fixed questions of its own with their own `FAQPage` block; those are texts of the shop, not of the admin. See [Help and support](help-and-support.md).

## Data and API

| Call | Made by | Kept | When it fails |
| --- | --- | --- | --- |
| `GET /v1/store/faqs` | The server (`getFaqs` in `src/features/content/data.ts`), once for the page and its metadata | 300 seconds (`REVALIDATE.content`, tag `content`) | The error page; during a build the page is left to its first visit (`leaveToFirstVisitWhileBuilding`) |

The page exports `revalidate = 300`: a change in the admin panel shows within five minutes. The sitemap asks the same endpoint, kept for an hour, to decide whether the page is listed. The browser calls nothing.

## Behaviour

- The list of topics is `FaqTabs`, a component of the browser, with the roles of tabs: a `tablist` named by its label "Topics" and marked as vertical, each `tab` joined to its `tabpanel`. To the keyboard the list is one stop: Down and Right move to the next topic, Up and Left to the one before, around the ends, and choose as they go; Home and End reach the first and the last, Tab goes on to the questions. A tab is at least 44 px high and as wide as its column.
- A topic that is not chosen is hidden by a class, not removed: its answers stay as they were left, open or shut, and are there again when the customer comes back to it.
- The accordion is the shared `Disclosure` with `look="row"`: a native `details`, so it opens without scripts and the summary is a button to assistive technology.
- Several answers can be open at once; opening one does not close another.
- The answer glides open where the browser can animate `details`; elsewhere it appears at once. See [Motion](../design-system/motion.md).
- An address with `#faq-<id>` or `#faq-group-<id>` brings its topic to the front and scrolls to the question or the topic; the page does not open the question by itself. The browser reads the address only after the page has loaded, so for a moment the first topic shows.
- With scripts switched off no tab can be chosen. A style inside a `noscript` then takes the list of topics away and shows every topic, each under its name, one below the other across the page.

## Not built

- A search within the questions.
- The chosen topic in the address: a click on a tab changes no address, so a reload shows the first topic again and a topic is shared by the anchor of the topic or of one of its questions.
- "Was this answer helpful?" and any other feedback on an answer.
- A form to ask a new question. The ways to reach Radhe Foods are in [Help and support](help-and-support.md).
- Opening the question an address points at.
- Questions on a product page or in the checkout: the FAQ is this one page.

## Code map

| File | What it is |
| --- | --- |
| `src/app/[locale]/(shop)/faq/page.tsx` | The page: metadata, structured data, the groups as the tabs of `FaqTabs` with their questions rendered on the server |
| `src/components/faq/faq-tabs.tsx` | `FaqTabs`: the list of topics and the panels, the keyboard, the address, the style for a browser without scripts |
| `src/features/content/faq-tabs.ts` | Which topic shows (`selectedTab`, `tabOfHash`), the key the keyboard moves to (`tabAfterKey`), the ids (`panelId`, `tabId`) |
| `src/features/content/data.ts` | `getFaqs`: the read of the API with its caching |
| `src/components/ui/disclosure.tsx` | The folding row |
| `src/components/legal/legal-text.tsx` | The Markdown renderer of the answers |
| `src/lib/format/markdown.ts` | `markdownToText`: an answer as plain words |
| `src/lib/seo/json-ld.tsx` | `faqPageJsonLd` |
| `mocks/data/faq.ts`, `mocks/content.ts` | The groups and questions of the mock API |

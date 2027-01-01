# Icons and images

The shop draws its icons from one library, shows one logo in three web sizes, and takes every picture of a product, a category, a banner or a post from the API in ready-made sizes. No picture goes through the image optimiser of Next.js: every `img` is a plain element with a `srcset`. A picture that is missing or cannot be loaded is replaced by the Radhe mark, ghosted like a watermark, never by an empty tile.

## Icons

Icons come from `lucide-react`, imported by name in the file that uses them (`import { Heart } from "lucide-react"`). They are drawn in the current text colour, so a colour class on the icon or on its parent tints them.

One icon is drawn in the shop: the spark of the chat button (`AiSpark` in `src/components/chat/ai-spark.tsx`), a star of four rays with a small one beside it on a field of 24 by 24, filled with a gradient of four colours and lit by a glow, which an icon of the library cannot be since it takes one colour. It is 30 px (`size-7.5`) and does not follow the text colour. See [AI chatbot](../features/chatbot.md#the-button).

| Size | Class | Used for |
| --- | --- | --- |
| 13 px | `size-[0.8125rem]` | The check of "Free shipping" in a pill of `BoxShipping` |
| 14 px | `size-3.5` | Inside the slim steppers, the cross of an applied-filter chip |
| 15 px | `size-[0.9375rem]` | The promises of the announcement band, the chevrons of the category bar, the icons of the chips in the search dropdown, the glass of "Zoom" on the product page's picture, the check of the pill of "Notify me" on a card |
| 16 px | `size-4` | Beside a line of text: the promise at the end of the category bar, chevrons, arrows of links, the glyph of a status pill, the truck of the delivery estimate and the sign of a limit on the product page; the bell of the pill of "Notify me" on a card |
| 17 px | `size-[1.0625rem]` | The grid of "All categories" in the category bar |
| 18 px | `size-[18px]` or `size-[1.125rem]` | The heart of `WishlistButton` on a card, the bin of a cart line, the icon before the title of a drawer of the product page, the icon of a category in a menu of the header and in the search dropdown, the arrow of "Secure Checkout" and the pen of "Add a note to your order" in the cart, the icon at the start of a field (`fieldIcon`), the icons and the arrow on the cover of the sign-in pages, the arrow of the way back to the top; on the product page minus and plus of the buying row, the arrow of "In your cart" and the arrow at the foot of "Delivery and payment" |
| 19 px | `size-[1.1875rem]` | The cart in the button of the product page's buying row and the check of "In your cart" |
| 20 px | `size-5` | Inside buttons and round controls: close, the arrows of `Pagination` and of a row, the eye of a password field, the basket of a card; the glass of the search field; the icons of the figures of the account's overview; on the product page the arrows on the picture, the heart of the buying row and the icons in the medallions of "Delivery and payment" |
| 22 px | `size-[1.375rem]` | The tools of the header: the heart, the person, the cart |
| 24 px | `size-6` | The menu button, the tabs of the tab bar |
| 28 px and more | `size-7`, `size-8`, `size-10` | The stars of the `StarPicker`, the bag of the empty cart, the sign of an empty list |

| Stroke width | Where |
| --- | --- |
| The library's default | Most icons |
| `2.25` | Hearts, the chevron of `Disclosure`, the arrow of "Secure Checkout", the small glyphs of the search dropdown, the crosses of the search field and of the announcement band, the arrows of the footer and of the cover of the sign-in pages; on the product page the arrows on the picture, the glass of "Zoom", the cart of the button and the arrows of "In your cart" and of "Delivery and payment" |
| `2.75` | Checks that confirm: "Free shipping" in a pill of `BoxShipping`, "In your cart" on the product page, "We'll email you" in the pill of "Notify me" on a card |
| `2.5` | Small glyphs in a round control: the button of the blog's search field, the arrow of a category card |
| `2.4` | The arrow in the button of the search field |
| `2.2` | The bell of the pill of "Notify me" on a card |
| `2.1` | The basket of a card, the glass of the search field |
| `3` | The small ticks of the order page (`src/components/account/order-detail.tsx`) |
| `0` | Filled stars (`fill-current`); the empty stars of the `StarPicker` use `1.5` |

A saved heart and a filled star are the same icon with `fill-current`.

### The icon of a category

The API gives a category a picture, not an icon. `CategoryIcon` (`src/components/catalogue/category-icon.tsx`) draws one of twenty icons of the library for a category or for a group of the navigation; which one, the shop decides by the words of the category's English slug (`categoryIconKey` in `src/features/catalogue/category-icon.ts`), and a slug it does not know gets a tag. The table of words and icons is in [features/header-navigation-footer.md](../features/header-navigation-footer.md#rules). The icon is decoration (`aria-hidden`): the name stands beside it. It shows in the menus of the category bar and beside the categories of the search dropdown.

### Icons and screen readers

| Case | Pattern | Example |
| --- | --- | --- |
| An icon beside a text | `aria-hidden="true"` on the icon | `src/components/shell/header.tsx` |
| An icon-only control | `aria-hidden="true"` on the icon, `aria-label` on the link or button | `src/components/shell/cart-link.tsx` |
| A drawing that carries meaning | `role="img"` with `aria-label` on the wrapper, its parts hidden | `src/components/reviews/rating-stars.tsx` |
| A count on an icon | The badge is `aria-hidden`; the control's label carries the number | `CartBadge` in `src/components/shell/cart-link.tsx` |

No icon in the shop is exposed to assistive technology on its own.

## The logo

`Logo` (`src/components/shell/logo.tsx`) is the Radhe wordmark with the peacock feather. The wordmark is the leaf green of the shop; the feather is the delivered drawing, untouched.

| File | Width | Use |
| --- | --- | --- |
| `public/brand/radhe-logo-160.webp` | 160 px | `srcset` |
| `public/brand/radhe-logo-240.webp` | 240 px | `src` and `srcset` |
| `public/brand/radhe-logo-480.webp` | 480 px | `srcset`; the logo of the structured data (`src/lib/seo/json-ld.tsx`) |

The component is a plain `img` (`sizes="100px"`, `width={240}`, `height={144}`, `alt="Radhe"`); the files are small and already sized, so the optimiser would add nothing. Its height is set by the caller, the width follows (`h-10 w-auto` by default):

| Place | Height classes |
| --- | --- |
| Header of the shop | `h-11` |
| Footer | `h-11` |
| Plain frame (email links) | `h-10 md:h-11` |
| The cover of the sign-in pages, from `lg` | `h-[2.125rem]` (34 px), on a white plate |

The files are drawn for light backgrounds: the logo stands on white, glass or mist, never on the dark band, and on the green cover of the sign-in pages only on its white plate. In the header and the plain frame it is wrapped in a link to the home page that carries its own spoken name (`nav.logoHome`); in the footer and on the cover it is a picture alone.

The sources are in `logo/`, outside what the shop serves:

| File | What it is |
| --- | --- |
| `logo/radhe-foods-original.png` | The mark as delivered, with the blue wordmark |
| `logo/radhe-logo-green.png` | The full-size source of the web files, wordmark in leaf green |
| `logo/radhe-logo-transparent.png`, `logo/radhe-logo-transparent.webp` | The delivered mark on a transparent ground |
| `logo/radhe-logo-white.png`, `logo/radhe-logo-white.webp`, `logo/radhe-logo.svg` | Further versions kept with the sources; no page uses them |

## The brand icon

The icon of the shop is the owner's peacock feather, the one of the logo (owner, 2026-12-28: "Implement the newly added favicon file `feather-64.webp`. Replace the existing favicon throughout the webshop."). The owner's files are in `public/brand`: `feather-64.webp`, and the same picture in 128, 256 and 442 px. `scripts/make-icons.mjs` makes every icon from the largest of them (run by hand after a change of the feather; the results are committed), because a file of 64 px drawn larger would lose its sharpness. Until that day the icon was a feather the script computed, and the files included an SVG of it beside `icon.png`; that file is deleted, since a browser prefers an SVG icon to every other.

| File | Size | For |
| --- | --- | --- |
| `src/app/favicon.ico` | 16, 32 and 48 px | Browser tabs |
| `src/app/icon.png` | 192 px | Browser tabs on sharp screens, search engines |
| `src/app/apple-icon.png` | 180 px, on the shop's ground | iOS home screen |
| `public/brand/icon-192.png`, `public/brand/icon-512.png` | On the shop's ground | The web manifest (`src/app/manifest.ts`) |
| `public/brand/icon-maskable-512.png` | Smaller in its square | Android's masks |

| Rule | How |
| --- | --- |
| The feather is as large as its square allows (owner: "slightly larger within the favicon area, if possible, without cropping or reducing image quality") | The script cuts the empty margin of the picture away and fits the feather into the square whole, in its own proportions. It is taller than wide, so it stands as tall as the square (16 of 16 px; in the owner's 64 px file 61 of 64, in the larger files nine tenths) and cannot grow further without being cut |
| Nothing is redrawn | The colours and the shape are the picture's; every size is the 442 px file made smaller, never a small file made larger |
| It shows on a light and on a dark tab | The icons of a tab are transparent. The gold rim and the turquoise eye of the feather stand out on white, on the grey of an unselected tab and on the dark grounds of Chrome and Firefox (looked at on `#ffffff`, `#dee1e6`, `#35363a`, `#202124` and `#1c1b22` at 16, 32 and 48 px), so there is one icon and no second one for a dark theme |
| The icons for a home screen stand on a ground | iOS paints a transparent icon black: `apple-icon.png` and the manifest's icons carry the canvas, with the feather at 84 % of the square, and at 66 % in the maskable one, inside the circle Android may cut out |

The browsers are not handed the WebP file itself: Next.js makes its `<link>` tags from `.ico`, `.png`, `.jpg` and `.svg` files only, and an iOS home screen and the web manifest need PNG.

The ground is the canvas (`#f1f6f1`), which is also the manifest's `background_color` and `theme_color`. The picture for links shared on social media is `public/brand/radhe-social-1200x630.jpg` (`src/lib/seo/open-graph.ts`); pages with a picture of their own replace it, see [architecture/seo.md](../architecture/seo.md).

## Payment marks

`PaymentMarks` (`src/components/catalogue/payment-marks.tsx`) shows the marks of the ways of paying the API names now, in the order of its answer (`GET /v1/store/payment-methods`; [features/payments.md](../features/payments.md#the-ways-of-paying)). **The shop draws no mark.** Each is the official artwork of its brand, kept in `public/payment-marks` as the brand hands it out, byte for byte (`.gitattributes` keeps git from changing line endings, and `src/components/catalogue/payment-marks.test.tsx` holds the checksum of every file). They were fetched on 2026-12-25, Link's on 2026-12-26:

| File | For | Artwork | From |
| --- | --- | --- | --- |
| `visa.svg` | The network `visa` | The Visa Brand Mark in Visa Blue | Visa Brand Center, the public part (`brand.visa.com/public`, "Assets", "Download main logo pack": `Visa Brand Mark Blue.svg`) |
| `mastercard.svg` | The network `mastercard` | The Mastercard Symbol | Mastercard Brand Center, "Download artwork" (`mc_symbol_SVG.zip`: `ma_symbol.svg`) |
| `amex.svg` | The network `amex` | The American Express Blue Box logo | American Express's own design assets (`aexp-static.com`, `axp-static-assets`: `dls-logo-bluebox-solid.svg`) |
| `apple-pay.svg` | `apple_pay` | The Apple Pay mark | Apple, "Apple Pay Marketing Guidelines" (`Apple-Pay-Mark.zip`: `Apple_Pay_Mark_RGB_041619.svg`) |
| `paypal.svg` | `paypal` | The PayPal logo in colour | PayPal's own files (`paypalobjects.com/paypal-ui/logos/svg/paypal-color.svg`) |
| `klarna.svg` | `klarna` | The Klarna payment badge | Klarna's own files (`x.klarnacdn.net/payment-method/assets/badges/generic/klarna.svg`) |
| `google-pay.svg` | `google_pay` | The Google Pay acceptance mark | Google, "Google Pay brand guidelines" (`Google-Pay-Acceptance.zip`: `google-pay-mark_800.svg`) |
| `link.svg` | `link` | Link's own mark: the arrow on Link green, in a circle | Link's support site (`support.link.com`), the mark it shows as its own icon (`a300.stripecdn.com/link-support-site-statics-srv/assets/public/favicon-4a0646f85d1f03603024.svg`). No download of logos and no brand guideline for Link was found on Stripe's or Link's pages that day; when Stripe hands out a file for merchants, it replaces this one |

Each mark is a picture (`<img>`) with a text alternative: the name the API gives the way of paying in the language of the page, for a card network its own name ("Visa", "Mastercard", "American Express"). The list takes a spoken name (`label`). A way of paying or a network without a file here is left out; a new mark is a new file from the brand and an entry in `src/features/payments/payment-methods.ts`, never a drawing.

Every mark stands in a white chip 32 px high and at least 48 px wide (`h-8 min-w-12`, `rounded-lg`, a hairline ring), or with `look="pill"` in a white pill 34 px high and 70 px wide (`rounded-full`): pills in "Delivery and payment" on the product page, chips at the foot of the footer. The pills stand in a grid of equal cells (since 2026-12-29, when the owner took Klarna and Link out of that card and asked that the rest fit neatly): six to a line where the row is 450 px wide or more, three from 222 px, two under that, so a pill is never narrower than 70 px and every mark keeps at least the room at its sides it has in a chip (PayPal 8 px). The white ground keeps every mark on the ground its brand allows, also where the footer turns to leaf. The colours of these files are the only colours in the shop outside the tokens. The size of a mark inside its chip leaves the clear space its brand asks for:

| Mark | Stands | Clear space |
| --- | --- | --- |
| Visa | 48 px wide, the whole file | In the file (Visa's "uncropped" mark) |
| Mastercard | 32 px high, the whole file | In the file (the box around the symbol) |
| American Express | 18 px | 7 px to the rim above and below, more at the sides; a third of the box is 6 px |
| Apple Pay | 20 px high | 6 px and more; Apple asks for a quarter of the mark's height (5 px), and that the mark does not share its border with another shape |
| PayPal | 15 px high | 6 px at the sides, 8 px above and below |
| Klarna | 18 px high | 6 px at the sides, 7 px above and below |
| Google Pay | The file 40 px high, of which the chip shows the middle 32 px | Google asks for half the height of the "G" (about 3 px here); the file holds 9 px, of which 5 px stay |

The rules of Apple and Google were read on their guideline pages on 2026-12-25; for American Express, PayPal and Klarna the distances above are the shop's reading of their general rules, not checked against a guideline document.

## Marks of the social networks

`SocialLinks` (`src/components/shell/social-links.tsx`) draws the official marks of Instagram, Facebook, X, Reddit and YouTube as inline SVGs, since `lucide-react` carries no brand marks: one path each on a field of 24 by 24, taken from Simple Icons (version 15), so no file of a network is hosted and no package was added. Unlike the payment marks they are filled with the colour of the text (`fill="currentColor"`): `ink-muted` at rest, leaf green under the pointer, and the system's colour in a forced-colours mode. Each stands in a round button of glass of 42 px. Their sizes even them out to the eye: Instagram 19 px, Facebook and Reddit (discs) 21 px, YouTube (a wide tile that leaves the top and the bottom of its field empty) 21 px, X (which fills its field to the corners) 17 px. The mark is `aria-hidden`; the link carries the name.

## Picture descriptions

Every picture of the shop has an `alt` attribute (owner, 2026-12-28: "Ensure all images throughout the webshop have appropriate alt attributes", "Use empty alt attributes for purely decorative images", "Avoid keyword stuffing and unnecessary repetition"). A picture that means something says once what it shows, in the language of the page; a picture that only decorates has `alt=""`.

| Picture | Its description | Where it comes from |
| --- | --- | --- |
| A product (cards, the cart, search entries, the chat, order lines, "Notify me") | The product as the shop names it with its size, the brand first where the name does not carry it: "Akash Basmati Rice (1kg)", "TRS Chana Dal (500g)" | `productImageAlt` in `src/lib/format/product-name.ts`, from the API's `name`, `packSize` and `brand`, which come in the language of the page. Never the API's `displayName` |
| The pictures of the product page | The words the admin wrote for the picture; else the product as above, and from the second picture on "…, picture 2 of 4" · „…, Bild 2 von 4“, so that no two pictures of a page are described alike | `ownImageAlt` tells the admin's words from the API's stand-in (the name, alone or with the size); `product.gallery.alt` |
| The picture of a shared link to a product (`og:image:alt`) | The same as the first picture of the page | `src/app/[locale]/(shop)/products/[slug]/page.tsx` |
| A category | The words the admin wrote for the category's picture; else, and for the product that stands in, the name of the category | `CategoryPicture` |
| A brand | The name of the brand | `BrandCard` |
| A banner | The words the admin wrote for it; without them "Radhe banner 1 of 3" · „Radhe-Banner 1 von 3“ | `image.alt` of the banner, `home.carousel.picture` |
| The logo | "Radhe" | `Logo` |
| A picture of a blog article | The words the admin wrote; without them the API sends the title of the article | `image.alt` of the post |
| A payment mark | The name of the way of paying, as the API sends it | `PaymentMarks` |
| A photo of a report | "Photo 1"; a photo not yet sent, the name of its file | `issues.photoAlt` |
| The Radhe mark that stands in for a missing picture; an order's stack of small pictures | `alt=""` | Decoration: the caption or the text beside it says what there is to say |

**Not read twice.** Where a picture stands beside the name of what it shows (a card, a cart line, a search entry, an order line, a category or brand tile), its tile is `aria-hidden`: the description is in the page for search engines and for a picture that is saved or shared, and a screen reader says the name once, from the text. A thumbnail of the gallery is a button with a name of its own ("Picture 2 of 3"). The large picture of the product page, a banner, the logo and a blog picture are read aloud.

What only the admin can write: the words on a banner, and a product picture that shows something other than the pack (the back of it, a serving). The admin panel has a field for the description of every picture, in English and German.

## Product pictures

`ProductImage` (`src/components/catalogue/product-image.tsx`) renders a picture of the API. The API delivers three WebP sizes (320, 800 and 1600 px wide) with their dimensions; `srcSetOf` (`src/lib/catalogue/pictures.ts`) builds the `srcset`, the medium size is the `src`, and the addresses are used exactly as given.

| Prop | Meaning |
| --- | --- |
| `image` | The API's picture, or `null` |
| `alt` | What is on the picture; required. For a product `productImageAlt` ([picture descriptions](#picture-descriptions)) |
| `sizes` | How wide the picture is shown, as for `<img sizes>`; required |
| `priority` | `true`: `loading="eager"` and `fetchPriority="high"` (the main picture of a page). `"eager"`: at once, but not ahead of another picture that heads the page. Default: lazy |
| `fallbackLabel` | The caption under the mark when there is no picture; `""` for none (small tiles) |

The picture is `object-contain` on a white tile with padding, never cropped, and decoded asynchronously. A pack size that cannot be ordered shows it at 40% opacity in greyscale.

| Place | `sizes` | Tile |
| --- | --- | --- |
| A card in a grid | `(min-width: 1344px) 268px, (min-width: 1024px) 22vw, (min-width: 768px) 30vw, 46vw` | Square, `rounded-lg`, `p-3`; the first four of a grid load at once |
| A card in a row | `(min-width: 1344px) 228px, (min-width: 1280px) 18vw, (min-width: 1024px) 22vw, (min-width: 640px) 30vw, 44vw` | The same |
| The gallery of the product page (`GALLERY_SIZES` in `src/components/catalogue/product-gallery.tsx`) | `(min-width: 1344px) 500px, (min-width: 1024px) 38vw, (min-width: 768px) 44vw, 88vw` | A square on the white card of the pictures, without an outline or corners of its own; the first picture of a size loads at once. A single picture is up to 556 px wide on a wide screen: the value stays `500px`, so that a screen of one and a half pixels per pixel keeps the 800 px file |
| The same picture enlarged (`ZOOM_SIZES`) | `(min-width: 1344px) 1000px, 76vw` | The same tile; the picture is drawn at twice its size, so the browser takes the file that is sharp at that width. Set only once the customer zooms |
| A thumbnail of the gallery | `76px` | 58 px in the row under the picture; from `lg` as wide as the strip at its left (76 px less its padding); corners of 14 px |
| A cart line | `80px` | 64 px on phones, 76 px from `sm`, `rounded-md` |
| A search entry | `52px` | 52 px, `rounded-sm` |
| A line of the header's cart | `54px` | 54 px, `rounded-sm` |

The largest width named is that of the page's container (84 rem, 1344 px): beyond it a card stays as wide as it is.

### When there is no picture

| Case | What shows |
| --- | --- |
| The pack size has no picture (`image` is `null`) | The Radhe mark at 30% opacity (52% of the tile, at most 160 px) on a soft white glow, with `fallbackLabel` under it in small capitals |
| The file cannot be loaded (the API deleted it after the page was rendered) | The same, instead of the browser's broken-picture sign; checked on `error` and once when the picture is on the page |
| Another size of the product has a picture | Still the mark: a size is never shown with the picture of another size |

The rules behind this are in [features/product-page.md](../features/product-page.md).

## Other pictures

| Picture | Component | How it is shown |
| --- | --- | --- |
| A category | `CategoryCard` (`src/components/catalogue/category-card.tsx`) | 4:3 tile; the category's own picture fills it cropped (`object-cover`) on mist; without one, the picture of its first product stands in on white, uncropped; without either, the mark at 25% opacity. Drawn by `CategoryPicture` |
| A brand | `BrandCard` (`src/components/catalogue/brand-card.tsx`) | The same 4:3 tile; the picture the API sends for the brand (one of its products) stands on white, uncropped; without one, the mark at 25% opacity. Drawn by `PictureTile` |
| A category on the page of all categories | `CategoryPicture` in `DirectoryCard` (`src/components/catalogue/category-directory.tsx`) | A tile of four to three, as wide as the card allows (214 by 161 px at 1280 px, with five cards to a line; 227 by 170 px at most); the category's own picture fills it cropped; without one, the category's icon (`CategoryIcon`) in leaf in a round medallion of glass, half the tile high, on a wash from leaf to mist. No product picture stands in here |
| A banner | `HeroCarousel` (`src/components/home/hero-carousel.tsx`) | In a box of its own ratio, never cropped, `sizes="100vw"`; the first loads at once with high priority |
| A post | `PostImage` (`src/components/blog/post-image.tsx`) | Fills its box cropped; without a picture the mark at 30% on mist |

All take the API's three ready-made sizes in a `srcset`, as the product pictures do, and reserve their place by `width` and `height` or an aspect ratio, so the page does not jump when they arrive.

## Placeholders while loading

Content that is on its way is a `Skeleton` in the shape of what will come: a `cloud` block with a band of light passing over it ([motion.md](motion.md)). Pictures themselves have no blurred preview: the white or mist tile holds the place.

## Formats

| Kind | Format |
| --- | --- |
| Product, category, banner and post pictures | WebP, from the API |
| The logo | WebP (`public/brand`), PNG and SVG sources (`logo/`) |
| Icons of the interface | Inline SVG from `lucide-react`; the spark of the chat button and the marks of the social networks as inline SVG; the payment marks as SVG files of `public/payment-marks` |
| The brand icon | ICO, SVG and PNG |
| The social picture | JPEG, 1200 by 630 px |

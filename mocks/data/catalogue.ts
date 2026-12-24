// Fixture catalogue of the mock API. The records are stored the way the real
// backend stores them (translated fields as `{ en, de }`, money in cents,
// VAT in basis points); `views.ts` turns them into the answers of the store
// API. Everything here is invented sample data for development and tests.

export interface Translated {
  en: string;
  de: string;
}

export interface CategoryRecord {
  id: string;
  parentId: string | null;
  slug: Translated;
  name: Translated;
  tagline: Translated | null;
  description: Translated | null;
  /**
   * The long description (doc category-descriptions): HTML per language,
   * as the API stores it after cleaning. A language that is missing has
   * none; the shop never gets the other language in its place.
   */
  richDescription: Partial<Translated> | null;
  sortOrder: number;
  /** How the store lists the category when a request sends no `view`. */
  listingView: "product" | "variants_by_product" | "variants_by_size";
  /** The colour of the category's placeholder picture; `null` for none. */
  tint: string | null;
}

/**
 * One picture of a pack size (doc VARIANT_IMAGES). The mock has no files:
 * the picture is drawn from its tint when it is asked for.
 */
export interface PictureRecord {
  id: string;
  tint: string;
  /** The admin's description; `null`: the name with the pack size. */
  alt: Translated | null;
}

/**
 * One pack size of a product: its own article number, price, stock, URL
 * and pictures.
 */
export interface VariantRecord {
  id: string;
  sku: string;
  gtin: string | null;
  packValue: number;
  packUnit: "g" | "kg" | "ml" | "l" | "pcs";
  regularPrice: number;
  salePrice: number | null;
  /**
   * What an automatic discount of the brand or category makes of the price
   * (automatic-discounts.md 3 and 4): the price of the rule, and the lowest
   * price of the 30 days before it began. `null`: no rule reaches the size.
   */
  automatic: { price: number; priorPrice: number } | null;
  /** The admin's switch for this one size. */
  isEnabled: boolean;
  /** Packs in stock; 0 is sold out. Nothing is reserved before a payment. */
  stock: number;
  /** The gallery of this size, the main picture first; empty: none yet. */
  pictures: PictureRecord[];
}

/** A product with its pack sizes; the texts and the limits are the product's. */
export interface ProductRecord {
  id: string;
  /** The base of the URLs of its sizes, per language ("basmati-rice"). */
  slug: Translated;
  name: Translated;
  subtitle: Translated | null;
  shortDescription: Translated | null;
  description: Translated | null;
  brand: string | null;
  categoryId: string;
  /** The same for every size. */
  vatRate: number;
  isAvailable: boolean;
  isFeatured: boolean;
  /** Packs per order line, the same for every size. */
  minQuantity: number;
  maxQuantity: number | null;
  storageType: "ambient" | "chilled" | "frozen";
  tags: string[];
  keywords: string[];
  highlights: Translated[];
  uses: Translated[];
  food: {
    ingredients: Translated | null;
    allergens: Translated | null;
    nutrition: Translated | null;
    storageInstructions: Translated | null;
    origin: Translated | null;
    manufacturer: string | null;
  };
  publishedAt: string;
  updatedAt: string;
  sortOrder: number;
  /** The pack sizes, smallest first. */
  variants: VariantRecord[];
}

let sequence = 0;
function oid(prefix: string): string {
  sequence += 1;
  return `${prefix}${sequence.toString(16).padStart(24 - prefix.length, "0")}`;
}

const t = (en: string, de: string): Translated => ({ en, de });

// --- Categories -------------------------------------------------------------

function category(
  parentId: string | null,
  sortOrder: number,
  slug: Translated,
  name: Translated,
  tagline: Translated | null = null,
  description: Translated | null = null,
  tint: string | null = null,
): CategoryRecord {
  return {
    id: oid("66c0"),
    parentId,
    slug,
    name,
    tagline,
    description,
    richDescription: null,
    sortOrder,
    // The API's default; the admin can set another per category.
    listingView: "variants_by_size",
    tint,
  };
}

const rice = category(
  null,
  1,
  t("rice", "reis"),
  t("Rice", "Reis"),
  t("Basmati, Sona Masoori and more", "Basmati, Sona Masoori und mehr"),
  t(
    "Long-grain basmati for biryani and pulao, everyday Sona Masoori and flattened rice for breakfast.",
    "Langkorn-Basmati für Biryani und Pulao, Sona Masoori für jeden Tag und Reisflocken fürs Frühstück.",
  ),
  // The one category with a picture of its own; the others show the
  // picture of their first product in the shop, or the mark.
  "#DCE8C9",
);
const basmati = category(
  rice.id,
  1,
  t("basmati-rice", "basmati-reis"),
  t("Basmati Rice", "Basmati-Reis"),
);
const everydayRice = category(
  rice.id,
  2,
  t("everyday-rice", "alltagsreis"),
  t("Everyday Rice", "Reis für jeden Tag"),
);
const flour = category(
  null,
  2,
  t("flour", "mehl"),
  t("Flour", "Mehl"),
  t("Atta, besan and more", "Atta, Besan und mehr"),
);
const pulses = category(
  null,
  3,
  t("pulses-and-lentils", "huelsenfruechte-und-linsen"),
  t("Pulses & Lentils", "Hülsenfrüchte & Linsen"),
  t("Dal for every day", "Dal für jeden Tag"),
);
const spices = category(
  null,
  4,
  t("spices", "gewuerze"),
  t("Spices", "Gewürze"),
  t("Whole, ground and blended", "Ganz, gemahlen und gemischt"),
);
const wholeSpices = category(
  spices.id,
  1,
  t("whole-spices", "ganze-gewuerze"),
  t("Whole Spices", "Ganze Gewürze"),
);
const groundSpices = category(
  spices.id,
  2,
  t("ground-spices", "gemahlene-gewuerze"),
  t("Ground Spices", "Gemahlene Gewürze"),
);
const masalas = category(
  spices.id,
  3,
  t("masala-blends", "masala-mischungen"),
  t("Masala Blends", "Masala-Mischungen"),
);
const snacks = category(
  null,
  5,
  t("snacks", "snacks"),
  t("Snacks", "Snacks"),
  t("Namkeen, chips and khakhra", "Namkeen, Chips und Khakhra"),
);
const fruit = category(
  null,
  6,
  t("fresh-fruit", "frisches-obst"),
  t("Fresh Fruit", "Frisches Obst"),
  t("Mango season, flown in", "Mangosaison, eingeflogen"),
);
const drinks = category(
  null,
  7,
  t("tea-and-drinks", "tee-und-getraenke"),
  t("Tea & Drinks", "Tee & Getränke"),
);
const dairy = category(
  null,
  8,
  t("ghee-and-dairy", "ghee-und-milchprodukte"),
  t("Ghee & Dairy", "Ghee & Milchprodukte"),
);
const frozen = category(
  null,
  9,
  t("frozen", "tiefkuehl"),
  t("Frozen", "Tiefkühl"),
  t("Parathas and ready to cook", "Parathas und Kochfertiges"),
);

// The long descriptions. "Rice" has one in both languages, with every
// kind of formatting the editor of the admin panel writes; "Spices" has an
// English one only, so its German page shows none; the others have none.
rice.richDescription = {
  en: [
    "<h2>Rice from India, for every dish</h2>",
    "<p>Rice is on the table every day in most Indian homes. We keep <strong>long-grain basmati</strong> for biryani and pulao, <em>Sona Masoori</em> for the daily meal and flattened rice (<u>poha</u>) for breakfast.</p>",
    "<h3>Which rice for which dish</h3>",
    "<ul><li>Basmati: biryani, pulao, jeera rice</li><li>Sona Masoori: plain rice with dal, lemon rice, curd rice</li><li>Poha: kanda poha, chivda</li></ul>",
    "<h3>How to cook basmati</h3>",
    "<ol><li>Wash the rice until the water runs clear.</li><li>Soak it for 30 minutes.</li><li>Cook 1 cup of rice in 1<sup>1</sup>/<sub>2</sub> cups of water, covered, on low heat.</li></ol>",
    "<blockquote><p>The older the grain, the better the biryani: aged basmati cooks longer and stays apart.</p></blockquote>",
    "<h4>Water and time</h4>",
    '<table><caption>For 1 cup of rice in a covered pot</caption><thead><tr><th scope="col">Rice</th><th scope="col" style="text-align:right">Water</th><th scope="col" style="text-align:right">Time</th><th scope="col">Good for</th></tr></thead><tbody><tr><th scope="row">Basmati, aged</th><td style="text-align:right">1.5 cups</td><td style="text-align:right">15 min</td><td>Biryani, pulao, jeera rice</td></tr><tr><th scope="row">Sona Masoori</th><td style="text-align:right">2 cups</td><td style="text-align:right">18 min</td><td>Plain rice with dal, lemon rice, curd rice</td></tr><tr><th scope="row">Poha, thick</th><td style="text-align:right">Rinse only</td><td style="text-align:right">5 min</td><td>Kanda poha</td></tr></tbody><tfoot><tr><td colspan="4">Let the rice rest for 5 minutes before you open the lid.</td></tr></tfoot></table>',
    "<hr>",
    '<p style="text-align:center">Looking for one kind? See our <a href="/en/category/basmati-rice">basmati rice</a>.</p>',
    '<p style="text-align:right">Prices were <s>per kilogram</s> are per pack.</p>',
    '<p style="text-align:justify">Store rice in a dry, cool place in a closed container. Kept that way it stays good for many months, and basmati even gains aroma with time.</p>',
    '<p>More about basmati: <a href="https://en.wikipedia.org/wiki/Basmati" target="_blank" rel="noopener noreferrer">https://en.wikipedia.org/wiki/Basmati</a></p>',
  ].join(""),
  de: [
    "<h2>Reis aus Indien, für jedes Gericht</h2>",
    "<p>In den meisten indischen Familien steht jeden Tag Reis auf dem Tisch. Wir führen <strong>Langkorn-Basmati</strong> für Biryani und Pulao, <em>Sona Masoori</em> für jeden Tag und Reisflocken (<u>Poha</u>) fürs Frühstück.</p>",
    "<h3>Welcher Reis für welches Gericht</h3>",
    "<ul><li>Basmati: Biryani, Pulao, Jeera-Reis</li><li>Sona Masoori: Reis zu Dal, Zitronenreis, Joghurtreis</li><li>Poha: Kanda Poha, Chivda</li></ul>",
    "<h3>So kochen Sie Basmati</h3>",
    "<ol><li>Waschen Sie den Reis, bis das Wasser klar bleibt.</li><li>Weichen Sie ihn 30 Minuten ein.</li><li>Kochen Sie 1 Tasse Reis in 1<sup>1</sup>/<sub>2</sub> Tassen Wasser, zugedeckt, bei schwacher Hitze.</li></ol>",
    "<blockquote><p>Je älter das Korn, desto besser das Biryani: gereifter Basmati kocht länger und bleibt körnig.</p></blockquote>",
    "<h4>Wasser und Zeit</h4>",
    '<table><caption>Für 1 Tasse Reis im geschlossenen Topf</caption><thead><tr><th scope="col">Reis</th><th scope="col" style="text-align:right">Wasser</th><th scope="col" style="text-align:right">Zeit</th><th scope="col">Passt zu</th></tr></thead><tbody><tr><th scope="row">Basmati, gereift</th><td style="text-align:right">1,5 Tassen</td><td style="text-align:right">15 Min.</td><td>Biryani, Pulao, Jeera-Reis</td></tr><tr><th scope="row">Sona Masoori</th><td style="text-align:right">2 Tassen</td><td style="text-align:right">18 Min.</td><td>Reis zu Dal, Zitronenreis, Joghurtreis</td></tr><tr><th scope="row">Poha, dick</th><td style="text-align:right">Nur abspülen</td><td style="text-align:right">5 Min.</td><td>Kanda Poha</td></tr></tbody><tfoot><tr><td colspan="4">Lassen Sie den Reis 5 Minuten ruhen, bevor Sie den Deckel öffnen.</td></tr></tfoot></table>',
    "<hr>",
    '<p style="text-align:center">Sie suchen eine Sorte? Hier ist unser <a href="/de/kategorie/basmati-reis">Basmati-Reis</a>.</p>',
    '<p style="text-align:right">Die Preise gelten <s>pro Kilogramm</s> pro Packung.</p>',
    '<p style="text-align:justify">Lagern Sie Reis trocken und kühl in einem geschlossenen Behälter. So hält er sich viele Monate, und Basmati gewinnt mit der Zeit sogar an Aroma.</p>',
    '<p>Mehr über Basmati: <a href="https://de.wikipedia.org/wiki/Basmati" target="_blank" rel="noopener noreferrer">https://de.wikipedia.org/wiki/Basmati</a></p>',
  ].join(""),
};
spices.richDescription = {
  en: "<h2>Spices, whole and ground</h2><p>Whole spices keep their aroma longest. Grind them shortly before cooking, or take our ground spices and masala blends for every day.</p>",
};

export const categories: CategoryRecord[] = [
  rice,
  basmati,
  everydayRice,
  flour,
  pulses,
  spices,
  wholeSpices,
  groundSpices,
  masalas,
  snacks,
  fruit,
  drinks,
  dairy,
  frozen,
];

// --- Products ---------------------------------------------------------------

/**
 * The fixtures are written per pack size, in catalogue order; the sizes of
 * one product share a `group`, and the first seed of a group carries the
 * product's texts. `buildProducts` folds them into products.
 */
interface ProductSeed {
  sku: string;
  group: string;
  /** The URL of this size as it was; the base slug is what stands before the pack. */
  slug: Translated;
  name: Translated;
  subtitle?: Translated;
  shortDescription?: Translated;
  description?: Translated;
  brand?: string;
  categoryId: string;
  pack: [number, VariantRecord["packUnit"]];
  price: number;
  salePrice?: number;
  vatRate?: number;
  isAvailable?: boolean;
  isFeatured?: boolean;
  minQuantity?: number;
  maxQuantity?: number;
  /** Packs in stock; plenty when not said. */
  stock?: number;
  /** Radhe Foods switched this one size off. */
  isEnabled?: boolean;
  gtin?: string;
  storageType?: ProductRecord["storageType"];
  tags?: string[];
  keywords?: string[];
  highlights?: Translated[];
  uses?: Translated[];
  ingredients?: Translated;
  allergens?: Translated;
  origin?: Translated;
  /** The tint of this size's main picture; `null`: the size has none yet. */
  tint: string | null;
  /** Further pictures of this size, after the main one, in their order. */
  morePictures?: { tint: string; alt?: Translated }[];
}

/**
 * The pictures of a size. Their ids are made from the size's own id, so
 * that a picture more or less leaves every other id of the fixtures as it
 * was.
 */
function picturesOf(variantId: string, seed: ProductSeed): PictureRecord[] {
  if (seed.tint === null) return [];
  const seeds: { tint: string; alt?: Translated }[] = [
    { tint: seed.tint },
    ...(seed.morePictures ?? []),
  ];
  return seeds.map((picture, index) => ({
    id: `66f9${index.toString(16).padStart(2, "0")}${variantId.slice(6)}`,
    tint: picture.tint,
    alt: picture.alt ?? null,
  }));
}

const INDIA = t("India", "Indien");
const STORE_DRY = t("Store in a cool, dry place.", "Kühl und trocken lagern.");

/** The pack of a seed's slug ("-5-kg", "-5-pieces"): the base slug stands before it. */
const PACK_SUFFIX = /-\d+(?:-\d+)?-(?:kg|g|ml|l|pcs|pieces|stk|stueck)$/;
const baseSlugOf = (slug: Translated): Translated => ({
  en: slug.en.replace(PACK_SUFFIX, ""),
  de: slug.de.replace(PACK_SUFFIX, ""),
});

/** The quantity of a pack in its base unit (g, ml or pieces), to sort sizes. */
export function baseQuantity(value: number, unit: VariantRecord["packUnit"]) {
  return unit === "kg" || unit === "l" ? value * 1000 : value;
}

/** Folds the seeds, written per size, into products with their sizes. */
function buildProducts(seeds: ProductSeed[]): ProductRecord[] {
  const byGroup = new Map<string, ProductRecord>();
  let productOrder = 0;
  for (const seed of seeds) {
    let record = byGroup.get(seed.group);
    if (!record) {
      productOrder += 1;
      const day = String((productOrder % 27) + 1).padStart(2, "0");
      record = {
        id: oid("66e9"),
        slug: baseSlugOf(seed.slug),
        name: seed.name,
        subtitle: seed.subtitle ?? null,
        shortDescription: seed.shortDescription ?? null,
        description: seed.description ?? seed.shortDescription ?? null,
        brand: seed.brand ?? null,
        categoryId: seed.categoryId,
        vatRate: seed.vatRate ?? 700,
        isAvailable: seed.isAvailable ?? true,
        isFeatured: seed.isFeatured ?? false,
        minQuantity: seed.minQuantity ?? 1,
        maxQuantity: seed.maxQuantity ?? null,
        storageType: seed.storageType ?? "ambient",
        tags: seed.tags ?? [],
        keywords: seed.keywords ?? [],
        highlights: seed.highlights ?? [],
        uses: seed.uses ?? [],
        food: {
          ingredients: seed.ingredients ?? null,
          allergens: seed.allergens ?? null,
          nutrition: null,
          storageInstructions: seed.storageType === "frozen" ? null : STORE_DRY,
          origin: seed.origin ?? INDIA,
          manufacturer: seed.brand ?? null,
        },
        publishedAt: `2026-09-${day}T08:00:00.000Z`,
        updatedAt: "2026-09-28T09:30:00.000Z",
        sortOrder: productOrder,
        variants: [],
      };
      byGroup.set(seed.group, record);
    } else {
      // A later seed of the group may carry the fuller texts.
      record.description ??= seed.description ?? null;
      if (seed.isFeatured) record.isFeatured = true;
      if (seed.highlights?.length) record.highlights = seed.highlights;
      if (seed.uses?.length) record.uses = seed.uses;
      for (const tag of seed.tags ?? []) {
        if (!record.tags.includes(tag)) record.tags.push(tag);
      }
    }
    const variantId = oid("66f4");
    record.variants.push({
      id: variantId,
      sku: seed.sku,
      gtin: seed.gtin ?? null,
      packValue: seed.pack[0],
      packUnit: seed.pack[1],
      regularPrice: seed.price,
      salePrice: seed.salePrice ?? null,
      automatic: null,
      isEnabled: seed.isEnabled ?? true,
      stock: seed.stock ?? 120,
      pictures: picturesOf(variantId, seed),
    });
  }
  for (const record of byGroup.values()) {
    record.variants.sort(
      (a, b) =>
        baseQuantity(a.packValue, a.packUnit) -
        baseQuantity(b.packValue, b.packUnit),
    );
  }
  return [...byGroup.values()];
}

const size = (seed: ProductSeed): ProductSeed => seed;

const SEEDS: ProductSeed[] = [
  size({
    sku: "RF-00041",
    group: "basmati-india-gate",
    slug: t("basmati-rice-1-kg", "basmati-reis-1-kg"),
    name: t("Basmati Rice", "Basmati-Reis"),
    shortDescription: t("Aged long-grain rice", "Gereifter Langkornreis"),
    brand: "India Gate",
    categoryId: basmati.id,
    pack: [1, "kg"],
    price: 599,
    keywords: ["biryani", "pulao"],
    ingredients: t("Basmati rice", "Basmati-Reis"),
    tint: "#F3E6C4",
  }),
  size({
    sku: "RF-00042",
    group: "basmati-india-gate",
    slug: t("basmati-rice-5-kg", "basmati-reis-5-kg"),
    name: t("Basmati Rice", "Basmati-Reis"),
    shortDescription: t("Aged long-grain rice", "Gereifter Langkornreis"),
    description: t(
      "Extra-long grains, aged for two years so they cook fluffy and separate. The rice for biryani, pulao and every festive meal.",
      "Extralange Körner, zwei Jahre gereift, damit sie locker und körnig kochen. Der Reis für Biryani, Pulao und jedes Festessen.",
    ),
    brand: "India Gate",
    categoryId: basmati.id,
    pack: [5, "kg"],
    price: 2499,
    salePrice: 1999,
    isFeatured: true,
    tags: ["bestseller"],
    keywords: ["biryani", "pulao"],
    highlights: [
      t("Aged 2 years", "2 Jahre gereift"),
      t("Extra-long grain", "Extralanges Korn"),
    ],
    uses: [t("Biryani", "Biryani"), t("Pulao", "Pulao")],
    ingredients: t("Basmati rice", "Basmati-Reis"),
    tint: "#F3E6C4",
  }),
  size({
    sku: "RF-00051",
    group: "sona-masoori",
    slug: t("sona-masoori-rice-5-kg", "sona-masoori-reis-5-kg"),
    name: t("Sona Masoori Rice", "Sona-Masoori-Reis"),
    shortDescription: t(
      "Light medium-grain rice for every day",
      "Leichter Mittelkornreis für jeden Tag",
    ),
    brand: "Radhe",
    categoryId: everydayRice.id,
    pack: [5, "kg"],
    price: 1499,
    ingredients: t("Rice", "Reis"),
    tint: "#EFE7D2",
  }),
  size({
    sku: "RF-00052",
    group: "sona-masoori",
    slug: t("sona-masoori-rice-10-kg", "sona-masoori-reis-10-kg"),
    name: t("Sona Masoori Rice", "Sona-Masoori-Reis"),
    shortDescription: t(
      "Light medium-grain rice for every day",
      "Leichter Mittelkornreis für jeden Tag",
    ),
    brand: "Radhe",
    categoryId: everydayRice.id,
    pack: [10, "kg"],
    price: 2799,
    ingredients: t("Rice", "Reis"),
    tint: "#EFE7D2",
  }),
  size({
    sku: "RF-00060",
    group: "poha",
    slug: t("poha-flattened-rice-1-kg", "poha-reisflocken-1-kg"),
    name: t("Poha (Flattened Rice)", "Poha (Reisflocken)"),
    shortDescription: t(
      "Medium thick, for breakfast",
      "Mitteldick, fürs Frühstück",
    ),
    brand: "Radhe",
    categoryId: everydayRice.id,
    pack: [1, "kg"],
    price: 349,
    ingredients: t("Rice", "Reis"),
    tint: "#F1EDE0",
  }),
  size({
    sku: "RF-00101",
    group: "chakki-atta",
    slug: t("chakki-atta-5-kg", "chakki-atta-5-kg"),
    name: t("Chakki Atta", "Chakki Atta"),
    subtitle: t("Whole wheat flour", "Weizenvollkornmehl"),
    shortDescription: t(
      "Stone-ground whole wheat flour for soft rotis",
      "Steingemahlenes Vollkornmehl für weiche Rotis",
    ),
    brand: "Aashirvaad",
    categoryId: flour.id,
    pack: [5, "kg"],
    price: 1299,
    isFeatured: true,
    tags: ["bestseller"],
    keywords: ["roti", "chapati", "weizenmehl"],
    ingredients: t("Whole wheat flour", "Weizenvollkornmehl"),
    allergens: t("Contains gluten (wheat).", "Enthält Gluten (Weizen)."),
    tint: "#EADBC0",
  }),
  size({
    sku: "RF-00102",
    group: "chakki-atta",
    slug: t("chakki-atta-10-kg", "chakki-atta-10-kg"),
    name: t("Chakki Atta", "Chakki Atta"),
    subtitle: t("Whole wheat flour", "Weizenvollkornmehl"),
    shortDescription: t(
      "Stone-ground whole wheat flour for soft rotis",
      "Steingemahlenes Vollkornmehl für weiche Rotis",
    ),
    brand: "Aashirvaad",
    categoryId: flour.id,
    pack: [10, "kg"],
    price: 2399,
    keywords: ["roti", "chapati", "weizenmehl"],
    ingredients: t("Whole wheat flour", "Weizenvollkornmehl"),
    allergens: t("Contains gluten (wheat).", "Enthält Gluten (Weizen)."),
    tint: "#EADBC0",
  }),
  size({
    sku: "RF-00110",
    group: "besan",
    slug: t("besan-gram-flour-1-kg", "besan-kichererbsenmehl-1-kg"),
    name: t("Besan (Gram Flour)", "Besan (Kichererbsenmehl)"),
    shortDescription: t(
      "Finely milled chickpea flour",
      "Fein gemahlenes Kichererbsenmehl",
    ),
    brand: "Radhe",
    categoryId: flour.id,
    pack: [1, "kg"],
    price: 399,
    keywords: ["pakora", "chickpea"],
    ingredients: t("Chickpeas", "Kichererbsen"),
    tint: "#F2DFA3",
  }),
  size({
    sku: "RF-00201",
    group: "toor-dal",
    slug: t("toor-dal-1-kg", "toor-dal-1-kg"),
    name: t("Toor Dal", "Toor Dal"),
    subtitle: t("Split pigeon peas", "Geschälte Straucherbsen"),
    shortDescription: t(
      "The dal for sambar and everyday dal",
      "Das Dal für Sambar und jeden Tag",
    ),
    brand: "Radhe",
    categoryId: pulses.id,
    pack: [1, "kg"],
    price: 449,
    isFeatured: true,
    keywords: ["arhar", "linsen"],
    ingredients: t("Split pigeon peas", "Geschälte Straucherbsen"),
    tint: "#EFD27A",
  }),
  size({
    sku: "RF-00202",
    group: "toor-dal",
    slug: t("toor-dal-2-kg", "toor-dal-2-kg"),
    name: t("Toor Dal", "Toor Dal"),
    subtitle: t("Split pigeon peas", "Geschälte Straucherbsen"),
    shortDescription: t(
      "The dal for sambar and everyday dal",
      "Das Dal für Sambar und jeden Tag",
    ),
    brand: "Radhe",
    categoryId: pulses.id,
    pack: [2, "kg"],
    price: 849,
    keywords: ["arhar", "linsen"],
    ingredients: t("Split pigeon peas", "Geschälte Straucherbsen"),
    tint: "#EFD27A",
  }),
  size({
    sku: "RF-00210",
    group: "moong-dal",
    slug: t("moong-dal-1-kg", "moong-dal-1-kg"),
    name: t("Moong Dal (Green Gram)", "Moong Dal (Mungbohnen)"),
    subtitle: t("Split mung beans", "Geschälte Mungbohnen"),
    shortDescription: t("Light and quick to cook", "Leicht und schnell gar"),
    brand: "Radhe",
    categoryId: pulses.id,
    pack: [1, "kg"],
    price: 479,
    ingredients: t("Split mung beans", "Geschälte Mungbohnen"),
    // No picture yet: the shop shows its fallback.
    tint: null,
  }),
  size({
    sku: "RF-00220",
    group: "chana-dal",
    slug: t("chana-dal-1-kg", "chana-dal-1-kg"),
    name: t("Chana Dal", "Chana Dal"),
    subtitle: t("Split chickpeas", "Geschälte Kichererbsen"),
    shortDescription: t("Nutty and firm", "Nussig und bissfest"),
    brand: "Radhe",
    categoryId: pulses.id,
    pack: [1, "kg"],
    price: 399,
    salePrice: 349,
    ingredients: t("Split chickpeas", "Geschälte Kichererbsen"),
    tint: "#E8CC6E",
  }),
  size({
    sku: "RF-00301",
    group: "cumin-seeds",
    slug: t("cumin-seeds-100-g", "kreuzkuemmel-ganz-100-g"),
    name: t("Cumin Seeds", "Kreuzkümmel, ganz"),
    shortDescription: t("Whole jeera", "Ganze Jeera"),
    brand: "Radhe",
    categoryId: wholeSpices.id,
    pack: [100, "g"],
    price: 199,
    keywords: ["jeera", "kümmel"],
    ingredients: t("Cumin", "Kreuzkümmel"),
    tint: "#D9C49A",
  }),
  size({
    sku: "RF-00302",
    group: "cumin-seeds",
    slug: t("cumin-seeds-400-g", "kreuzkuemmel-ganz-400-g"),
    name: t("Cumin Seeds", "Kreuzkümmel, ganz"),
    shortDescription: t("Whole jeera", "Ganze Jeera"),
    brand: "Radhe",
    categoryId: wholeSpices.id,
    pack: [400, "g"],
    price: 599,
    keywords: ["jeera", "kümmel"],
    ingredients: t("Cumin", "Kreuzkümmel"),
    tint: "#D9C49A",
  }),
  size({
    sku: "RF-00311",
    group: "turmeric-powder",
    slug: t("turmeric-powder-100-g", "kurkuma-gemahlen-100-g"),
    name: t("Turmeric Powder", "Kurkuma, gemahlen"),
    shortDescription: t(
      "Bright and earthy haldi",
      "Leuchtendes, erdiges Haldi",
    ),
    brand: "MDH",
    categoryId: groundSpices.id,
    pack: [100, "g"],
    price: 179,
    keywords: ["haldi", "gelbwurz"],
    ingredients: t("Turmeric", "Kurkuma"),
    tint: "#F2C14E",
  }),
  size({
    sku: "RF-00312",
    group: "turmeric-powder",
    slug: t("turmeric-powder-400-g", "kurkuma-gemahlen-400-g"),
    name: t("Turmeric Powder", "Kurkuma, gemahlen"),
    shortDescription: t(
      "Bright and earthy haldi",
      "Leuchtendes, erdiges Haldi",
    ),
    brand: "MDH",
    categoryId: groundSpices.id,
    pack: [400, "g"],
    price: 549,
    keywords: ["haldi", "gelbwurz"],
    ingredients: t("Turmeric", "Kurkuma"),
    // The product of the fixtures that shows pictures per pack size (doc
    // VARIANT_IMAGES): the 100 g box has one picture, this bag has three
    // of another colour, and the 1 kg bag below has none.
    tint: "#E8A33D",
    morePictures: [
      {
        tint: "#F6DFA4",
        alt: t("Back of the 400 g bag", "Rückseite des 400-g-Beutels"),
      },
      { tint: "#D98E2B" },
    ],
  }),
  size({
    sku: "RF-00313",
    group: "turmeric-powder",
    slug: t("turmeric-powder-1-kg", "kurkuma-gemahlen-1-kg"),
    name: t("Turmeric Powder", "Kurkuma, gemahlen"),
    shortDescription: t(
      "Bright and earthy haldi",
      "Leuchtendes, erdiges Haldi",
    ),
    brand: "MDH",
    categoryId: groundSpices.id,
    pack: [1, "kg"],
    price: 1199,
    keywords: ["haldi", "gelbwurz"],
    ingredients: t("Turmeric", "Kurkuma"),
    tint: null,
  }),
  size({
    sku: "RF-00321",
    group: "red-chilli-powder",
    slug: t("red-chilli-powder-100-g", "chilipulver-rot-100-g"),
    name: t("Red Chilli Powder", "Chilipulver, rot"),
    shortDescription: t(
      "Hot Kashmiri-style chilli",
      "Scharfes Chili nach Kaschmir-Art",
    ),
    brand: "MDH",
    categoryId: groundSpices.id,
    pack: [100, "g"],
    price: 189,
    keywords: ["mirch", "chili"],
    ingredients: t("Red chilli", "Rote Chili"),
    tint: "#E7A08A",
  }),
  size({
    sku: "RF-00331",
    group: "garam-masala",
    slug: t("garam-masala-100-g", "garam-masala-100-g"),
    name: t("Garam Masala", "Garam Masala"),
    shortDescription: t(
      "Warm blend of twelve spices",
      "Warme Mischung aus zwölf Gewürzen",
    ),
    brand: "MDH",
    categoryId: masalas.id,
    pack: [100, "g"],
    price: 249,
    isFeatured: true,
    ingredients: t(
      "Coriander, cumin, black pepper, cardamom, cinnamon, cloves, nutmeg, bay leaf, mace, fennel, ginger, star anise",
      "Koriander, Kreuzkümmel, schwarzer Pfeffer, Kardamom, Zimt, Nelken, Muskat, Lorbeer, Macis, Fenchel, Ingwer, Sternanis",
    ),
    tint: "#C9A27E",
  }),
  size({
    sku: "RF-00401",
    group: "banana-chips",
    slug: t("banana-chips-200-g", "bananenchips-200-g"),
    name: t("Banana Chips", "Bananenchips"),
    shortDescription: t(
      "Kerala style, lightly salted",
      "Nach Kerala-Art, leicht gesalzen",
    ),
    brand: "Radhe",
    categoryId: snacks.id,
    pack: [200, "g"],
    price: 399,
    tags: ["new"],
    ingredients: t(
      "Bananas, coconut oil, salt, turmeric",
      "Bananen, Kokosöl, Salz, Kurkuma",
    ),
    tint: "#F4D98B",
  }),
  size({
    sku: "RF-00410",
    stock: 37,
    group: "aloo-bhujia",
    slug: t("aloo-bhujia-400-g", "aloo-bhujia-400-g"),
    name: t("Aloo Bhujia", "Aloo Bhujia"),
    shortDescription: t(
      "Crisp potato and gram flour noodles",
      "Knusprige Nudeln aus Kartoffel und Kichererbsenmehl",
    ),
    brand: "Haldiram's",
    categoryId: snacks.id,
    pack: [400, "g"],
    price: 449,
    maxQuantity: 12,
    keywords: ["namkeen"],
    ingredients: t(
      "Potatoes, gram flour, vegetable oil, salt, spices",
      "Kartoffeln, Kichererbsenmehl, Pflanzenöl, Salz, Gewürze",
    ),
    tint: "#F0CF86",
  }),
  size({
    sku: "RF-00420",
    stock: 8,
    group: "methi-khakhra",
    slug: t("methi-khakhra-200-g", "methi-khakhra-200-g"),
    name: t("Methi Khakhra", "Methi Khakhra"),
    shortDescription: t(
      "Thin roasted wheat crisps with fenugreek",
      "Dünne geröstete Weizenfladen mit Bockshornklee",
    ),
    // "flower" stands in this description alone: the search finds the
    // product by it and asks "Did you mean flour?" (doc 28.3).
    description: t(
      "Thin roasted wheat crisps with fenugreek, pressed until they are as light as a flower petal.",
      "Dünne geröstete Weizenfladen mit Bockshornklee, gepresst, bis sie so leicht sind wie ein Blütenblatt.",
    ),
    brand: "Radhe",
    categoryId: snacks.id,
    pack: [200, "g"],
    price: 299,
    minQuantity: 2,
    ingredients: t(
      "Wheat flour, fenugreek leaves, oil, salt, spices",
      "Weizenmehl, Bockshornkleeblätter, Öl, Salz, Gewürze",
    ),
    allergens: t("Contains gluten (wheat).", "Enthält Gluten (Weizen)."),
    tint: "#E5D2A8",
  }),
  size({
    sku: "RF-00501",
    stock: 0,
    group: "kesar-mango",
    slug: t("kesar-mango-box-3-kg", "kesar-mango-kiste-3-kg"),
    name: t("Kesar Mango, Box", "Kesar-Mango, Kiste"),
    shortDescription: t(
      "Fragrant saffron-coloured mangoes from Gujarat",
      "Duftende safranfarbene Mangos aus Gujarat",
    ),
    brand: "Radhe",
    categoryId: fruit.id,
    pack: [3, "kg"],
    price: 2499,
    isFeatured: true,
    storageType: "chilled",
    tags: ["seasonal"],
    origin: t("Gujarat, India", "Gujarat, Indien"),
    tint: "#F6C667",
  }),
  size({
    sku: "RF-00502",
    group: "alphonso-mango",
    slug: t("alphonso-mango-box-3-kg", "alphonso-mango-kiste-3-kg"),
    name: t("Alphonso Mango, Box", "Alphonso-Mango, Kiste"),
    shortDescription: t(
      "The king of mangoes from Ratnagiri",
      "Die Königin der Mangos aus Ratnagiri",
    ),
    brand: "Radhe",
    categoryId: fruit.id,
    pack: [3, "kg"],
    price: 2999,
    storageType: "chilled",
    tags: ["seasonal"],
    origin: t("Maharashtra, India", "Maharashtra, Indien"),
    tint: "#F7B955",
  }),
  size({
    sku: "RF-00601",
    group: "masala-chai",
    slug: t("masala-chai-250-g", "masala-chai-250-g"),
    name: t("Masala Chai", "Masala Chai"),
    shortDescription: t(
      "Strong Assam tea with cardamom and ginger",
      "Kräftiger Assam-Tee mit Kardamom und Ingwer",
    ),
    brand: "Wagh Bakri",
    categoryId: drinks.id,
    pack: [250, "g"],
    price: 549,
    keywords: ["tee", "tea"],
    ingredients: t(
      "Black tea, cardamom, ginger, cloves, black pepper",
      "Schwarzer Tee, Kardamom, Ingwer, Nelken, schwarzer Pfeffer",
    ),
    tint: "#D8B48C",
  }),
  size({
    sku: "RF-00610",
    group: "mango-drink",
    slug: t("mango-drink-1-l", "mango-getraenk-1-l"),
    name: t("Mango Drink", "Mango-Getränk"),
    shortDescription: t("Sweet mango fruit drink", "Süßes Mango-Fruchtgetränk"),
    brand: "Frooti",
    categoryId: drinks.id,
    pack: [1, "l"],
    price: 249,
    vatRate: 1900,
    ingredients: t(
      "Water, mango pulp (19%), sugar, acidifier citric acid",
      "Wasser, Mangomark (19 %), Zucker, Säuerungsmittel Citronensäure",
    ),
    tint: "#F9CE74",
  }),
  size({
    sku: "RF-00701",
    group: "ghee",
    slug: t("pure-ghee-500-ml", "reines-ghee-500-ml"),
    name: t("Pure Ghee", "Reines Ghee"),
    shortDescription: t(
      "Clarified butter from cow's milk",
      "Butterschmalz aus Kuhmilch",
    ),
    brand: "Amul",
    categoryId: dairy.id,
    pack: [500, "ml"],
    price: 999,
    ingredients: t("Milk fat", "Milchfett"),
    allergens: t("Contains milk.", "Enthält Milch."),
    tint: "#F5E29B",
  }),
  size({
    sku: "RF-00702",
    group: "ghee",
    slug: t("pure-ghee-1-l", "reines-ghee-1-l"),
    name: t("Pure Ghee", "Reines Ghee"),
    shortDescription: t(
      "Clarified butter from cow's milk",
      "Butterschmalz aus Kuhmilch",
    ),
    brand: "Amul",
    categoryId: dairy.id,
    pack: [1, "l"],
    price: 1899,
    salePrice: 1699,
    ingredients: t("Milk fat", "Milchfett"),
    allergens: t("Contains milk.", "Enthält Milch."),
    tint: "#F5E29B",
  }),
  size({
    sku: "RF-00710",
    group: "paneer",
    slug: t("paneer-500-g", "paneer-500-g"),
    name: t("Paneer", "Paneer"),
    shortDescription: t("Fresh Indian cheese", "Indischer Frischkäse"),
    brand: "Radhe",
    categoryId: dairy.id,
    pack: [500, "g"],
    price: 599,
    isAvailable: false,
    storageType: "chilled",
    ingredients: t(
      "Milk, acidifier citric acid",
      "Milch, Säuerungsmittel Citronensäure",
    ),
    allergens: t("Contains milk.", "Enthält Milch."),
    origin: t("Germany", "Deutschland"),
    tint: "#F4F0E6",
  }),
  size({
    sku: "RF-00801",
    group: "paratha",
    slug: t("plain-paratha-5-pieces", "paratha-natur-5-stueck"),
    name: t("Plain Paratha", "Paratha, natur"),
    shortDescription: t(
      "Flaky layered flatbread, ready for the pan",
      "Blättriges Fladenbrot, fertig für die Pfanne",
    ),
    brand: "Radhe",
    categoryId: frozen.id,
    pack: [5, "pcs"],
    price: 349,
    storageType: "frozen",
    ingredients: t(
      "Wheat flour, water, vegetable oil, salt, sugar",
      "Weizenmehl, Wasser, Pflanzenöl, Salz, Zucker",
    ),
    allergens: t("Contains gluten (wheat).", "Enthält Gluten (Weizen)."),
    tint: "#EBDCC0",
  }),
];

export const products: ProductRecord[] = buildProducts(SEEDS);

const bySku = new Map(
  products.flatMap((p) => p.variants.map((v) => [v.sku, v.id] as const)),
);
const idOf = (sku: string): string => {
  const found = bySku.get(sku);
  if (!found) throw new Error(`Unknown SKU in fixtures: ${sku}`);
  return found;
};

/** Pack-size ids (`variantId`) by SKU, for tests and the seeded demo data. */
export const SKU = {
  basmati1kg: idOf("RF-00041"),
  basmati5kg: idOf("RF-00042"),
  chakkiAtta5kg: idOf("RF-00101"),
  toorDal1kg: idOf("RF-00201"),
  turmeric100g: idOf("RF-00311"),
  turmeric400g: idOf("RF-00312"),
  turmeric1kg: idOf("RF-00313"),
  bhujia: idOf("RF-00410"),
  khakhra: idOf("RF-00420"),
  kesarMango: idOf("RF-00501"),
  alphonsoMango: idOf("RF-00502"),
  mangoDrink: idOf("RF-00610"),
  paneer: idOf("RF-00710"),
} as const;

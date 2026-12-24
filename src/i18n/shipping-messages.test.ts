import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import de from "../../messages/de.json";
import en from "../../messages/en.json";

// The texts of delivery by the box
// (doc/BOX_BASED_SHIPPING_WEB_INTEGRATION.md, 5, 6, 9 and 10), written out
// in both languages with one and with several boxes: a plural or an
// ordinal that reads wrong, or a message that does not parse, shows here
// and not in a cart that happens to need five boxes.
//
// The wording under the button is the owner's (2026-11-20): "ships free",
// "… space available in the 2nd box", "Add … more to unlock free shipping
// for the next box", "2 boxes: 1 free, 1 chargeable"; never "1 box free"
// or "1 box available". Since 2026-11-30 every box is a pill ("Box Pills").

const english = createTranslator({ locale: "en", messages: en });
const german = createTranslator({ locale: "de", messages: de });
const b = (chunks: string) => `<b>${chunks}</b>`;

describe("the pill of a box", () => {
  it("names one box and several, by their place", () => {
    expect(english("shipping.boxesTitle", { count: 1 })).toBe("Your box");
    expect(english("shipping.boxesTitle", { count: 4 })).toBe("Your boxes");
    expect(german("shipping.boxesTitle", { count: 1 })).toBe("Ihre Box");
    expect(german("shipping.boxesTitle", { count: 4 })).toBe("Ihre Boxen");
    expect(english("shipping.pillBox", { number: 1 })).toBe("1st box");
    expect(english("shipping.pillBox", { number: 2 })).toBe("2nd box");
    expect(english("shipping.pillBox", { number: 3 })).toBe("3rd box");
    expect(english("shipping.pillBox", { number: 11 })).toBe("11th box");
    expect(english("shipping.pillBox", { number: 22 })).toBe("22nd box");
    expect(german("shipping.pillBox", { number: 3 })).toBe("3. Box");
    expect(english("shipping.separate")).toBe("Separate parcel");
    expect(german("shipping.separate")).toBe("Eigenes Paket");
  });

  it("says that it ships free, and what it weighs of what it may weigh", () => {
    expect(english("shipping.pillFree")).toBe("Free shipping");
    expect(german("shipping.pillFree")).toBe("Kostenloser Versand");
    expect(
      english("shipping.pillWeight", { weight: "2.1 kg", max: "25 kg" }),
    ).toBe("2.1 kg of 25 kg");
    expect(
      german("shipping.pillWeight", { weight: "2,1 kg", max: "25 kg" }),
    ).toBe("2,1 kg von 25 kg");
  });

  it("counts the boxes that are not listed, and says when a weight is a guess", () => {
    expect(english("shipping.more", { count: 10 })).toBe("… and 10 more");
    expect(german("shipping.more", { count: 10 })).toBe("… und 10 weitere");
    expect(english("shipping.approximate")).toBe("Weight is approximate.");
    expect(german("shipping.approximate")).toBe("Gewicht ungefähr.");
  });
});

describe("the sentence under the pills", () => {
  it("says how much room is left, in the box the next goods go into", () => {
    expect(
      english.markup("shipping.spaceIn", {
        count: 1,
        number: 1,
        room: "22.9 kg",
        b,
      }),
    ).toBe("<b>22.9 kg</b> space available in your box.");
    expect(
      english.markup("shipping.spaceIn", {
        count: 2,
        number: 2,
        room: "19.9 kg",
        b,
      }),
    ).toBe("<b>19.9 kg</b> space available in the 2nd box.");
    expect(
      english.markup("shipping.spaceIn", {
        count: 4,
        number: 3,
        room: "1 kg",
        b,
      }),
    ).toBe("<b>1 kg</b> space available in the 3rd box.");
    expect(
      english.markup("shipping.spaceIn", {
        count: 12,
        number: 11,
        room: "1 kg",
        b,
      }),
    ).toBe("<b>1 kg</b> space available in the 11th box.");
    expect(
      german.markup("shipping.spaceIn", {
        count: 1,
        number: 1,
        room: "22,9 kg",
        b,
      }),
    ).toBe("<b>22,9 kg</b> Platz frei in Ihrer Box.");
    expect(
      german.markup("shipping.spaceIn", {
        count: 2,
        number: 2,
        room: "5 kg",
        b,
      }),
    ).toBe("<b>5 kg</b> Platz frei in der 2. Box.");
  });

  it("says that the box is full", () => {
    expect(english("shipping.spaceFullIn", { count: 1, number: 1 })).toBe(
      "Your box is full. The next item starts a new box.",
    );
    expect(english("shipping.spaceFullIn", { count: 3, number: 2 })).toBe(
      "The 2nd box is full. The next item starts a new box.",
    );
    expect(german("shipping.spaceFullIn", { count: 1, number: 1 })).toBe(
      "Ihre Box ist voll. Der nächste Artikel kommt in eine neue Box.",
    );
    expect(german("shipping.spaceFullIn", { count: 3, number: 2 })).toBe(
      "Die 2. Box ist voll. Der nächste Artikel kommt in eine neue Box.",
    );
  });

  it("says what is missing for the next free box", () => {
    expect(
      english.markup("shipping.unlock", { count: 1, amount: "€29.00", b }),
    ).toBe("Add <b>€29.00</b> more to unlock free shipping.");
    expect(
      english.markup("shipping.unlock", { count: 2, amount: "€38.50", b }),
    ).toBe("Add <b>€38.50</b> more to unlock free shipping for the next box.");
    expect(
      german.markup("shipping.unlock", { count: 1, amount: "29,00 €", b }),
    ).toBe("Noch <b>29,00 €</b> bis zur kostenlosen Lieferung.");
    expect(
      german.markup("shipping.unlock", { count: 2, amount: "19,00 €", b }),
    ).toBe(
      "Noch <b>19,00 €</b>, dann wird die nächste Box kostenlos geliefert.",
    );
  });

  it("names a free-delivery code", () => {
    expect(english("shipping.byCode", { code: "FREESHIP" })).toBe(
      "Free with code FREESHIP.",
    );
    expect(german("shipping.byCode", { code: "FREESHIP" })).toBe(
      "Kostenlos mit Code FREESHIP.",
    );
  });

  it("never says '1 box free' or '1 box available'", () => {
    for (const messages of [en.shipping, de.shipping]) {
      for (const text of Object.values(messages)) {
        expect(text).not.toMatch(/\b1 box (free|available)\b/i);
        expect(text).not.toMatch(/\b1 Box (kostenlos|frei)\b/i);
      }
    }
  });

  it("says what a code or coins cost in free boxes", () => {
    expect(english("shipping.lostByCode", { count: 1, amount: "€7.80" })).toBe(
      "With this discount one box is no longer free. Add €7.80 more to get it free again.",
    );
    expect(english("shipping.lostByCode", { count: 2, amount: "€7.80" })).toBe(
      "With this discount 2 boxes are no longer free. Add €7.80 more to get one of them free again.",
    );
    expect(english("shipping.lostByCoins", { count: 1, amount: "€1.95" })).toBe(
      "With these coins one box is no longer free. Add €1.95 more to get it free again.",
    );
    expect(english("shipping.lostByCoins", { count: 2, amount: "€1.95" })).toBe(
      "With these coins 2 boxes are no longer free. Add €1.95 more to get one of them free again.",
    );
    expect(german("shipping.lostByCode", { count: 1, amount: "7,80 €" })).toBe(
      "Mit diesem Rabatt ist eine Box nicht mehr kostenlos. Noch 7,80 €, dann ist sie es wieder.",
    );
    expect(german("shipping.lostByCode", { count: 2, amount: "7,80 €" })).toBe(
      "Mit diesem Rabatt sind 2 Boxen nicht mehr kostenlos. Noch 7,80 €, dann ist eine davon wieder kostenlos.",
    );
    expect(german("shipping.lostByCoins", { count: 1, amount: "1,95 €" })).toBe(
      "Mit diesen Coins ist eine Box nicht mehr kostenlos. Noch 1,95 €, dann ist sie es wieder.",
    );
    expect(german("shipping.lostByCoins", { count: 2, amount: "1,95 €" })).toBe(
      "Mit diesen Coins sind 2 Boxen nicht mehr kostenlos. Noch 1,95 €, dann ist eine davon wieder kostenlos.",
    );
  });
});

describe("the delivery of the bill", () => {
  it("counts the boxes under the delivery", () => {
    expect(english("shipping.summary", { count: 2, free: 1, paid: 1 })).toBe(
      "2 boxes: 1 free, 1 chargeable",
    );
    expect(english("shipping.summaryAllFree", { count: 2 })).toBe(
      "2 boxes, all free",
    );
    expect(
      english("shipping.summaryNoneFree", { count: 2, perBox: "€4.99" }),
    ).toBe("2 boxes at €4.99 each");
    expect(
      english("shipping.summaryWithCode", { count: 2, code: "FREESHIP" }),
    ).toBe("2 boxes, free with code FREESHIP");
    expect(english("shipping.withCode", { code: "FREESHIP" })).toBe(
      "with code FREESHIP",
    );
    expect(german("shipping.summary", { count: 2, free: 1, paid: 1 })).toBe(
      "2 Boxen: 1 kostenlos, 1 kostenpflichtig",
    );
    expect(german("shipping.summaryAllFree", { count: 2 })).toBe(
      "2 Boxen, alle kostenlos",
    );
    expect(
      german("shipping.summaryNoneFree", { count: 2, perBox: "4,99 €" }),
    ).toBe("2 Boxen für je 4,99 €");
    expect(
      german("shipping.summaryWithCode", { count: 2, code: "FREESHIP" }),
    ).toBe("2 Boxen, kostenlos mit Code FREESHIP");
    expect(german("shipping.withCode", { code: "FREESHIP" })).toBe(
      "mit Code FREESHIP",
    );
  });

  it("says in one line what an order was placed with", () => {
    const two = {
      count: 2,
      weight: "41.1 kg",
      free: 1,
      paid: 1,
      perBox: "€4.99",
    };
    expect(english("orders.boxes.mixed", two)).toBe(
      "Delivery: 2 boxes, 41.1 kg — 1 free, 1 × €4.99",
    );
    expect(english("orders.boxes.allFree", { ...two, count: 1 })).toBe(
      "Delivery: 1 box, 41.1 kg — free",
    );
    expect(english("orders.boxes.allPaid", { ...two, paid: 2 })).toBe(
      "Delivery: 2 boxes, 41.1 kg — 2 × €4.99",
    );
    expect(english("orders.boxes.byCode", { ...two, code: "FREESHIP" })).toBe(
      "Delivery: 2 boxes, 41.1 kg — free with code FREESHIP",
    );
    const zwei = {
      count: 2,
      weight: "41,1 kg",
      free: 1,
      paid: 1,
      perBox: "4,99 €",
    };
    expect(german("orders.boxes.mixed", zwei)).toBe(
      "Lieferung: 2 Boxen, 41,1 kg — 1 kostenlos, 1 × 4,99 €",
    );
    expect(german("orders.boxes.allFree", { ...zwei, count: 1 })).toBe(
      "Lieferung: 1 Box, 41,1 kg — kostenlos",
    );
    expect(german("orders.boxes.allPaid", { ...zwei, paid: 2 })).toBe(
      "Lieferung: 2 Boxen, 41,1 kg — 2 × 4,99 €",
    );
    expect(german("orders.boxes.byCode", { ...zwei, code: "FREESHIP" })).toBe(
      "Lieferung: 2 Boxen, 41,1 kg — kostenlos mit Code FREESHIP",
    );
  });
});

describe("what the shop promises and refuses", () => {
  it("promises free delivery in one short line, and says 'per box' of a fee", () => {
    const values = { amount: "€39.00", weight: "25 kg", fee: "€4.99" };
    // The promise stays short under the box rules too (owner, 2026-12-20):
    // the header, the product page and the cart say the same words; a fee
    // and the hero's card say "per box".
    expect(english("home.trustFree", values)).toBe("Free delivery from €39.00");
    expect(english("product.info.freeFrom", values)).toBe(
      "Free delivery from €39.00",
    );
    expect(english("cart.freeFromLabel", values)).toBe(
      "Free delivery from €39.00",
    );
    expect(english("product.info.feeBox", values)).toBe(
      "Delivery €4.99 per box (up to 25 kg)",
    );
    expect(english("home.card.perBox", values)).toBe("Per box of up to 25 kg");
    const werte = { amount: "39,00 €", weight: "25 kg", fee: "4,99 €" };
    expect(german("home.trustFree", werte)).toBe(
      "Kostenlose Lieferung ab 39,00 €",
    );
    expect(german("product.info.freeFrom", werte)).toBe(
      "Kostenlose Lieferung ab 39,00 €",
    );
    expect(german("cart.freeFromLabel", werte)).toBe(
      "Kostenlose Lieferung ab 39,00 €",
    );
    expect(german("product.info.feeBox", werte)).toBe(
      "Lieferung 4,99 € pro Box (bis 25 kg)",
    );
    expect(german("home.card.perBox", werte)).toBe("Pro Box bis 25 kg");
  });

  it("has a sentence for a pack that is too heavy and a country not served", () => {
    expect(english("cart.issue.too_heavy")).toBe(
      "This item is too heavy to be shipped. Please remove it or contact us.",
    );
    expect(german("cart.issue.too_heavy")).toBe(
      "Dieser Artikel ist für den Versand zu schwer. Bitte entfernen Sie ihn oder nehmen Sie Kontakt mit uns auf.",
    );
    expect(english("errors.DELIVERY_COUNTRY_NOT_SERVED")).toBe(
      "We do not deliver to this country yet.",
    );
    expect(german("errors.DELIVERY_COUNTRY_NOT_SERVED")).toBe(
      "In dieses Land liefern wir noch nicht.",
    );
  });
});

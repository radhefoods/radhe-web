import { describe, expect, it } from "vitest";
import type { CookieConsentSettings } from "@/lib/api/types";
import {
  NOTHING_ALLOWED,
  allowedKinds,
  choicesOf,
  consentSettingsOf,
  consentText,
  decisionOf,
  keptConsentOf,
  mustAsk,
  offeredKinds,
  recordedOf,
  type KeptConsent,
} from "./consent";
import { consentScript } from "./store";

const NOW = Date.parse("2026-12-26T10:00:00.000Z");
const ID = "0b7c1c0e-6f5a-4f0e-9d58-1f6d0f0f4a11";

const ANSWER = {
  enabled: true,
  version: 3,
  renewAfterDays: 180,
  categories: [
    {
      id: "required",
      required: true,
      title: { en: "Required", de: "Erforderlich" },
      description: { en: "Needed.", de: "Nötig." },
    },
    {
      id: "personalization",
      required: false,
      title: { en: "Personalization", de: "Personalisierung" },
      description: { en: "Remembers.", de: "Merkt sich." },
    },
    {
      id: "marketing",
      required: false,
      title: { en: "Marketing" },
      description: { en: "Offers." },
    },
    {
      id: "analytics",
      required: false,
      title: { en: "Analytics", de: "Statistik" },
      description: { en: "Counts.", de: "Zählt." },
    },
  ],
  consent: null,
};

const settings = (over: Partial<CookieConsentSettings> = {}) =>
  ({ ...consentSettingsOf(ANSWER)!, ...over }) as CookieConsentSettings;

const kept = (over: Partial<KeptConsent> = {}): KeptConsent => ({
  consentId: ID,
  version: 3,
  choices: { personalization: false, marketing: false, analytics: true },
  expiresAt: "2027-06-24T10:00:00.000Z",
  ...over,
});

describe("consentSettingsOf", () => {
  it("reads the kinds of the answer in their order", () => {
    const read = consentSettingsOf(ANSWER)!;
    expect(read.enabled).toBe(true);
    expect(read.version).toBe(3);
    expect(read.categories.map(({ id }) => id)).toEqual([
      "required",
      "personalization",
      "marketing",
      "analytics",
    ]);
    expect(offeredKinds(read)).toEqual([
      "personalization",
      "marketing",
      "analytics",
    ]);
  });

  it("is nothing for an answer that is none of the cookie banner", () => {
    expect(consentSettingsOf(null)).toBeNull();
    expect(consentSettingsOf("Not found")).toBeNull();
    expect(consentSettingsOf({ error: { code: "NOT_FOUND" } })).toBeNull();
  });

  it("leaves out a kind it could not switch, one without a title and one that comes twice", () => {
    const read = consentSettingsOf({
      ...ANSWER,
      categories: [
        ...ANSWER.categories,
        { id: "analytics", required: false, title: { en: "Again" } },
        { id: "social", required: false, title: { en: "Social" } },
        { id: "marketing2", required: false, title: {} },
      ],
    })!;
    expect(read.categories).toHaveLength(4);
  });

  it("offers only the kinds the admin left on", () => {
    const read = consentSettingsOf({
      ...ANSWER,
      categories: ANSWER.categories.filter(({ id }) => id !== "marketing"),
    })!;
    expect(offeredKinds(read)).toEqual(["personalization", "analytics"]);
  });
});

describe("consentText", () => {
  it("is the German text on a German page, and English where none is written", () => {
    expect(consentText({ en: "Analytics", de: "Statistik" }, "de")).toBe(
      "Statistik",
    );
    expect(consentText({ en: "Marketing" }, "de")).toBe("Marketing");
    expect(consentText({ en: "Marketing", de: "" }, "de")).toBe("Marketing");
    expect(consentText({ en: "Analytics", de: "Statistik" }, "en")).toBe(
      "Analytics",
    );
  });
});

describe("mustAsk", () => {
  it("asks a visitor who has not decided", () => {
    expect(mustAsk(settings(), null, NOW)).toBe(true);
  });

  it("does not ask while the choice is for this version and has not expired", () => {
    expect(mustAsk(settings(), kept(), NOW)).toBe(false);
  });

  it("asks again when the version of the settings is another", () => {
    expect(mustAsk(settings({ version: 4 }), kept(), NOW)).toBe(true);
  });

  it("asks again when the choice has expired", () => {
    expect(
      mustAsk(settings(), kept({ expiresAt: "2026-12-26T09:59:59.000Z" }), NOW),
    ).toBe(true);
  });

  it("shows no banner while it is switched off, or while the API has not said", () => {
    expect(mustAsk(settings({ enabled: false }), null, NOW)).toBe(false);
    expect(mustAsk(null, null, NOW)).toBe(false);
  });
});

describe("allowedKinds", () => {
  it("allows nothing optional until the visitor decides", () => {
    expect(allowedKinds(settings(), null, NOW)).toEqual(NOTHING_ALLOWED);
  });

  it("allows what was chosen", () => {
    expect(allowedKinds(settings(), kept(), NOW)).toEqual({
      personalization: false,
      marketing: false,
      analytics: true,
    });
  });

  it("allows nothing with a choice for another version or an expired one", () => {
    expect(allowedKinds(settings({ version: 4 }), kept(), NOW)).toEqual(
      NOTHING_ALLOWED,
    );
    expect(
      allowedKinds(
        settings(),
        kept({ expiresAt: "2026-01-01T00:00:00Z" }),
        NOW,
      ),
    ).toEqual(NOTHING_ALLOWED);
  });

  it("allows nothing while the banner is switched off: required cookies only", () => {
    expect(allowedKinds(settings({ enabled: false }), kept(), NOW)).toEqual(
      NOTHING_ALLOWED,
    );
  });

  it("counts a kind the admin no longer offers as refused", () => {
    const without = settings({
      categories: settings().categories.filter(({ id }) => id !== "analytics"),
    });
    expect(allowedKinds(without, kept(), NOW).analytics).toBe(false);
  });

  it("behaves by a kept choice while the API cannot be asked", () => {
    expect(allowedKinds(null, kept(), NOW).analytics).toBe(true);
    expect(
      allowedKinds(null, kept({ expiresAt: "2026-01-01T00:00:00Z" }), NOW),
    ).toEqual(NOTHING_ALLOWED);
  });
});

describe("choicesOf", () => {
  const offered = offeredKinds(settings());

  it("allows every offered kind with Accept all, whatever is ticked", () => {
    expect(choicesOf("accept_all", offered, { analytics: false })).toEqual({
      personalization: true,
      marketing: true,
      analytics: true,
    });
  });

  it("allows none with Decline all, whatever is ticked", () => {
    expect(choicesOf("decline_all", offered, { analytics: true })).toEqual(
      NOTHING_ALLOWED,
    );
  });

  it("keeps what is ticked with Save my choice; a kind left out is refused", () => {
    expect(choicesOf("custom", offered, { analytics: true })).toEqual({
      personalization: false,
      marketing: false,
      analytics: true,
    });
  });

  it("never allows a kind that is not offered", () => {
    expect(choicesOf("accept_all", ["analytics"]).marketing).toBe(false);
    expect(choicesOf("custom", ["analytics"], { marketing: true })).toEqual({
      personalization: false,
      marketing: false,
      analytics: false,
    });
  });
});

describe("decisionOf", () => {
  it("keeps the choice for the version of the settings and for as long as it lasts", () => {
    const decision = decisionOf(
      settings(),
      null,
      "custom",
      "preferences",
      { analytics: true },
      NOW,
    );
    expect(decision).toEqual({
      consentId: null,
      version: 3,
      choices: { personalization: false, marketing: false, analytics: true },
      expiresAt: "2027-06-24T10:00:00.000Z",
      unsent: { action: "custom", source: "preferences" },
    });
  });

  it("goes on under the id the API gave the first time", () => {
    const decision = decisionOf(
      settings(),
      kept(),
      "decline_all",
      "banner",
      {},
      NOW,
    );
    expect(decision.consentId).toBe(ID);
    expect(decision.choices).toEqual(NOTHING_ALLOWED);
  });
});

describe("keptConsentOf and recordedOf", () => {
  it("reads the answer of the API as the choice to keep", () => {
    expect(
      recordedOf({
        consentId: ID,
        version: 1,
        action: "custom",
        choices: {
          required: true,
          personalization: false,
          marketing: false,
          analytics: true,
        },
        decidedAt: "2026-12-26T10:15:00.000Z",
        expiresAt: "2027-06-24T10:15:00.000Z",
        valid: true,
      }),
    ).toEqual({
      consentId: ID,
      version: 1,
      choices: { personalization: false, marketing: false, analytics: true },
      expiresAt: "2027-06-24T10:15:00.000Z",
    });
  });

  it("is no choice for what storage holds by mistake", () => {
    expect(keptConsentOf(null)).toBeNull();
    expect(keptConsentOf("1")).toBeNull();
    expect(keptConsentOf({ version: "1", expiresAt: "2027-01-01" })).toBeNull();
    expect(keptConsentOf({ version: 1, expiresAt: "soon" })).toBeNull();
    expect(recordedOf({ version: 1, expiresAt: "2027-01-01" })).toBeNull();
  });

  it("allows only what is stored as allowed, and drops an id that is none", () => {
    expect(
      keptConsentOf({
        consentId: "abc",
        version: 2,
        choices: { analytics: "yes", marketing: true },
        expiresAt: "2027-01-01T00:00:00.000Z",
        unsent: { action: "accept_all", source: "elsewhere" },
      }),
    ).toEqual({
      consentId: null,
      version: 2,
      choices: { personalization: false, marketing: true, analytics: false },
      expiresAt: "2027-01-01T00:00:00.000Z",
      unsent: { action: "accept_all", source: "banner" },
    });
  });
});

describe("consentScript", () => {
  it("marks the page for the version of the settings only", () => {
    const script = consentScript(3);
    expect(script).toContain('"rf.cookie-consent.v1"');
    expect(script).toContain("c.version===3");
    expect(script).toContain('dataset.cookieConsent="kept"');
  });
});

// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VISIT_KEY } from "@/lib/cart/visit-source";

// The source of a visit travels only while analytics are allowed, and a
// customer's source is said once per visit: the gate and the "once",
// with the cookie choice and the API replaced by stand-ins.

const consent = vi.hoisted(() => ({
  analytics: false,
  consentId: null as string | null,
}));
const recordCartVisit = vi.hoisted(() =>
  vi.fn<(input: unknown) => Promise<{ recorded: boolean }>>(),
);

vi.mock("@/features/consent/store", () => ({
  allowsNow: (kind: string) => kind === "analytics" && consent.analytics,
  consentIdNow: () => consent.consentId,
}));
vi.mock("@/lib/api/browser", () => ({ api: { recordCartVisit } }));

import { tellCustomerVisit, visitToShare } from "./cart-visit-share";

const CONSENT_ID = "0b7c1c0e-6f5a-4f0e-9d58-1f6d0f0f4a11";
const SOURCE = {
  referrer: "https://www.google.de",
  utmSource: "newsletter",
  utmMedium: "email",
  utmCampaign: "diwali-2026",
};

let stored: Map<string, string>;

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal("window", {
    sessionStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
      removeItem: (key: string) => void stored.delete(key),
    },
  });
  consent.analytics = false;
  consent.consentId = null;
  recordCartVisit.mockReset();
  recordCartVisit.mockResolvedValue({ recorded: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const keep = (entry: object) => stored.set(VISIT_KEY, JSON.stringify(entry));
const entry = () => JSON.parse(stored.get(VISIT_KEY) ?? "null") as unknown;

describe("visitToShare", () => {
  it("shares nothing while analytics is not allowed, even with an entry", () => {
    keep(SOURCE);
    expect(visitToShare()).toBeUndefined();
  });

  it("shares nothing without an entry", () => {
    consent.analytics = true;
    expect(visitToShare()).toBeUndefined();
  });

  it("shares the source, without the shop's own note", () => {
    consent.analytics = true;
    keep({ ...SOURCE, told: true });
    expect(visitToShare()).toEqual(SOURCE);
  });
});

describe("tellCustomerVisit", () => {
  it("says nothing while analytics is not allowed", () => {
    keep(SOURCE);
    consent.consentId = CONSENT_ID;
    tellCustomerVisit();
    expect(recordCartVisit).not.toHaveBeenCalled();
    expect(entry()).toEqual(SOURCE);
  });

  it("says nothing without an entry", () => {
    consent.analytics = true;
    consent.consentId = CONSENT_ID;
    tellCustomerVisit();
    expect(recordCartVisit).not.toHaveBeenCalled();
    expect(stored.size).toBe(0);
  });

  it("waits for the id of the cookie choice, and says the source then", () => {
    consent.analytics = true;
    keep(SOURCE);
    tellCustomerVisit();
    expect(recordCartVisit).not.toHaveBeenCalled();
    expect(entry()).toEqual(SOURCE);

    consent.consentId = CONSENT_ID;
    tellCustomerVisit();
    expect(recordCartVisit).toHaveBeenCalledTimes(1);
    expect(recordCartVisit).toHaveBeenCalledWith({
      ...SOURCE,
      consentId: CONSENT_ID,
    });
  });

  it("says the source once per visit, whatever the call answers", async () => {
    consent.analytics = true;
    consent.consentId = CONSENT_ID;
    keep({ referrer: "" });
    recordCartVisit.mockRejectedValue(new Error("away"));
    // A failed call throws nothing at the cart and is not sent again.
    expect(() => tellCustomerVisit()).not.toThrow();
    await Promise.resolve();
    tellCustomerVisit();
    tellCustomerVisit();
    expect(recordCartVisit).toHaveBeenCalledTimes(1);
    expect(recordCartVisit).toHaveBeenCalledWith({
      referrer: "",
      consentId: CONSENT_ID,
    });
    expect(entry()).toEqual({ referrer: "", told: true });
  });

  it("never throws at the cart, whatever the API client does", () => {
    consent.analytics = true;
    consent.consentId = CONSENT_ID;
    keep(SOURCE);
    recordCartVisit.mockImplementation(() => {
      throw new Error("broken");
    });
    expect(() => tellCustomerVisit()).not.toThrow();
  });
});

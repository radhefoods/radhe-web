import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import type { ShopSettings } from "@/lib/api/types";
import { chatOffered, supportOfSettings } from "./offered";
import { isChatDisabled, isChatGone, sendProblemOf } from "./problem";
import {
  CHAT_KEY,
  chatKeyNow,
  forgetChatKey,
  forgetChatOfSession,
  isChatKey,
  keepChatKey,
  onChatForgotten,
} from "./storage";

const error = (status: number, code: string, details?: unknown) =>
  new ApiError({ status, code, message: code, details });

describe("what the window says about a message that was not answered", () => {
  it("asks to shorten it, with the limit of the API", () => {
    expect(
      sendProblemOf(error(400, "CHAT_MESSAGE_TOO_LONG", { max: 500 })),
    ).toEqual({ kind: "tooLong", max: 500 });
    expect(sendProblemOf(error(400, "CHAT_MESSAGE_TOO_LONG"))).toEqual({
      kind: "tooLong",
      max: null,
    });
  });

  it("asks for a moment after a 429, whatever its code", () => {
    expect(sendProblemOf(error(429, "RATE_LIMITED"))).toEqual({ kind: "wait" });
    expect(sendProblemOf(error(429, "UNEXPECTED_RESPONSE"))).toEqual({
      kind: "wait",
    });
  });

  it("says the assistant cannot be reached for everything else", () => {
    for (const failure of [
      error(0, "NETWORK_ERROR"),
      error(500, "INTERNAL_ERROR"),
      error(503, "SERVICE_UNAVAILABLE"),
      error(400, "VALIDATION_FAILED"),
      new Error("anything"),
    ]) {
      expect(sendProblemOf(failure)).toEqual({ kind: "unreachable" });
    }
  });

  it("knows the two refusals that are not a sentence", () => {
    expect(isChatDisabled(error(409, "CHATBOT_DISABLED"))).toBe(true);
    expect(isChatDisabled(error(409, "CONFLICT"))).toBe(false);
    expect(isChatGone(error(404, "CHAT_CONVERSATION_NOT_FOUND"))).toBe(true);
    expect(isChatGone(error(404, "CHAT_MESSAGE_NOT_FOUND"))).toBe(false);
  });
});

describe("whether the shop shows the chat button", () => {
  it("only while the settings say the assistant is on", () => {
    const on = { chatbot: { enabled: true } } as ShopSettings;
    const off = { chatbot: { enabled: false } } as ShopSettings;
    expect(chatOffered(on)).toBe(true);
    expect(chatOffered(off)).toBe(false);
    // An API without the switch, and settings that could not be read.
    expect(chatOffered({} as ShopSettings)).toBe(false);
    expect(chatOffered(null)).toBe(false);
    expect(chatOffered(undefined)).toBe(false);
  });
});

describe("the way to a person from the settings", () => {
  const settings = {
    footer: {
      company: {
        name: "Radhe Foods",
        email: "info@radhefoods.de",
        phone: "+49 155 12345678",
        addressLines: ["Hauptstraße 1", "67655 Kaiserslautern"],
      },
      openingDays: { en: "Monday to Friday", de: "Montag bis Freitag" },
      openingHours: { en: "9:00 to 17:00", de: "9:00 bis 17:00 Uhr" },
      socialLinks: [],
    },
  } as unknown as ShopSettings;

  it("is what the footer shows, in the language of the page", () => {
    expect(supportOfSettings(settings, "de")).toEqual({
      name: "Radhe Foods",
      email: "info@radhefoods.de",
      phone: "+49 155 12345678",
      openingDays: "Montag bis Freitag, 9:00 bis 17:00 Uhr",
      openingHours: null,
    });
  });

  it("is nothing without an address and a number", () => {
    expect(supportOfSettings(null, "en")).toBeNull();
    expect(supportOfSettings({} as ShopSettings, "en")).toBeNull();
  });
});

describe("the key of the conversation", () => {
  const KEY = "q1Zr8mQ0c3VnT5yKx2aLw9bD4eF6gH7iJ0kLmN1oPqR";

  function browser() {
    const kept = new Map<string, string>();
    const local = new Map<string, string>();
    const listeners = new Map<string, Set<() => void>>();
    const storage = (map: Map<string, string>) => ({
      getItem: (name: string) => map.get(name) ?? null,
      setItem: (name: string, value: string) => void map.set(name, value),
      removeItem: (name: string) => void map.delete(name),
    });
    vi.stubGlobal("window", {
      sessionStorage: storage(kept),
      localStorage: storage(local),
      addEventListener: (name: string, listener: () => void) => {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name)!.add(listener);
      },
      removeEventListener: (name: string, listener: () => void) =>
        void listeners.get(name)?.delete(listener),
      dispatchEvent: (event: Event) => {
        for (const listener of listeners.get(event.type) ?? []) listener();
        return true;
      },
    });
    return { kept, local };
  }

  afterEach(() => vi.unstubAllGlobals());

  it("has the shape the API takes", () => {
    expect(isChatKey(KEY)).toBe(true);
    expect(isChatKey("short")).toBe(false);
    expect(isChatKey(`${KEY}!`)).toBe(false);
    expect(isChatKey("a".repeat(129))).toBe(false);
    expect(isChatKey(null)).toBe(false);
  });

  it("is kept in session storage, and nowhere else", () => {
    const { kept, local } = browser();
    expect(chatKeyNow()).toBeNull();
    keepChatKey(KEY);
    expect(kept.get(CHAT_KEY)).toBe(KEY);
    expect(local.size).toBe(0);
    expect(chatKeyNow()).toBe(KEY);
    forgetChatKey();
    expect(kept.size).toBe(0);
    expect(chatKeyNow()).toBeNull();
  });

  it("is not kept, and not read, when it is no key", () => {
    const { kept } = browser();
    keepChatKey("not a key");
    expect(kept.size).toBe(0);
    kept.set(CHAT_KEY, "<script>");
    expect(chatKeyNow()).toBeNull();
  });

  it("goes with the session, and the window is told", () => {
    const { kept } = browser();
    keepChatKey(KEY);
    const told = vi.fn();
    const stop = onChatForgotten(told);
    forgetChatOfSession();
    expect(kept.size).toBe(0);
    expect(told).toHaveBeenCalledTimes(1);
    stop();
    forgetChatOfSession();
    expect(told).toHaveBeenCalledTimes(1);
  });

  it("lives without storage as long as the page", () => {
    vi.stubGlobal("window", {
      get sessionStorage(): Storage {
        throw new Error("blocked");
      },
    });
    expect(chatKeyNow()).toBeNull();
    expect(() => keepChatKey(KEY)).not.toThrow();
    expect(() => forgetChatKey()).not.toThrow();
  });
});

import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import type { WithdrawalCheck, WithdrawalCheckInput } from "@/lib/api/types";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import {
  NO_HINTS,
  askWithdrawalHints,
  checkInput,
  hintsFor,
  withdrawalHints,
} from "./check";

// The hints of the withdrawal form (doc 31, the check of 2026-12-28):
// what is asked, what an answer says under a field, and that a failed
// check says nothing. The declaration itself is `withdraw-form.tsx`.

const answers = (answer: WithdrawalCheck) =>
  vi.fn<(input: WithdrawalCheckInput) => Promise<WithdrawalCheck>>(
    async () => answer,
  );

describe("what the check is asked", () => {
  it("is the order number as it was typed, without the spaces around it", () => {
    expect(checkInput("  rf 1084 ", "")).toEqual({ orderNumber: "rf 1084" });
    expect(checkInput("#RF-1084", "   ")).toEqual({ orderNumber: "#RF-1084" });
  });

  it("carries the address once it is one", () => {
    expect(checkInput("RF-1084", " anna@example.com ")).toEqual({
      orderNumber: "RF-1084",
      email: "anna@example.com",
    });
    // Half an address is not sent: the API would refuse the whole call.
    for (const email of ["anna", "anna@", "anna@example", "a b@example.com"]) {
      expect(checkInput("RF-1084", email)).toEqual({ orderNumber: "RF-1084" });
    }
  });

  it("is nothing without an order number, or with one the API refuses", () => {
    expect(checkInput("", "anna@example.com")).toBeNull();
    expect(checkInput("   ", "anna@example.com")).toBeNull();
    expect(checkInput("R".repeat(41), "")).toBeNull();
    expect(checkInput("R".repeat(40), "")).toEqual({
      orderNumber: "R".repeat(40),
    });
  });
});

describe("what an answer says under the fields", () => {
  it("is a hint for a number no order has, and for one that is no order number", () => {
    expect(
      withdrawalHints({ orderNumber: "not_found", email: "not_checked" }),
    ).toEqual({ orderNumber: "orderNotFound", email: null });
    expect(
      withdrawalHints({ orderNumber: "invalid", email: "not_checked" }),
    ).toEqual({ orderNumber: "orderInvalid", email: null });
  });

  it("is a hint for an address the order was not placed with", () => {
    expect(
      withdrawalHints({ orderNumber: "found", email: "no_match" }),
    ).toEqual({ orderNumber: null, email: "emailNoMatch" });
  });

  it("is nothing for found, match and not_checked", () => {
    for (const email of ["match", "not_checked"] as const) {
      expect(withdrawalHints({ orderNumber: "found", email })).toEqual(
        NO_HINTS,
      );
    }
  });

  it("is nothing for a value this shop does not know", () => {
    expect(
      withdrawalHints({
        orderNumber: "archived",
        email: "similar",
      } as unknown as WithdrawalCheck),
    ).toEqual(NO_HINTS);
  });
});

describe("the sentences of the hints", () => {
  it("are the ones of the brief, word for word", () => {
    expect(en.withdraw.hints).toEqual({
      orderNotFound:
        "We could not find an order with this number. Please check it. You can still send your withdrawal.",
      orderInvalid:
        "This does not look like an order number (for example RF-1084). You can still send your withdrawal.",
      emailNoMatch:
        "This email address does not belong to this order. Please use the address you ordered with. You can still send your withdrawal.",
    });
    expect(de.withdraw.hints).toEqual({
      orderNotFound:
        "Wir konnten keine Bestellung mit dieser Nummer finden. Bitte prüfen Sie die Nummer. Sie können Ihren Widerruf trotzdem absenden.",
      orderInvalid:
        "Das sieht nicht wie eine Bestellnummer aus (zum Beispiel RF-1084). Sie können Ihren Widerruf trotzdem absenden.",
      emailNoMatch:
        "Diese E-Mail-Adresse gehört nicht zu dieser Bestellung. Bitte verwenden Sie die Adresse, mit der Sie bestellt haben. Sie können Ihren Widerruf trotzdem absenden.",
    });
  });

  it("each say that the withdrawal can still be sent", () => {
    for (const hint of Object.values(en.withdraw.hints)) {
      expect(hint.endsWith("You can still send your withdrawal.")).toBe(true);
    }
    for (const hint of Object.values(de.withdraw.hints)) {
      expect(
        hint.endsWith("Sie können Ihren Widerruf trotzdem absenden."),
      ).toBe(true);
    }
  });
});

describe("asking the check", () => {
  it("sends what the form holds and reads the answer", async () => {
    const send = answers({ orderNumber: "found", email: "no_match" });
    const input = { orderNumber: "RF-1084", email: "anna@example.com" };
    expect(await askWithdrawalHints(input, send)).toEqual({
      orderNumber: null,
      email: "emailNoMatch",
    });
    expect(send).toHaveBeenCalledExactlyOnceWith(input);
  });

  it("says nothing when the check fails, whatever the failure", async () => {
    for (const [status, code] of [
      [400, "VALIDATION_FAILED"],
      [404, "NOT_FOUND"],
      [429, "RATE_LIMITED"],
      [500, "INTERNAL_ERROR"],
      [0, "NETWORK_ERROR"],
    ] as const) {
      const send = vi.fn<
        (input: WithdrawalCheckInput) => Promise<WithdrawalCheck>
      >(async () => {
        throw new ApiError({ status, code, message: code });
      });
      expect(
        await askWithdrawalHints({ orderNumber: "RF-1084" }, send),
      ).toBeNull();
    }
    // Anything else that goes wrong stops nothing either.
    const broken = vi.fn<
      (input: WithdrawalCheckInput) => Promise<WithdrawalCheck>
    >(async () => {
      throw new TypeError("fetch failed");
    });
    expect(
      await askWithdrawalHints({ orderNumber: "RF-1084" }, broken),
    ).toBeNull();
  });
});

describe("an answer that arrives after the fields were typed in again", () => {
  const asked = { orderNumber: "RF-1084", email: "anna@example.com" };
  const found = { orderNumber: null, email: "emailNoMatch" } as const;

  it("counts while the fields are as they were asked about", () => {
    expect(hintsFor(asked, { ...asked }, found)).toEqual(found);
  });

  it("says nothing about another order number", () => {
    expect(hintsFor(asked, { ...asked, orderNumber: "RF-1085" }, found)).toBe(
      null,
    );
    expect(hintsFor(asked, null, found)).toBeNull();
  });

  it("keeps the hint of the number and drops the one of an address that changed", () => {
    const answer = { orderNumber: "orderNotFound", email: null } as const;
    expect(
      hintsFor({ orderNumber: "RF-9" }, { orderNumber: "RF-9" }, answer),
    ).toEqual(answer);
    expect(
      hintsFor(asked, { orderNumber: "RF-1084", email: "a@b.de" }, found),
    ).toEqual(NO_HINTS);
    expect(hintsFor(asked, { orderNumber: "RF-1084" }, found)).toEqual(
      NO_HINTS,
    );
  });
});

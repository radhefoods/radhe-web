import { describe, expect, it } from "vitest";
import { fieldProblems, hasErrorCode } from "../src/lib/api/errors.ts";
import type {
  AddressInput,
  CheckoutInput,
  Withdrawal,
} from "../src/lib/api/types.ts";
import { consentVersions } from "../src/lib/checkout/order-attempt.ts";
import { SKU } from "./data/catalogue.ts";
import { startMockApi } from "./testing.ts";

// The withdrawal from a contract (doc 31, `withdrawals.md`) through the
// shop's API client: the public form, the hint while it is filled in, the
// page behind the status link of the emails, and the button on the page
// of an own order.

const mock = startMockApi();

const home: AddressInput = {
  firstName: "Priya",
  lastName: "Shah",
  street: "Hauptstraße",
  houseNumber: "12",
  postalCode: "60311",
  city: "Frankfurt am Main",
};

const declaration = {
  name: "Gita Rao",
  orderNumber: "RF-1085",
  email: "gita@example.com",
};

/** The declarations of an address, with the tokens of their status links. */
async function declarationsOf(email: string) {
  const response = await fetch(
    `${mock.base()}/__mock/withdrawals?email=${encodeURIComponent(email)}`,
  );
  const { items } = (await response.json()) as {
    items: (Withdrawal & { id: string; token: string })[];
  };
  return items;
}

/** A customer with an order of their own. */
async function withOrder(email = "priya@example.com") {
  const client = await mock.signIn(email);
  const { items } = await client.api.createAddress(home);
  const bill = await client.api.setCartItem(SKU.chakkiAtta5kg, 2);
  const legal = await client.api.listLegal();
  const input: CheckoutInput = {
    addressId: items[0].id,
    expectedTotal: bill.totals.total,
    consent: { accepted: true, versions: consentVersions(legal.items) },
  };
  const { order } = await client.api.checkout(input, "withdrawal-attempt-1");
  return { ...client, orderNumber: order.orderNumber };
}

describe("the public form", () => {
  it("is received with the time of the server, whether or not an order is found", async () => {
    const api = mock.guestApi();
    const before = Date.now();
    const answer = await api.declareWithdrawal({
      ...declaration,
      items: "2 bags of atta",
      locale: "de",
    });
    expect(answer.received).toBe(true);
    expect(Date.parse(answer.receivedAt)).toBeGreaterThanOrEqual(before - 1000);
    // No order RF-1085 exists: the answer is the same.
    expect(Object.keys(answer).sort()).toEqual(["received", "receivedAt"]);
    const [stored] = await declarationsOf("gita@example.com");
    expect(stored).toMatchObject({
      name: "Gita Rao",
      orderNumber: "RF-1085",
      items: "2 bags of atta",
      status: "received",
      receivedAt: answer.receivedAt,
    });
  });

  it("counts the same declaration once: a second press answers the first receipt", async () => {
    const api = mock.guestApi();
    const first = await api.declareWithdrawal(declaration);
    const again = await api.declareWithdrawal(declaration);
    expect(again.receivedAt).toBe(first.receivedAt);
    expect(await declarationsOf("gita@example.com")).toHaveLength(1);
  });

  it("names every field that is missing or too long, and takes no reason", async () => {
    const api = mock.guestApi();
    const refused = await api
      .declareWithdrawal({
        name: " ",
        orderNumber: "x".repeat(41),
        email: "gita",
        items: "y".repeat(2001),
      })
      .catch((error: unknown) => error);
    expect(hasErrorCode(refused, "VALIDATION_FAILED")).toBe(true);
    expect(Object.keys(fieldProblems(refused)).sort()).toEqual([
      "email",
      "items",
      "name",
      "orderNumber",
    ]);
    const withReason = await fetch(`${mock.base()}/v1/store/withdrawals`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...declaration, reason: "changed my mind" }),
    });
    expect(withReason.status).toBe(400);
    expect(await declarationsOf("gita@example.com")).toEqual([]);
  });
});

describe("the page of the status link", () => {
  it("shows what was declared, and follows the shop's decision", async () => {
    const api = mock.guestApi();
    await api.declareWithdrawal(declaration);
    const [{ id, token }] = await declarationsOf("gita@example.com");

    const { withdrawal } = await api.getWithdrawalStatus(token);
    expect(withdrawal).toMatchObject({
      name: "Gita Rao",
      orderNumber: "RF-1085",
      items: null,
      status: "received",
      decidedAt: null,
      settlement: null,
      returnDueOn: null,
      refundDueOn: null,
    });
    // The answer carries no address and no id.
    expect(withdrawal).not.toHaveProperty("email");
    expect(withdrawal).not.toHaveProperty("id");

    await mock.control("withdrawal", { id, action: "accept" });
    const accepted = (await api.getWithdrawalStatus(token)).withdrawal;
    expect(accepted).toMatchObject({
      status: "accepted",
      settlement: "return",
    });
    expect(accepted.returnDueOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(accepted.refundDueOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    await mock.control("withdrawal", { id, action: "complete" });
    const completed = (await api.getWithdrawalStatus(token)).withdrawal;
    expect(completed.status).toBe("completed");
    expect(completed.completedAt).not.toBeNull();
  });

  it("says why a declaration was rejected, with the shop's note", async () => {
    const api = mock.guestApi();
    await api.declareWithdrawal(declaration);
    const [{ id, token }] = await declarationsOf("gita@example.com");
    await mock.control("withdrawal", {
      id,
      action: "reject",
      reason: "excluded_goods",
      note: "Fresh goods cannot be returned.",
    });
    expect((await api.getWithdrawalStatus(token)).withdrawal).toMatchObject({
      status: "rejected",
      reason: "excluded_goods",
      note: "Fresh goods cannot be returned.",
      refundDueOn: null,
    });
  });

  it("refuses a link that is not genuine, and one cut short", async () => {
    const api = mock.guestApi();
    await api.declareWithdrawal(declaration);
    const [{ token }] = await declarationsOf("gita@example.com");
    const wrong = await api
      .getWithdrawalStatus(`${token.slice(0, -1)}x`)
      .catch((error: unknown) => error);
    expect(hasErrorCode(wrong, "WITHDRAWAL_TOKEN_INVALID")).toBe(true);
    const short = await api
      .getWithdrawalStatus("short")
      .catch((error: unknown) => error);
    expect(hasErrorCode(short, "VALIDATION_FAILED")).toBe(true);
  });
});

describe("the page of an own order", () => {
  it("tells the period: it runs before delivery, and ends 14 days after it", async () => {
    const { api, orderNumber } = await withOrder();
    expect(await api.getOrderWithdrawals(orderNumber)).toEqual({
      period: { deliveredOn: null, endsOn: null, running: true },
      items: [],
    });
    await mock.control("order", {
      orderNumber,
      actions: ["process", "dispatch", "deliver"],
    });
    const { period } = await api.getOrderWithdrawals(orderNumber);
    expect(period.running).toBe(true);
    expect(period.deliveredOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const days =
      (Date.parse(period.endsOn!) - Date.parse(period.deliveredOn!)) /
      86_400_000;
    // 14 days; a last day on a Saturday or Sunday moves to Monday.
    expect(days).toBeGreaterThanOrEqual(14);
    expect(days).toBeLessThanOrEqual(16);
    expect([0, 6]).not.toContain(new Date(period.endsOn!).getUTCDay());
  });

  it("takes the declaration with one confirmed press and lists it with the order", async () => {
    const { api, orderNumber } = await withOrder();
    const answer = await api.withdrawFromOrder(orderNumber, {
      confirm: true,
      items: "one bag",
      locale: "en",
    });
    expect(answer.received).toBe(true);
    expect(answer.items).toHaveLength(1);
    expect(answer.items[0]).toMatchObject({
      // The name and the address of the account.
      name: "Anna Schmidt",
      orderNumber,
      items: "one bag",
      status: "received",
      receivedAt: answer.receivedAt,
    });
    expect((await api.getOrderWithdrawals(orderNumber)).items).toEqual(
      answer.items,
    );
    // The same link as after the public form.
    const [{ token }] = await declarationsOf("priya@example.com");
    expect(
      (await mock.guestApi().getWithdrawalStatus(token)).withdrawal,
    ).toEqual(answer.items[0]);
  });

  it("needs the second press, the session and an order of one's own", async () => {
    const { api, orderNumber } = await withOrder();
    const unconfirmed = await api
      .withdrawFromOrder(orderNumber, { confirm: false as unknown as true })
      .catch((error: unknown) => error);
    expect(hasErrorCode(unconfirmed, "VALIDATION_FAILED")).toBe(true);

    const visitor = await mock
      .guestApi()
      .getOrderWithdrawals(orderNumber)
      .catch((error: unknown) => error);
    expect(hasErrorCode(visitor, "AUTH_TOKEN_INVALID")).toBe(true);

    const other = await mock.signIn("ben@example.com");
    const foreign = await other.api
      .withdrawFromOrder(orderNumber, { confirm: true })
      .catch((error: unknown) => error);
    expect(hasErrorCode(foreign, "ORDER_NOT_FOUND")).toBe(true);
    expect((await api.getOrderWithdrawals(orderNumber)).items).toEqual([]);
  });

  it("links a declaration of the public form to the order of that address", async () => {
    const { api, orderNumber } = await withOrder();
    await mock.guestApi().declareWithdrawal({
      name: "Priya Shah",
      orderNumber: orderNumber.toLowerCase(),
      email: "Priya@Example.com",
    });
    const { items } = await api.getOrderWithdrawals(orderNumber);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ name: "Priya Shah", orderNumber });
  });
});

describe("the check while the form is filled in (2026-12-28)", () => {
  it("says whether an order has the number, however it is written", async () => {
    const { orderNumber } = await withOrder();
    const api = mock.guestApi();
    const digits = orderNumber.replace("RF-", "");
    for (const written of [
      orderNumber,
      orderNumber.toLowerCase(),
      `rf ${digits}`,
      `#${orderNumber}`,
      `  ${orderNumber}  `,
    ]) {
      expect(await api.checkWithdrawal({ orderNumber: written })).toEqual({
        orderNumber: "found",
        email: "not_checked",
      });
    }
    expect(await api.checkWithdrawal({ orderNumber: "RF-999999" })).toEqual({
      orderNumber: "not_found",
      email: "not_checked",
    });
    for (const written of ["my order", "1084 RF", "RF-", "Bestellung 12"]) {
      expect(await api.checkWithdrawal({ orderNumber: written })).toEqual({
        orderNumber: "invalid",
        email: "not_checked",
      });
    }
  });

  it("says whether the address belongs to the order, whatever its case", async () => {
    const { orderNumber } = await withOrder();
    const api = mock.guestApi();
    expect(
      await api.checkWithdrawal({ orderNumber, email: " Priya@Example.com " }),
    ).toEqual({ orderNumber: "found", email: "match" });
    expect(
      await api.checkWithdrawal({ orderNumber, email: "gita@example.com" }),
    ).toEqual({ orderNumber: "found", email: "no_match" });
    // Without an order there is nothing to compare the address with.
    expect(
      await api.checkWithdrawal({
        orderNumber: "RF-999999",
        email: "priya@example.com",
      }),
    ).toEqual({ orderNumber: "not_found", email: "not_checked" });
  });

  it("answers these two things and nothing else about an order", async () => {
    const { orderNumber } = await withOrder();
    const answer = await mock
      .guestApi()
      .checkWithdrawal({ orderNumber, email: "gita@example.com" });
    expect(Object.keys(answer).sort()).toEqual(["email", "orderNumber"]);
    expect(JSON.stringify(answer)).not.toContain("priya");
  });

  it("refuses what the API refuses", async () => {
    const api = mock.guestApi();
    for (const [input, field] of [
      [{ orderNumber: "" }, "orderNumber"],
      [{ orderNumber: "R".repeat(41) }, "orderNumber"],
      [{ orderNumber: "RF-1084", email: "gita" }, "email"],
      [{ orderNumber: "RF-1084", name: "Gita" }, "name"],
    ] as const) {
      const refused = await api
        .checkWithdrawal(input as { orderNumber: string })
        .catch((error: unknown) => error);
      expect(hasErrorCode(refused, "VALIDATION_FAILED")).toBe(true);
      expect(Object.keys(fieldProblems(refused))).toContain(field);
    }
  });

  it("decides nothing: a declaration it had a hint for is received like any other", async () => {
    const api = mock.guestApi();
    for (const orderNumber of ["RF-999999", "my order"]) {
      const { orderNumber: hint } = await api.checkWithdrawal({ orderNumber });
      expect(hint).not.toBe("found");
      const received = await api.declareWithdrawal({
        name: "Gita Rao",
        orderNumber,
        email: "gita@example.com",
      });
      expect(received.received).toBe(true);
    }
    expect(await declarationsOf("gita@example.com")).toHaveLength(2);
  });
});

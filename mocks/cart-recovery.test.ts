import { describe, expect, it } from "vitest";
import { hasErrorCode } from "../src/lib/api/errors.ts";
import { SKU } from "./data/catalogue.ts";
import { startMockApi } from "./testing.ts";

// The reminder emails of abandoned carts (store-api.md 35) through the
// shop's API client: the cart behind the link of a reminder, the words of
// the box for news in their second version, and the yes of before that is
// renewed in the account.

const mock = startMockApi();

/** A reminder email went out: the token its button carries. */
async function reminder(body: unknown = {}): Promise<string> {
  const response = await fetch(`${mock.base()}/__mock/cart-recovery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as { token: string }).token;
}

describe("the cart behind the link of a reminder", () => {
  it("gives the pack sizes of a guest's cart, and names nobody", async () => {
    const token = await reminder({
      items: [
        { variantId: SKU.basmati1kg, quantity: 2 },
        { variantId: SKU.bhujia, quantity: 1 },
      ],
    });
    const { recovery } = await mock.guestApi().getCartRecovery(token);
    expect(recovery).toMatchObject({
      status: "ready",
      customerType: "guest",
      signInRequired: false,
    });
    expect(
      recovery.items.map(({ variantId, quantity }) => ({
        variantId,
        quantity,
      })),
    ).toEqual([
      { variantId: SKU.basmati1kg, quantity: 2 },
      { variantId: SKU.bhujia, quantity: 1 },
    ]);
    for (const item of recovery.items) {
      expect(item.productId).toMatch(/^[0-9a-f]{24}$/);
    }
    expect(Object.keys(recovery).sort()).toEqual([
      "customerType",
      "items",
      "signInRequired",
      "status",
    ]);
  });

  it("says only that the cart of an account shows after signing in", async () => {
    const token = await reminder({
      customerType: "registered",
      items: [{ variantId: SKU.basmati1kg, quantity: 2 }],
    });
    expect((await mock.guestApi().getCartRecovery(token)).recovery).toEqual({
      status: "ready",
      customerType: "registered",
      signInRequired: true,
      items: [],
    });
  });

  it("says that a cart was paid for meanwhile, or holds nothing", async () => {
    const api = mock.guestApi();
    for (const status of ["ordered", "empty"] as const) {
      for (const customerType of ["guest", "registered"] as const) {
        const token = await reminder({
          status,
          customerType,
          items: [{ variantId: SKU.basmati1kg, quantity: 2 }],
        });
        expect((await api.getCartRecovery(token)).recovery).toEqual({
          status,
          customerType,
          signInRequired: false,
          items: [],
        });
      }
    }
  });

  it("answers the same when the link is used twice", async () => {
    const token = await reminder({
      items: [{ variantId: SKU.basmati1kg, quantity: 2 }],
    });
    const api = mock.guestApi();
    expect(await api.getCartRecovery(token)).toEqual(
      await api.getCartRecovery(token),
    );
  });

  it("refuses a link that is not genuine", async () => {
    const refused = await mock
      .guestApi()
      .getCartRecovery("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
      .catch((error: unknown) => error);
    expect(hasErrorCode(refused, "CART_RECOVERY_LINK_INVALID")).toBe(true);
    expect((refused as { status: number }).status).toBe(404);
  });
});

describe("the words of the box for news", () => {
  it("are version 2 and name the reminders, in both languages", async () => {
    const { marketingConsent } = await mock.guestApi().getSettings();
    expect(marketingConsent?.version).toBe(2);
    expect(marketingConsent?.text.en).toContain(
      "reminders of products left in my cart",
    );
    expect(marketingConsent?.text.de).toContain(
      "Erinnerungen an Produkte in meinem Warenkorb",
    );
  });
});

describe("a yes of before, renewed in the account", () => {
  const EMAIL = "anna@example.com";
  const ofBefore = () =>
    mock.control("customer", { email: EMAIL, marketingOfBefore: true });

  it("covers no reminders while the news are off", async () => {
    const { api } = await mock.signIn(EMAIL);
    const { customer } = await api.getMe();
    expect(customer.communication).toMatchObject({
      marketingOptIn: false,
      marketingCoversCartReminders: false,
    });
  });

  it("covers reminders when the yes is given to the words of today", async () => {
    const { api } = await mock.signIn(EMAIL);
    const { communication } = await api.updateCommunication({
      marketingOptIn: true,
    });
    expect(communication).toMatchObject({
      marketingOptIn: true,
      marketingCoversCartReminders: true,
    });
    expect((await api.getMe()).customer.communication).toMatchObject({
      marketingCoversCartReminders: true,
    });
  });

  it("keeps the news of a yes of before, without reminders", async () => {
    const { api } = await mock.signIn(EMAIL);
    await ofBefore();
    expect((await api.getMe()).customer.communication).toMatchObject({
      marketingOptIn: true,
      marketingCoversCartReminders: false,
    });
  });

  it("is renewed by the version of the words in force", async () => {
    const { api } = await mock.signIn(EMAIL);
    await ofBefore();
    const { marketingConsent } = await api.getSettings();
    const { communication } = await api.updateCommunication({
      marketingOptIn: true,
      marketingWordingVersion: marketingConsent!.version,
    });
    expect(communication).toMatchObject({
      marketingOptIn: true,
      marketingCoversCartReminders: true,
    });
  });

  it("is not renewed without the version: saving is no new yes", async () => {
    const { api } = await mock.signIn(EMAIL);
    await ofBefore();
    expect(
      (await api.updateCommunication({ marketingOptIn: true })).communication,
    ).toMatchObject({
      marketingOptIn: true,
      marketingCoversCartReminders: false,
    });
    expect(
      (await api.updateCommunication({ whatsappOptIn: false })).communication,
    ).toMatchObject({ marketingCoversCartReminders: false });
  });

  it("is not renewed by another version than the one in force", async () => {
    const { api } = await mock.signIn(EMAIL);
    await ofBefore();
    expect(
      (
        await api.updateCommunication({
          marketingOptIn: true,
          marketingWordingVersion: 1,
        })
      ).communication,
    ).toMatchObject({
      marketingOptIn: true,
      marketingCoversCartReminders: false,
    });
  });

  it("refuses a version that is no whole number", async () => {
    const { api } = await mock.signIn(EMAIL);
    const refused = await api
      .updateCommunication({
        marketingOptIn: true,
        marketingWordingVersion: "2" as unknown as number,
      })
      .catch((error: unknown) => error);
    expect(hasErrorCode(refused, "VALIDATION_FAILED")).toBe(true);
  });

  it("ends with a no, and a yes after it is one to the words of today", async () => {
    const { api } = await mock.signIn(EMAIL);
    await ofBefore();
    expect(
      (await api.updateCommunication({ marketingOptIn: false })).communication,
    ).toMatchObject({
      marketingOptIn: false,
      marketingCoversCartReminders: false,
    });
    expect(
      (await api.updateCommunication({ marketingOptIn: true })).communication,
    ).toMatchObject({
      marketingOptIn: true,
      marketingCoversCartReminders: true,
    });
  });
});

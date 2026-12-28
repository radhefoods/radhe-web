import { describe, expect, it } from "vitest";
import { hasErrorCode } from "../src/lib/api/errors.ts";
import { SKU } from "./data/catalogue.ts";
import { startMockApi } from "./testing.ts";

// The reminder emails of abandoned carts (store-api.md 35) through the
// shop's API client: the cart behind the link of a reminder, the heading
// and the words of the box for marketing emails in their third version,
// and that every yes in force allows a reminder (since 2026-12-28; the
// yes of before that was renewed in the account is gone).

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

describe("the box for marketing emails", () => {
  it("has the owner's words of version 3 and a heading, in both languages", async () => {
    const { marketingConsent } = await mock.guestApi().getSettings();
    expect(marketingConsent).toEqual({
      version: 3,
      label: { en: "Marketing emails", de: "Marketing-E-Mails" },
      text: {
        en: "I agree to receive exclusive deals and special promotions. I can unsubscribe at any time.",
        de: "Ich stimme zu, exklusive Angebote und Sonderaktionen zu erhalten. Ich kann mich jederzeit abmelden.",
      },
    });
  });
});

describe("every yes in force allows a reminder (since 2026-12-28)", () => {
  const EMAIL = "anna@example.com";

  it("covers no reminders while the news are off", async () => {
    const { api } = await mock.signIn(EMAIL);
    const { customer } = await api.getMe();
    expect(customer.communication).toMatchObject({
      marketingOptIn: false,
      marketingCoversCartReminders: false,
    });
  });

  it("covers reminders with the yes, without a version of the words", async () => {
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
    // Saving something else is no new yes and changes nothing of it.
    expect(
      (await api.updateCommunication({ whatsappOptIn: false })).communication,
    ).toMatchObject({ marketingCoversCartReminders: true });
  });

  it("ends with a no", async () => {
    const { api } = await mock.signIn(EMAIL);
    await api.updateCommunication({ marketingOptIn: true });
    expect(
      (await api.updateCommunication({ marketingOptIn: false })).communication,
    ).toMatchObject({
      marketingOptIn: false,
      marketingCoversCartReminders: false,
    });
  });

  it("still takes the version of the words, which the shop sends no more", async () => {
    const { jar } = await mock.signIn(EMAIL);
    const cookie = jar.map((c) => `${c.name}=${c.value}`).join("; ");
    const patch = (body: unknown) =>
      fetch(`${mock.base()}/v1/store/me/communication`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify(body),
      });
    const taken = await patch({
      marketingOptIn: true,
      marketingWordingVersion: 3,
    });
    expect(taken.status).toBe(200);
    expect(
      (
        (await taken.json()) as {
          communication: { marketingCoversCartReminders: boolean };
        }
      ).communication.marketingCoversCartReminders,
    ).toBe(true);
    const refused = await patch({
      marketingOptIn: true,
      marketingWordingVersion: "3",
    });
    expect(refused.status).toBe(400);
  });
});

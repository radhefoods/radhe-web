"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ErrorAlert } from "@/components/ui/error-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { OVERVIEW_QUERY_KEY } from "@/features/account/overview";
import {
  addressToFormValues,
  toAddressInput,
  type AddressFormValues,
} from "@/features/checkout/address-schema";
import { ADDRESSES_QUERY_KEY } from "@/features/orders/orders";
import { api } from "@/lib/api/browser";
import type { Address, AddressList, Id } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { AccountHeading } from "./account-heading";
import { quietDanger, smallCaps } from "./account-ui";
import { AddressForm } from "./address-form";
import { AddressBlock } from "./order-addresses";

const ADDRESS_LIMIT = 10;

/** The form of an address is as wide as its fields need, not as the page. */
const formRoom = "max-w-[40rem]";

/**
 * The surface of one address: the card of the checkout page that is not
 * chosen (`AddressCards`), white on the canvas with a hairline around it.
 */
const card = "rounded-md bg-white/70 p-4 shadow-[0_0_0_1px_rgb(23_33_27/0.08)]";

/**
 * The delivery addresses of the customer: add, change, delete, choose the
 * standard.
 *
 * Each address is a card of its own (owner, 2027-01-01; one list between
 * hairlines from 2026-12-25 until then), two side by side where the
 * page's column has the room (40 rem), one under the other where it has
 * not. A card holds the address under the customer's own word for it,
 * "Standard" in its upper corner where it is the one, and under a
 * hairline what can be done with it, as quiet words: "Delete" stands
 * apart at the end. The form of an address opens in place of its card,
 * as wide as the list; the form of a new one below the list.
 */
export function AddressBook() {
  const t = useTranslations("addressBook");
  const tAddress = useTranslations("address");
  const tAccount = useTranslations("account");
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ADDRESSES_QUERY_KEY,
    queryFn: () => api.listAddresses(),
  });
  const [editing, setEditing] = useState<Id | "new" | null>(null);
  const [busy, setBusy] = useState<Id | null>(null);
  const [error, setError] = useState<unknown>(null);
  const addresses = query.data?.items;

  // Every address endpoint answers with the full list.
  const store = (list: AddressList) => {
    client.setQueryData(ADDRESSES_QUERY_KEY, list);
    // The account's count of addresses and its standard address.
    void client.invalidateQueries({ queryKey: OVERVIEW_QUERY_KEY });
  };

  async function save(values: AddressFormValues) {
    const input = toAddressInput(values);
    store(
      editing && editing !== "new"
        ? await api.updateAddress(editing, input)
        : await api.createAddress(input),
    );
    setEditing(null);
  }

  async function act(id: Id, action: () => Promise<AddressList>) {
    setBusy(id);
    setError(null);
    try {
      store(await action());
    } catch (caught) {
      setError(caught);
    } finally {
      setBusy(null);
    }
  }

  const nameOf = (address: Address) =>
    `${address.firstName} ${address.lastName}`;

  return (
    <div className="grid gap-5">
      <AccountHeading
        title={t("title")}
        section={tAccount("nav.addresses")}
        intro={t("intro")}
      />

      {query.error && !addresses ? (
        <ErrorAlert
          error={query.error}
          title={tAccount("loadError")}
          onRetry={() => void query.refetch()}
        />
      ) : !addresses ? (
        <div aria-hidden="true" className="grid gap-3 @[40rem]:grid-cols-2">
          <Skeleton className="h-44 rounded-md" />
          <Skeleton className="h-44 rounded-md" />
        </div>
      ) : (
        <div className="grid gap-4">
          {error !== null && <ErrorAlert error={error} />}
          {addresses.length === 0 && editing === null && (
            <p className="text-ink-muted">{t("empty")}</p>
          )}

          {addresses.length > 0 && (
            <ul className="grid gap-3 @[40rem]:grid-cols-2">
              {addresses.map((address) =>
                editing === address.id ? (
                  <li
                    key={address.id}
                    className={cn(card, "@[40rem]:col-span-2")}
                  >
                    <div className={formRoom}>
                      <AddressForm
                        idPrefix={`address-${address.id}`}
                        initial={addressToFormValues(address)}
                        showDefault={!address.isDefault}
                        onSave={save}
                        onCancel={() => setEditing(null)}
                      />
                    </div>
                  </li>
                ) : (
                  <li
                    key={address.id}
                    className={cn(card, "flex min-w-0 flex-col gap-3")}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        {/* The customer's own word for it, as the title (doc 3). */}
                        {address.label && (
                          <p className={cn(smallCaps, "mb-0.5")}>
                            {address.label}
                          </p>
                        )}
                        <AddressBlock address={address} />
                      </div>
                      {address.isDefault && (
                        <Chip tone="leaf" className="shrink-0">
                          {tAddress("default")}
                        </Chip>
                      )}
                    </div>
                    {/* At the foot of the card, whatever the address
                        above it needs. The words stand flush with the
                        address: the room around a quiet word is drawn
                        back, and "Delete" stands apart at the end. */}
                    <div className="border-line mt-auto -mb-2 flex flex-wrap gap-0.5 border-t pt-1.5 *:first:-ml-3 *:last:-mr-3 *:last:ml-auto">
                      <Button
                        variant="quiet"
                        size="sm"
                        aria-label={tAddress("editNamed", {
                          name: nameOf(address),
                        })}
                        onClick={() => setEditing(address.id)}
                      >
                        {tAddress("edit")}
                      </Button>
                      {!address.isDefault && (
                        <Button
                          variant="quiet"
                          size="sm"
                          loading={busy === address.id}
                          // One change at a time: every answer is the whole
                          // list, and two on their way could arrive in the
                          // wrong order.
                          disabled={busy !== null}
                          aria-label={t("makeDefaultNamed", {
                            name: nameOf(address),
                          })}
                          onClick={() =>
                            void act(address.id, () =>
                              api.setDefaultAddress(address.id),
                            )
                          }
                        >
                          {t("makeDefault")}
                        </Button>
                      )}
                      <Button
                        variant="quiet"
                        size="sm"
                        className={quietDanger}
                        disabled={busy !== null}
                        aria-label={t("deleteNamed", { name: nameOf(address) })}
                        onClick={() =>
                          void act(address.id, () =>
                            api.deleteAddress(address.id),
                          )
                        }
                      >
                        {t("delete")}
                      </Button>
                    </div>
                  </li>
                ),
              )}
            </ul>
          )}

          {editing === "new" ? (
            <div className={card}>
              <div className={formRoom}>
                <AddressForm
                  idPrefix="address-new"
                  showDefault={addresses.length > 0}
                  onSave={save}
                  onCancel={() => setEditing(null)}
                />
              </div>
            </div>
          ) : addresses.length >= ADDRESS_LIMIT ? (
            <Alert tone="info">{t("limit")}</Alert>
          ) : (
            editing === null && (
              <Button
                variant="outline"
                className="justify-self-start"
                onClick={() => setEditing("new")}
              >
                <Plus aria-hidden="true" className="size-4" />
                {tAddress("add")}
              </Button>
            )
          )}
        </div>
      )}
    </div>
  );
}

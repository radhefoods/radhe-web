"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AddressForm } from "@/components/checkout/address-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ErrorAlert } from "@/components/ui/error-alert";
import { OVERVIEW_QUERY_KEY } from "@/features/account/overview";
import {
  addressToFormValues,
  toAddressInput,
  type AddressFormValues,
} from "@/features/checkout/address-schema";
import { ADDRESSES_QUERY_KEY } from "@/features/orders/orders";
import { api } from "@/lib/api/browser";
import type { Address, AddressList, Id } from "@/lib/api/types";
import { AccountHeading } from "./account-heading";
import { quietDanger, rows, RowsSkeleton, smallCaps } from "./account-ui";
import { AddressBlock } from "./order-addresses";

const ADDRESS_LIMIT = 10;

/** The form of an address is as wide as its fields need, not as the page. */
const formRoom = "max-w-[40rem]";

/**
 * The delivery addresses of the customer: add, change, delete, choose the
 * standard.
 *
 * One list between hairlines (owner, 2026-12-25: design A01). With room
 * (40 rem of the page's column) an address is one row: the address under
 * the customer's own word for it, "Standard" where it is the one, and at
 * the end what can be done with it, as quiet words. Narrower, the three
 * stand one under the other. The form of an address opens in its row; the
 * form of a new one below the list.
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
        <RowsSkeleton count={2} className="h-28" />
      ) : (
        <div className="grid gap-4">
          {error !== null && <ErrorAlert error={error} />}
          {addresses.length === 0 && editing === null && (
            <p className="text-ink-muted">{t("empty")}</p>
          )}

          {addresses.length > 0 && (
            <ul className={rows}>
              {addresses.map((address) =>
                editing === address.id ? (
                  <li key={address.id} className="py-4">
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
                    className="grid min-w-0 content-start justify-items-start gap-2 py-4 @[40rem]:grid-cols-[minmax(0,1fr)_auto_auto] @[40rem]:items-center @[40rem]:gap-4"
                  >
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      {/* The customer's own word for it, as the title (doc 3). */}
                      {address.label && (
                        <p className={smallCaps}>{address.label}</p>
                      )}
                      <AddressBlock address={address} />
                    </div>
                    {address.isDefault && (
                      <Chip tone="leaf" className="@[40rem]:col-start-2">
                        {tAddress("default")}
                      </Chip>
                    )}
                    {/* The words stand flush with the address: the room
                        around a quiet word is drawn back. */}
                    <div className="-ml-3 flex flex-wrap gap-0.5 @[40rem]:col-start-3 @[40rem]:-mr-3 @[40rem]:ml-0 @[40rem]:justify-end">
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
            <div className={formRoom}>
              <AddressForm
                idPrefix="address-new"
                showDefault={addresses.length > 0}
                onSave={save}
                onCancel={() => setEditing(null)}
              />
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

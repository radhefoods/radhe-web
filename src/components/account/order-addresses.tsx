"use client";

import { useTranslations } from "next-intl";
import type { OrderAddress, OrderDetail } from "@/lib/api/types";
import { Block } from "./account-ui";

/** An address as stored (optional fields `null`) or as on an order (absent). */
type AddressLike = Pick<
  OrderAddress,
  "firstName" | "lastName" | "street" | "houseNumber" | "postalCode" | "city"
> & {
  company?: string | null;
  additionalLine?: string | null;
  phone?: string | null;
};

export function AddressBlock({ address }: { address: AddressLike }) {
  return (
    <address className="flex flex-col not-italic">
      <span className="font-bold">
        {address.firstName} {address.lastName}
      </span>
      {address.company && <span>{address.company}</span>}
      <span>
        {address.street} {address.houseNumber}
      </span>
      {address.additionalLine && <span>{address.additionalLine}</span>}
      <span>
        {address.postalCode} {address.city}
      </span>
      {address.phone && <span>{address.phone}</span>}
    </address>
  );
}

/**
 * Where the goods of an order go and who its invoice is made out to
 * (doc 32): "Shipping address" and "Billing address", side by side where
 * the page's column has the room (30 rem of it, which is the container)
 * and one under the other where it has not.
 *
 * The billing address shows when the order has one of its own
 * (`billingSameAsDelivery: false`). An order with one address says "Same
 * as shipping address" instead of showing it twice; so does an order of
 * an API from before 2026-12-25, which sends neither field and whose
 * invoice went where the goods went.
 */
export function OrderAddresses({
  order,
}: {
  order: Pick<
    OrderDetail,
    "deliveryAddress" | "billingAddress" | "billingSameAsDelivery"
  >;
}) {
  const t = useTranslations("orders");
  const billing =
    order.billingSameAsDelivery === false ? order.billingAddress : undefined;
  return (
    <div className="grid gap-x-8 gap-y-7 @[30rem]:grid-cols-2">
      <Block title={t("addressTitle")} titleId="order-address">
        <AddressBlock address={order.deliveryAddress} />
      </Block>
      <Block title={t("billingTitle")} titleId="order-billing">
        {billing ? (
          <AddressBlock address={billing} />
        ) : (
          <p className="text-ink-muted">{t("billingSame")}</p>
        )}
      </Block>
    </div>
  );
}

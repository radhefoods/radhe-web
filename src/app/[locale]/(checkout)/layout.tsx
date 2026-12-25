import { CartProblem } from "@/components/cart/cart-problem";
import { Header } from "@/components/shell/header";
import { getCategories, getSettings } from "@/features/catalogue/data";
import { deliveryPromiseOf } from "@/features/catalogue/delivery-promise";
import { getPaymentWays } from "@/features/payments/data";
import { PaymentWaysProvider } from "@/features/payments/payment-ways";
import { AreaMessages } from "@/i18n/area-messages";
import { localeOf } from "@/i18n/locale";

/**
 * The frame of the checkout: the header of the shop, the same component
 * as on every other page (owner, 2026-11-30; a pill of its own with the
 * logo, "Secure checkout" and the way back to the cart since 2026-11-24,
 * which the page now says itself, under the header). No footer and no tab
 * bar: below the header nothing leads away from placing the order, and
 * the foot of a phone's window belongs to "Buy now".
 */
export default async function CheckoutLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const locale = await localeOf(params);
  const [categories, settings, paymentWays] = await Promise.all([
    getCategories(locale),
    getSettings(),
    getPaymentWays(),
  ]);
  const promise = deliveryPromiseOf(settings);
  return (
    <>
      <Header
        locale={locale}
        categories={categories}
        freeFrom={promise.freeFrom}
      />
      <main id="main" className="flex-1 pb-28 lg:pb-16">
        {/* The marks under "Buy now" are the ways of paying the API
            names now (doc 10.6). */}
        <PaymentWaysProvider ways={paymentWays}>
          <AreaMessages area="checkout">{children}</AreaMessages>
        </PaymentWaysProvider>
      </main>
      {/* A change made in the cart of the header that the API refused. */}
      <CartProblem />
    </>
  );
}

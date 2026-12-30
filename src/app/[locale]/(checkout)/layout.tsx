import { CartProblem } from "@/components/cart/cart-problem";
import { Header } from "@/components/shell/header";
import { getCategories, getSettings } from "@/features/catalogue/data";
import { deliveryPromiseOf } from "@/features/catalogue/delivery-promise";
import { getPaymentWays } from "@/features/payments/data";
import { PaymentWaysProvider } from "@/features/payments/payment-ways";
import { AreaMessages } from "@/i18n/area-messages";
import { localeOf } from "@/i18n/locale";

/**
 * The frame of the checkout page (store-api.md 38): the header of the
 * shop, the same component as on every other page (owner, 2026-11-30, for
 * the checkout page of then), and nothing else of the shop's frame. No
 * footer, no tab bar, no bar of the cart and no chat: below the header
 * nothing leads away from placing the order. The legal texts are linked
 * in the notice above the button. `/checkout/complete`, the page after
 * the payment, stays in the frame of the shop.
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
      <main id="main" className="flex-1 pb-16 sm:pb-20">
        {/* The marks under the button are the ways of paying the API
            names now (doc 10.6). */}
        <PaymentWaysProvider ways={paymentWays}>
          <AreaMessages area="checkoutPage">{children}</AreaMessages>
        </PaymentWaysProvider>
      </main>
      {/* A change made in the cart of the header that the API refused. */}
      <CartProblem />
    </>
  );
}

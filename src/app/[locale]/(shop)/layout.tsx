import { CartProblem } from "@/components/cart/cart-problem";
import { CartSummaryBar } from "@/components/cart/cart-summary-bar";
import { ChatLauncher } from "@/components/chat/chat-launcher";
import { StockAlertNotice } from "@/components/catalogue/stock-alert-notice";
import { WishlistProblem } from "@/components/catalogue/wishlist-problem";
import { Footer } from "@/components/shell/footer";
import { Header } from "@/components/shell/header";
import { InvitationNotice } from "@/components/shell/invitation-notice";
import { TabBar } from "@/components/shell/tab-bar";
import { BestsellersProvider } from "@/features/catalogue/bestsellers";
import {
  getCategories,
  getHomepage,
  getSettings,
} from "@/features/catalogue/data";
import { deliveryPromiseOf } from "@/features/catalogue/delivery-promise";
import { chatOffered, supportOfSettings } from "@/features/chat/offered";
import { bestsellerIds } from "@/features/catalogue/homepage";
import { footerContact } from "@/features/footer/contact";
import { getPublishedLegal } from "@/features/legal/data";
import { marketingConsentText } from "@/features/newsletter/marketing-consent";
import { newsletterOffered } from "@/features/newsletter/sign-up";
import { getPaymentWays } from "@/features/payments/data";
import { PaymentWaysProvider } from "@/features/payments/payment-ways";
import { StockAlertsProvider } from "@/features/stock-alerts/stock-alerts";
import { AreaMessages } from "@/i18n/area-messages";
import { localeOf } from "@/i18n/locale";

/** The frame of every shop page: header, footer, tab bar. */
export default async function ShopLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const locale = await localeOf(params);
  const [categories, settings, legal, paymentWays, homepage] =
    await Promise.all([
      getCategories(locale),
      getSettings(),
      getPublishedLegal(),
      getPaymentWays(),
      // The admin's homepage names the bestsellers; kept like the catalogue.
      getHomepage(locale),
    ]);
  const promise = deliveryPromiseOf(settings);

  return (
    // The ways of paying the API names now (doc 10.6), for the footer and
    // for the parts of a page that run in the browser.
    <PaymentWaysProvider ways={paymentWays}>
      {/* "Notify me" (doc 26) is offered while the settings say so; an API
        without the switch, and settings that could not be read, mean no. */}
      <StockAlertsProvider enabled={settings?.stockAlerts?.enabled === true}>
        <Header
          locale={locale}
          categories={categories}
          freeFrom={promise.freeFrom}
        />
        <InvitationNotice />
        {/* The products that carry the "Bestseller" tag, for every card
          and product page under this frame. */}
        <BestsellersProvider ids={bestsellerIds(homepage)}>
          <main id="main" className="flex-1">
            {children}
          </main>
        </BestsellersProvider>
        {/* The newsletter field (doc 29) is the other way round: it belongs
          to the footer and goes only when the API says it takes no sign-ups.
          The contact details and the profiles are what the settings hold
          (footer.md): none are written into the shop. */}
        <Footer
          contact={footerContact(settings, locale)}
          publishedLegal={legal && legal.map((page) => page.type)}
          newsletter={newsletterOffered(settings)}
          newsletterWords={marketingConsentText(settings, locale)}
          paymentWays={paymentWays}
          locale={locale}
        />
        <CartProblem />
        <WishlistProblem />
        <StockAlertNotice />
        <CartSummaryBar />
        <TabBar />
        {/* The chat of the AI assistant (doc 36): its button stands on
          every page of this frame while the settings say the assistant
          is on, and brings its labels with it. Off, an API without the
          switch, or settings that could not be read: nothing of it. */}
        {chatOffered(settings) && (
          <AreaMessages area="chat">
            <ChatLauncher support={supportOfSettings(settings, locale)} />
          </AreaMessages>
        )}
      </StockAlertsProvider>
    </PaymentWaysProvider>
  );
}

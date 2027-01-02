import type { Locale } from "@/i18n/routing";
import type { RequestOptions, Requester } from "./http";
import type {
  AccountNewsletterInput,
  AccountOverview,
  Address,
  AddressInput,
  AddressList,
  Banner,
  Homepage,
  Bill,
  BlogCategory,
  BlogPost,
  BlogPostSummary,
  BlogQuery,
  BlogTag,
  CartItemInput,
  CartPreviewInput,
  CartRecovery,
  ChatAnswer,
  ChatFeedbackInput,
  ChatHistory,
  ChatMessageInput,
  ChatTexts,
  CartTrackInput,
  CartVisitInput,
  Category,
  CategoryDetail,
  CookieConsentInput,
  CookieConsentSettings,
  CookieDecision,
  CheckoutInput,
  CheckoutResult,
  CheckoutSession,
  Communication,
  CreateIssueInput,
  CreateReturnInput,
  CursorPage,
  Customer,
  CustomerCancellationReason,
  DeleteAccountInput,
  DiscountEmailCodeInput,
  DiscountEmailCodeRequested,
  DiscountEmailConfirmInput,
  DiscountEmailConfirmed,
  Faqs,
  GuestCheckoutInput,
  GuestCheckoutResult,
  GuestHostedCheckoutInput,
  CheckoutFormInput,
  CheckoutFormSaved,
  HostedCheckout,
  HostedCheckoutInput,
  HostedCheckoutStarted,
  GuestOrder,
  Id,
  InvoiceDetail,
  InvoiceSummary,
  Issue,
  LegalDocument,
  LegalSummary,
  LegalType,
  LoginInput,
  NewsletterConfirmed,
  NewsletterInput,
  NewsletterSubscribed,
  MyReview,
  MyRewards,
  OrderDetail,
  OrderReviewState,
  OrderIssues,
  OrderPayment,
  OrderReturns,
  OrderSummary,
  OrderWithdrawalInput,
  OrderWithdrawalReceived,
  OrderWithdrawals,
  OwnStockAlert,
  Page,
  PaymentWays,
  ProductDetail,
  ProductFacets,
  ProductList,
  ProductQuery,
  Referral,
  ReferralCodeCheck,
  ReturnRequest,
  RewardsProgram,
  RewardTransaction,
  ReviewPage,
  ReviewQuery,
  SearchSuggestions,
  SessionResult,
  ShopSettings,
  SignUpInput,
  SignUpStarted,
  SignUpVerified,
  SignUpVerifyInput,
  StockAlertAsked,
  StockAlertConfirmed,
  StockAlertInput,
  StockAlertUnsubscribed,
  SuggestQuery,
  UnsubscribeResult,
  UpdateCommunicationInput,
  UpdateProfileInput,
  Wishlist,
  Withdrawal,
  WithdrawalCheck,
  WithdrawalCheckInput,
  WithdrawalInput,
  WithdrawalReceived,
  WishlistEntryInput,
  WishlistInput,
  WishlistSummary,
  WishlistTransferInput,
  WriteReviewInput,
} from "./types";

/** What a single call may set besides its own parameters. */
export type CallOptions = Pick<
  RequestOptions,
  "locale" | "signal" | "next" | "cache"
>;

const seg = encodeURIComponent;

/**
 * Every endpoint of the store API the shop uses, once. The same definition
 * serves the browser (with the session transport) and the server (public
 * data with the Next.js cache).
 */
export function createStoreApi(request: Requester) {
  /**
   * The routes added on 2026-11-01 refuse `?locale=` (their validation
   * lists no such field): the language goes as `Accept-Language` (0.6).
   */
  const localized: Requester = (path, options) =>
    request(path, { ...options, localeAs: "header" });
  return {
    // --- 1 Authentication ---------------------------------------------------
    /**
     * Starts the sign-up: a code is emailed (202, `SignUpStarted`) and
     * `signUpVerify` makes the account. An API older than 2026-11-01
     * created the account at once (201, `SessionResult`): the form tells
     * the two apart by `customer` in the answer.
     */
    signUp: (input: SignUpInput, o?: CallOptions) =>
      request<SignUpStarted | SessionResult>("/v1/store/auth/signup", {
        ...o,
        method: "POST",
        body: input,
      }),
    /** Finishes the sign-up with the code: the account, signed in (201). */
    signUpVerify: (input: SignUpVerifyInput, o?: CallOptions) =>
      localized<SignUpVerified>("/v1/store/auth/signup/verify", {
        ...o,
        method: "POST",
        body: input,
      }),
    /** A new code for a sign-up that waits (204, whatever happened). */
    signUpResend: (input: { email: string }, o?: CallOptions) =>
      localized<void>("/v1/store/auth/signup/resend", {
        ...o,
        method: "POST",
        body: input,
      }),
    login: (input: LoginInput, o?: CallOptions) =>
      request<SessionResult>("/v1/store/auth/login", {
        ...o,
        method: "POST",
        body: input,
      }),
    /**
     * Emails a link to choose a new password. Answers 204 whether or not
     * the address has an account: nothing here says which.
     */
    forgotPassword: (
      input: { email: string; locale?: Locale },
      o?: CallOptions,
    ) =>
      request<void>("/v1/store/auth/password/forgot", {
        ...o,
        method: "POST",
        body: input,
      }),
    /**
     * Sets the new password with the token of the link and ends every
     * session of the customer (204). The customer signs in afterwards.
     */
    resetPassword: (
      input: { token: string; password: string },
      o?: CallOptions,
    ) =>
      request<void>("/v1/store/auth/password/reset", {
        ...o,
        method: "POST",
        body: input,
      }),
    logout: (o?: CallOptions) =>
      request<void>("/v1/store/auth/logout", { ...o, method: "POST" }),
    logoutAll: (o?: CallOptions) =>
      request<void>("/v1/store/auth/logout-all", { ...o, method: "POST" }),

    // --- 2 Account ----------------------------------------------------------
    getMe: (o?: CallOptions) =>
      request<{ customer: Customer }>("/v1/store/me", o),
    updateMe: (input: UpdateProfileInput, o?: CallOptions) =>
      request<{ customer: Customer }>("/v1/store/me", {
        ...o,
        method: "PATCH",
        body: input,
      }),
    updateCommunication: (input: UpdateCommunicationInput, o?: CallOptions) =>
      request<{ communication: Communication }>("/v1/store/me/communication", {
        ...o,
        method: "PATCH",
        body: input,
      }),
    /** The account at a glance: counts, the standard address, the referral code (2). */
    getOverview: (o?: CallOptions) =>
      localized<AccountOverview>("/v1/store/me/overview", o),
    /** Closes the account for good (204, cookies cleared). */
    deleteAccount: (input: DeleteAccountInput, o?: CallOptions) =>
      localized<void>("/v1/store/me/delete", {
        ...o,
        method: "POST",
        body: input,
      }),

    // --- 3 Addresses --------------------------------------------------------
    listAddresses: (o?: CallOptions) =>
      request<AddressList>("/v1/store/me/addresses", o),
    createAddress: (input: AddressInput, o?: CallOptions) =>
      request<AddressList>("/v1/store/me/addresses", {
        ...o,
        method: "POST",
        body: input,
      }),
    updateAddress: (id: Id, input: Partial<AddressInput>, o?: CallOptions) =>
      request<AddressList>(`/v1/store/me/addresses/${seg(id)}`, {
        ...o,
        method: "PATCH",
        body: input,
      }),
    setDefaultAddress: (id: Address["id"], o?: CallOptions) =>
      request<AddressList>(`/v1/store/me/addresses/${seg(id)}/default`, {
        ...o,
        method: "POST",
      }),
    deleteAddress: (id: Id, o?: CallOptions) =>
      request<AddressList>(`/v1/store/me/addresses/${seg(id)}`, {
        ...o,
        method: "DELETE",
      }),

    // --- 4 Unsubscribe link -------------------------------------------------
    unsubscribe: (token: string, o?: CallOptions) =>
      request<UnsubscribeResult>(`/v1/unsubscribe/${seg(token)}`, {
        ...o,
        method: "POST",
      }),

    // --- 6 Settings and legal texts -----------------------------------------
    getSettings: (o?: CallOptions) =>
      request<ShopSettings>("/v1/store/settings", o),
    /** Every legal page that is published; an unpublished one is not listed. */
    listLegal: (o?: CallOptions) =>
      request<{ items: LegalSummary[] }>("/v1/store/legal", o),
    /**
     * One legal page by its type. The API also finds it by the address of
     * the page; the type is the key that an address changed in the admin
     * panel does not break. With `version`, an earlier published version:
     * the text as it was when an order was placed (`acceptedTerms`).
     */
    getLegal: (type: LegalType, o?: CallOptions & { version?: number }) => {
      const { version, ...rest } = o ?? {};
      return request<{ document: LegalDocument }>(
        `/v1/store/legal/${seg(type)}`,
        version === undefined ? rest : { ...rest, query: { version } },
      );
    },

    // --- 7 Catalogue --------------------------------------------------------
    listCategories: (o?: CallOptions) =>
      request<{ items: Category[] }>("/v1/store/categories", o),
    getCategory: (slug: string, o?: CallOptions) =>
      request<{ category: CategoryDetail }>(
        `/v1/store/categories/${seg(slug)}`,
        o,
      ),
    listProducts: (query: ProductQuery = {}, o?: CallOptions) =>
      request<ProductList>("/v1/store/products", {
        ...o,
        query: { ...query },
      }),
    // The page, size, sort and view are left out: the counts are the same
    // for every page and view of a list, and so is the cached answer.
    getProductFacets: (query: ProductQuery = {}, o?: CallOptions) =>
      request<ProductFacets>("/v1/store/products/facets", {
        ...o,
        query: {
          ...query,
          page: undefined,
          limit: undefined,
          sort: undefined,
          view: undefined,
        },
      }),
    // --- 28 Product search ---------------------------------------------------
    /**
     * What the search field shows for the words typed so far: terms,
     * categories, brands and the first products, in one call. The numbers
     * of the query are upper limits; the API answers fewer, or none.
     */
    suggestSearch: (query: SuggestQuery, o?: CallOptions) =>
      request<SearchSuggestions>("/v1/store/search/suggest", {
        ...o,
        query: { ...query },
      }),
    getProduct: (slug: string, o?: CallOptions) =>
      request<{ product: ProductDetail }>(`/v1/store/products/${seg(slug)}`, o),

    // --- 8 Cart -------------------------------------------------------------
    /**
     * A visitor's cart priced; with `discountCode` the bill carries the
     * discount (20). For a code that is for some email addresses (9.6) the
     * guest's `email` travels with it and, once the address is confirmed,
     * `discountEmailToken`; neither travels without a code. `cartKey` (34)
     * travels only while the visitor allows analytics and changes nothing
     * about the answer.
     */
    previewCart: (
      items: CartItemInput[],
      o?: CallOptions & {
        discountCode?: string;
        email?: string;
        discountEmailToken?: string;
        cartKey?: string;
      },
    ) => {
      const { discountCode, email, discountEmailToken, cartKey, ...rest } =
        o ?? {};
      const body: CartPreviewInput = {
        items,
        ...(discountCode && {
          discountCode,
          ...(email && { email }),
          ...(email && discountEmailToken && { discountEmailToken }),
        }),
        ...(cartKey && { cartKey }),
      };
      return request<Bill>("/v1/store/cart/preview", {
        ...rest,
        method: "POST",
        body,
      });
    },
    getCart: (o?: CallOptions) => request<Bill>("/v1/store/cart", o),
    /**
     * Hands the visitor's cart to the account. With `cartKey` the record
     * of the visitor's cart becomes the customer's (34).
     */
    mergeCart: (
      items: CartItemInput[],
      o?: CallOptions & { cartKey?: string },
    ) => {
      const { cartKey, ...rest } = o ?? {};
      return request<Bill>("/v1/store/cart/merge", {
        ...rest,
        method: "POST",
        body: cartKey ? { items, cartKey } : { items },
      });
    },
    /**
     * The whole cart of a visitor who allows analytics, for the record of
     * carts (34). `{ tracked: false }` when nothing was recorded. The
     * answer is of no use to the shop.
     */
    trackCart: (input: CartTrackInput, o?: CallOptions) =>
      request<{ tracked: boolean }>("/v1/store/cart/track", {
        ...o,
        method: "POST",
        body: input,
      }),
    /**
     * What is known of the visit of a signed-in customer's cart (34):
     * where it came from, once. (`step: "checkout"` was sent when the
     * checkout page opened, until that page went on 2026-12-28: the call
     * that starts the checkout on Stripe's page records it, doc 37.)
     * `{ recorded: false }`: the customer has no recorded cart. The answer
     * is of no use to the shop.
     */
    recordCartVisit: (input: CartVisitInput, o?: CallOptions) =>
      request<{ recorded: boolean }>("/v1/store/cart/visit", {
        ...o,
        method: "POST",
        body: input,
      }),
    /**
     * The cart the button of a reminder email leads back to (35), by the
     * token of its link, passed on as it came. `404
     * CART_RECOVERY_LINK_INVALID`: not genuine, older than 30 days, or its
     * record is deleted.
     */
    getCartRecovery: (token: string, o?: CallOptions) =>
      request<{ recovery: CartRecovery }>(
        `/v1/store/cart-recovery/${seg(token)}`,
        o,
      ),
    /** `variantId` is `variants[].id` of the chosen pack size (8). */
    setCartItem: (variantId: Id, quantity: number, o?: CallOptions) =>
      request<Bill>(`/v1/store/cart/items/${seg(variantId)}`, {
        ...o,
        method: "PUT",
        body: { quantity },
      }),
    removeCartItem: (variantId: Id, o?: CallOptions) =>
      request<Bill>(`/v1/store/cart/items/${seg(variantId)}`, {
        ...o,
        method: "DELETE",
      }),
    clearCart: (o?: CallOptions) =>
      request<Bill>("/v1/store/cart", { ...o, method: "DELETE" }),

    // --- 9.6 Discount codes on the checkout page ----------------------------
    /**
     * Keeps a code with the cart and answers the bill with the discount; a
     * code applied before is replaced. `400 DISCOUNT_NOT_APPLICABLE` names
     * the reason. The code travels as typed; the API upper-cases it.
     */
    applyDiscount: (code: string, o?: CallOptions) =>
      request<Bill>("/v1/store/checkout/discount", {
        ...o,
        method: "PUT",
        body: { code },
      }),
    /** Removes the code; answers the bill without it. */
    removeDiscount: (o?: CallOptions) =>
      request<Bill>("/v1/store/checkout/discount", {
        ...o,
        method: "DELETE",
      }),
    /**
     * A guest asks for the six digits that confirm an email address, for a
     * code that is for some email addresses. Always `202` with the same
     * answer: the code is emailed only to an address the discount code is
     * for. The email comes in the language of the page. 5 calls a minute.
     */
    requestDiscountEmailCode: (
      input: DiscountEmailCodeInput,
      o?: CallOptions,
    ) =>
      localized<DiscountEmailCodeRequested>(
        "/v1/store/checkout/discount/email-verification",
        { ...o, method: "POST", body: input },
      ),
    /**
     * The six digits came back: the proof of the address, for two hours.
     * `400 DISCOUNT_EMAIL_CODE_INVALID` for a wrong code, a dead one and an
     * address no code was sent to alike. 10 calls a minute.
     */
    confirmDiscountEmail: (input: DiscountEmailConfirmInput, o?: CallOptions) =>
      localized<DiscountEmailConfirmed>(
        "/v1/store/checkout/discount/email-verification/confirm",
        { ...o, method: "POST", body: input },
      ),

    // --- 24 Points and rewards (doc/REWARDS.md 5) ---------------------------
    /** The rules of the coins, for everyone; `404` on an API without them. */
    getRewardsProgram: (o?: CallOptions) =>
      localized<{ program: RewardsProgram }>("/v1/store/rewards/program", o),
    /** The customer's coins: balance, totals, the rules, whether redeeming is offered. */
    getMyRewards: (o?: CallOptions) =>
      localized<MyRewards>("/v1/store/me/rewards", o),
    /** The history of the coins, newest first, by page. */
    listRewardTransactions: (
      query: { page?: number; limit?: number } = {},
      o?: CallOptions,
    ) =>
      localized<Page<RewardTransaction>>("/v1/store/me/rewards/transactions", {
        ...o,
        query,
      }),
    /**
     * Keeps a number of coins with the cart and answers the bill with them
     * priced in; without `coins`, as many as the rules allow. `400
     * REWARDS_NOT_APPLICABLE` names the reason. 30 calls a minute.
     */
    redeemCoins: (coins?: number, o?: CallOptions) =>
      localized<Bill>("/v1/store/checkout/rewards", {
        ...o,
        method: "PUT",
        body: coins === undefined ? {} : { coins },
      }),
    /** Takes the coins off the cart; answers the bill without them. */
    removeCoins: (o?: CallOptions) =>
      localized<Bill>("/v1/store/checkout/rewards", { ...o, method: "DELETE" }),

    // --- 9 Orders and checkout ----------------------------------------------
    /**
     * Turns the stored cart into an order that waits for its payment and
     * answers the address of the payment page (9). The idempotency key is
     * made when the customer reaches the checkout and reused on every
     * retry: the same key answers the first order with its page.
     */
    checkout: (input: CheckoutInput, idempotencyKey: string, o?: CallOptions) =>
      request<CheckoutResult>("/v1/store/checkout", {
        ...o,
        method: "POST",
        body: input,
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    listOrders: (
      query: { limit?: number; cursor?: string } = {},
      o?: CallOptions,
    ) => request<CursorPage<OrderSummary>>("/v1/store/orders", { ...o, query }),
    getOrder: (orderNumber: string, o?: CallOptions) =>
      request<{ order: OrderDetail }>(
        `/v1/store/orders/${seg(orderNumber)}`,
        o,
      ),
    cancelOrder: (
      orderNumber: string,
      input: { reason: CustomerCancellationReason; text?: string },
      o?: CallOptions,
    ) =>
      request<{ order: OrderDetail }>(
        `/v1/store/orders/${seg(orderNumber)}/cancel`,
        { ...o, method: "POST", body: input },
      ),

    // --- 20 Guest checkout --------------------------------------------------
    /**
     * An order without an account, from the browser's cart (20): answers
     * the order, its payment page and the token that opens the order
     * afterwards. The idempotency key as for the account checkout.
     */
    guestCheckout: (
      input: GuestCheckoutInput,
      idempotencyKey: string,
      o?: CallOptions,
    ) =>
      localized<GuestCheckoutResult>("/v1/store/guest/checkout", {
        ...o,
        method: "POST",
        body: input,
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    /**
     * The guest order, its payment and documents; asks Stripe about an
     * open page first. The token travels in the query: the API's CORS
     * allows no header for it (0.5).
     */
    getGuestOrder: (orderNumber: string, token: string, o?: CallOptions) =>
      localized<GuestOrder>(`/v1/store/guest/orders/${seg(orderNumber)}`, {
        ...o,
        query: { token },
      }),
    /** A payment page for a guest order that still waits. */
    payGuestOrder: (orderNumber: string, token: string, o?: CallOptions) =>
      localized<CheckoutSession>(
        `/v1/store/guest/orders/${seg(orderNumber)}/pay`,
        { ...o, method: "POST", query: { token } },
      ),
    cancelGuestOrder: (
      orderNumber: string,
      token: string,
      input: { reason: CustomerCancellationReason; text?: string },
      o?: CallOptions,
    ) =>
      localized<{ order: OrderDetail }>(
        `/v1/store/guest/orders/${seg(orderNumber)}/cancel`,
        { ...o, method: "POST", body: input, query: { token } },
      ),

    // --- 37 Checkout on Stripe's page ---------------------------------------
    /**
     * From the cart of a signed-in customer to Stripe's page (37): the
     * API prices the stored cart again, with its code and its coins, and
     * answers the address of the page. No order exists yet: it is made
     * after the payment. The same key answers the same page while it is
     * open.
     */
    startCheckout: (
      input: HostedCheckoutInput,
      idempotencyKey: string,
      o?: CallOptions,
    ) =>
      request<HostedCheckoutStarted>("/v1/store/checkout/sessions", {
        ...o,
        method: "POST",
        body: input,
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    /** The same for a visitor, from the cart of the browser (37). */
    startGuestCheckout: (
      input: GuestHostedCheckoutInput,
      idempotencyKey: string,
      o?: CallOptions,
    ) =>
      localized<HostedCheckoutStarted>("/v1/store/guest/checkout/sessions", {
        ...o,
        method: "POST",
        body: input,
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    /**
     * How a checkout on Stripe's page stands (37), with or without a
     * session. The token travels in the query, as the address Stripe sends
     * the customer back to carries it. `404 CHECKOUT_NOT_FOUND` for an
     * unknown checkout or a wrong token.
     */
    getCheckout: (checkoutId: string, token: string, o?: CallOptions) =>
      localized<{ checkout: HostedCheckout }>(
        `/v1/store/checkout/sessions/${seg(checkoutId)}`,
        { ...o, query: { token } },
      ),

    // --- 38 Checkout on the page of the shop --------------------------------
    /**
     * The form of the checkout page (38), whole: sent when it changed and
     * once more before the payment is confirmed, with or without a
     * session. The answer has the form in the shape Stripe.js takes it.
     * `409 CHECKOUT_NOT_OPEN` when the checkout was paid, closed or
     * replaced.
     */
    saveCheckoutForm: (
      checkoutId: string,
      token: string,
      input: CheckoutFormInput,
      o?: CallOptions,
    ) =>
      localized<CheckoutFormSaved>(
        `/v1/store/checkout/sessions/${seg(checkoutId)}/form`,
        { ...o, method: "PUT", body: input, query: { token } },
      ),

    // --- 33 Cookie consent --------------------------------------------------
    /**
     * What the cookie banner asks: the kinds, their order and their texts
     * (33). The route lists `consentId` alone and refuses `?locale=` with
     * `400` (seen on the website, 2027-01-02: every page the browser
     * loaded made one refused call): the language goes as a header.
     */
    getCookieConsent: (o?: CallOptions) =>
      localized<CookieConsentSettings>("/v1/store/cookie-consent", o),
    /** Records the decision of a visitor at the banner or in the preferences (33). */
    recordCookieConsent: (input: CookieConsentInput, o?: CallOptions) =>
      request<{ consent: CookieDecision }>("/v1/store/cookie-consent", {
        ...o,
        method: "POST",
        body: input,
      }),

    // --- 10 Payments --------------------------------------------------------
    /**
     * The ways of paying the payment page offers now, in the order to show
     * them (10.6). Public; the API lets the answer be kept for five minutes.
     */
    listPaymentMethods: (o?: CallOptions) =>
      request<PaymentWays>("/v1/store/payment-methods", o),
    /**
     * The payment block and the documents of an order. Also the call after
     * the return from Stripe: the API asks Stripe about an open page first,
     * so the answer is right the moment the customer comes back (10.4).
     */
    getOrderPayment: (orderNumber: string, o?: CallOptions) =>
      request<OrderPayment>(`/v1/store/orders/${seg(orderNumber)}/payment`, o),
    /** A payment page for an order that still waits (10.3). */
    createPaymentPage: (orderNumber: string, o?: CallOptions) =>
      request<CheckoutSession>(`/v1/store/orders/${seg(orderNumber)}/pay`, {
        ...o,
        method: "POST",
      }),

    // --- 11 Invoices and credit notes ---------------------------------------
    listInvoices: (
      query: { orderNumber?: string; limit?: number; cursor?: string } = {},
      o?: CallOptions,
    ) =>
      request<CursorPage<InvoiceSummary>>("/v1/store/invoices", {
        ...o,
        query,
      }),
    getInvoice: (number: string, o?: CallOptions) =>
      request<{ invoice: InvoiceDetail }>(
        `/v1/store/invoices/${seg(number)}`,
        o,
      ),

    // --- 12 Returns ---------------------------------------------------------
    getOrderReturns: (orderNumber: string, o?: CallOptions) =>
      request<OrderReturns>(`/v1/store/orders/${seg(orderNumber)}/returns`, o),
    createReturn: (
      orderNumber: string,
      input: CreateReturnInput,
      o?: CallOptions,
    ) =>
      request<{ return: ReturnRequest }>(
        `/v1/store/orders/${seg(orderNumber)}/returns`,
        { ...o, method: "POST", body: input },
      ),
    getReturn: (returnNumber: string, o?: CallOptions) =>
      request<{ return: ReturnRequest }>(
        `/v1/store/returns/${seg(returnNumber)}`,
        o,
      ),
    cancelReturn: (returnNumber: string, o?: CallOptions) =>
      request<{ return: ReturnRequest }>(
        `/v1/store/returns/${seg(returnNumber)}/cancel`,
        { ...o, method: "POST" },
      ),

    // --- 16 Wishlist --------------------------------------------------------
    /** A visitor's list, rendered; nothing is stored (16). */
    previewWishlist: (items: WishlistEntryInput[], o?: CallOptions) =>
      request<Wishlist>("/v1/store/wishlist/preview", {
        ...o,
        method: "POST",
        body: { items },
      }),
    getWishlist: (o?: CallOptions) =>
      request<Wishlist>("/v1/store/wishlist", o),
    /** Saves the product, or changes its remembered pack size. */
    saveWishlistItem: (productId: Id, variantId?: Id, o?: CallOptions) =>
      request<Wishlist>(`/v1/store/wishlist/items/${seg(productId)}`, {
        ...o,
        method: "PUT",
        body: variantId ? { variantId } : {},
      }),
    removeWishlistItem: (productId: Id, o?: CallOptions) =>
      request<Wishlist>(`/v1/store/wishlist/items/${seg(productId)}`, {
        ...o,
        method: "DELETE",
      }),
    clearWishlist: (o?: CallOptions) =>
      request<Wishlist>("/v1/store/wishlist", { ...o, method: "DELETE" }),
    /** The visitor's list, taken over once after sign-in or sign-up (16). */
    mergeWishlist: (items: WishlistEntryInput[], o?: CallOptions) =>
      request<Wishlist>("/v1/store/wishlist/merge", {
        ...o,
        method: "POST",
        body: { items },
      }),

    // --- 16.2 Several named lists -------------------------------------------
    /** Every list of the customer, the default first. */
    listWishlists: (o?: CallOptions) =>
      localized<{ items: WishlistSummary[] }>("/v1/store/wishlists", o),
    createWishlist: (
      input: WishlistInput & { name: string },
      o?: CallOptions,
    ) =>
      localized<{ wishlist: WishlistSummary }>("/v1/store/wishlists", {
        ...o,
        method: "POST",
        body: input,
      }),
    getWishlistById: (id: Id, o?: CallOptions) =>
      localized<Wishlist>(`/v1/store/wishlists/${seg(id)}`, o),
    /** Renames the list, or makes it the default. */
    updateWishlist: (id: Id, input: WishlistInput, o?: CallOptions) =>
      localized<{ wishlist: WishlistSummary }>(
        `/v1/store/wishlists/${seg(id)}`,
        {
          ...o,
          method: "PATCH",
          body: input,
        },
      ),
    deleteWishlist: (id: Id, o?: CallOptions) =>
      localized<void>(`/v1/store/wishlists/${seg(id)}`, {
        ...o,
        method: "DELETE",
      }),
    saveWishlistItemTo: (
      id: Id,
      productId: Id,
      variantId?: Id,
      o?: CallOptions,
    ) =>
      localized<Wishlist>(
        `/v1/store/wishlists/${seg(id)}/items/${seg(productId)}`,
        { ...o, method: "PUT", body: variantId ? { variantId } : {} },
      ),
    removeWishlistItemFrom: (id: Id, productId: Id, o?: CallOptions) =>
      localized<Wishlist>(
        `/v1/store/wishlists/${seg(id)}/items/${seg(productId)}`,
        { ...o, method: "DELETE" },
      ),
    /** Moves the product to another list, or copies it; answers this list afterwards. */
    transferWishlistItem: (
      id: Id,
      productId: Id,
      input: WishlistTransferInput,
      o?: CallOptions,
    ) =>
      localized<Wishlist>(
        `/v1/store/wishlists/${seg(id)}/items/${seg(productId)}/transfer`,
        { ...o, method: "POST", body: input },
      ),
    clearWishlistById: (id: Id, o?: CallOptions) =>
      localized<Wishlist>(`/v1/store/wishlists/${seg(id)}/items`, {
        ...o,
        method: "DELETE",
      }),

    // --- 21 Referrals ---------------------------------------------------------
    /** The code, the link and the people who used it. */
    getReferral: (o?: CallOptions) =>
      localized<{ referral: Referral }>("/v1/store/me/referral", o),
    /**
     * Whether a code belongs to an active account, and the first name of
     * the person who invites with it; no session, 10 calls a minute per
     * address. `404 REFERRAL_CODE_UNKNOWN` for any other code.
     */
    checkReferralCode: (code: string, o?: CallOptions) =>
      localized<ReferralCodeCheck>(
        `/v1/store/referral-codes/${seg(code.trim().toUpperCase())}`,
        o,
      ),

    // --- Order reviews (doc ORDER_REVIEWS) ------------------------------------
    /** The published reviews of delivered orders, newest first, with the summary. */
    listReviews: (query: ReviewQuery = {}, o?: CallOptions) =>
      localized<ReviewPage>("/v1/store/reviews", { ...o, query: { ...query } }),
    /** The customer's review of an order, and whether one can be written. */
    getOrderReview: (orderNumber: string, o?: CallOptions) =>
      localized<OrderReviewState>(
        `/v1/store/orders/${seg(orderNumber)}/review`,
        o,
      ),
    /** Writes the one review of a delivered order; it waits for approval. */
    writeOrderReview: (
      orderNumber: string,
      input: WriteReviewInput,
      o?: CallOptions,
    ) =>
      localized<{ review: MyReview }>(
        `/v1/store/orders/${seg(orderNumber)}/review`,
        { ...o, method: "POST", body: input },
      ),
    /** The customer's own reviews, newest first, whatever their status. */
    listMyReviews: (o?: CallOptions) =>
      localized<{ items: MyReview[] }>("/v1/store/me/reviews", o),
    /** The delivered orders without a review, newest delivery first. */
    listReviewable: (o?: CallOptions) =>
      localized<{ items: OrderSummary[] }>(
        "/v1/store/me/reviews/reviewable",
        o,
      ),

    // --- 23 Problem reports ---------------------------------------------------
    /** The reports of an order, the window, and what can be named (23). */
    getOrderIssues: (orderNumber: string, o?: CallOptions) =>
      localized<OrderIssues>(`/v1/store/orders/${seg(orderNumber)}/issues`, o),
    createIssue: (
      orderNumber: string,
      input: CreateIssueInput,
      o?: CallOptions,
    ) =>
      localized<{ issue: Issue }>(
        `/v1/store/orders/${seg(orderNumber)}/issues`,
        {
          ...o,
          method: "POST",
          body: input,
        },
      ),
    /** Up to five photos per report in all, JPEG, PNG or WebP. */
    uploadIssueImages: (
      issueNumber: string,
      files: File[],
      o?: CallOptions,
    ) => {
      const formData = new FormData();
      for (const file of files) formData.append("files", file, file.name);
      return localized<{ issue: Issue }>(
        `/v1/store/issues/${seg(issueNumber)}/images`,
        { ...o, method: "POST", formData },
      );
    },
    deleteIssueImage: (issueNumber: string, imageId: Id, o?: CallOptions) =>
      localized<{ issue: Issue }>(
        `/v1/store/issues/${seg(issueNumber)}/images/${seg(imageId)}`,
        { ...o, method: "DELETE" },
      ),
    /** The customer's reports, newest first. */
    listIssues: (o?: CallOptions) =>
      localized<{ items: Issue[] }>("/v1/store/issues", o),
    getIssue: (issueNumber: string, o?: CallOptions) =>
      localized<{ issue: Issue }>(`/v1/store/issues/${seg(issueNumber)}`, o),
    /** Takes the report back while nobody looked at it. */
    cancelIssue: (issueNumber: string, o?: CallOptions) =>
      localized<{ issue: Issue }>(
        `/v1/store/issues/${seg(issueNumber)}/cancel`,
        {
          ...o,
          method: "POST",
        },
      ),

    // --- 17 Homepage banners ------------------------------------------------
    /** The live banners in display order; an empty list means no carousel (17). */
    listBanners: (o?: CallOptions) =>
      request<{ banners: Banner[] }>("/v1/store/banners", o),

    // --- 30 Homepage sections -----------------------------------------------
    /**
     * The homepage as the admin arranged it: sections of products,
     * categories or brands in display order. `enabled: false` or no
     * section means the built-in home page (30).
     */
    getHomepage: (o?: CallOptions) =>
      request<Homepage>("/v1/store/homepage", o),

    // --- 18 FAQ ---------------------------------------------------------------
    /** The published questions under their headings; `groups: []` means none (18). */
    listFaqs: (o?: CallOptions) => request<Faqs>("/v1/store/faqs", o),

    // --- 19 Blog --------------------------------------------------------------
    /** Published posts whose date has come, newest first, without their texts (19). */
    listBlogPosts: (query: BlogQuery = {}, o?: CallOptions) =>
      request<Page<BlogPostSummary>>("/v1/store/blog/posts", {
        ...o,
        query: { ...query },
      }),
    /** By the slug of either language; 404 for drafts and scheduled posts. */
    getBlogPost: (slug: string, o?: CallOptions) =>
      request<{ post: BlogPost }>(`/v1/store/blog/posts/${seg(slug)}`, o),
    listBlogCategories: (o?: CallOptions) =>
      request<{ items: BlogCategory[] }>("/v1/store/blog/categories", o),
    /** The tags of the published posts, most used first. */
    listBlogTags: (o?: CallOptions) =>
      request<{ items: BlogTag[] }>("/v1/store/blog/tags", o),

    // --- 26 Back-in-stock emails ("Notify me") ------------------------------
    // The language of the emails goes in the body where the route takes it,
    // and as `Accept-Language` with every call: the three routes of the
    // links list no `locale` at all.
    /**
     * A visitor asks to be told when a pack size is back (202). The answer
     * is the same whether or not the address was waiting already (26).
     */
    askStockAlert: (input: StockAlertInput, o?: CallOptions) =>
      localized<StockAlertAsked>("/v1/store/stock-alerts", {
        ...o,
        method: "POST",
        body: input,
      }),
    /** The link of the confirmation email; using it twice changes nothing. */
    confirmStockAlert: (token: string, o?: CallOptions) =>
      localized<StockAlertConfirmed>("/v1/store/stock-alerts/confirm", {
        ...o,
        method: "POST",
        body: { token },
      }),
    /**
     * The unsubscribe link, or `unsubscribeToken` of the confirmation: the
     * request is taken back; with `all`, every request of the address
     * that still waits.
     */
    unsubscribeStockAlert: (token: string, all = false, o?: CallOptions) =>
      localized<StockAlertUnsubscribed>("/v1/store/stock-alerts/unsubscribe", {
        ...o,
        method: "POST",
        body: all ? { token, all: true } : { token },
      }),
    /** What the customer waits for, newest first. */
    listMyStockAlerts: (o?: CallOptions) =>
      localized<{ items: OwnStockAlert[] }>("/v1/store/me/stock-alerts", o),
    /** Counts at once (201); 200 with `created: false` when already waiting. */
    askMyStockAlert: (variantId: Id, locale?: Locale, o?: CallOptions) =>
      localized<{ alert: OwnStockAlert; created: boolean }>(
        "/v1/store/me/stock-alerts",
        {
          ...o,
          method: "POST",
          body: locale ? { variantId, locale } : { variantId },
        },
      ),
    cancelMyStockAlert: (id: Id, o?: CallOptions) =>
      localized<{ alert: OwnStockAlert }>(
        `/v1/store/me/stock-alerts/${seg(id)}`,
        { ...o, method: "DELETE" },
      ),

    // --- 29 Newsletter and marketing consent --------------------------------
    /**
     * An address asks for the news (200) and is subscribed at once (since
     * 2026-12-28; no confirmation link any more). The route lists no
     * `locale` in its address: the language of the emails goes in the
     * body, and as `Accept-Language`.
     */
    subscribeNewsletter: (input: NewsletterInput, o?: CallOptions) =>
      localized<NewsletterSubscribed>("/v1/store/newsletter", {
        ...o,
        method: "POST",
        body: input,
      }),
    /**
     * The signed-in customer signs up with the address of the account
     * (200): the news of the account are switched on, and the API records
     * the yes as given signed in. It needs the session, so the browser's
     * client renews one that ran out and repeats the call, which the
     * public call above cannot. No address and no language are sent.
     */
    subscribeAccountNewsletter: (
      input: AccountNewsletterInput,
      o?: CallOptions,
    ) =>
      localized<NewsletterSubscribed>("/v1/store/me/newsletter", {
        ...o,
        method: "POST",
        body: input,
      }),
    /**
     * The link of the confirmation email: the address is subscribed from
     * this moment. Using it twice answers the same. `404
     * NEWSLETTER_TOKEN_INVALID` for a link that is not genuine, older than
     * 7 days, or whose address unsubscribed meanwhile.
     */
    confirmNewsletter: (token: string, o?: CallOptions) =>
      localized<NewsletterConfirmed>("/v1/store/newsletter/confirm", {
        ...o,
        method: "POST",
        body: { token },
      }),

    // --- 31 Withdrawal from the contract ("Vertrag widerrufen") -------------
    /**
     * The declaration of the public form (201), kept with the time of the
     * server and confirmed by email at once. The answer is the same
     * whether or not an order was found.
     */
    declareWithdrawal: (input: WithdrawalInput, o?: CallOptions) =>
      localized<WithdrawalReceived>("/v1/store/withdrawals", {
        ...o,
        method: "POST",
        body: input,
      }),
    /**
     * A hint for the public form while it is filled in (200): whether an
     * order has this number, and whether the address belongs to it. It
     * decides nothing, and the form goes on when it fails.
     */
    checkWithdrawal: (input: WithdrawalCheckInput, o?: CallOptions) =>
      localized<WithdrawalCheck>("/v1/store/withdrawals/check", {
        ...o,
        method: "POST",
        body: input,
      }),
    /** How far a declaration is, by the token of the link in its emails. */
    getWithdrawalStatus: (token: string, o?: CallOptions) =>
      localized<{ withdrawal: Withdrawal }>("/v1/store/withdrawals/status", {
        ...o,
        query: { token },
      }),
    /** The withdrawal period of an own order and its declarations, newest first. */
    getOrderWithdrawals: (orderNumber: string, o?: CallOptions) =>
      localized<OrderWithdrawals>(
        `/v1/store/orders/${seg(orderNumber)}/withdrawals`,
        o,
      ),
    /**
     * The signed-in customer withdraws from an own order (201): the same
     * declaration as the public form, with the name and the address of the
     * order.
     */
    withdrawFromOrder: (
      orderNumber: string,
      input: OrderWithdrawalInput,
      o?: CallOptions,
    ) =>
      localized<OrderWithdrawalReceived>(
        `/v1/store/orders/${seg(orderNumber)}/withdrawals`,
        { ...o, method: "POST", body: input },
      ),

    // --- 36 AI chatbot ------------------------------------------------------
    // Five public calls. A signed-in customer is recognised by the session
    // as everywhere; the key of a conversation travels in the body, never
    // in an address. The four `POST` routes list no query field, so the
    // language of the page goes as `Accept-Language`.
    /**
     * What the chat window shows before the first message, in the
     * language of the page. `{ enabled: false }`: no chat.
     */
    getChat: (o?: CallOptions) =>
      request<{ chat: ChatTexts }>("/v1/store/chat", o),
    /**
     * Sends a message and answers with the reply, in one piece and after
     * 30 seconds at the latest. `409 CHATBOT_DISABLED`, `400
     * CHAT_MESSAGE_TOO_LONG` (`details.max`), `404
     * CHAT_CONVERSATION_NOT_FOUND`, `429`.
     */
    sendChatMessage: (input: ChatMessageInput, o?: CallOptions) =>
      localized<ChatAnswer>("/v1/store/chat/messages", {
        ...o,
        method: "POST",
        body: input,
      }),
    /** The messages of a conversation, for a page that was loaded again. */
    getChatHistory: (conversation: string, o?: CallOptions) =>
      localized<{ conversation: ChatHistory }>("/v1/store/chat/history", {
        ...o,
        method: "POST",
        body: { conversation },
      }),
    /** "Delete chat" (204): the conversation is deleted at once. */
    endChat: (conversation: string, o?: CallOptions) =>
      localized<void>("/v1/store/chat/end", {
        ...o,
        method: "POST",
        body: { conversation },
      }),
    /** Thumb up or down under a reply (204); sent again, the last word counts. */
    rateChatReply: (input: ChatFeedbackInput, o?: CallOptions) =>
      localized<void>("/v1/store/chat/feedback", {
        ...o,
        method: "POST",
        body: input,
      }),
  };
}

export type StoreApi = ReturnType<typeof createStoreApi>;

/** Path of an invoice PDF, relative to the API base URL (needs the session). */
export function invoicePdfPath(number: string): string {
  return `/v1/store/invoices/${seg(number)}/pdf`;
}

/** Path of a guest order's invoice PDF, with the token that opens the order (20). */
export function guestInvoicePdfPath(
  orderNumber: string,
  number: string,
  token: string,
): string {
  return `/v1/store/guest/orders/${seg(orderNumber)}/invoices/${seg(number)}/pdf?token=${seg(token)}`;
}

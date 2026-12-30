import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { MOCK, createAccount, missingTexts, settled } from "./helpers";

// The newsletter field at the head of the footer (doc 29): anyone
// subscribes with an email address, at once and without an account. The
// field shows only while the settings say `newsletter.enabled`, and the
// link of the emails leads to the page that unsubscribes customers too.
// A signed-in customer who types the address of the account is sent through
// the call of the account (`POST /v1/store/me/newsletter`), which renews a
// session that ran out; everybody else through the public call.
//
// The shop reads the switch with the settings on its server and keeps them
// for five minutes. `next dev` reads them afresh for a page that is asked
// for the way a hard reload asks (`Cache-Control: no-cache`), so every page
// of this spec is opened that way and shows the switch as it stands. Run
// this spec against `next dev`.

// The first visit of a page compiles it in `next dev`.
test.describe.configure({ timeout: 180_000 });

const CALL = "**/v1/store/newsletter";
const ACCOUNT_CALL = "**/v1/store/me/newsletter";

test.beforeEach(async ({ page, request }) => {
  await request.post(`${MOCK}/__mock/reset`);
  await page.route("http://localhost:3001/**", async (route) => {
    const sent = route.request();
    await route.continue(
      sent.isNavigationRequest()
        ? { headers: { ...sent.headers(), "cache-control": "no-cache" } }
        : {},
    );
  });
});

/** What the mock recorded for an address, and the token of its link. */
async function recordOf(request: APIRequestContext, email: string) {
  const response = await request.get(
    `${MOCK}/__mock/newsletter?email=${encodeURIComponent(email)}`,
  );
  return (await response.json()) as {
    subscriber: { email: string; locale: string; status: string } | null;
    /** The account of the address: its news, and how the yes was given. */
    account: {
      marketingOptIn: boolean;
      consent: { source: string; signedIn: boolean } | null;
    } | null;
    unsubscribeToken: string;
    /** The token of the link in the confirmation email of the address. */
    confirmToken: string;
    /** The address of an account waits for its link. */
    accountRequest: boolean;
  };
}

/**
 * What every visitor is told since 2026-12-28: the address is subscribed
 * at once, and there is no email to confirm.
 */
const DONE = "You are subscribed.";

/** What nobody is told any more: the message of 2026-12-26 to 2026-12-28. */
const ALMOST = "Almost done";

/** The sign-up calls the page sends from now on: which, and with what. */
function signUpCalls(page: Page) {
  const calls: { path: string; body: unknown }[] = [];
  page.on("request", (call) => {
    const { pathname } = new URL(call.url());
    if (
      call.method() === "POST" &&
      (pathname === "/v1/store/newsletter" ||
        pathname === "/v1/store/me/newsletter")
    ) {
      calls.push({
        path: pathname,
        body: JSON.parse(call.postData() ?? "null") as unknown,
      });
    }
  });
  return calls;
}

/**
 * A customer, signed in, on a page of the shop that needs no account, with
 * the session read: the band chooses its call by what the shop holds.
 */
async function signedInOn(page: Page, email: string, path = "/en/faq") {
  await createAccount(page.request, { email });
  await page.addInitScript(() => {
    window.localStorage.setItem("rf.session.v1", "1");
  });
  const read = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/v1/store/me" && response.ok(),
  );
  await page.goto(path);
  await read;
}

/** The band of the news in the footer: its field, its button, its answer. */
function band(page: Page, language: "en" | "de" = "en") {
  const footer = page.getByRole("contentinfo");
  const form = footer.locator("form");
  return {
    footer,
    heading: footer.getByRole("heading", {
      name:
        language === "en"
          ? "Subscribe to Radhe emails"
          : "Radhe E-Mails abonnieren",
    }),
    field: footer.getByRole("textbox", {
      name:
        language === "en"
          ? "Email address for the newsletter"
          : "E-Mail-Adresse für den Newsletter",
    }),
    button: footer.getByRole("button", {
      name: language === "en" ? "Subscribe" : "Abonnieren",
      exact: true,
    }),
    answer: form.getByRole("status"),
  };
}

/** The answer of the API, said by the test instead of the mock. */
const refuse = (page: Page, status: number, code: string, call = CALL) =>
  page.route(call, (route) =>
    route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code, message: code },
        requestId: "test",
      }),
    }),
  );

test("a visitor signs up in the footer and is subscribed at once, whatever the address", async ({
  page,
  request,
}) => {
  const missing = missingTexts(page);
  const sent: string[] = [];
  page.on("request", (call) => {
    if (call.url().endsWith("/v1/store/newsletter"))
      sent.push(call.postData() ?? "");
  });
  await page.goto("/en");
  const { footer, heading, field, button, answer } = band(page);
  await expect(heading).toBeVisible();
  await expect(field).toHaveAttribute("type", "email");
  await expect(field).toHaveAttribute("autocomplete", "email");
  await expect(
    footer.getByText(
      "Explore Indian flavours with exclusive offers and inspiring recipes.",
    ),
  ).toBeVisible();
  // One pill holds the envelope, the field and the button: the button
  // shows an arrow alone, is named "Subscribe", and stands inside the
  // pill at its right end (owner, 2026-12-24).
  await expect(button).toHaveText("");
  await expect(button.locator("svg")).toHaveAttribute("aria-hidden", "true");
  await expect(footer.getByRole("button", { name: "Subscribe" })).toHaveCount(
    1,
  );
  const pill = await field.locator("xpath=..").boundingBox();
  const arrow = await button.boundingBox();
  const input = await field.boundingBox();
  if (!pill || !arrow || !input) throw new Error("the band has no boxes");
  expect(arrow.x).toBeGreaterThan(input.x + input.width - 1);
  expect(arrow.x + arrow.width).toBeLessThanOrEqual(pill.x + pill.width);
  expect(arrow.y).toBeGreaterThanOrEqual(pill.y);
  expect(arrow.y + arrow.height).toBeLessThanOrEqual(pill.y + pill.height);
  // A finger meets it: 40 px each way.
  expect(arrow.width).toBeCloseTo(40, 0);
  expect(arrow.height).toBeCloseTo(40, 0);

  // What is not an address is not sent.
  await field.fill("gita@");
  await button.click();
  await expect(answer).toHaveText("Please enter a valid email address.");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toBeFocused();
  expect(sent).toEqual([]);

  await field.fill("Gita@Example.com");
  await button.click();
  await expect(answer).toHaveText(DONE);
  await expect(field).toHaveValue("");
  await expect(field).not.toHaveAttribute("aria-invalid", "true");
  expect(sent.map((body) => JSON.parse(body) as unknown)).toEqual([
    { email: "gita@example.com", consent: true, locale: "en" },
  ]);
  // Subscribed from this moment: no link of an email is waited for.
  expect(
    (await recordOf(request, "gita@example.com")).subscriber,
  ).toMatchObject({ locale: "en", status: "subscribed" });
  await expect(footer.getByText(ALMOST)).toHaveCount(0);

  // The same address again is told the same: nobody finds out by typing
  // an address whether it gets the news.
  await field.fill("gita@example.com");
  await button.click();
  await expect(answer).toHaveText(DONE);
  await expect(footer.getByText("You are already subscribed.")).toHaveCount(0);

  await page.goto("/de");
  const german = band(page, "de");
  await expect(german.heading).toBeVisible();
  await german.field.fill("gita@");
  await german.button.click();
  await expect(german.answer).toHaveText(
    "Bitte geben Sie eine gültige E-Mail-Adresse ein.",
  );
  await german.field.fill("lena@example.com");
  await german.button.click();
  await expect(german.answer).toHaveText("Sie sind angemeldet.");
  await expect(german.footer.getByText("Fast geschafft")).toHaveCount(0);
  expect(
    (await recordOf(request, "lena@example.com")).subscriber,
  ).toMatchObject({ locale: "de", status: "subscribed" });
  expect(missing).toEqual([]);
});

test("the band says what is agreed to, and needs no account", async ({
  page,
}) => {
  await page.goto("/en");
  const { footer, field } = band(page);
  // Under the field the owner's line and nothing else: no link to the
  // privacy policy after it (owner, 2026-12-28). The words of the API's
  // box for news stood here from 2026-12-27 to 2026-12-28; the owner took
  // their line back.
  await expect(footer.locator("#newsletter-consent")).toHaveText(
    "You can unsubscribe anytime, but we think you'll love staying with us!",
  );
  await expect(
    footer.getByText("reminders of products left in my cart"),
  ).toHaveCount(0);
  await expect(footer.getByText("By subscribing you agree")).toHaveCount(0);
  await expect(
    footer.getByText(
      "You can unsubscribe at any time with the link in every email.",
    ),
  ).toHaveCount(0);
  // What the emails are is said beside the field, and the field is
  // described by it and by the small print for a screen reader.
  await expect(footer.locator("#newsletter-about")).toHaveText(
    "Explore Indian flavours with exclusive offers and inspiring recipes.",
  );
  await expect(field).toHaveAttribute(
    "aria-describedby",
    "newsletter-about newsletter-consent",
  );
  await expect(
    footer.locator("#newsletter-consent").getByRole("link"),
  ).toHaveCount(0);
  // The privacy policy keeps its link among the legal pages of the footer.
  await expect(
    footer.getByRole("link", { name: "Privacy", exact: true }),
  ).toHaveAttribute("href", "/en/legal/privacy");
  // The band of before sent the visitor to the profile, with a line of
  // the design's sample under its button.
  await expect(footer.getByText("Choose in your profile")).toHaveCount(0);
  await expect(
    footer.getByText(
      "You can switch this off at any time with the link in every email.",
    ),
  ).toHaveCount(0);
  // Nothing is ticked for the visitor: pressing the button is the yes.
  await expect(footer.getByRole("checkbox")).toHaveCount(0);

  await page.goto("/de");
  const german = band(page, "de");
  await expect(german.footer.locator("#newsletter-consent")).toHaveText(
    "Sie können sich jederzeit abmelden, aber wir sind sicher, dass Sie gerne bei uns bleiben!",
  );
  await expect(german.footer.getByText("Mit dem Abonnieren")).toHaveCount(0);
  await expect(
    german.footer.locator("#newsletter-consent").getByRole("link"),
  ).toHaveCount(0);
  await expect(
    german.footer.getByRole("link", { name: "Datenschutz", exact: true }),
  ).toHaveAttribute("href", "/de/rechtliches/datenschutz");
});

test("what the API refuses is said in place", async ({ page }) => {
  await page.goto("/en");
  const { field, button, answer } = band(page);

  await refuse(page, 429, "RATE_LIMITED");
  await field.fill("gita@example.com");
  await button.click();
  await expect(answer).toHaveText("Please try again in a moment.");
  // The address stays, to be sent again.
  await expect(field).toHaveValue("gita@example.com");
  await page.unroute(CALL);

  await refuse(page, 400, "VALIDATION_FAILED");
  await button.click();
  await expect(answer).toHaveText("Please enter a valid email address.");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await page.unroute(CALL);

  await refuse(page, 500, "INTERNAL_ERROR");
  await button.click();
  await expect(answer).toHaveText(
    "Something went wrong on our side. Please try again.",
  );
  await page.unroute(CALL);

  // The button cannot be pressed twice while an answer is on its way.
  let calls = 0;
  await page.route(CALL, async (route) => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.continue();
  });
  await button.click();
  await expect(button).toBeDisabled();
  await expect(answer).toHaveText(DONE);
  await expect(button).toBeEnabled();
  expect(calls).toBe(1);
});

test("the band is not there while the shop takes no sign-ups", async ({
  page,
  request,
}) => {
  await page.goto("/en");
  const { footer, heading, field, button } = band(page);
  await expect(field).toBeVisible();

  // Switched off after the page was made: the answer takes the band away.
  await request.post(`${MOCK}/__mock/newsletter`, { data: { enabled: false } });
  await field.fill("gita@example.com");
  await button.click();
  await expect(heading).toHaveCount(0);
  await expect(field).toHaveCount(0);
  await expect(footer.getByRole("heading", { name: "Support" })).toBeVisible();
  expect((await recordOf(request, "gita@example.com")).subscriber).toBeNull();

  // A page made while it is off has nothing of it.
  try {
    await page.goto("/en/faq");
    await expect(
      footer.getByRole("heading", { name: "Support" }),
    ).toBeVisible();
    await expect(heading).toHaveCount(0);
    await expect(footer.getByRole("textbox")).toHaveCount(0);
    await expect(footer.getByRole("button", { name: "Subscribe" })).toHaveCount(
      0,
    );
  } finally {
    // The server keeps the settings: leave it with the switch on.
    await request.post(`${MOCK}/__mock/reset`);
    await page.goto("/en/faq");
  }
  await expect(heading).toBeVisible();
});

test("a signed-in customer switches the news of the account on with the same field", async ({
  page,
  request,
}) => {
  const email = `news-${Date.now()}@example.com`;
  const calls = signUpCalls(page);
  await createAccount(page.request, { email });
  await page.goto("/en/account/profile");
  // The profile says the title of the band (owner, 2026-12-25).
  const section = page.getByRole("region", {
    name: "Subscribe to Radhe emails",
  });
  await expect(
    section.getByRole("heading", { name: "Subscribe to Radhe emails" }),
  ).toBeVisible();
  // The box carries the heading and the words of the API
  // (`marketingConsent` of the settings, version 3 since 2026-12-28); the
  // sign-up and, since 2026-12-30, the cart show the words without the
  // heading.
  await expect(
    section.getByRole("group", { name: "Marketing emails" }),
  ).toBeVisible();
  const news = section.getByRole("checkbox", {
    name: "I agree to receive exclusive deals and special promotions. I can unsubscribe at any time.",
  });
  await expect(news).not.toBeChecked();

  const { field, button, answer } = band(page);
  // Nothing is filled in for the customer.
  await expect(field).toHaveValue("");
  await field.fill(email);
  await button.click();
  await expect(answer).toHaveText("You are subscribed.");
  // The box of the profile shows it without a reload.
  await expect(news).toBeChecked();

  await field.fill(email);
  await button.click();
  await expect(answer).toHaveText("You are already subscribed.");
  // Both presses went through the call of the account: no address and no
  // language, only the yes. The yes is recorded as given signed in.
  expect(calls).toEqual([
    { path: "/v1/store/me/newsletter", body: { consent: true } },
    { path: "/v1/store/me/newsletter", body: { consent: true } },
  ]);
  expect((await recordOf(request, email)).account).toEqual({
    marketingOptIn: true,
    consent: { source: "footer", signedIn: true },
  });

  // And the profile still switches them off.
  await news.uncheck();
  await expect(news).not.toBeChecked();
  await page.reload();
  await expect(news).not.toBeChecked();
});

test("the address typed decides which call a signed-in customer sends", async ({
  page,
  request,
}) => {
  const email = `news-${Date.now()}@example.com`;
  const other = `other-${Date.now()}@example.com`;
  await signedInOn(page, email);
  const calls = signUpCalls(page);
  const { field, button, answer } = band(page);

  // Any other address: the public call, as for a visitor. Nothing shows
  // that the address is the customer's.
  await field.fill(other);
  await button.click();
  await expect(answer).toHaveText(DONE);
  await expect(field).toHaveValue("");
  expect(calls).toEqual([
    {
      path: "/v1/store/newsletter",
      body: { email: other, consent: true, locale: "en" },
    },
  ]);
  expect(await recordOf(request, other)).toMatchObject({
    subscriber: { status: "subscribed" },
    account: null,
  });
  expect((await recordOf(request, email)).account).toMatchObject({
    marketingOptIn: false,
    consent: null,
  });

  // The address of the account, whatever its case and the spaces around
  // it: the call of the account.
  await field.fill(`  ${email.toUpperCase()} `);
  await button.click();
  await expect(answer).toHaveText("You are subscribed.");
  expect(calls.slice(1)).toEqual([
    { path: "/v1/store/me/newsletter", body: { consent: true } },
  ]);
  expect((await recordOf(request, email)).account).toEqual({
    marketingOptIn: true,
    consent: { source: "footer", signedIn: true },
  });
});

test("a visitor who types the address of an account is sent through the public call", async ({
  page,
  request,
}) => {
  const email = `news-${Date.now()}@example.com`;
  // The account exists; this browser is not signed in to it.
  await createAccount(request, { email });
  await page.goto("/en/faq");
  const calls = signUpCalls(page);
  const { field, button, answer } = band(page);
  await field.fill(email);
  await button.click();
  // Told the same as for any address; the news of the account are on
  // from this moment, by a yes kept as a guest's.
  await expect(answer).toHaveText(DONE);
  expect(calls).toEqual([
    {
      path: "/v1/store/newsletter",
      body: { email, consent: true, locale: "en" },
    },
  ]);
  expect(await recordOf(request, email)).toMatchObject({
    subscriber: null,
    account: {
      marketingOptIn: true,
      consent: { source: "footer", signedIn: false },
    },
    accountRequest: false,
  });
});

test("a session that ran out is renewed, and the yes is recorded as given signed in", async ({
  page,
  request,
}) => {
  const email = `news-${Date.now()}@example.com`;
  await signedInOn(page, email);
  const calls = signUpCalls(page);
  // The access cookie lives 15 minutes; the page was open for longer.
  await page.context().clearCookies({ name: "rf_customer_access" });
  const { field, button, answer } = band(page);
  await field.fill(email);
  await button.click();
  await expect(answer).toHaveText("You are subscribed.");
  await expect(field).toHaveValue("");
  // Refused once, repeated after the renewal; the public call never went.
  expect(calls).toEqual([
    { path: "/v1/store/me/newsletter", body: { consent: true } },
    { path: "/v1/store/me/newsletter", body: { consent: true } },
  ]);
  expect((await recordOf(request, email)).account).toEqual({
    marketingOptIn: true,
    consent: { source: "footer", signedIn: true },
  });
});

test("when the session is over the address typed is subscribed as a visitor's", async ({
  page,
  request,
}) => {
  const email = `news-${Date.now()}@example.com`;
  await signedInOn(page, email);
  const calls = signUpCalls(page);
  // Neither cookie is left: the renewal is refused.
  await page.context().clearCookies();
  const { field, button, answer } = band(page);
  await field.fill(email);
  await button.click();
  await expect(answer).toHaveText(DONE);
  await expect(field).toHaveValue("");
  expect(calls).toEqual([
    { path: "/v1/store/me/newsletter", body: { consent: true } },
    {
      path: "/v1/store/newsletter",
      body: { email, consent: true, locale: "en" },
    },
  ]);
  expect(await recordOf(request, email)).toMatchObject({
    account: {
      marketingOptIn: true,
      consent: { source: "footer", signedIn: false },
    },
    accountRequest: false,
  });
  // The shop knows that nobody is signed in any more.
  expect(
    await page.evaluate(() => window.localStorage.getItem("rf.session.v1")),
  ).toBeNull();
});

test("what the API refuses the call of the account is said as for the public call", async ({
  page,
}) => {
  const email = `news-${Date.now()}@example.com`;
  await signedInOn(page, email);
  const { footer, heading, field, button, answer } = band(page);

  await refuse(page, 429, "RATE_LIMITED", ACCOUNT_CALL);
  await field.fill(email);
  await button.click();
  await expect(answer).toHaveText("Please try again in a moment.");
  // The address stays, to be sent again.
  await expect(field).toHaveValue(email);
  await page.unroute(ACCOUNT_CALL);

  await refuse(page, 400, "VALIDATION_FAILED", ACCOUNT_CALL);
  await button.click();
  await expect(answer).toHaveText("Please enter a valid email address.");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await page.unroute(ACCOUNT_CALL);

  await refuse(page, 500, "INTERNAL_ERROR", ACCOUNT_CALL);
  await button.click();
  await expect(answer).toHaveText(
    "Something went wrong on our side. Please try again.",
  );
  await page.unroute(ACCOUNT_CALL);

  // An API that does not know the call of the account yet (older than
  // 2026-12-20): the public call follows, and the sign-up works as before.
  await refuse(page, 404, "NOT_FOUND", ACCOUNT_CALL);
  const calls = signUpCalls(page);
  await button.click();
  // The public call carries the session of the account of the address,
  // so it counts at once.
  await expect(answer).toHaveText("You are subscribed.");
  await expect(field).toHaveValue("");
  expect(calls).toEqual([
    { path: "/v1/store/me/newsletter", body: { consent: true } },
    {
      path: "/v1/store/newsletter",
      body: { email, consent: true, locale: "en" },
    },
  ]);
  await page.unroute(ACCOUNT_CALL);

  // The sign-up was switched off after the page was made: the band goes.
  await refuse(page, 409, "NEWSLETTER_DISABLED", ACCOUNT_CALL);
  await field.fill(email);
  await button.click();
  await expect(heading).toHaveCount(0);
  await expect(field).toHaveCount(0);
  await expect(footer.getByRole("heading", { name: "Support" })).toBeVisible();
});

test("the link of a newsletter email unsubscribes an address without an account", async ({
  page,
  request,
}) => {
  await request.post(`${MOCK}/v1/store/newsletter`, {
    data: { email: "gita@example.com", consent: true, locale: "en" },
  });
  // The address is subscribed at once (since 2026-12-28).
  const { unsubscribeToken } = await recordOf(request, "gita@example.com");
  // Longer than a customer's token, and marked as the link of an address.
  expect(unsubscribeToken.startsWith("n.")).toBe(true);
  expect(unsubscribeToken.length).toBeGreaterThan(100);

  let calls = 0;
  page.on("request", (call) => {
    if (call.url().includes("/v1/unsubscribe/")) calls += 1;
  });
  await page.goto(`/unsubscribe/${unsubscribeToken}`);
  // The token arrives unchanged, and opening the link changes nothing:
  // programs that check the links of an email open them.
  await expect(page).toHaveURL(
    new RegExp(`/en/unsubscribe/${unsubscribeToken.replaceAll(".", "\\.")}$`),
  );
  await expect(page.getByRole("button", { name: "Unsubscribe" })).toBeVisible();
  expect(calls).toBe(0);
  expect((await recordOf(request, "gita@example.com")).subscriber?.status).toBe(
    "subscribed",
  );

  await page.getByRole("button", { name: "Unsubscribe" }).click();
  await expect(page.getByText("You are unsubscribed")).toBeVisible();
  await expect(
    page.getByText(/gita@example\.com gets no more news/),
  ).toBeVisible();
  expect((await recordOf(request, "gita@example.com")).subscriber?.status).toBe(
    "unsubscribed",
  );
});

test("the band passes the accessibility check, at rest and with an answer", async ({
  page,
}) => {
  const check = async () => {
    await settled(page);
    const { violations } = await new AxeBuilder({ page })
      .include("footer")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      violations.map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([]);
  };
  await page.goto("/en/faq");
  const { field, button, answer } = band(page);
  await field.scrollIntoViewIfNeeded();
  await check();
  await field.fill("gita@");
  await button.click();
  await expect(answer).toHaveText("Please enter a valid email address.");
  await check();
  await field.fill("gita@example.com");
  await button.click();
  await expect(answer).toHaveText(DONE);
  await check();
});

// No confirmation email is sent any more; the page stays for the links of
// the emails sent from 2026-12-26 to 2026-12-28, whose requests still wait.
test("the link of an older confirmation email subscribes the address by its button, not by opening", async ({
  page,
  request,
}) => {
  const missing = missingTexts(page);
  // A request of those days that still waits for its link.
  await request.post(`${MOCK}/__mock/newsletter/pending`, {
    data: { email: "gita@example.com", locale: "en" },
  });
  const { confirmToken } = await recordOf(request, "gita@example.com");

  let calls = 0;
  page.on("request", (call) => {
    if (call.url().includes("/v1/store/newsletter/confirm")) calls += 1;
  });
  // The link of the email has no language; the token arrives unchanged.
  await page.goto(`/newsletter/confirm?token=${confirmToken}`);
  await expect(page).toHaveURL(/\/en\/newsletter\/confirm\?token=/);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Confirm your newsletter subscription",
    }),
  ).toBeVisible();
  // Not for search engines, and the address goes to no other site.
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute(
    "content",
    "no-referrer",
  );
  // Opening the page changes nothing: programs that check the links of
  // an email open them.
  const confirm = page.getByRole("button", { name: "Confirm subscription" });
  await expect(confirm).toBeVisible();
  expect(calls).toBe(0);
  expect((await recordOf(request, "gita@example.com")).subscriber?.status).toBe(
    "pending",
  );

  await confirm.click();
  await expect(page.getByText("Thank you.")).toBeVisible();
  await expect(
    page.getByText("gi***@example.com is subscribed to our news."),
  ).toBeVisible();
  expect(calls).toBe(1);
  expect((await recordOf(request, "gita@example.com")).subscriber?.status).toBe(
    "subscribed",
  );
  expect(missing).toEqual([]);

  // A link that is not genuine, in German.
  await page.goto(
    "/de/newsletter/confirm?token=c.not-a-token-of-the-shop-at-all",
  );
  await page.getByRole("button", { name: "Anmeldung bestätigen" }).click();
  await expect(
    page.getByText("Dieser Link ist nicht mehr gültig."),
  ).toBeVisible();
  // No token at all: no button, and the way to the home page.
  await page.goto("/en/newsletter/confirm");
  await expect(
    page.getByText("This link is not valid any more."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Confirm subscription" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "To the homepage" }),
  ).toBeVisible();
});

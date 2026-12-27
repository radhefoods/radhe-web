// Where a visit came from (shopping-carts.md 1 and 6): the origin of the
// page the visitor came to the shop from and the `utm_…` tags of the
// address the visit began with. The API sorts them into a kind of source
// (search, social, email, ads, referral, direct) for the analysis of the
// carts, and keeps only the kind.
//
// Remembering them from the first page to the cart is storing on the
// device, so the entry exists **only while the cookie choice allows
// analytics**: it is made on the first page of a visit that has the yes
// (or on the page that is open when the yes is given), never overwritten
// by a later page, and deleted when the yes is taken back. It lives in
// session storage and ends with the browser tab.
//
// Never kept and never sent: the full address of the page the visitor
// came from, a search term, a click id (`gclid`, `fbclid` and the like).

export const VISIT_KEY = "rf.visit.v1";

/** What the API takes as the source of a visit (store-api.md 34). */
export interface VisitSource {
  /** An origin (`https://www.google.de`), or "" when there was none. */
  referrer: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
}

export interface VisitRecord extends VisitSource {
  /**
   * The source was told for the cart of a signed-in customer
   * (`POST /v1/store/cart/visit`): it is said once per visit.
   */
  told?: true;
}

/** The API cuts a tag at 200 characters; the entry stays small. */
const TAG_LENGTH = 200;
/** The longest origin that is kept; a longer one is no origin worth keeping. */
const ORIGIN_LENGTH = 300;

type VisitStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): VisitStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    // Storage can be blocked (private mode, site data switched off).
    return null;
  }
}

function originOf(address: string): string | null {
  try {
    const { origin } = new URL(address);
    // An address without an origin of its own (an app, a file) says "null".
    return origin && origin !== "null" ? origin : null;
  } catch {
    return null;
  }
}

function tagOf(value: string | null): string | undefined {
  const tag = value?.trim().slice(0, TAG_LENGTH);
  return tag ? tag : undefined;
}

/**
 * The source of a visit, read from what the browser says of the page:
 * the origin of the referrer (never its path or its query), "" when
 * there is none or when it is the shop itself, and the three `utm_…`
 * tags of the address when they are there. Nothing else of the address
 * is read.
 *
 * @param referrer `document.referrer`
 * @param address the address of the page that is open
 * @param ownOrigin the origin of the shop
 */
export function visitSourceOf(
  referrer: string,
  address: string,
  ownOrigin: string,
): VisitSource {
  const origin = referrer ? originOf(referrer) : null;
  const source: VisitSource = {
    referrer:
      origin && origin !== ownOrigin && origin.length <= ORIGIN_LENGTH
        ? origin
        : "",
  };
  let query: URLSearchParams;
  try {
    query = new URL(address).searchParams;
  } catch {
    return source;
  }
  const utmSource = tagOf(query.get("utm_source"));
  const utmMedium = tagOf(query.get("utm_medium"));
  const utmCampaign = tagOf(query.get("utm_campaign"));
  return {
    ...source,
    ...(utmSource && { utmSource }),
    ...(utmMedium && { utmMedium }),
    ...(utmCampaign && { utmCampaign }),
  };
}

/** A trustworthy entry out of whatever is in storage, or `null`. */
function recordOf(value: unknown): VisitRecord | null {
  if (!value || typeof value !== "object") return null;
  const { referrer, utmSource, utmMedium, utmCampaign, told } = value as Record<
    string,
    unknown
  >;
  if (typeof referrer !== "string") return null;
  // Only an origin, or nothing: whatever else stands there is not sent.
  if (referrer !== "" && originOf(referrer) !== referrer) return null;
  const tag = (entry: unknown) =>
    typeof entry === "string" ? tagOf(entry) : undefined;
  const source = tag(utmSource);
  const medium = tag(utmMedium);
  const campaign = tag(utmCampaign);
  return {
    referrer,
    ...(source && { utmSource: source }),
    ...(medium && { utmMedium: medium }),
    ...(campaign && { utmCampaign: campaign }),
    ...(told === true && { told: true as const }),
  };
}

/** The entry of this visit, or `null`. */
export function loadVisit(
  storage: VisitStorage | null = browserStorage(),
): VisitRecord | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(VISIT_KEY);
    return raw ? recordOf(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function saveVisit(record: VisitRecord, storage: VisitStorage | null): boolean {
  if (!storage) return false;
  try {
    storage.setItem(VISIT_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

/**
 * Keeps the source for the visit, unless the visit has one: the first
 * values stay, a later page never overwrites them. Call it only while
 * analytics are allowed.
 */
export function beginVisit(
  source: VisitSource,
  storage: VisitStorage | null = browserStorage(),
): VisitRecord | null {
  const known = loadVisit(storage);
  if (known) return known;
  return saveVisit(source, storage) ? source : null;
}

/** Notes that the source was told for the customer's cart. */
export function markVisitTold(
  storage: VisitStorage | null = browserStorage(),
): void {
  const known = loadVisit(storage);
  if (known && !known.told) saveVisit({ ...known, told: true }, storage);
}

/** Deletes the entry: the yes to analytics was taken back, or never given. */
export function forgetVisit(
  storage: VisitStorage | null = browserStorage(),
): void {
  try {
    storage?.removeItem(VISIT_KEY);
  } catch {
    // Nothing to delete when storage is not available.
  }
}

/** The fields the API takes, without the shop's own note. */
export function sourceOfVisit(record: VisitRecord): VisitSource {
  const { told: _told, ...source } = record;
  return source;
}

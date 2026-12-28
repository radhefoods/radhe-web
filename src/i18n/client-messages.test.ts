import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import { clientMessages, type ClientArea } from "./client-messages";

// A client component can only use the translations that were sent to the
// browser. Which ones are sent depends on the area of the shop the
// component belongs to (`client-messages.ts`). This test reads the source:
// for every client component it collects the namespaces it uses, including
// those of everything it imports, and checks that its area provides them.
// Without it, a forgotten namespace shows up only as a missing text on a
// page nobody looked at.

const SRC = resolve(__dirname, "..");

/** The area a client component is rendered in, by its folder. */
const AREA_OF_FOLDER: Record<string, ClientArea> = {
  "components/account": "account",
  "components/auth": "signIn",
  "components/catalogue": "catalogue",
  "components/chat": "chat",
  "components/checkout": "checkout",
  "components/public": "emailLinks",
  "components/wishlist": "wishlist",
};

/** A client component that is rendered in another area than its folder says. */
const AREA_OF_FILE: Record<string, ClientArea> = {
  // The cart page: its view and what stands in its summary (the code,
  // the coins and the way to the payment page, store-api.md 37). The bar
  // and the toast of the same folder are on every page of the shop and get
  // the basic namespaces only.
  "components/cart/cart-view.tsx": "cart",
  "components/cart/cart-checkout.tsx": "cart",
  "components/cart/discount-code.tsx": "cart",
  "components/cart/redeem-coins.tsx": "cart",
  // The form of the page "Withdraw from a contract".
  "components/legal/withdraw-form.tsx": "withdraw",
};

function sourceFiles(dir: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourceFiles(path, found);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) found.push(path);
  }
  return found;
}

function resolveImport(from: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) base = join(SRC, specifier.slice(2));
  else if (specifier.startsWith(".")) base = resolve(dirname(from), specifier);
  else return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

interface FileInfo {
  client: boolean;
  namespaces: string[];
  imports: string[];
}

const files = new Map<string, FileInfo>();
for (const file of sourceFiles(SRC)) {
  const text = readFileSync(file, "utf8");
  files.set(file, {
    client: /^"use client"/m.test(text),
    namespaces: [...text.matchAll(/useTranslations\(\s*"(\w+)"\s*\)/g)].map(
      (match) => match[1],
    ),
    imports: [...text.matchAll(/from\s+"([^"]+)"/g)]
      .map((match) => resolveImport(file, match[1]))
      .filter((path): path is string => path !== null),
  });
}

function namespacesOf(file: string, seen = new Set<string>()): Set<string> {
  const result = new Set<string>();
  if (seen.has(file)) return result;
  seen.add(file);
  const info = files.get(file);
  if (!info) return result;
  for (const namespace of info.namespaces) result.add(namespace);
  for (const dependency of info.imports) {
    for (const namespace of namespacesOf(dependency, seen)) {
      result.add(namespace);
    }
  }
  return result;
}

describe("translations sent to the browser", () => {
  it("finds the client components", () => {
    const clients = [...files.values()].filter((info) => info.client);
    expect(clients.length).toBeGreaterThan(30);
  });

  it("cover every namespace a client component uses, in its area", () => {
    const missing: string[] = [];
    for (const [file, info] of files) {
      if (!info.client) continue;
      const path = file.slice(SRC.length + 1).replaceAll("\\", "/");
      const area =
        AREA_OF_FILE[path] ??
        AREA_OF_FOLDER[path.split("/").slice(0, 2).join("/")];
      const sent = Object.keys(clientMessages(en, area));
      for (const namespace of namespacesOf(file)) {
        if (!sent.includes(namespace)) {
          missing.push(`${path} uses "${namespace}" (area: ${area ?? "base"})`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("sends only the basic namespaces with every page", () => {
    const base = Object.keys(clientMessages(en));
    expect(base).toContain("cart");
    expect(base).not.toContain("orders");
    expect(base).not.toContain("checkout");
    expect(Object.keys(clientMessages(en, "account"))).toContain("orders");
    // The boxes of a bill travel with the pages that show a bill.
    expect(base).not.toContain("shipping");
    for (const area of ["cart", "account"] as const) {
      expect(Object.keys(clientMessages(en, area))).toContain("shipping");
    }
    // The way from the cart to the payment page, and the page the
    // customer comes back to: with those two pages only.
    for (const area of ["cart", "checkout"] as const) {
      expect(Object.keys(clientMessages(en, area))).toContain("checkout");
    }
    expect(Object.keys(clientMessages(en, "account"))).not.toContain(
      "checkout",
    );
  });
});

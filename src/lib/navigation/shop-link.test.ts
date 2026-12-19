import { describe, expect, it } from "vitest";
import { isPlainLink, shopHref, shopLink } from "./shop-link";

describe("shopHref", () => {
  it("turns the paths of the API into links of the router", () => {
    expect(shopHref("/products/basmati-rice-1kg")).toEqual({
      pathname: "/products/[slug]",
      params: { slug: "basmati-rice-1kg" },
    });
    expect(shopHref("/categories/rice")).toEqual({
      pathname: "/category/[slug]",
      params: { slug: "rice" },
    });
    expect(shopHref("/category/whole-spices/")).toEqual({
      pathname: "/category/[slug]",
      params: { slug: "whole-spices" },
    });
    expect(shopHref("/")).toBe("/");
    expect(shopHref("/products")).toBe("/products");
    expect(shopHref("/products/")).toBe("/products");
    expect(shopHref("/delivery-and-payment")).toBe("/delivery-and-payment");
  });

  it("answers null for a path it does not know", () => {
    expect(shopHref("/offers")).toBeNull();
    expect(shopHref("/products/not a slug")).toBeNull();
    expect(shopHref("/products/basmati?size=1kg")).toBeNull();
    expect(shopHref("https://example.com/products/x")).toBeNull();
  });
});

describe("shopLink", () => {
  it("is the link of shopHref for a path without a query string", () => {
    expect(shopLink("/products")).toBe("/products");
    expect(shopLink("/categories/rice")).toEqual({
      pathname: "/category/[slug]",
      params: { slug: "rice" },
    });
  });

  it("keeps the query string of the path", () => {
    expect(shopLink("/products?onSale=1")).toEqual({
      pathname: "/products",
      query: { onSale: "1" },
    });
    expect(shopLink("/products?brand=MDH&brand=Amul&sort=newest")).toEqual({
      pathname: "/products",
      query: { brand: ["MDH", "Amul"], sort: "newest" },
    });
    expect(shopLink("/categories/rice?sort=price_asc")).toEqual({
      pathname: "/category/[slug]",
      params: { slug: "rice" },
      query: { sort: "price_asc" },
    });
    expect(shopLink("/products?brand=Wagh%20Bakri")).toEqual({
      pathname: "/products",
      query: { brand: "Wagh Bakri" },
    });
    // A bare question mark carries nothing.
    expect(shopLink("/products?")).toBe("/products");
  });

  it("leaves a path it does not know by name, or one with a fragment, as it is", () => {
    expect(shopLink("/offers?week=51")).toEqual({
      url: "/offers?week=51",
      external: false,
    });
    expect(shopLink("/faq#delivery")).toEqual({
      url: "/faq#delivery",
      external: false,
    });
  });

  it("answers null for what is not a path of the shop", () => {
    expect(shopLink("https://example.com/products")).toBeNull();
    expect(shopLink("//example.com/products")).toBeNull();
    expect(shopLink("javascript:alert(1)")).toBeNull();
    expect(shopLink("")).toBeNull();
  });
});

describe("isPlainLink", () => {
  it("tells a plain address from a link of the router", () => {
    expect(isPlainLink({ url: "/offers", external: false })).toBe(true);
    expect(isPlainLink("/products")).toBe(false);
    expect(
      isPlainLink({ pathname: "/category/[slug]", params: { slug: "rice" } }),
    ).toBe(false);
  });
});

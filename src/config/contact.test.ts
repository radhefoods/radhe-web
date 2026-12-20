import { describe, expect, it } from "vitest";
import { SOCIAL_PROFILES } from "./contact";

describe("SOCIAL_PROFILES", () => {
  it("names each network once, in the order the footer shows", () => {
    expect(SOCIAL_PROFILES.map((profile) => profile.network)).toEqual([
      "instagram",
      "facebook",
      "x",
      "reddit",
    ]);
  });

  it("leads to an https address of the network itself", () => {
    const host = {
      instagram: "www.instagram.com",
      facebook: "www.facebook.com",
      x: "x.com",
      reddit: "www.reddit.com",
    };
    for (const { network, href } of SOCIAL_PROFILES) {
      const url = new URL(href);
      expect(url.protocol, network).toBe("https:");
      expect(url.host, network).toBe(host[network]);
    }
  });
});

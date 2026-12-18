import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { safeNextPath } from "../src/components/auth/safe-redirect.ts";

describe("safeNextPath (post-login redirect)", () => {
  it("keeps paths inside this site", () => {
    for (const ok of ["/", "/cart", "/checkout", "/products/20000mah-power-bank", "/products?category=books&page=2", "/account/orders#top"]) {
      assert.equal(safeNextPath(ok), ok);
    }
  });

  it("falls back to / when there is nothing to follow", () => {
    assert.equal(safeNextPath(null), "/");
    assert.equal(safeNextPath(undefined), "/");
    assert.equal(safeNextPath(""), "/");
  });

  it("refuses other sites and protocol-relative URLs", () => {
    for (const bad of [
      "https://evil.example",
      "http://evil.example/cart",
      "//evil.example",
      "///evil.example",
      "evil.example",
      "javascript:alert(1)",
      "data:text/html,hi",
      "cart",
    ]) {
      assert.equal(safeNextPath(bad), "/", bad);
    }
  });

  it("refuses backslash and whitespace/control-character tricks that browsers turn into //host", () => {
    for (const bad of [
      "/\\evil.example",
      "/\\/evil.example",
      "/\t/evil.example",
      "/\n/evil.example",
      "/\r/evil.example",
      "/ /evil.example",
      "/\u0000/evil.example",
      "/\u007f/evil.example",
      "/cart\r\nSet-Cookie: x=1",
    ]) {
      assert.equal(safeNextPath(bad), "/", JSON.stringify(bad));
    }
  });
});

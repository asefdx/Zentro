import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { discountPercent, formatMoney } from "../src/lib/format.ts";

describe("formatMoney (what the customer is shown must equal what the server charges)", () => {
  it("shows whole amounts without decimals and keeps paisa", () => {
    assert.equal(formatMoney("2361.00"), "৳2,361");
    assert.equal(formatMoney("780"), "৳780");
    assert.equal(formatMoney("1150.50"), "৳1,150.50");
    assert.equal(formatMoney("100000.05"), "৳1,00,000.05");
  });
});

describe("discountPercent", () => {
  it("rounds the percentage off", () => {
    assert.equal(discountPercent("780", "990"), 21);
    assert.equal(discountPercent(1499, 2499), 40);
  });

  it("is 0 when there is no real discount", () => {
    assert.equal(discountPercent("100", null), 0);
    assert.equal(discountPercent("100", undefined), 0);
    assert.equal(discountPercent("100", "100"), 0);
    assert.equal(discountPercent("100", "90"), 0);
    assert.equal(discountPercent("abc", "90"), 0);
  });
});

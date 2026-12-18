import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addressSchema, BD_PHONE } from "../src/lib/address-schema.ts";

const valid = {
  recipientName: "Rahim Uddin",
  phone: "01712345678",
  division: "Dhaka",
  district: "Dhaka",
  area: "Mirpur",
  streetAddress: "House 12, Road 5",
};

describe("Bangladesh mobile numbers", () => {
  it("accepts the usual formats", () => {
    for (const ok of ["01712345678", "+8801712345678", "8801712345678", "01312345678", "01912345678"]) {
      assert.ok(BD_PHONE.test(ok), ok);
    }
  });

  it("rejects everything else", () => {
    for (const bad of ["", "1712345678", "0121234567", "01212345678", "0171234567", "017123456789", "+8801712 45678", "01712345678; DROP"]) {
      assert.ok(!BD_PHONE.test(bad), bad);
    }
  });
});

describe("addressSchema", () => {
  it("accepts a valid address and trims text", () => {
    const parsed = addressSchema.parse({ ...valid, recipientName: "  Rahim Uddin  " });
    assert.equal(parsed.recipientName, "Rahim Uddin");
  });

  it("rejects an unknown division, a short street and an invalid phone", () => {
    assert.equal(addressSchema.safeParse({ ...valid, division: "Atlantis" }).success, false);
    assert.equal(addressSchema.safeParse({ ...valid, streetAddress: "x" }).success, false);
    assert.equal(addressSchema.safeParse({ ...valid, phone: "123" }).success, false);
    assert.equal(addressSchema.safeParse({ ...valid, recipientName: " " }).success, false);
  });
});

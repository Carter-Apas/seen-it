import test from "node:test";
import assert from "node:assert/strict";

import { canonicalURL, identity } from "../src/shared/identity.js";
import { validateBackup } from "../src/shared/validation.js";
test("tracking is removed while query-based listing IDs are preserved", () => {
  assert.equal(
    canonicalURL(
      "/view?utm_source=feed&id=12&fbclid=abc#details",
      "https://example.com",
    ),
    "https://example.com/view?id=12",
  );
  assert.notEqual(
    canonicalURL("https://example.com/view?id=12"),
    canonicalURL("https://example.com/view?id=13"),
  );
  assert.equal(canonicalURL("javascript:alert(1)"), null);
});
test("known listing routes keep the same identity across URL variants", () => {
  assert.equal(
    canonicalURL("https://www.facebook.com/marketplace/item/123/?ref=search"),
    "facebook.com/marketplace/123",
  );
  assert.equal(
    canonicalURL("https://www.trademe.co.nz/a/motors/foo/listing/123?bof=test"),
    "trademe.co.nz/listing/123",
  );
  assert.equal(
    canonicalURL("https://www.seek.co.nz/job/123?type=standard"),
    "seek.co.nz/job/123",
  );
  assert.equal(
    canonicalURL("https://fakefacebook.com/marketplace/item/123/?ref=search"),
    "https://fakefacebook.com/marketplace/item/123?ref=search",
  );
});
test("explicit text and attribute identities avoid empty matches", () => {
  const card = {
    textContent: "  Motor\n  15hp ",
    getAttribute: (attr) => (attr === "data-id" ? "42" : null),
  };
  assert.equal(identity(card, { mode: "text" }), "text:Motor 15hp");
  assert.equal(
    identity(card, { mode: "attribute", attribute: "data-id" }),
    "attr:data-id:42",
  );
  assert.equal(
    identity(card, { mode: "attribute", attribute: "missing" }),
    null,
  );
});
test("a group containing multiple listings cannot inherit the first listing identity", () => {
  const link = (href) => ({ getAttribute: () => href });

  const card = {
    matches: () => false,
    querySelectorAll: () => [link("/item/1"), link("/item/2")],
  };
  assert.equal(identity(card, { mode: "link" }, "https://example.com"), null);
  card.querySelectorAll = () => [
    link("/item/1?utm_source=image"),
    link("/item/1?utm_source=title"),
  ];
  assert.equal(
    identity(card, { mode: "link" }, "https://example.com"),
    "url:https://example.com/item/1",
  );
});
test("backup rejects malformed data and prototype keys", () => {
  assert.throws(() => validateBackup({ version: 2, sites: {} }));
  assert.throws(() =>
    validateBackup(JSON.parse('{"version":1,"sites":{"__proto__":{}}}')),
  );
  assert.throws(() =>
    validateBackup({
      version: 1,
      sites: {
        "example.com": {
          paused: false,
          rules: [],
          ignored: [{ key: "url:x", title: "x", at: "yesterday" }],
        },
      },
    }),
  );
  assert.deepEqual(validateBackup({ version: 1, sites: {} }), {
    version: 1,
    sites: {},
  });
});

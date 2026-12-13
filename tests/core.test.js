import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { canonicalURL, identity } from "../src/shared/identity.js";
import { validateBackup } from "../src/shared/validation.js";
import {
  mergeBackup,
  readDatabase,
  readSite,
  writeSite,
} from "../src/background/storage.js";
import { applySiteAction } from "../src/background/site-actions.js";
import { formatBytes } from "../src/popup/usage.js";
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

test("an import keeps ignored listings in the order they were ignored", async () => {
  const data = {
    version: 1,
    sites: {
      "example.com": {
        paused: false,
        rules: [],
        ignored: [
          { key: "url:old", title: "Old", at: 1000 },
          { key: "url:both", title: "Both, earlier", at: 2000 },
          { key: "url:newest", title: "Newest", at: 9000 },
        ],
      },
    },
  };
  const backup = validateBackup({
    version: 1,
    sites: {
      "example.com": {
        paused: false,
        rules: [],
        ignored: [
          { key: "url:from-backup", title: "From backup", at: 500 },
          { key: "url:both", title: "Both, from backup", at: 5000 },
        ],
      },
    },
  });
  const site = mergeBackup(data, backup).sites["example.com"];

  assert.deepEqual(
    site.ignored.map((item) => item.key),
    ["url:from-backup", "url:old", "url:both", "url:newest"],
  );
  assert.equal(
    site.ignored.find((item) => item.key === "url:both").title,
    "Both, from backup",
  );
  await applySiteAction(site, { type: "undo" }, "example.com");
  assert.equal(
    site.ignored.some((item) => item.key === "url:newest"),
    false,
  );
});

test("storage use is shown in readable units", () => {
  assert.equal(formatBytes(1), "1 byte");
  assert.equal(formatBytes(900), "900 bytes");
  assert.equal(formatBytes(1536), "1.5 KB");
  assert.equal(formatBytes(5 * 1024 * 1024), "5.0 MB");
});

test("the extension is not limited by the local storage quota", async () => {
  const manifest = JSON.parse(
    await readFile(new URL("../manifest.json", import.meta.url), "utf8"),
  );
  assert.ok(manifest.permissions.includes("unlimitedStorage"));
});

test("sites are stored under their own keys after migrating the legacy key", async () => {
  const store = {
    data: {
      version: 1,
      sites: {
        "a.com": { paused: false, rules: [], ignored: [] },
        "b.com": {
          paused: true,
          rules: [],
          ignored: [{ key: "url:b", title: "B", at: 1 }],
        },
      },
    },
  };
  globalThis.chrome = {
    storage: {
      local: {
        get: async (key) =>
          key === null
            ? structuredClone(store)
            : Object.hasOwn(store, key)
              ? { [key]: structuredClone(store[key]) }
              : {},
        set: async (values) => Object.assign(store, structuredClone(values)),
        remove: async (key) => {
          delete store[key];
        },
      },
    },
  };

  const b = await readSite("b.com");

  assert.deepEqual(Object.keys(store).sort(), ["site:a.com", "site:b.com"]);
  assert.equal(b.paused, true);
  assert.deepEqual(await readSite("new.com"), {
    paused: false,
    rules: [],
    ignored: [],
  });

  const untouched = store["site:a.com"];

  await writeSite("b.com", { ...b, paused: false });

  assert.equal(store["site:a.com"], untouched);
  assert.equal(store["site:b.com"].paused, false);
  assert.deepEqual(Object.keys((await readDatabase()).sites).sort(), [
    "a.com",
    "b.com",
  ]);
  delete globalThis.chrome;
});
